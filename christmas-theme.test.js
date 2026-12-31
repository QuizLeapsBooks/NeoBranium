import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const page = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Christmas decorations are not loaded by app pages', () => {
  for (const route of [
    'index.html',
    'htmls/dashboard.html',
    'htmls/neolearn/index.html',
    'NeoBot/index.html',
    'NeoBook/index.html'
  ]) {
    const html = page(route);
    assert.doesNotMatch(html, /christmas-theme|data-christmas-/);
  }

  const board = page('NeoBoard/board.html');
  assert.doesNotMatch(board, /christmas-theme|data-christmas-/);

  for (const route of ['NeoCalender/index.html', 'NeoBoard/board.html']) {
    assert.doesNotMatch(page(route), /christmas-theme|data-christmas-/);
  }
});

test('study, quiz and question-solving pages do not load Christmas decorations', () => {
  for (const route of [
    'Notes/9-MATH-CH1.html',
    'htmls/quiz_htmls/class9-10maths.html',
    'IQ/class9-maths/chapter-1-number-systems.html',
    'htmls/question-paper_generator-ai/ai-generate.html',
    'htmls/doubt/index.html'
  ]) {
    assert.doesNotMatch(page(route), /christmas-theme/);
  }
});

