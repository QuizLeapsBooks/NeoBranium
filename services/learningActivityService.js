import { createHash } from 'node:crypto';
import { db } from '../firebaseAdmin.js';

export const LEARNING_ACTIVITY_TYPES = Object.freeze([
  'doubt.attempted',
  'quiz.generated',
  'quiz.completed',
  'study.session.completed',
  'goal.completed',
  'neoboard.analysis.completed',
  'neobook.answer.completed',
  'learning.topic.identified'
]);

const allowedTypes = new Set(LEARNING_ACTIVITY_TYPES);
const MAX_EVENT_AGE_DAYS = 180;
const RETRY_DELAYS_MS = [60, 180, 400];
const retryableCodes = new Set(['ABORTED', 'DEADLINE_EXCEEDED', 'INTERNAL', 'UNAVAILABLE']);

function boundedText(value, maxLength) {
  if (typeof value !== 'string') return undefined;
  const clean = value.trim().replace(/\s+/g, ' ');
  return clean ? clean.slice(0, maxLength) : undefined;
}

function normalizeMetadata(metadata = {}) {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    throw new TypeError('Learning activity metadata must be an object.');
  }
  const normalized = {};
  for (const [field, maxLength] of Object.entries({
    topic: 120,
    subject: 60,
    chapter: 100,
    goalId: 128,
    sessionId: 128,
    quizId: 128,
    activityId: 128,
    evidence: 40
  })) {
    const value = boundedText(metadata[field], maxLength);
    if (value) normalized[field] = value;
  }
  for (const field of ['scorePercent', 'scoreCorrect', 'scoreTotal', 'durationMinutes']) {
    const value = metadata[field];
    if (value === undefined || value === null) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new TypeError(`Learning activity ${field} must be a non-negative number.`);
    }
    if (field === 'scorePercent' && value > 100) {
      throw new TypeError('Learning activity scorePercent cannot exceed 100.');
    }
    if (field === 'durationMinutes' && value > 24 * 60) {
      throw new TypeError('Learning activity duration is outside the supported range.');
    }
    normalized[field] = value;
  }
  return normalized;
}

function eventDocumentId({ userId, source, type, sourceRequestId }) {
  return createHash('sha256')
    .update(`${userId}\n${source}\n${type}\n${sourceRequestId}`)
    .digest('hex');
}

function retryable(error) {
  return retryableCodes.has(error?.code) ||
    [4, 10, 13, 14].includes(Number(error?.code));
}

function delay(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

export function createLearningActivityService({
  getFirestore = () => db,
  clock = () => new Date(),
  wait = delay,
  logger = console
} = {}) {
  async function record({
    uid,
    requestingUid,
    identityVerified,
    source,
    type,
    sourceRequestId,
    metadata = {}
  }) {
    if (typeof uid !== 'string' || !uid || requestingUid !== uid || identityVerified !== true) {
      throw new Error('Verified owner identity is required to record learning activity.');
    }
    if (!allowedTypes.has(type)) throw new TypeError('Unsupported learning activity type.');
    if (typeof source !== 'string' || !/^[a-z][a-z0-9_]{1,31}$/.test(source)) {
      throw new TypeError('Learning activity source is invalid.');
    }
    if (typeof sourceRequestId !== 'string' || sourceRequestId.length < 1 || sourceRequestId.length > 256) {
      throw new TypeError('A stable source request ID is required.');
    }
    const firestore = getFirestore();
    if (!firestore) throw new Error('Learning activity storage is unavailable.');

    const recordedAt = clock();
    const date = recordedAt.toISOString().slice(0, 10);
    const eventId = eventDocumentId({ userId: uid, source, type, sourceRequestId });
    const eventRef = firestore.collection('users').doc(uid)
      .collection('learning_activity_events').doc(eventId);
    const dailyRef = firestore.collection('users').doc(uid)
      .collection('learning_activity_daily').doc(date);
    const event = {
      schemaVersion: 1,
      eventId,
      userId: uid,
      source,
      type,
      occurredAt: recordedAt,
      expiresAt: new Date(recordedAt.getTime() + MAX_EVENT_AGE_DAYS * 24 * 60 * 60 * 1000),
      metadata: normalizeMetadata(metadata)
    };

    for (let attempt = 0; ; attempt += 1) {
      try {
        return await firestore.runTransaction(async transaction => {
          const existingEvent = await transaction.get(eventRef);
          if (existingEvent.exists) {
            return { created: false, duplicate: true, eventId };
          }
          const dailySnapshot = await transaction.get(dailyRef);
          const previous = dailySnapshot.exists ? dailySnapshot.data() : {};
          const byType = { ...(previous.byType || {}) };
          byType[type] = (Number(byType[type]) || 0) + 1;
          transaction.create(eventRef, event);
          transaction.set(dailyRef, {
            schemaVersion: 1,
            date,
            eventCount: (Number(previous.eventCount) || 0) + 1,
            byType,
            updatedAt: recordedAt
          });
          return { created: true, duplicate: false, eventId };
        });
      } catch (error) {
        if (!retryable(error) || attempt >= RETRY_DELAYS_MS.length) {
          logger.error('[Learning Activity] Event persistence failed.', {
            type,
            source,
            code: error?.code || 'unknown'
          });
          throw error;
        }
        await wait(RETRY_DELAYS_MS[attempt]);
      }
    }
  }

  return { record };
}

const learningActivityService = createLearningActivityService();

export function recordLearningActivity(event) {
  return learningActivityService.record(event);
}
