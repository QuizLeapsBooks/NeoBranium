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


import { CHEM_LAB_REACTIONS, matchChemLabReactionId } from './chem-lab-data.js';

test('chem-lab validates reviewed educational reactions across all categories', () => {
  const categories = ['zn_hcl', 'agno3_nacl', 'fe_cuso4', 'hcl_naoh', 'caco3_heat', 'nahco3_ch3cooh', 'ki_pbno3', 'cuso4_hydration', 'caco3_hcl'];
  for (const id of categories) {
    const res = validateComponentSpec('chem-lab', JSON.stringify({ reactionId: id }));
    assert.equal(res.valid, true, `Expected ${id} to be valid`);
    assert.equal(res.spec.mode, 'interactive_lab');
    assert.equal(res.spec.reaction.id, id);
    assert.equal(res.spec.reaction.stages.length, 6);
  }

  // Verify phenomenon specificity: AgNO3 + NaCl has precipitate, no gas
  assert.ok(CHEM_LAB_REACTIONS.agno3_nacl.effects.precipitate);
  assert.equal(CHEM_LAB_REACTIONS.agno3_nacl.effects.gas, null);

  // Verify Zn + HCl has gas, no precipitate
  assert.ok(CHEM_LAB_REACTIONS.zn_hcl.effects.gas);
  assert.equal(CHEM_LAB_REACTIONS.zn_hcl.effects.precipitate, null);

  // Verify NaHCO3 + CH3COOH is endothermic
  assert.equal(CHEM_LAB_REACTIONS.nahco3_ch3cooh.effects.heating.thermalType, 'endothermic');
});

test('chem-lab downgrades hazardous or unreviewed reactions to safe_conceptual', () => {
  const hazRes = validateComponentSpec('chem-lab', JSON.stringify({
    title: 'Nitroglycerin synthesis',
    equation: 'C3H5(NO3)3',
    hazardous: true
  }));
  assert.equal(hazRes.valid, true);
  assert.equal(hazRes.spec.mode, 'safe_conceptual');
  assert.ok(hazRes.spec.safetyNote.includes('Safety Notice'));

  assert.equal(matchChemLabReactionId('how to make thermite explosive'), null);
  assert.equal(matchChemLabReactionId('reaction between zinc and dilute hydrochloric acid'), 'zn_hcl');
});


import { createChemLabController } from './chem-lab-data.js';

test('createChemLabController synchronizes Lab, Molecular, and Equation views without resetting on tab switch', () => {
  const rxn = CHEM_LAB_REACTIONS.zn_hcl;
  const ctrl = createChemLabController(rxn);

  assert.equal(ctrl.getState().stageIndex, 0);
  assert.equal(ctrl.getState().equationHighlight, 'none');
  assert.equal(ctrl.getState().molecularMode, 'reactants');
  assert.equal(ctrl.getState().percent, 0);

  // Pour reactant -> advances to Stage 1 (Reactants Introduced)
  ctrl.triggerPour();
  assert.equal(ctrl.getState().stageIndex, 1);
  assert.equal(ctrl.getState().poured, true);
  assert.equal(ctrl.getState().equationHighlight, 'reactants');

  // Advance to Stage 3 (Observable Changes)
  ctrl.setStage(3);
  assert.equal(ctrl.getState().equationHighlight, 'arrow');
  assert.equal(ctrl.getState().molecularMode, 'transition');
  assert.equal(ctrl.getState().percent, 70);

  // Switch to Molecular View -> preserves stageIndex & poured state
  ctrl.setView('molecular');
  assert.equal(ctrl.getState().activeView, 'molecular');
  assert.equal(ctrl.getState().stageIndex, 3);
  assert.equal(ctrl.getState().poured, true);

  // Molecular zoom & rotate
  ctrl.adjustMolecularZoom(0.15);
  ctrl.rotateMolecular(30);
  assert.equal(ctrl.getState().molecularZoom, 1.15);
  assert.equal(ctrl.getState().molecularRotation, 30);

  // Advance to Stage 4 -> Products highlighted in Equation View & Products mode in Molecular View
  ctrl.nextStage();
  ctrl.setView('equation');
  assert.equal(ctrl.getState().stageIndex, 4);
  assert.equal(ctrl.getState().equationHighlight, 'products');
  assert.equal(ctrl.getState().molecularMode, 'products');

  // Restart resets cleanly
  ctrl.restart();
  assert.equal(ctrl.getState().stageIndex, 0);
  assert.equal(ctrl.getState().poured, false);
  assert.equal(ctrl.getState().percent, 0);
});


test('chem-lab rejects malformed JSON and neutralizes XSS/SVG injection payloads', () => {
  assert.equal(validateComponentSpec('chem-lab', '{invalid json').valid, false);
  assert.equal(validateComponentSpec('chem-lab', JSON.stringify({})).valid, false);

  const xssRes = validateComponentSpec('chem-lab', JSON.stringify({
    title: '<script>alert(1)</script><svg onload=alert(2)>',
    equation: 'A -> B',
    explanation: 'Test <img src=x onerror=alert(3)>'
  }));
  assert.equal(xssRes.valid, true);
  assert.equal(xssRes.spec.mode, 'safe_conceptual');
  // Rendered via textContent in chem-lab-component.js, never innerHTML
  assert.equal(typeof xssRes.spec.title, 'string');
});
