import { marked } from 'marked';
import DOMPurify from 'dompurify';

marked.setOptions({
  breaks: true,
  gfm: true
});

const CHART_PALETTE = [
  '#6d4bd1', '#0891b2', '#ec4899', '#16a34a',
  '#f59e0b', '#3b82f6', '#ef4444', '#8b5cf6'
];

const VISUAL_FENCE_TYPES = new Set(['chart', 'mindmap', 'mermaid']);

/* ── Safe Math Expression Evaluator (No eval / Function) ────────────────── */

export function evaluateMathExpression(expr, xValue) {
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
    let base = parseUnary();
    if (peek() && peek().value === '^') {
      consume();
      const exp = parsePower(); // right-associative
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
      const name = tok.value.toLowerCase();
      if (name === 'x') return xValue;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;

      if (peek() && peek().value === '(') {
        consume(); // '('
        const arg = parseExpression();
        if (!peek() || peek().value !== ')') throw new Error('Missing )');
        consume(); // ')'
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
      throw new Error(`Unknown identifier: ${name}`);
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
      while (i < input.length && /[a-zA-Z0-9]/.test(input[i])) ident += input[i++];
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
      const openMatch = trimmed.match(/^```(chart|mindmap|mermaid)\s*$/i);
      if (openMatch) {
        flushMd();
        activeVisual = {
          type: openMatch[1].toLowerCase(),
          lines: []
        };
        continue;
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
    if (isStreaming) {
      segments.push({
        type: activeVisual.type,
        raw: activeVisual.lines.join('\n'),
        complete: false
      });
    } else {
      // Unclosed fence after stream ended: still attempt render if non-empty
      segments.push({
        type: activeVisual.type,
        raw: activeVisual.lines.join('\n'),
        complete: true
      });
    }
  }

  flushMd();
  return segments;
}

/* ── Markdown + KaTeX + Code Block Renderer ─────────────────────────────── */

function renderMarkdownInto(container, mdText) {
  const mathTokens = [];
  const protectMath = (tex, displayMode) => {
    const idx = mathTokens.length;
    mathTokens.push({ tex: tex.trim(), displayMode });
    return `NSXMATHTOKEN${idx}END`;
  };

  // Protect code blocks first so $ inside code is never treated as LaTeX
  const codePlaceholders = [];
  let protectedText = mdText.replace(/```[\s\S]*?```|`[^`\n]+`/g, match => {
    const idx = codePlaceholders.length;
    codePlaceholders.push(match);
    return `NSXCODEPH${idx}END`;
  });

  // Display math: $$...$$ and \[...\]
  protectedText = protectedText.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => protectMath(tex, true));
  protectedText = protectedText.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => protectMath(tex, true));
  // Inline math: $...$ and \(...\)
  protectedText = protectedText.replace(/(?<!\\)\$([^\n$]+?)\$/g, (_, tex) => protectMath(tex, false));
  protectedText = protectedText.replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => protectMath(tex, false));

  // Restore code blocks before marked
  protectedText = protectedText.replace(/NSXCODEPH(\d+)END/g, (_, idx) => codePlaceholders[Number(idx)]);

  const rawHtml = marked.parse(protectedText);
  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['target', 'rel']
  });

  const mdDiv = document.createElement('div');
  mdDiv.className = 'nsx-md';
  mdDiv.innerHTML = cleanHtml;

  // Restore & render math tokens via KaTeX
  if (mathTokens.length > 0) {
    const walker = document.createTreeWalker(mdDiv, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.includes('NSXMATHTOKEN')) {
        textNodes.push(node);
      }
    }

    for (const tNode of textNodes) {
      const frag = document.createDocumentFragment();
      const parts = tNode.nodeValue.split(/(NSXMATHTOKEN\d+END)/g);
      for (const part of parts) {
        const m = part.match(/^NSXMATHTOKEN(\d+)END$/);
        if (!m) {
          if (part) frag.appendChild(document.createTextNode(part));
          continue;
        }
        const entry = mathTokens[Number(m[1])];
        if (!entry) continue;
        const span = document.createElement(entry.displayMode ? 'div' : 'span');
        if (entry.displayMode) span.className = 'nsx-math-display';
        if (window.katex) {
          try {
            window.katex.render(entry.tex, span, {
              displayMode: entry.displayMode,
              throwOnError: false,
              strict: false
            });
          } catch {
            span.textContent = entry.tex;
          }
        } else {
          span.textContent = entry.tex;
        }
        frag.appendChild(span);
      }
      tNode.parentNode.replaceChild(frag, tNode);
    }
  }

  // Wrap tables for responsive horizontal scroll
  mdDiv.querySelectorAll('table').forEach(table => {
    const wrap = document.createElement('div');
    wrap.className = 'nsx-table-wrap';
    table.parentNode.insertBefore(wrap, table);
    wrap.appendChild(table);
  });

  // Enhance code blocks with syntax highlighting & copy button
  mdDiv.querySelectorAll('pre').forEach(pre => {
    const codeEl = pre.querySelector('code');
    if (!codeEl) return;
    const langMatch = codeEl.className.match(/language-([a-zA-Z0-9_+-]+)/);
    const lang = langMatch ? langMatch[1] : 'code';

    if (window.hljs) {
      try {
        window.hljs.highlightElement(codeEl);
      } catch (_) {}
    }

    const card = document.createElement('div');
    card.className = 'nsx-code-card';

    const header = document.createElement('div');
    header.className = 'nsx-code-header';
    const langSpan = document.createElement('span');
    langSpan.textContent = lang;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'nsx-code-copy-btn';
    copyBtn.innerHTML = '<span class="material-symbols-rounded">content_copy</span><span>Copy</span>';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(codeEl.textContent || '');
        copyBtn.innerHTML = '<span class="material-symbols-rounded">check</span><span>Copied</span>';
        setTimeout(() => {
          copyBtn.innerHTML = '<span class="material-symbols-rounded">content_copy</span><span>Copy</span>';
        }, 1800);
      } catch (_) {}
    });

    header.append(langSpan, copyBtn);
    pre.parentNode.insertBefore(card, pre);
    card.append(header, pre);
  });

  // Ensure external links open safely
  mdDiv.querySelectorAll('a').forEach(a => {
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
  });

  container.appendChild(mdDiv);
}

/* ── Interactive Zoom / Pan Helper ──────────────────────────────────────── */

function attachZoomPan(viewport, stage) {
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let dragging = false;
  let startX = 0;
  let startY = 0;

  const apply = () => {
    stage.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  };

  viewport.addEventListener('wheel', e => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    scale = Math.min(3.5, Math.max(0.35, scale + delta));
    apply();
  }, { passive: false });

  viewport.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || e.target.closest('.nsx-mm-toggle')) return;
    dragging = true;
    startX = e.clientX - tx;
    startY = e.clientY - ty;
    viewport.setPointerCapture(e.pointerId);
  });

  viewport.addEventListener('pointermove', e => {
    if (!dragging) return;
    tx = e.clientX - startX;
    ty = e.clientY - startY;
    apply();
  });

  const endDrag = () => { dragging = false; };
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);

  return {
    zoomIn: () => { scale = Math.min(3.5, scale + 0.2); apply(); },
    zoomOut: () => { scale = Math.max(0.35, scale - 0.2); apply(); },
    reset: () => { scale = 1; tx = 0; ty = 0; apply(); }
  };
}

function downloadSvgElement(svgEl, filename) {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true);
  if (!clone.getAttribute('xmlns')) {
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }
  const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ── Chart.js Renderer ──────────────────────────────────────────────────── */

function buildChartCard(rawJson, isDark) {
  const card = document.createElement('div');
  card.className = 'nsx-visual-card';

  let spec;
  try {
    spec = JSON.parse(rawJson);
  } catch {
    card.innerHTML = `<div class="nsx-visual-error">Could not parse chart data.</div>`;
    return card;
  }

  if (!spec || typeof spec !== 'object') {
    card.innerHTML = `<div class="nsx-visual-error">Invalid chart specification.</div>`;
    return card;
  }

  const rawType = String(spec.type || 'bar').toLowerCase();
  const titleText = typeof spec.title === 'string' && spec.title.trim() ? spec.title.trim() : 'Interactive Chart';

  const header = document.createElement('div');
  header.className = 'nsx-visual-header';
  const titleEl = document.createElement('div');
  titleEl.className = 'nsx-visual-title';
  titleEl.innerHTML = `<span class="material-symbols-rounded">bar_chart</span>`;
  const titleSpan = document.createElement('span');
  titleSpan.textContent = titleText;
  titleEl.appendChild(titleSpan);

  const toolbar = document.createElement('div');
  toolbar.className = 'nsx-visual-toolbar';
  const dlBtn = document.createElement('button');
  dlBtn.type = 'button';
  dlBtn.className = 'nsx-visual-tool-btn';
  dlBtn.innerHTML = '<span class="material-symbols-rounded">download</span><span>PNG</span>';
  toolbar.appendChild(dlBtn);
  header.append(titleEl, toolbar);

  const body = document.createElement('div');
  body.className = 'nsx-visual-body';
  const wrap = document.createElement('div');
  wrap.className = 'nsx-chart-wrap';
  const canvas = document.createElement('canvas');
  wrap.appendChild(canvas);
  body.appendChild(wrap);
  card.append(header, body);

  if (!window.Chart) {
    body.innerHTML = `<div class="nsx-visual-error">Chart.js library is still loading.</div>`;
    return card;
  }

  const textColor = isDark ? '#cbd5e1' : '#334155';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.08)';

  let chartConfig;
  try {
    chartConfig = buildValidatedChartConfig(spec, rawType, textColor, gridColor);
  } catch (err) {
    const errEl = document.createElement('div');
    errEl.className = 'nsx-visual-error';
    errEl.textContent = err?.message || 'Invalid chart configuration.';
    body.replaceChildren(errEl);
    return card;
  }

  window.Chart.getChart?.(canvas)?.destroy();
  const chart = new window.Chart(canvas.getContext('2d'), chartConfig);
  dlBtn.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = chart.toBase64Image('image/png', 1);
    a.download = `${titleText.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'chart'}.png`;
    a.click();
  });

  return card;
}

function buildValidatedChartConfig(spec, rawType, textColor, gridColor) {
  let chartType = rawType;
  let data = { labels: [], datasets: [] };
  let isLinearX = false;

  if (rawType === 'function') {
    chartType = 'line';
    isLinearX = true;
    const xMin = Number.isFinite(Number(spec.xMin)) ? Number(spec.xMin) : -10;
    const xMax = Number.isFinite(Number(spec.xMax)) ? Number(spec.xMax) : 10;
    const span = Math.max(0.1, xMax - xMin);
    const step = Number.isFinite(Number(spec.step)) && Number(spec.step) > 0
      ? Math.max(span / 400, Number(spec.step))
      : span / 120;

    const funcs = Array.isArray(spec.functions) ? spec.functions : [];
    if (!funcs.length) throw new Error('No functions provided to plot.');

    data.datasets = funcs.slice(0, 6).map((fn, idx) => {
      const color = CHART_PALETTE[idx % CHART_PALETTE.length];
      const points = [];
      for (let x = xMin; x <= xMax + step * 0.5; x += step) {
        const roundedX = Math.round(x * 10000) / 10000;
        const y = evaluateMathExpression(fn.expr, roundedX);
        if (y !== null && Math.abs(y) < 1e6) {
          points.push({ x: roundedX, y: Math.round(y * 10000) / 10000 });
        }
      }
      return {
        label: String(fn.label || fn.expr || `f${idx + 1}(x)`),
        data: points,
        borderColor: color,
        backgroundColor: color + '22',
        borderWidth: 2.5,
        pointRadius: 0,
        tension: 0.2
      };
    });
  } else {
    const allowed = new Set(['bar', 'line', 'pie', 'doughnut', 'scatter', 'area', 'histogram', 'radar']);
    if (!allowed.has(rawType)) throw new Error(`Unsupported chart type: ${rawType}`);

    const isArea = rawType === 'area';
    const isHistogram = rawType === 'histogram';
    chartType = isArea ? 'line' : isHistogram ? 'bar' : rawType;
    isLinearX = rawType === 'scatter';

    const labels = Array.isArray(spec.labels) ? spec.labels.map(String) : [];
    const rawDatasets = Array.isArray(spec.datasets) ? spec.datasets : [];
    if (!rawDatasets.length) throw new Error('Chart has no datasets.');

    const isCircular = chartType === 'pie' || chartType === 'doughnut';

    data.labels = labels;
    data.datasets = rawDatasets.slice(0, 8).map((ds, idx) => {
      const color = CHART_PALETTE[idx % CHART_PALETTE.length];
      const bgColors = isCircular
        ? (Array.isArray(ds.data) ? ds.data.map((_, i) => CHART_PALETTE[i % CHART_PALETTE.length]) : CHART_PALETTE)
        : (isArea ? color + '33' : color + 'cc');

      return {
        label: String(ds.label || `Series ${idx + 1}`),
        data: Array.isArray(ds.data) ? ds.data : [],
        borderColor: isCircular ? 'transparent' : color,
        backgroundColor: bgColors,
        borderWidth: chartType === 'line' ? 2.5 : 1.5,
        fill: isArea,
        tension: chartType === 'line' ? 0.3 : 0,
        ...(isHistogram ? { barPercentage: 1.0, categoryPercentage: 0.98 } : {})
      };
    });
  }

  const showAxes = !['pie', 'doughnut', 'radar'].includes(chartType);

  return {
    type: chartType,
    data,
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'nearest', intersect: false },
      plugins: {
        legend: {
          display: true,
          labels: { color: textColor, boxWidth: 12, font: { size: 12 } }
        },
        tooltip: { enabled: true }
      },
      ...(showAxes ? {
        scales: {
          x: {
            ...(isLinearX ? { type: 'linear', position: 'bottom' } : {}),
            title: { display: Boolean(spec.xLabel), text: String(spec.xLabel || ''), color: textColor },
            ticks: { color: textColor },
            grid: { color: gridColor }
          },
          y: {
            title: { display: Boolean(spec.yLabel), text: String(spec.yLabel || ''), color: textColor },
            ticks: { color: textColor },
            grid: { color: gridColor }
          }
        }
      } : {})
    }
  };
}

/* ── Interactive SVG Mind Map Renderer ──────────────────────────────────── */

function buildMindMapCard(rawJson, isDark, { onFullscreen } = {}) {
  const card = document.createElement('div');
  card.className = 'nsx-visual-card';

  let spec;
  try {
    spec = JSON.parse(rawJson);
  } catch {
    card.innerHTML = `<div class="nsx-visual-error">Could not parse mind map structure.</div>`;
    return card;
  }

  const titleText = typeof spec?.title === 'string' && spec.title.trim() ? spec.title.trim() : 'Mind Map';
  const branches = Array.isArray(spec?.branches) ? spec.branches : [];
  if (!branches.length) {
    card.innerHTML = `<div class="nsx-visual-error">Mind map has no branches.</div>`;
    return card;
  }

  const header = document.createElement('div');
  header.className = 'nsx-visual-header';
  const titleEl = document.createElement('div');
  titleEl.className = 'nsx-visual-title';
  titleEl.innerHTML = `<span class="material-symbols-rounded">hub</span>`;
  const titleSpan = document.createElement('span');
  titleSpan.textContent = titleText;
  titleEl.appendChild(titleSpan);

  const toolbar = document.createElement('div');
  toolbar.className = 'nsx-visual-toolbar';
  const zoomInBtn = makeToolBtn('zoom_in', '', 'Zoom in');
  const zoomOutBtn = makeToolBtn('zoom_out', '', 'Zoom out');
  const resetBtn = makeToolBtn('center_focus_strong', '', 'Reset view');
  const fullBtn = makeToolBtn('fullscreen', '', 'Fullscreen');
  const dlBtn = makeToolBtn('download', 'SVG', 'Download SVG');
  toolbar.append(zoomOutBtn, zoomInBtn, resetBtn, fullBtn, dlBtn);
  header.append(titleEl, toolbar);

  const viewport = document.createElement('div');
  viewport.className = 'nsx-diagram-viewport';
  const stage = document.createElement('div');
  stage.className = 'nsx-diagram-stage';

  const svg = renderMindMapSvg(titleText, branches, isDark);
  stage.appendChild(svg);
  viewport.appendChild(stage);
  card.append(header, viewport);

  const controls = attachZoomPan(viewport, stage);
  zoomInBtn.addEventListener('click', controls.zoomIn);
  zoomOutBtn.addEventListener('click', controls.zoomOut);
  resetBtn.addEventListener('click', controls.reset);
  dlBtn.addEventListener('click', () => downloadSvgElement(svg, `${titleText.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'mindmap'}.svg`));
  if (onFullscreen) {
    fullBtn.addEventListener('click', () => onFullscreen(titleText, svg.cloneNode(true)));
  }

  return card;
}

function renderMindMapSvg(rootTitle, branches, isDark) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');

  // Split branches into right & left sides for a balanced mind map
  const rightBranches = [];
  const leftBranches = [];
  branches.forEach((b, i) => (i % 2 === 0 ? rightBranches : leftBranches).push({ ...b, color: CHART_PALETTE[i % CHART_PALETTE.length] }));

  const nodeH = 34;
  const rowGap = 12;
  const branchGap = 22;

  const measureSideHeight = (side) => {
    if (!side.length) return 100;
    return side.reduce((sum, b) => {
      const childrenCount = Array.isArray(b.children) ? b.children.length : 0;
      const blockRows = Math.max(1, childrenCount);
      return sum + blockRows * (nodeH + rowGap) + branchGap;
    }, 0);
  };

  const totalH = Math.max(260, measureSideHeight(rightBranches), measureSideHeight(leftBranches)) + 40;
  const width = 920;
  const centerX = width / 2;
  const centerY = totalH / 2;

  svg.setAttribute('viewBox', `0 0 ${width} ${totalH}`);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(totalH));

  const bgText = isDark ? '#e2e8f0' : '#0f172a';
  const cardBg = isDark ? '#1e293b' : '#ffffff';
  const noteColor = isDark ? '#94a3b8' : '#64748b';

  const drawTextBox = (x, y, label, opts = {}) => {
    const g = document.createElementNS(ns, 'g');
    const text = String(label || '').slice(0, 44);
    const boxW = Math.min(210, Math.max(96, text.length * 7.2 + 24));
    const boxH = opts.isRoot ? 44 : nodeH;
    const rectX = opts.align === 'right' ? x - boxW : opts.align === 'center' ? x - boxW / 2 : x;
    const rectY = y - boxH / 2;

    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', String(rectX));
    rect.setAttribute('y', String(rectY));
    rect.setAttribute('width', String(boxW));
    rect.setAttribute('height', String(boxH));
    rect.setAttribute('rx', opts.isRoot ? '12' : '8');
    rect.setAttribute('fill', opts.isRoot ? '#6d4bd1' : cardBg);
    rect.setAttribute('stroke', opts.color || '#6d4bd1');
    rect.setAttribute('stroke-width', opts.isRoot ? '0' : '2');

    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', String(rectX + boxW / 2));
    txt.setAttribute('y', String(y + 4));
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('font-family', 'Inter, sans-serif');
    txt.setAttribute('font-size', opts.isRoot ? '14' : '12');
    txt.setAttribute('font-weight', opts.isRoot ? '700' : '600');
    txt.setAttribute('fill', opts.isRoot ? '#ffffff' : bgText);
    txt.textContent = text;

    g.append(rect, txt);
    svg.appendChild(g);
    return { rectX, boxW, centerY: y };
  };

  const drawCurve = (x1, y1, x2, y2, color) => {
    const path = document.createElementNS(ns, 'path');
    const mx = (x1 + x2) / 2;
    path.setAttribute('d', `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', color);
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-opacity', '0.75');
    svg.appendChild(path);
  };

  // Draw branches first so root sits on top
  const renderSide = (side, dir) => {
    const sideH = measureSideHeight(side);
    let cursorY = (totalH - sideH) / 2 + 20;

    for (const branch of side) {
      const children = Array.isArray(branch.children) ? branch.children : [];
      const blockH = Math.max(1, children.length) * (nodeH + rowGap);
      const branchY = cursorY + blockH / 2 - rowGap / 2;
      const branchX = dir > 0 ? centerX + 120 : centerX - 120;

      drawCurve(centerX, centerY, branchX, branchY, branch.color);
      const bBox = drawTextBox(branchX, branchY, branch.title, {
        align: dir > 0 ? 'left' : 'right',
        color: branch.color
      });

      const bEdgeX = dir > 0 ? bBox.rectX + bBox.boxW : bBox.rectX;
      let childY = cursorY + nodeH / 2;
      for (const child of children) {
        const childX = dir > 0 ? bEdgeX + 46 : bEdgeX - 46;
        drawCurve(bEdgeX, branchY, childX, childY, branch.color);
        const childLabel = child.note ? `${child.title}` : child.title;
        drawTextBox(childX, childY, childLabel, {
          align: dir > 0 ? 'left' : 'right',
          color: noteColor
        });
        childY += nodeH + rowGap;
      }

      cursorY += blockH + branchGap;
    }
  };

  renderSide(rightBranches, 1);
  renderSide(leftBranches, -1);
  drawTextBox(centerX, centerY, rootTitle, { align: 'center', isRoot: true });

  return svg;
}

/* ── Mermaid Diagram Renderer ───────────────────────────────────────────── */

let mermaidCounter = 0;

function sanitizeMermaidSource(code) {
  // Quote unquoted node labels containing parentheses inside [...] e.g. A[Text (info)] -> A["Text (info)"]
  return String(code || '')
    .replace(/\[([^\]"\n]*\([^\]"\n]*\)[^\]"\n]*)\]/g, '["$1"]')
    .trim();
}

async function buildMermaidCard(rawCode, isDark, { onFullscreen } = {}) {
  const card = document.createElement('div');
  card.className = 'nsx-visual-card';

  const header = document.createElement('div');
  header.className = 'nsx-visual-header';
  const titleEl = document.createElement('div');
  titleEl.className = 'nsx-visual-title';
  titleEl.innerHTML = `<span class="material-symbols-rounded">account_tree</span><span>Diagram</span>`;

  const toolbar = document.createElement('div');
  toolbar.className = 'nsx-visual-toolbar';
  const zoomOutBtn = makeToolBtn('zoom_out', '', 'Zoom out');
  const zoomInBtn = makeToolBtn('zoom_in', '', 'Zoom in');
  const resetBtn = makeToolBtn('center_focus_strong', '', 'Reset view');
  const copyBtn = makeToolBtn('content_copy', '', 'Copy Mermaid code');
  const fullBtn = makeToolBtn('fullscreen', '', 'Fullscreen');
  const dlBtn = makeToolBtn('download', 'SVG', 'Download SVG');
  toolbar.append(zoomOutBtn, zoomInBtn, resetBtn, copyBtn, fullBtn, dlBtn);
  header.append(titleEl, toolbar);

  const viewport = document.createElement('div');
  viewport.className = 'nsx-diagram-viewport';
  const stage = document.createElement('div');
  stage.className = 'nsx-diagram-stage';
  viewport.appendChild(stage);
  card.append(header, viewport);

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
    } catch (_) {}
  });

  if (!window.mermaid) {
    viewport.innerHTML = `<div class="nsx-visual-error">Mermaid diagram library is still loading.</div>`;
    return card;
  }

  window.mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: isDark ? 'dark' : 'default'
  });

  const renderId = `nsx-mermaid-${++mermaidCounter}`;
  let svgMarkup = '';
  try {
    const res = await window.mermaid.render(renderId, rawCode.trim());
    svgMarkup = res.svg;
  } catch {
    try {
      const fixed = sanitizeMermaidSource(rawCode);
      const res = await window.mermaid.render(`${renderId}-retry`, fixed);
      svgMarkup = res.svg;
    } catch (err) {
      const errEl = document.createElement('div');
      errEl.className = 'nsx-visual-error';
      errEl.textContent = `Diagram could not be rendered: ${err?.message || 'Syntax error'}`;
      viewport.replaceChildren(errEl);
      return card;
    }
  }

  stage.innerHTML = DOMPurify.sanitize(svgMarkup, { USE_PROFILES: { svg: true, svgFilters: true } });
  const svgEl = stage.querySelector('svg');
  const controls = attachZoomPan(viewport, stage);
  zoomInBtn.addEventListener('click', controls.zoomIn);
  zoomOutBtn.addEventListener('click', controls.zoomOut);
  resetBtn.addEventListener('click', controls.reset);
  dlBtn.addEventListener('click', () => downloadSvgElement(svgEl, 'diagram.svg'));
  if (onFullscreen && svgEl) {
    fullBtn.addEventListener('click', () => onFullscreen('Diagram', svgEl.cloneNode(true)));
  }

  return card;
}

function makeToolBtn(iconName, label, title) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'nsx-visual-tool-btn';
  btn.title = title;
  btn.setAttribute('aria-label', title);
  btn.innerHTML = `<span class="material-symbols-rounded">${iconName}</span>${label ? `<span>${label}</span>` : ''}`;
  return btn;
}

/* ── Main Entry: Render Full AI Response ────────────────────────────────── */

export async function renderRichResponse(container, text, { isStreaming = false, isDark = false, onFullscreen = null } = {}) {
  const segments = parseResponseSegments(text, isStreaming);
  const fragment = document.createDocumentFragment();

  for (const seg of segments) {
    if (seg.type === 'markdown') {
      renderMarkdownInto(fragment, seg.content);
    } else if (!seg.complete) {
      const loadingCard = document.createElement('div');
      loadingCard.className = 'nsx-visual-card';
      const label = seg.type === 'chart' ? 'Generating interactive chart…'
        : seg.type === 'mindmap' ? 'Building mind map…'
          : 'Drawing diagram…';
      loadingCard.innerHTML = `<div class="nsx-visual-streaming"><div class="nsx-thinking-dots"><span></span><span></span><span></span></div><span>${label}</span></div>`;
      fragment.appendChild(loadingCard);
    } else if (seg.type === 'chart') {
      fragment.appendChild(buildChartCard(seg.raw, isDark));
    } else if (seg.type === 'mindmap') {
      fragment.appendChild(buildMindMapCard(seg.raw, isDark, { onFullscreen }));
    } else if (seg.type === 'mermaid') {
      const card = await buildMermaidCard(seg.raw, isDark, { onFullscreen });
      fragment.appendChild(card);
    }
  }

  container.replaceChildren(fragment);
}
