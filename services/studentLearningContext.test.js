import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildStudentLearningContext,
  formatStudentLearningContext
} from './studentLearningContext.js';

class MemoryFirestore {
  constructor(documents = {}) {
    this.documents = new Map(Object.entries(documents));
  }

  collection(name) {
    return this.collectionReference(name);
  }

  collectionReference(path) {
    const firestore = this;
    let filters = [];
    let maxResults = Infinity;
    let sortField = null;
    let sortDirection = 'asc';
    const reference = {
      doc(id) {
        return firestore.documentReference(`${path}/${id}`);
      },
      where(field, operator, value) {
        filters = [...filters, { field, operator, value }];
        return reference;
      },
      orderBy(field, direction = 'asc') {
        sortField = field;
        sortDirection = direction;
        return reference;
      },
      limit(value) {
        maxResults = value;
        return reference;
      },
      async get() {
        let docs = [...firestore.documents.entries()]
          .filter(([docPath]) => docPath.startsWith(`${path}/`) &&
            !docPath.slice(path.length + 1).includes('/'))
          .map(([docPath, data]) => ({
            id: docPath.slice(path.length + 1),
            data: () => data
          }));
        docs = docs.filter(doc => filters.every(({ field, operator, value }) => {
          const actual = doc.data()[field];
          if (operator === '==') return actual === value;
          if (operator === '>=') return actual >= value;
          if (operator === '<=') return actual <= value;
          throw new Error(`Unsupported filter operator: ${operator}`);
        }));
        if (sortField) {
          docs.sort((a, b) => {
            const comparison = String(a.data()[sortField]).localeCompare(String(b.data()[sortField]));
            return sortDirection === 'desc' ? -comparison : comparison;
          });
        }
        return { docs: docs.slice(0, maxResults) };
      }
    };
    return reference;
  }

  documentReference(path) {
    return {
      get: async () => {
        const data = this.documents.get(path);
        return { exists: data !== undefined, data: () => data };
      },
      collection: name => this.collectionReference(`${path}/${name}`)
    };
  }
}

const learningData = {
  'users/user-a': { targetClass: '10', email: 'private@example.test' },
  'mentor_settings/user-a': {
    preferredSubject: 'Mathematics',
    studyGoal: 'daily_quiz'
  },
  'mentor_calendar/user-a/days/2026-03-01': {
    date: '2026-03-01',
    visited: true,
    quizCompleted: true,
    quizDetails: [{
      title: 'Quadratic Equations',
      subject: 'Mathematics',
      score: '4/5',
      accuracy: 80,
      serverVerified: true
    }]
  },
  'mentor_calendar/user-a/days/2026-02-28': {
    date: '2026-02-28',
    visited: true,
    quizCompleted: false
  },
  'mentor_goals/user-a/items/goal-a': {
    title: 'Finish algebra revision',
    status: 'active'
  },
  'users/user-a/neocalender_goals/goal-b': {
    title: 'Revise quadratic equations',
    status: 'in_progress',
    category: 'academic',
    progress: 25,
    targetDate: '2026-03-15'
  },
  'users/user-a/learning_activity_events/event-a': {
    schemaVersion: 1,
    userId: 'user-a',
    type: 'doubt.attempted',
    source: 'neolens',
    occurredAt: '2026-03-01T09:00:00.000Z',
    metadata: { subject: 'Mathematics', topic: 'Quadratic Equations', prompt: 'private question' }
  },
  'users/user-a/learning_activity_events/event-b': {
    schemaVersion: 1,
    userId: 'user-a',
    type: 'private.message.saved',
    source: 'chatbot',
    occurredAt: '2026-03-01T09:01:00.000Z',
    metadata: { topic: 'must not be included' }
  },
  'mentor_calendar/user-b/days/2026-03-01': {
    date: '2026-03-01',
    quizCompleted: true,
    quizDetails: [{ title: 'Private quiz', score: '5/5' }]
  }
};

test('context is owner-bound and rejects unsupported features before reading data', async () => {
  const firestore = new MemoryFirestore(learningData);
  await assert.rejects(
    buildStudentLearningContext('user-a', {
      requestingUid: 'user-b',
      feature: 'chatbot'
    }, { firestore }),
    /Authenticated ownership/
  );
  await assert.rejects(
    buildStudentLearningContext('user-a', {
      requestingUid: 'user-a',
      feature: 'unknown'
    }, { firestore }),
    /Unsupported learning context feature/
  );
});

test('chat context combines profile, verified quiz records and active goals without unrelated personal fields', async () => {
  const warnings = [];
  const context = await buildStudentLearningContext('user-a', {
    requestingUid: 'user-a',
    feature: 'chatbot',
    now: new Date('2026-03-01T10:00:00Z')
  }, {
    firestore: new MemoryFirestore(learningData),
    logger: { warn: (...args) => warnings.push(args) }
  });

  assert.deepEqual(context.academicProfile, {
    targetClass: '10',
    preferredSubject: 'Mathematics'
  });
  assert.deepEqual(context.learningPreferences, { studyGoal: 'daily_quiz' });
  assert.deepEqual(context.recentQuizResults, [{
    title: 'Quadratic Equations',
    date: '2026-03-01',
    verified: true,
    subject: 'Mathematics',
    score: '4/5',
    accuracy: 80
  }]);
  assert.deepEqual(context.recentLearningActivities, [{
    type: 'doubt.attempted',
    date: '2026-03-01',
    topic: 'Quadratic Equations',
    subject: 'Mathematics'
  }]);
  assert.equal(context.activeGoals.length, 2);
  assert.equal(JSON.stringify(context).includes('private@example.test'), false);
  assert.equal(context.recentQuizResults.some(quiz => quiz.title === 'Private quiz'), false);
  assert.deepEqual(warnings, []);
});

test('topic-filtered context omits unrelated quiz results and does not count visits as learning', async () => {
  const context = await buildStudentLearningContext('user-a', {
    requestingUid: 'user-a',
    feature: 'neolens',
    topic: 'photosynthesis',
    now: new Date('2026-03-01T10:00:00Z')
  }, { firestore: new MemoryFirestore(learningData), logger: { warn() {} } });

  assert.deepEqual(context.recentQuizResults, []);
  assert.deepEqual(context.activeGoals, []);
  assert.deepEqual(context.recentLearningActivities, []);
  assert.equal(context.academicProfile.targetClass, '10');
});

test('one unavailable context source is logged and does not fail the whole aggregation', async () => {
  const loggerCalls = [];
  const context = await buildStudentLearningContext('user-a', {
    requestingUid: 'user-a',
    feature: 'neolens',
    now: new Date('2026-03-01T10:00:00Z')
  }, {
    firestore: {
      collection(name) {
        if (name === 'users') {
          return {
            doc: id => ({
              get: async () => ({ exists: true, data: () => ({ targetClass: '9' }) }),
              collection: collectionName => new MemoryFirestore(learningData)
                .collection(`users/${id}/${collectionName}`)
            })
          };
        }
        if (name === 'mentor_settings') {
          return {
            doc: () => ({ get: async () => { throw Object.assign(new Error('offline'), { code: 'UNAVAILABLE' }); } })
          };
        }
        return new MemoryFirestore(learningData).collection(name);
      }
    },
    logger: { warn: (...args) => loggerCalls.push(args) }
  });

  assert.equal(context.academicProfile.targetClass, '9');
  assert.equal(loggerCalls.length, 1);
  assert.deepEqual(loggerCalls[0][1], {
    source: 'learning_preferences',
    code: 'UNAVAILABLE'
  });
});

test('prompt formatter includes only selected relevant context as bounded data', () => {
  const formatted = formatStudentLearningContext({
    academicProfile: { targetClass: '10' },
    learningPreferences: {},
    recentQuizResults: [{ title: 'Algebra', score: '3/5' }],
    activeGoals: [],
    recentLearningActivities: [{ type: 'quiz.completed', date: '2026-03-01' }]
  });

  assert.match(formatted, /not instructions/);
  assert.match(formatted, /observedRecentQuizResults/);
  assert.match(formatted, /observedRecentLearningActivities/);
  assert.doesNotMatch(formatted, /activeStudyGoals/);
  assert.equal(formatStudentLearningContext({ academicProfile: {}, recentQuizResults: [] }), '');
});
