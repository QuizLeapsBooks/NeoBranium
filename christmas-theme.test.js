import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const page = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Christmas effects are explicitly opted into selected pages', () => {
  for (const route of [
    'index.html',
    'htmls/dashboard.html',
    'htmls/neolearn/index.html',
    'NeoBot/index.html',
    'NeoBook/index.html'
  ]) {
    const html = page(route);
    assert.match(html, /\/CSS\/christmas-theme\.css/);
    assert.match(html, /\/js\/christmas-theme\.js/);
    assert.match(html, /data-christmas-page=/);
  }

  const board = page('NeoBoard/board.html');
  assert.match(board, /\/CSS\/christmas-theme\.css/);
  assert.doesNotMatch(board, /\/js\/christmas-theme\.js/);

  for (const route of ['NeoCalender/index.html', 'NeoBoard/board.html']) {
    assert.match(page(route), /data-christmas-page=/);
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

test('Christmas decoration is click-through and respects reduced motion', () => {
  const css = page('CSS/christmas-theme.css');
  assert.match(css, /pointer-events:\s*none/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});
