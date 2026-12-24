import assert from 'node:assert/strict';
import test from 'node:test';
import { createLearningRecommendationService } from './learningRecommendationService.js';

test('recommendations use verified attempts and require repeated evidence for a learning gap', async () => {
  const service = createLearningRecommendationService({
    clock: () => new Date('2026-03-01T10:00:00.000Z'),
    buildContext: async () => ({
      recentQuizResults: [
        { verified: true, subject: 'Mathematics', chapter: 'Algebra', accuracy: 40 },
        { verified: true, subject: 'Mathematics', chapter: 'Algebra', accuracy: 50 },
        { verified: true, subject: 'Mathematics', chapter: 'Algebra', accuracy: 60 },
        { verified: true, subject: 'Science', chapter: 'Light', accuracy: 40 }
      ],
      activeGoals: [
        { title: 'Finish revision', targetDate: '2026-03-05', progress: 10 }
      ]
    })
  });
  const result = await service.getRecommendations('user-a', { requestingUid: 'user-a' });
  assert.equal(result.observedQuizAttempts, 4);
  assert.deepEqual(result.recommendations[0], {
    kind: 'topic_revision',
    subject: 'Mathematics',
    topic: 'Algebra',
    evidence: 'server_verified_quiz_results',
    attempts: 3,
    averageAccuracyPercent: 50,
    action: 'Revise this topic, then complete another practice quiz.'
  });
  assert.equal(result.recommendations.some(item => item.topic === 'Light' && item.kind === 'topic_revision'), false);
  assert.equal(result.recommendations.find(item => item.topic === 'Light').kind, 'more_practice');
  assert.equal(result.scheduleSuggestions[0].requiresUserConfirmation, true);
});

test('recommendation service rejects caller-supplied cross-user identity', async () => {
  const service = createLearningRecommendationService({ buildContext: async () => ({}) });
  await assert.rejects(
    service.getRecommendations('user-a', { requestingUid: 'user-b' }),
    /Authenticated ownership/
  );
});
