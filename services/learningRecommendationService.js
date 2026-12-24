import { buildStudentLearningContext } from './studentLearningContext.js';

const MIN_ATTEMPTS_FOR_TOPIC_GAP = 3;
const MAX_RECOMMENDATIONS = 8;

function accuracyFor(quiz) {
  if (typeof quiz.accuracy === 'number' && quiz.accuracy >= 0 && quiz.accuracy <= 100) {
    return quiz.accuracy;
  }
  const score = typeof quiz.score === 'string' ? quiz.score.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/) : null;
  if (!score || Number(score[2]) <= 0) return null;
  return Math.round((Number(score[1]) / Number(score[2])) * 100);
}

function topicKey(quiz) {
  return `${quiz.subject || 'General'}\n${quiz.chapter || quiz.title}`;
}

function daysUntil(date, now) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const target = Date.parse(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(target)) return null;
  return Math.ceil((target - Date.parse(now.toISOString().slice(0, 10) + 'T00:00:00.000Z')) / 86_400_000);
}

export function createLearningRecommendationService({
  buildContext = buildStudentLearningContext,
  clock = () => new Date()
} = {}) {
  async function getRecommendations(uid, { requestingUid } = {}) {
    if (typeof uid !== 'string' || !uid || requestingUid !== uid) {
      throw new Error('Authenticated ownership is required to build study recommendations.');
    }

    const now = clock();
    const context = await buildContext(uid, {
      requestingUid,
      feature: 'study_tracking',
      quizLimit: 30,
      goalLimit: 8,
      now
    });
    const topics = new Map();
    for (const quiz of context.recentQuizResults || []) {
      if (quiz.verified !== true) continue;
      const accuracy = accuracyFor(quiz);
      if (accuracy === null) continue;
      const key = topicKey(quiz);
      const topic = topics.get(key) || {
        subject: quiz.subject || 'General',
        topic: quiz.chapter || quiz.title,
        accuracies: []
      };
      topic.accuracies.push(accuracy);
      topics.set(key, topic);
    }

    const recommendations = [];
    for (const topic of topics.values()) {
      const average = Math.round(topic.accuracies.reduce((sum, score) => sum + score, 0) / topic.accuracies.length);
      if (topic.accuracies.length >= MIN_ATTEMPTS_FOR_TOPIC_GAP && average < 70) {
        recommendations.push({
          kind: 'topic_revision',
          subject: topic.subject,
          topic: topic.topic,
          evidence: 'server_verified_quiz_results',
          attempts: topic.accuracies.length,
          averageAccuracyPercent: average,
          action: 'Revise this topic, then complete another practice quiz.'
        });
      } else if (topic.accuracies.length < MIN_ATTEMPTS_FOR_TOPIC_GAP && average < 60) {
        recommendations.push({
          kind: 'more_practice',
          subject: topic.subject,
          topic: topic.topic,
          evidence: 'limited_server_verified_quiz_results',
          attempts: topic.accuracies.length,
          averageAccuracyPercent: average,
          action: 'Complete more practice before treating this as a consistent learning gap.'
        });
      }
    }

    for (const goal of context.activeGoals || []) {
      const untilTarget = daysUntil(goal.targetDate, now);
      const progress = typeof goal.progress === 'number' ? goal.progress : null;
      if ((untilTarget !== null && untilTarget >= 0 && untilTarget <= 7) ||
          (progress !== null && progress < 50)) {
        recommendations.push({
          kind: 'goal_attention',
          topic: goal.title,
          dueInDays: untilTarget,
          userReportedProgress: progress,
          evidence: 'active_calendar_goal',
          action: 'Review this goal and choose the next study task.'
        });
      }
    }

    const ordered = recommendations
      .sort((a, b) => {
        if (a.kind === 'topic_revision' && b.kind !== 'topic_revision') return -1;
        if (b.kind === 'topic_revision' && a.kind !== 'topic_revision') return 1;
        return (a.averageAccuracyPercent ?? 101) - (b.averageAccuracyPercent ?? 101);
      })
      .slice(0, MAX_RECOMMENDATIONS);

    return {
      schemaVersion: 1,
      generatedAt: now.toISOString(),
      observedQuizAttempts: [...topics.values()].reduce((sum, topic) => sum + topic.accuracies.length, 0),
      recommendations: ordered,
      scheduleSuggestions: ordered.map(recommendation => ({
        title: recommendation.kind === 'goal_attention'
          ? `Work on goal: ${recommendation.topic}`
          : `Study ${recommendation.topic}`,
        subject: recommendation.subject || null,
        topic: recommendation.topic,
        reason: recommendation.action,
        requiresUserConfirmation: true
      }))
    };
  }

  return { getRecommendations };
}

const learningRecommendationService = createLearningRecommendationService();

export function getLearningRecommendations(uid, options) {
  return learningRecommendationService.getRecommendations(uid, options);
}
