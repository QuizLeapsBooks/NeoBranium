/**
 * NeoMind Interactive Component Validator & Quality Control
 * Pure, dependency-free module shared between browser rendering and Node tests.
 */

import { resolveChemLabSpec } from './chem-lab-data.js';

export const SUPPORTED_INTERACTIVE_TYPES = new Set([
  'chart',
  'mindmap',
  'mermaid',
  'expandable',
  'steps',
  'flashcards',
  'quiz',
  'timeline',
  'table',
  'simulation',
  'diagram',
  'compare',
  'checklist',
  'cards',
  'code-compare',
  'chem-lab'
]);

export const SUPPORTED_SIMULATION_TYPES = new Set([
  'kinematics',
  'ohms_law',
  'optics',
  'projectile',
  'wave',
  'atom',
  'chemical_equation',
  'periodic_table',
  'trigonometry',
  'geometry'
]);

/* ── Safe Math Expression Evaluator (No eval / Function) ────────────────── */

export function evaluateMathExpression(expr, xValue = 0, vars = {}) {
  const tokens = tokenizeMath(String(expr || ''));
  let pos = 0;

  function peek() { return tokens[pos]; }
  function consume() { return tokens[pos++]; }

  function parseExpression() {
    let left = parseTerm();
    while (peek() && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    while (peek() && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parsePower();
      left = op === '*' ? left * right : (right === 0 ? NaN : left / right);
    }
    return left;
  }

  function parsePower() {
    const base = parseUnary();
    if (peek() && peek().value === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary() {
    if (peek() && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const val = parseUnary();
      return op === '-' ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.type === 'number') {
      consume();
      return tok.value;
    }

    if (tok.type === 'ident') {
      consume();
      const rawName = tok.value;
      const name = rawName.toLowerCase();

      if (peek() && peek().value === '(') {
        consume();
        const arg = parseExpression();
        if (!peek() || peek().value !== ')') throw new Error('Missing )');
        consume();
        switch (name) {
          case 'sin': return Math.sin(arg);
          case 'cos': return Math.cos(arg);
          case 'tan': return Math.tan(arg);
          case 'sqrt': return arg < 0 ? NaN : Math.sqrt(arg);
          case 'abs': return Math.abs(arg);
          case 'log': return arg <= 0 ? NaN : Math.log10(arg);
          case 'ln': return arg <= 0 ? NaN : Math.log(arg);
          case 'exp': return Math.exp(arg);
          default: throw new Error(`Unsupported function: ${name}`);
        }
      }

      if (name === 'x') return xValue;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      if (vars && Object.prototype.hasOwnProperty.call(vars, rawName)) {
        const v = Number(vars[rawName]);
        if (Number.isFinite(v)) return v;
      }
      if (vars && Object.prototype.hasOwnProperty.call(vars, name)) {
        const v = Number(vars[name]);
        if (Number.isFinite(v)) return v;
      }
      throw new Error(`Unknown identifier: ${rawName}`);
    }

    if (tok.value === '(') {
      consume();
      const val = parseExpression();
      if (!peek() || peek().value !== ')') throw new Error('Missing )');
      consume();
      return val;
    }

    throw new Error(`Unexpected token: ${tok.value}`);
  }

  const result = parseExpression();
  if (pos < tokens.length) throw new Error('Unexpected trailing tokens');
  return Number.isFinite(result) ? result : null;
}

function tokenizeMath(input) {
  const tokens = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < input.length && /[0-9.]/.test(input[i])) numStr += input[i++];
      const num = Number.parseFloat(numStr);
      if (Number.isNaN(num)) throw new Error(`Invalid number: ${numStr}`);
      tokens.push({ type: 'number', value: num });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let ident = '';
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) ident += input[i++];
      tokens.push({ type: 'ident', value: ident });
      continue;
    }
    if ('+-*/^()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    throw new Error(`Invalid character in math expression: ${ch}`);
  }
  return tokens;
}

/* ── Response Segment Parser ────────────────────────────────────────────── */

export function parseResponseSegments(text, isStreaming = false) {
  const source = String(text || '');
  const lines = source.split('\n');
  const segments = [];
  let mdBuffer = [];
  let activeVisual = null;

  const flushMd = () => {
    const joined = mdBuffer.join('\n');
    if (joined.trim()) {
      segments.push({ type: 'markdown', content: joined });
    }
    mdBuffer = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!activeVisual) {
      const openMatch = trimmed.match(/^```([a-zA-Z0-9_-]+)\s*$/);
      if (openMatch) {
        const blockType = openMatch[1].toLowerCase();
        if (SUPPORTED_INTERACTIVE_TYPES.has(blockType)) {
          flushMd();
          activeVisual = {
            type: blockType,
            lines: []
          };
          continue;
        }
      }
      mdBuffer.push(line);
    } else {
      if (trimmed === '```') {
        segments.push({
          type: activeVisual.type,
          raw: activeVisual.lines.join('\n'),
          complete: true
        });
        activeVisual = null;
      } else {
        activeVisual.lines.push(line);
      }
    }
  }

  if (activeVisual) {
    segments.push({
      type: activeVisual.type,
      raw: activeVisual.lines.join('\n'),
      complete: !isStreaming
    });
  }

  flushMd();
  return segments;
}

/* ── Quality Control & Schema Validation ────────────────────────────────── */

function safeStr(val, fallback = '', maxLen = 1200) {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

function safeNum(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function tryParseJson(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

export function validateComponentSpec(type, rawText) {
  const normType = String(type || '').toLowerCase();
  if (!SUPPORTED_INTERACTIVE_TYPES.has(normType)) {
    return { valid: false, reason: `Unsupported component type: ${normType}` };
  }

  if (normType === 'mermaid') {
    const code = String(rawText || '').trim();
    if (!code || code.length < 5) {
      return { valid: false, reason: 'Empty diagram source' };
    }
    return { valid: true, spec: { code } };
  }

  const parsed = tryParseJson(rawText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, reason: 'Malformed JSON specification' };
  }

  switch (normType) {
    case 'chart': {
      const chartType = safeStr(parsed.type, 'bar', 32).toLowerCase();
      if (chartType === 'function') {
        const functions = Array.isArray(parsed.functions)
          ? parsed.functions.filter(f => f && safeStr(f.expr, '', 200))
          : [];
        if (!functions.length) return { valid: false, reason: 'Function plot has no functions' };
        return { valid: true, spec: parsed };
      }
      const datasets = Array.isArray(parsed.datasets)
        ? parsed.datasets.filter(d => d && Array.isArray(d.data) && d.data.length > 0)
        : [];
      if (!datasets.length) return { valid: false, reason: 'Chart has no valid datasets' };
      return { valid: true, spec: parsed };
    }

    case 'mindmap': {
      const title = safeStr(parsed.title, 'Mind Map', 120);
      const branches = Array.isArray(parsed.branches)
        ? parsed.branches.filter(b => b && safeStr(b.title, '', 120))
        : [];
      if (!branches.length) return { valid: false, reason: 'Mind map has no branches' };
      return { valid: true, spec: { title, branches } };
    }

    case 'expandable': {
      const title = safeStr(parsed.title, 'Deep Dive', 160);
      const summary = safeStr(parsed.summary, '', 2000);
      const sections = Array.isArray(parsed.sections)
        ? parsed.sections
          .filter(s => s && safeStr(s.title, '', 160) && safeStr(s.content, '', 4000))
          .map(s => ({
            title: safeStr(s.title, '', 160),
            level: safeStr(s.level, '', 40),
            content: safeStr(s.content, '', 4000)
          }))
        : [];
      if (!sections.length) return { valid: false, reason: 'Expandable block has no sections' };
      return { valid: true, spec: { title, summary, sections } };
    }

    case 'steps': {
      const title = safeStr(parsed.title, 'Step-by-Step Guide', 160);
      const rawSteps = Array.isArray(parsed.steps) ? parsed.steps : [];
      const steps = rawSteps
        .filter(s => s && (safeStr(s.content, '', 3000) || safeStr(s.explanation, '', 3000) || safeStr(s.title, '', 160)))
        .map((s, idx) => ({
          title: safeStr(s.title, `Step ${idx + 1}`, 160),
          content: safeStr(s.content || s.explanation, '', 3000),
          formula: safeStr(s.formula, '', 400),
          note: safeStr(s.note, '', 600)
        }));
      if (steps.length < 2) return { valid: false, reason: 'Step-by-step requires at least 2 steps' };
      return { valid: true, spec: { title, steps } };
    }

    case 'flashcards': {
      const title = safeStr(parsed.title, 'Flashcards', 160);
      const rawCards = Array.isArray(parsed.cards) ? parsed.cards : [];
      const cards = rawCards
        .filter(c => c && safeStr(c.front, '', 800) && safeStr(c.back, '', 1500))
        .map(c => ({
          front: safeStr(c.front, '', 800),
          back: safeStr(c.back, '', 1500),
          hint: safeStr(c.hint, '', 300)
        }));
      if (!cards.length) return { valid: false, reason: 'Flashcards deck is empty' };
      return { valid: true, spec: { title, cards } };
    }

    case 'quiz': {
      const title = safeStr(parsed.title, 'Knowledge Check', 160);
      const rawQuestions = Array.isArray(parsed.questions)
        ? parsed.questions
        : (parsed.question ? [parsed] : []);
      const questions = rawQuestions
        .filter(q => {
          if (!q || !safeStr(q.question, '', 1000)) return false;
          if (!Array.isArray(q.options) || q.options.length < 2) return false;
          const idx = Number(q.correctIndex);
          return Number.isInteger(idx) && idx >= 0 && idx < q.options.length;
        })
        .map(q => ({
          question: safeStr(q.question, '', 1000),
          options: q.options.slice(0, 6).map(o => safeStr(String(o), '', 400)),
          correctIndex: Number(q.correctIndex),
          explanation: safeStr(q.explanation, 'Review the concept above for details.', 1200)
        }));
      if (!questions.length) return { valid: false, reason: 'Quiz has no valid questions' };
      return { valid: true, spec: { title, questions } };
    }

    case 'timeline': {
      const title = safeStr(parsed.title, 'Interactive Timeline', 160);
      const rawEvents = Array.isArray(parsed.events) ? parsed.events : [];
      const events = rawEvents
        .filter(ev => ev && safeStr(ev.title, '', 200) && (safeStr(ev.date || ev.year || ev.label, '', 80)))
        .map(ev => ({
          date: safeStr(ev.date || ev.year || ev.label, '', 80),
          title: safeStr(ev.title, '', 200),
          summary: safeStr(ev.summary || ev.description, '', 1500),
          impact: safeStr(ev.impact || ev.significance, '', 600)
        }));
      if (events.length < 2) return { valid: false, reason: 'Timeline requires at least 2 events' };
      return { valid: true, spec: { title, events } };
    }

    case 'table': {
      const title = safeStr(parsed.title, 'Data Table', 160);
      const columns = Array.isArray(parsed.columns)
        ? parsed.columns.map(c => safeStr(String(c), '', 120)).filter(Boolean)
        : [];
      const rows = Array.isArray(parsed.rows)
        ? parsed.rows.filter(r => Array.isArray(r) || (r && typeof r === 'object'))
        : [];
      if (!columns.length || !rows.length) return { valid: false, reason: 'Table missing columns or rows' };
      const normalizedRows = rows.map(r => {
        if (Array.isArray(r)) {
          return {
            cells: columns.map((_, i) => safeStr(String(r[i] ?? ''), '', 500)),
            detail: ''
          };
        }
        const cells = Array.isArray(r.cells)
          ? columns.map((_, i) => safeStr(String(r.cells[i] ?? ''), '', 500))
          : columns.map(col => safeStr(String(r[col] ?? ''), '', 500));
        return {
          cells,
          detail: safeStr(r.detail || r.note || '', '', 1000)
        };
      });
      return {
        valid: true,
        spec: {
          title,
          columns,
          rows: normalizedRows,
          searchable: parsed.searchable !== false,
          sortable: parsed.sortable !== false
        }
      };
    }

    case 'simulation': {
      const simType = safeStr(parsed.simType || parsed.type, '', 64).toLowerCase();
      if (!SUPPORTED_SIMULATION_TYPES.has(simType)) {
        return { valid: false, reason: `Unsupported simulation type: ${simType}` };
      }
      const title = safeStr(parsed.title, 'Interactive Simulation', 160);
      const disclaimer = safeStr(
        parsed.disclaimer,
        'Educational model: idealized conditions apply (e.g., no air resistance or internal resistance unless noted).',
        300
      );
      return {
        valid: true,
        spec: {
          ...parsed,
          simType,
          title,
          disclaimer,
          params: (parsed.params && typeof parsed.params === 'object') ? parsed.params : {}
        }
      };
    }

    case 'chem-lab': {
      return resolveChemLabSpec(parsed);
    }

    case 'diagram': {
      const title = safeStr(parsed.title, 'Interactive Diagram', 160);
      const diagramType = safeStr(parsed.diagramType || parsed.template, 'parts', 64).toLowerCase();
      const parts = Array.isArray(parsed.parts)
        ? parsed.parts
          .filter(p => p && safeStr(p.label || p.name, '', 120) && safeStr(p.description || p.role, '', 1000))
          .map((p, idx) => ({
            id: safeStr(p.id, `part-${idx + 1}`, 40),
            label: safeStr(p.label || p.name, '', 120),
            role: safeStr(p.role || '', '', 160),
            description: safeStr(p.description || p.role, '', 1000),
            x: Number.isFinite(Number(p.x)) ? Math.max(8, Math.min(92, Number(p.x))) : null,
            y: Number.isFinite(Number(p.y)) ? Math.max(10, Math.min(90, Number(p.y))) : null,
            stage: safeNum(p.stage, idx + 1)
          }))
        : [];
      if (!parts.length) return { valid: false, reason: 'Diagram has no interactive parts' };
      return {
        valid: true,
        spec: {
          title,
          diagramType,
          subtitle: safeStr(parsed.subtitle, '', 240),
          parts
        }
      };
    }

    case 'compare': {
      const title = safeStr(parsed.title, 'Comparison', 160);
      const items = Array.isArray(parsed.items)
        ? parsed.items.filter(it => it && safeStr(it.name || it.title, '', 120))
        : [];
      if (items.length < 2) return { valid: false, reason: 'Comparison needs at least 2 items' };
      return {
        valid: true,
        spec: {
          title,
          mode: safeStr(parsed.mode, 'side-by-side', 40),
          items: items.slice(0, 4).map(it => ({
            name: safeStr(it.name || it.title, '', 120),
            badge: safeStr(it.badge, '', 60),
            summary: safeStr(it.summary, '', 400),
            points: Array.isArray(it.points) ? it.points.map(p => safeStr(String(p), '', 300)).filter(Boolean) : [],
            pros: Array.isArray(it.pros) ? it.pros.map(p => safeStr(String(p), '', 250)).filter(Boolean) : [],
            cons: Array.isArray(it.cons) ? it.cons.map(p => safeStr(String(p), '', 250)).filter(Boolean) : []
          }))
        }
      };
    }

    case 'checklist': {
      const title = safeStr(parsed.title, 'Checklist', 160);
      const items = Array.isArray(parsed.items)
        ? parsed.items
          .map(it => typeof it === 'string'
            ? { label: safeStr(it, '', 300), detail: '', checked: false }
            : { label: safeStr(it?.label || it?.text, '', 300), detail: safeStr(it?.detail, '', 500), checked: Boolean(it?.checked) })
          .filter(it => it.label)
        : [];
      if (!items.length) return { valid: false, reason: 'Checklist has no items' };
      return { valid: true, spec: { title, items } };
    }

    case 'cards': {
      const title = safeStr(parsed.title, 'Key Concepts', 160);
      const cards = Array.isArray(parsed.cards)
        ? parsed.cards
          .filter(c => c && safeStr(c.title, '', 160) && (safeStr(c.body || c.formula || c.description, '', 1200)))
          .map(c => ({
            title: safeStr(c.title, '', 160),
            tag: safeStr(c.tag || c.category, '', 40),
            formula: safeStr(c.formula, '', 400),
            body: safeStr(c.body || c.description, '', 1200)
          }))
        : [];
      if (!cards.length) return { valid: false, reason: 'Cards block is empty' };
      return { valid: true, spec: { title, cards } };
    }

    case 'code-compare': {
      const title = safeStr(parsed.title, 'Code Comparison', 160);
      const tabs = Array.isArray(parsed.tabs)
        ? parsed.tabs
          .filter(t => t && safeStr(t.label, '', 80) && safeStr(t.code, '', 8000))
          .map(t => ({
            label: safeStr(t.label, '', 80),
            language: safeStr(t.language, 'plaintext', 40),
            code: String(t.code).slice(0, 8000),
            note: safeStr(t.note, '', 600)
          }))
        : [];
      if (tabs.length < 2) return { valid: false, reason: 'Code comparison needs at least 2 tabs' };
      return { valid: true, spec: { title, tabs } };
    }

    default:
      return { valid: false, reason: 'Unsupported type' };
  }
}

/**
 * Generates clean Markdown/plain-text fallback when a component fails validation
 * so users never see a broken widget.
 */
export function buildTextFallback(type, rawText) {
  const parsed = tryParseJson(rawText);
  if (!parsed || typeof parsed !== 'object') {
    const cleaned = String(rawText || '').trim();
    return cleaned ? `\`\`\`\n${cleaned.slice(0, 2000)}\n\`\`\`` : '';
  }

  const lines = [];
  if (parsed.title) lines.push(`**${String(parsed.title)}**`);
  if (parsed.summary) lines.push(String(parsed.summary));

  if (Array.isArray(parsed.steps)) {
    parsed.steps.forEach((s, i) => lines.push(`${i + 1}. **${s.title || `Step ${i + 1}`}**: ${s.content || s.explanation || ''}`));
  } else if (Array.isArray(parsed.cards)) {
    parsed.cards.forEach(c => lines.push(`- **${c.front || c.title || 'Item'}**: ${c.back || c.body || c.formula || ''}`));
  } else if (Array.isArray(parsed.events)) {
    parsed.events.forEach(e => lines.push(`- **${e.date || e.year || ''} — ${e.title || ''}**: ${e.summary || e.description || ''}`));
  } else if (Array.isArray(parsed.parts)) {
    parsed.parts.forEach(p => lines.push(`- **${p.label || p.name}**: ${p.description || p.role || ''}`));
  } else if (Array.isArray(parsed.items)) {
    parsed.items.forEach(it => lines.push(`- ${typeof it === 'string' ? it : (it.name || it.label || it.title || '')}`));
  } else if (Array.isArray(parsed.questions)) {
    parsed.questions.forEach((q, i) => lines.push(`${i + 1}. ${q.question || ''}`));
  }

  return lines.join('\n\n') || `*(${type} content could not be formatted)*`;
}
