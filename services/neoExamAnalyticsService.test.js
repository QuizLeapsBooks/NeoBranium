import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  createNeoExamAnalyticsService,
  classifyNeoExamMistake
} from './neoExamAnalyticsService.js';

function mockSnapshot(records) {
  return {
    forEach(callback) {
      for (const record of records) callback({ id: record.id, data: () => record.data });
    }
  };
}

function createMockFirestore() {
  const documents = new Map();

  function collection(name) {
    return {
      where(field, operator, value) {
        if (operator !== '==') throw new Error('Mock supports equality only');
        return {
          limit() {
            return {
              async get() {
                const records = [...documents.entries()]
                  .filter(([key]) => key.startsWith(`${name}/`))
                  .map(([key, data]) => ({ id: key.slice(name.length + 1), data }))
                  .filter(record => record.data[field] === value);
                return mockSnapshot(records);
              }
            };
          }
        };
      },
      doc(id) {
        return {
          collection(subName) {
            return {
              doc(subId) {
                return {
                  async set(data, options) {
                    documents.set(`${name}/${id}/${subName}/${subId}`, data);
                  }
                };
              },
              limit() {
                return {
                  async get() {
                    const prefix = `${name}/${id}/${subName}/`;
                    const records = [...documents.entries()]
                      .filter(([key]) => key.startsWith(prefix))
                      .map(([key, data]) => ({ id: key.slice(prefix.length), data }));
                    return mockSnapshot(records);
                  }
                };
              }
            };
          },
          async get() {
            return {
              exists: documents.has(`${name}/${id}`),
              data: () => documents.get(`${name}/${id}`) || {}
            };
          },
          async set(data) {
            documents.set(`${name}/${id}`, data);
          }
        };
      }
    };
  }

  return {
    documents,
    collection
  };
}

test('NeoExam analytics joins papers, evaluations and model answers by paper ID', async () => {
  const firestore = createMockFirestore();
  firestore.documents.set('exam_papers/paper-1', {
    ownerUid: 'alice',
    title: 'Mathematics Examination',
    metadata: { subject: 'Mathematics', chapter: 'Quadratic Equations', classVal: '10' },
    totalMarks: 5,
    questions: [{ id: 'q1', number: 1, text: 'Solve the quadratic equation.', maxMarks: 5 }],
    savedAt: '2026-12-20T10:00:00.000Z'
  });
  firestore.documents.set('paper_evaluations/paper-1', {
    ownerUid: 'alice',
    totalAwarded: 3,
    totalMaxMarks: 5,
    percentage: 60,
    evaluatedAt: '2026-12-21T10:00:00.000Z',
    evaluations: [{
      questionId: 'q1',
      questionNumber: 1,
      status: 'partially_correct',
      maxMarks: 5,
      awardedMarks: 3,
      detectedAnswer: 'Incomplete calculation',
      whatWasCorrect: 'Correct factorization',
      whatWasMissing: 'Missing final units',
      rationale: 'The calculation was correct but the final units were missing.'
    }]
  });
  firestore.documents.set('paper_model_answers/paper-1', {
    ownerUid: 'alice',
    modelAnswers: [{
      questionId: 'q1',
      correctAnswer: 'x = 2',
      explanation: 'Final unit and substitution.'
    }]
  });

  const service = createNeoExamAnalyticsService({ firestore, cacheTtlMs: 0 });
  const overview = await service.getOverview('alice');
  assert.equal(overview.overview.evaluatedPapers, 1);
  assert.equal(overview.overview.averagePercentage, 60);
  assert.equal(overview.overview.identifiedMistakes, 1);

  const mistakes = await service.getMistakes('alice', { subject: 'Mathematics', page: 1, limit: 20 });
  assert.equal(mistakes.mistakes.length, 1);
  assert.equal(mistakes.mistakes[0].modelAnswer, 'x = 2');
  assert.equal(mistakes.mistakes[0].question, 'Solve the quadratic equation.');
});

test('NeoExam classification preserves unknown and review-required states', () => {
  assert.equal(classifyNeoExamMistake({
    status: 'review_required',
    reviewRequired: true
  }).category, 'Needs manual review');
  assert.equal(classifyNeoExamMistake({
    status: 'unanswered'
  }).category, 'Unanswered');
  assert.equal(classifyNeoExamMistake({
    status: 'fully_correct'
  }), null);
  assert.equal(classifyNeoExamMistake({
    status: 'partially_correct'
  }), null);
});

test('NeoExam repeated mistakes require two distinct papers', async () => {
  const firestore = createMockFirestore();
  const paper1 = 'nb_p_111111111111111111111111';
  const paper2 = 'nb_p_222222222222222222222222';
  for (const paperId of [paper1, paper2]) {
    firestore.documents.set(`exam_papers/${paperId}`, {
      ownerUid: 'alice',
      title: 'Mathematics Examination',
      metadata: { subject: 'Mathematics', chapter: 'Quadratic Equations' },
      totalMarks: 5,
      questions: [{ id: 'q1', number: 1, text: 'Solve the equation.', maxMarks: 5 }],
      savedAt: '2026-12-20T10:00:00.000Z'
    });
    firestore.documents.set(`paper_evaluations/${paperId}`, {
      ownerUid: 'alice',
      totalAwarded: 2,
      totalMaxMarks: 5,
      percentage: 40,
      evaluatedAt: '2026-12-21T10:00:00.000Z',
      evaluations: [{
        questionId: 'q1',
        questionNumber: 1,
        status: 'incorrect',
        maxMarks: 5,
        awardedMarks: 0,
        detectedAnswer: 'Wrong formula',
        whatWasMissing: 'Missing final substitution',
        rationale: 'Formula substitution was missing.'
      }]
    });
  }

  const service = createNeoExamAnalyticsService({ firestore, cacheTtlMs: 0 });
  const repeated = await service.getRepeatedMistakes('alice');
  assert.equal(repeated.groups.length, 1);
  assert.equal(repeated.groups[0].distinctPapers, 2);
});

test('NeoExam mistake review status is owner-scoped and cannot mark unknown mistakes', async () => {
  const firestore = createMockFirestore();
  firestore.documents.set('exam_papers/paper-1', {
    ownerUid: 'alice',
    metadata: { subject: 'Science', chapter: 'Light' },
    title: 'Science',
    questions: [{ id: 'q1', number: 1, text: 'Explain refraction.', maxMarks: 2 }],
    savedAt: '2026-12-20T10:00:00.000Z'
  });
  firestore.documents.set('paper_evaluations/paper-1', {
    ownerUid: 'alice',
    totalAwarded: 1,
    totalMaxMarks: 2,
    percentage: 50,
    evaluatedAt: '2026-12-21T10:00:00.000Z',
    evaluations: [{
      questionId: 'q1',
      status: 'incorrect',
      questionNumber: 1,
      maxMarks: 2,
      awardedMarks: 0,
      whatWasMissing: 'Missing angle of refraction',
      rationale: 'The angle was missing.'
    }]
  });

  const service = createNeoExamAnalyticsService({ firestore, cacheTtlMs: 0 });
  const mistakes = await service.getMistakes('alice');
  const mistakeId = mistakes.mistakes[0].mistakeId;
  await service.setMistakeReview('alice', mistakeId, true);
  assert.equal(firestore.documents.has(`users/alice/neoexam_mistake_reviews/${mistakeId}`), true);
  await assert.rejects(
    () => service.setMistakeReview('alice', '0'.repeat(32), true),
    /Mistake record not found/
  );
});

test('NeoExam supplementary review records are server-write-only in Firestore rules', () => {
  const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf-8');
  assert.match(rules, /match \/neoexam_mistake_reviews\/\{mistakeId\}/);
  assert.match(rules, /allow read: if isOwner\(userId\)/);
  assert.match(rules, /allow write: if false/);
});
