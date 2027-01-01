import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateMathExpression,
  parseResponseSegments,
  validateComponentSpec,
  buildTextFallback
} from './component-validator.js';

test('evaluateMathExpression evaluates parameterized expressions safely', () => {
  assert.equal(evaluateMathExpression('a*x^2 + b*x + c', 2, { a: 1, b: -4, c: 3 }), -1);
  assert.equal(evaluateMathExpression('a*x^2 + b*x + c', 3, { a: 1, b: -4, c: 3 }), 0);
  assert.ok(Math.abs(evaluateMathExpression('sin(pi/2)') - 1) < 1e-9);
  assert.throws(() => evaluateMathExpression('process.exit(1)', 0));
});

test('parseResponseSegments handles streaming and finalized interactive blocks', () => {
  const streamingText = 'Here is a quiz:\n```quiz\n{"title":"Check"';
  const streamingSegs = parseResponseSegments(streamingText, true);
  assert.equal(streamingSegs.length, 2);
  assert.equal(streamingSegs[0].type, 'markdown');
  assert.equal(streamingSegs[1].type, 'quiz');
  assert.equal(streamingSegs[1].complete, false);

  const fullText = [
    'Intro text.',
    '```steps',
    '{"title":"Solve","steps":[{"title":"Step 1","content":"A"},{"title":"Step 2","content":"B"}]}',
    '```',
    '```python',
    'print("hello")',
    '```'
  ].join('\n');
  const fullSegs = parseResponseSegments(fullText, false);
  assert.equal(fullSegs.length, 3);
  assert.equal(fullSegs[0].type, 'markdown');
  assert.equal(fullSegs[1].type, 'steps');
  assert.equal(fullSegs[1].complete, true);
  assert.equal(fullSegs[2].type, 'markdown');
});

test('validateComponentSpec validates all supported interactive types and rejects malformed data', () => {
  assert.equal(validateComponentSpec('quiz', JSON.stringify({
    title: 'Science Check',
    questions: [{ question: 'Unit of resistance?', options: ['Volt', 'Ohm', 'Ampere'], correctIndex: 1, explanation: 'Resistance is measured in Ohms.' }]
  })).valid, true);

  assert.equal(validateComponentSpec('quiz', JSON.stringify({
    title: 'Broken Quiz',
    questions: [{ question: 'No options?', options: ['Only one'], correctIndex: 5 }]
  })).valid, false);

  assert.equal(validateComponentSpec('flashcards', JSON.stringify({
    title: 'Bio',
    cards: [{ front: 'Mitochondria', back: 'Powerhouse of the cell' }]
  })).valid, true);

  assert.equal(validateComponentSpec('timeline', JSON.stringify({
    title: 'WWI',
    events: [
      { date: '1914', title: 'Outbreak', summary: 'War begins' },
      { date: '1918', title: 'Armistice', summary: 'War ends' }
    ]
  })).valid, true);

  assert.equal(validateComponentSpec('simulation', JSON.stringify({
    simType: 'ohms_law',
    title: "Ohm's Law",
    params: { voltage: 12, resistance: 4 }
  })).valid, true);

  assert.equal(validateComponentSpec('simulation', JSON.stringify({
    simType: 'unsupported_sim',
    title: 'Bad Sim'
  })).valid, false);

  assert.equal(validateComponentSpec('diagram', JSON.stringify({
    title: 'Plant Cell',
    diagramType: 'cell',
    parts: [{ label: 'Chloroplast', role: 'Photosynthesis', description: 'Captures light.' }]
  })).valid, true);

  assert.equal(validateComponentSpec('table', JSON.stringify({
    title: 'Metals vs Non-metals',
    columns: ['Property', 'Metals', 'Non-metals'],
    rows: [{ cells: ['Conductivity', 'High', 'Low'], detail: 'Due to free electrons' }]
  })).valid, true);

  assert.equal(validateComponentSpec('expandable', '{bad json').valid, false);
});

test('buildTextFallback produces readable markdown for invalid components', () => {
  const fallback = buildTextFallback('timeline', JSON.stringify({
    title: 'WWI Events',
    events: [{ date: '1914', title: 'Start', summary: 'Archduke assassinated' }]
  }));
  assert.ok(fallback.includes('**WWI Events**'));
  assert.ok(fallback.includes('1914'));
  assert.ok(fallback.includes('Archduke assassinated'));
});
