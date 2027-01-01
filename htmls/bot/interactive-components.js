/**
 * NeoMind Interactive Response Components
 * Reusable, accessible, sanitized UI components for learning, science, math, data, and code.
 */

export function emitInteraction(el, detail) {
  if (!el) return;
  el.dispatchEvent(new CustomEvent('nsx:interaction', {
    bubbles: true,
    detail: {
      timestamp: Date.now(),
      ...detail
    }
  }));
}

export function renderInlineMathText(container, text) {
  const str = String(text || '');
  const parts = str.split(/(\$\$[\s\S]+?\$\$|\$[^\n$]+?\$)/g);
  const frag = document.createDocumentFragment();

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
      const tex = part.slice(2, -2).trim();
      const div = document.createElement('div');
      div.className = 'nsx-math-display';
      renderKatexSafe(div, tex, true);
      frag.appendChild(div);
    } else if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const tex = part.slice(1, -1).trim();
      const span = document.createElement('span');
      renderKatexSafe(span, tex, false);
      frag.appendChild(span);
    } else {
      frag.appendChild(document.createTextNode(part));
    }
  }
  container.replaceChildren(frag);
}

function renderKatexSafe(el, tex, displayMode) {
  if (window.katex) {
    try {
      window.katex.render(tex, el, { displayMode, throwOnError: false, strict: false });
      return;
    } catch (_) {}
  }
  el.textContent = tex;
}

function createShell(iconName, title, badge = '') {
  const card = document.createElement('section');
  card.className = 'nsx-visual-card nsx-ic-card';

  const header = document.createElement('div');
  header.className = 'nsx-visual-header';

  const titleEl = document.createElement('div');
  titleEl.className = 'nsx-visual-title';
  const icon = document.createElement('span');
  icon.className = 'material-symbols-rounded';
  icon.textContent = iconName;
  const titleSpan = document.createElement('span');
  titleSpan.textContent = title;
  titleEl.append(icon, titleSpan);

  header.appendChild(titleEl);
  if (badge) {
    const badgeEl = document.createElement('span');
    badgeEl.className = 'nsx-ic-badge';
    badgeEl.textContent = badge;
    header.appendChild(badgeEl);
  }

  const body = document.createElement('div');
  body.className = 'nsx-visual-body';
  card.append(header, body);
  return { card, header, body };
}

/* ── 1. Expandable Explanations ─────────────────────────────────────────── */

export function buildExpandableCard(spec) {
  const { card, body } = createShell('unfold_more', spec.title, 'Progressive');

  if (spec.summary) {
    const sum = document.createElement('p');
    sum.className = 'nsx-ic-summary';
    renderInlineMathText(sum, spec.summary);
    body.appendChild(sum);
  }

  const list = document.createElement('div');
  list.className = 'nsx-accordion-list';

  spec.sections.forEach((sec, idx) => {
    const item = document.createElement('div');
    item.className = 'nsx-accordion-item';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nsx-accordion-trigger';
    btn.setAttribute('aria-expanded', 'false');

    const labelWrap = document.createElement('span');
    labelWrap.className = 'nsx-accordion-title';
    labelWrap.textContent = sec.title;

    const rightWrap = document.createElement('span');
    rightWrap.className = 'nsx-accordion-meta';
    if (sec.level) {
      const lvl = document.createElement('span');
      lvl.className = 'nsx-ic-pill';
      lvl.textContent = sec.level;
      rightWrap.appendChild(lvl);
    }
    const chev = document.createElement('span');
    chev.className = 'material-symbols-rounded nsx-accordion-chev';
    chev.textContent = 'expand_more';
    rightWrap.appendChild(chev);

    btn.append(labelWrap, rightWrap);

    const panel = document.createElement('div');
    panel.className = 'nsx-accordion-panel';
    panel.hidden = true;
    const panelText = document.createElement('div');
    panelText.className = 'nsx-ic-prose';
    renderInlineMathText(panelText, sec.content);
    panel.appendChild(panelText);

    btn.addEventListener('click', () => {
      const expanded = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!expanded));
      panel.hidden = expanded;
      item.classList.toggle('open', !expanded);
      if (!expanded) {
        emitInteraction(card, {
          componentType: 'expandable',
          title: spec.title,
          stateSummary: `User expanded section "${sec.title}" (${idx + 1}/${spec.sections.length})`
        });
      }
    });

    item.append(btn, panel);
    list.appendChild(item);
  });

  body.appendChild(list);
  return card;
}

/* ── 2. Step-by-Step Learning ───────────────────────────────────────────── */

export function buildStepsCard(spec) {
  const { card, body } = createShell('format_list_numbered', spec.title, `${spec.steps.length} Steps`);
  let current = 0;

  const navRail = document.createElement('div');
  navRail.className = 'nsx-step-rail';
  navRail.setAttribute('role', 'tablist');

  const stage = document.createElement('div');
  stage.className = 'nsx-step-stage';

  const footer = document.createElement('div');
  footer.className = 'nsx-step-footer';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'nsx-ic-btn';
  prevBtn.innerHTML = '<span class="material-symbols-rounded">arrow_back</span><span>Previous</span>';

  const counter = document.createElement('span');
  counter.className = 'nsx-ic-counter';

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'nsx-ic-btn nsx-ic-btn-primary';
  nextBtn.innerHTML = '<span>Next</span><span class="material-symbols-rounded">arrow_forward</span>';

  footer.append(prevBtn, counter, nextBtn);

  const stepButtons = spec.steps.map((s, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nsx-step-pill';
    b.textContent = String(idx + 1);
    b.title = s.title;
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => {
      current = idx;
      render();
    });
    navRail.appendChild(b);
    return b;
  });

  const render = () => {
    const step = spec.steps[current];
    stepButtons.forEach((b, i) => {
      b.classList.toggle('active', i === current);
      b.classList.toggle('visited', i < current);
      b.setAttribute('aria-selected', String(i === current));
    });

    const heading = document.createElement('h4');
    heading.className = 'nsx-step-title';
    heading.textContent = `Step ${current + 1}: ${step.title}`;

    const content = document.createElement('div');
    content.className = 'nsx-ic-prose';
    renderInlineMathText(content, step.content);

    const children = [heading, content];
    if (step.formula) {
      const fBox = document.createElement('div');
      fBox.className = 'nsx-step-formula';
      renderKatexSafe(fBox, step.formula.replace(/^\$\$|\$\$$|^\$|\$$/g, ''), true);
      children.push(fBox);
    }
    if (step.note) {
      const note = document.createElement('p');
      note.className = 'nsx-step-note';
      renderInlineMathText(note, step.note);
      children.push(note);
    }

    stage.replaceChildren(...children);
    counter.textContent = `Step ${current + 1} of ${spec.steps.length}`;
    prevBtn.disabled = current === 0;
    nextBtn.disabled = current === spec.steps.length - 1;

    emitInteraction(card, {
      componentType: 'steps',
      title: spec.title,
      stateSummary: `Viewing step ${current + 1}/${spec.steps.length}: "${step.title}"`
    });
  };

  prevBtn.addEventListener('click', () => {
    if (current > 0) { current--; render(); }
  });
  nextBtn.addEventListener('click', () => {
    if (current < spec.steps.length - 1) { current++; render(); }
  });

  body.append(navRail, stage, footer);
  render();
  return card;
}

/* ── 3. Interactive Flashcards ──────────────────────────────────────────── */

export function buildFlashcardsCard(spec) {
  const { card, body } = createShell('style', spec.title, `${spec.cards.length} Cards`);
  let index = 0;
  let flipped = false;

  const deck = document.createElement('div');
  deck.className = 'nsx-fc-scene';

  const cardBtn = document.createElement('button');
  cardBtn.type = 'button';
  cardBtn.className = 'nsx-fc-card';
  cardBtn.setAttribute('aria-pressed', 'false');

  const frontFace = document.createElement('div');
  frontFace.className = 'nsx-fc-face nsx-fc-front';
  const backFace = document.createElement('div');
  backFace.className = 'nsx-fc-face nsx-fc-back';
  cardBtn.append(frontFace, backFace);
  deck.appendChild(cardBtn);

  const hintRow = document.createElement('div');
  hintRow.className = 'nsx-fc-hint-row';

  const footer = document.createElement('div');
  footer.className = 'nsx-step-footer';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'nsx-ic-btn';
  prevBtn.innerHTML = '<span class="material-symbols-rounded">chevron_left</span><span>Prev</span>';

  const counter = document.createElement('span');
  counter.className = 'nsx-ic-counter';

  const flipBtn = document.createElement('button');
  flipBtn.type = 'button';
  flipBtn.className = 'nsx-ic-btn';
  flipBtn.innerHTML = '<span class="material-symbols-rounded">flip</span><span>Flip</span>';

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'nsx-ic-btn nsx-ic-btn-primary';
  nextBtn.innerHTML = '<span>Next</span><span class="material-symbols-rounded">chevron_right</span>';

  footer.append(prevBtn, flipBtn, counter, nextBtn);

  const render = () => {
    const item = spec.cards[index];
    cardBtn.classList.toggle('flipped', flipped);
    cardBtn.setAttribute('aria-pressed', String(flipped));

    const fTag = document.createElement('span');
    fTag.className = 'nsx-fc-label';
    fTag.textContent = 'QUESTION / CONCEPT';
    const fBody = document.createElement('div');
    fBody.className = 'nsx-fc-text';
    renderInlineMathText(fBody, item.front);
    const fTap = document.createElement('span');
    fTap.className = 'nsx-fc-tap';
    fTap.textContent = 'Click to reveal answer';
    frontFace.replaceChildren(fTag, fBody, fTap);

    const bTag = document.createElement('span');
    bTag.className = 'nsx-fc-label';
    bTag.textContent = 'ANSWER / EXPLANATION';
    const bBody = document.createElement('div');
    bBody.className = 'nsx-fc-text';
    renderInlineMathText(bBody, item.back);
    backFace.replaceChildren(bTag, bBody);

    hintRow.replaceChildren();
    if (item.hint && !flipped) {
      const hint = document.createElement('span');
      hint.className = 'nsx-fc-hint';
      hint.textContent = `Hint: ${item.hint}`;
      hintRow.appendChild(hint);
    }

    counter.textContent = `${index + 1} / ${spec.cards.length}`;
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === spec.cards.length - 1;
  };

  const toggleFlip = () => {
    flipped = !flipped;
    render();
    emitInteraction(card, {
      componentType: 'flashcards',
      title: spec.title,
      stateSummary: `Flashcard ${index + 1}/${spec.cards.length} (${flipped ? 'back' : 'front'}): "${spec.cards[index].front.slice(0, 80)}"`
    });
  };

  cardBtn.addEventListener('click', toggleFlip);
  flipBtn.addEventListener('click', toggleFlip);
  prevBtn.addEventListener('click', () => {
    if (index > 0) { index--; flipped = false; render(); }
  });
  nextBtn.addEventListener('click', () => {
    if (index < spec.cards.length - 1) { index++; flipped = false; render(); }
  });

  body.append(deck, hintRow, footer);
  render();
  return card;
}

/* ── 4. Knowledge Check (MCQ Quiz) ──────────────────────────────────────── */

export function buildQuizCard(spec) {
  const { card, header, body } = createShell('quiz', spec.title);
  const scoreBadge = document.createElement('span');
  scoreBadge.className = 'nsx-ic-badge';
  header.appendChild(scoreBadge);

  const answers = new Array(spec.questions.length).fill(null);

  const updateScore = () => {
    const answered = answers.filter(a => a !== null).length;
    const correct = answers.reduce((sum, a, i) => sum + (a === spec.questions[i].correctIndex ? 1 : 0), 0);
    scoreBadge.textContent = answered > 0
      ? `Score: ${correct}/${spec.questions.length}`
      : `${spec.questions.length} Question${spec.questions.length > 1 ? 's' : ''}`;
  };

  spec.questions.forEach((q, qIdx) => {
    const qWrap = document.createElement('div');
    qWrap.className = 'nsx-quiz-item';

    const qPrompt = document.createElement('div');
    qPrompt.className = 'nsx-quiz-question';
    renderInlineMathText(qPrompt, `${spec.questions.length > 1 ? `${qIdx + 1}. ` : ''}${q.question}`);

    const optsWrap = document.createElement('div');
    optsWrap.className = 'nsx-quiz-options';

    const feedback = document.createElement('div');
    feedback.className = 'nsx-quiz-feedback';
    feedback.hidden = true;

    const optionButtons = q.options.map((optText, optIdx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nsx-quiz-opt';

      const letter = document.createElement('span');
      letter.className = 'nsx-quiz-letter';
      letter.textContent = String.fromCharCode(65 + optIdx);

      const textSpan = document.createElement('span');
      textSpan.className = 'nsx-quiz-opt-text';
      renderInlineMathText(textSpan, optText);

      btn.append(letter, textSpan);
      btn.addEventListener('click', () => {
        if (answers[qIdx] !== null) return;
        answers[qIdx] = optIdx;
        const isCorrect = optIdx === q.correctIndex;

        optionButtons.forEach((ob, i) => {
          ob.disabled = true;
          if (i === q.correctIndex) ob.classList.add('correct');
          else if (i === optIdx && !isCorrect) ob.classList.add('wrong');
        });

        feedback.hidden = false;
        feedback.classList.toggle('correct', isCorrect);
        feedback.classList.toggle('wrong', !isCorrect);

        const status = document.createElement('strong');
        status.textContent = isCorrect ? 'Correct! ' : 'Not quite. ';
        const exp = document.createElement('span');
        renderInlineMathText(exp, q.explanation);
        feedback.replaceChildren(status, exp);

        updateScore();
        emitInteraction(card, {
          componentType: 'quiz',
          title: spec.title,
          stateSummary: `Answered Q${qIdx + 1} (${isCorrect ? 'correct' : 'incorrect'}): selected "${optText}"`
        });
      });

      optsWrap.appendChild(btn);
      return btn;
    });

    qWrap.append(qPrompt, optsWrap, feedback);
    body.appendChild(qWrap);
  });

  updateScore();
  return card;
}

/* ── 5. Interactive Timeline ────────────────────────────────────────────── */

export function buildTimelineCard(spec) {
  const { card, body } = createShell('timeline', spec.title, `${spec.events.length} Events`);
  let activeIdx = 0;

  const rail = document.createElement('div');
  rail.className = 'nsx-tl-rail';

  const detail = document.createElement('div');
  detail.className = 'nsx-tl-detail';

  const footer = document.createElement('div');
  footer.className = 'nsx-step-footer';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'nsx-ic-btn';
  prevBtn.innerHTML = '<span class="material-symbols-rounded">arrow_back</span><span>Earlier</span>';
  const counter = document.createElement('span');
  counter.className = 'nsx-ic-counter';
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'nsx-ic-btn nsx-ic-btn-primary';
  nextBtn.innerHTML = '<span>Later</span><span class="material-symbols-rounded">arrow_forward</span>';
  footer.append(prevBtn, counter, nextBtn);

  const eventBtns = spec.events.map((ev, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nsx-tl-node';

    const dateSpan = document.createElement('span');
    dateSpan.className = 'nsx-tl-date';
    dateSpan.textContent = ev.date;

    const dot = document.createElement('span');
    dot.className = 'nsx-tl-dot';

    const labelSpan = document.createElement('span');
    labelSpan.className = 'nsx-tl-label';
    labelSpan.textContent = ev.title;

    btn.append(dateSpan, dot, labelSpan);
    btn.addEventListener('click', () => {
      activeIdx = idx;
      render();
    });
    rail.appendChild(btn);
    return btn;
  });

  const render = () => {
    const ev = spec.events[activeIdx];
    eventBtns.forEach((b, i) => b.classList.toggle('active', i === activeIdx));

    const dateBadge = document.createElement('span');
    dateBadge.className = 'nsx-ic-pill';
    dateBadge.textContent = ev.date;

    const title = document.createElement('h4');
    title.className = 'nsx-tl-detail-title';
    title.textContent = ev.title;

    const summary = document.createElement('p');
    summary.className = 'nsx-ic-prose';
    renderInlineMathText(summary, ev.summary);

    const nodes = [dateBadge, title, summary];
    if (ev.impact) {
      const imp = document.createElement('p');
      imp.className = 'nsx-step-note';
      renderInlineMathText(imp, `Significance: ${ev.impact}`);
      nodes.push(imp);
    }

    detail.replaceChildren(...nodes);
    counter.textContent = `${activeIdx + 1} / ${spec.events.length}`;
    prevBtn.disabled = activeIdx === 0;
    nextBtn.disabled = activeIdx === spec.events.length - 1;

    emitInteraction(card, {
      componentType: 'timeline',
      title: spec.title,
      stateSummary: `Selected timeline event "${ev.date}: ${ev.title}"`
    });
  };

  prevBtn.addEventListener('click', () => { if (activeIdx > 0) { activeIdx--; render(); } });
  nextBtn.addEventListener('click', () => { if (activeIdx < spec.events.length - 1) { activeIdx++; render(); } });

  body.append(rail, detail, footer);
  render();
  return card;
}

/* ── 6. Interactive Data Table ──────────────────────────────────────────── */

export function buildTableCard(spec) {
  const { card, header, body } = createShell('table_chart', spec.title);
  let searchTerm = '';
  let sortCol = -1;
  let sortAsc = true;
  const expandedRows = new Set();

  if (spec.searchable) {
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'nsx-table-search';
    searchInput.placeholder = 'Filter rows...';
    searchInput.setAttribute('aria-label', `Filter ${spec.title}`);
    searchInput.addEventListener('input', () => {
      searchTerm = searchInput.value.trim().toLowerCase();
      renderRows();
    });
    header.appendChild(searchInput);
  }

  const wrap = document.createElement('div');
  wrap.className = 'nsx-table-wrap';
  const table = document.createElement('table');
  table.className = 'nsx-ic-table';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  const ths = spec.columns.map((col, colIdx) => {
    const th = document.createElement('th');
    if (spec.sortable) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nsx-th-sort';
      btn.textContent = col;
      const arrow = document.createElement('span');
      arrow.className = 'material-symbols-rounded nsx-th-arrow';
      arrow.textContent = 'unfold_more';
      btn.appendChild(arrow);
      btn.addEventListener('click', () => {
        if (sortCol === colIdx) sortAsc = !sortAsc;
        else { sortCol = colIdx; sortAsc = true; }
        renderRows();
      });
      th.appendChild(btn);
    } else {
      th.textContent = col;
    }
    headRow.appendChild(th);
    return th;
  });
  thead.appendChild(headRow);

  const tbody = document.createElement('tbody');
  table.append(thead, tbody);
  wrap.appendChild(table);
  body.appendChild(wrap);

  const renderRows = () => {
    ths.forEach((th, i) => {
      const arrow = th.querySelector('.nsx-th-arrow');
      if (!arrow) return;
      if (i === sortCol) {
        arrow.textContent = sortAsc ? 'arrow_upward' : 'arrow_downward';
        th.setAttribute('aria-sort', sortAsc ? 'ascending' : 'descending');
      } else {
        arrow.textContent = 'unfold_more';
        th.removeAttribute('aria-sort');
      }
    });

    let filtered = spec.rows.map((r, origIdx) => ({ ...r, origIdx }));
    if (searchTerm) {
      filtered = filtered.filter(r =>
        r.cells.some(c => c.toLowerCase().includes(searchTerm)) ||
        (r.detail && r.detail.toLowerCase().includes(searchTerm))
      );
    }

    if (sortCol >= 0) {
      filtered.sort((a, b) => {
        const av = a.cells[sortCol] ?? '';
        const bv = b.cells[sortCol] ?? '';
        const an = Number(av.replace(/[^0-9.-]/g, ''));
        const bn = Number(bv.replace(/[^0-9.-]/g, ''));
        if (av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn) && /^-?\d/.test(av) && /^-?\d/.test(bv)) {
          return sortAsc ? an - bn : bn - an;
        }
        return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      });
    }

    const rowsFrag = document.createDocumentFragment();
    if (!filtered.length) {
      const emptyTr = document.createElement('tr');
      const emptyTd = document.createElement('td');
      emptyTd.colSpan = spec.columns.length;
      emptyTd.className = 'nsx-table-empty';
      emptyTd.textContent = 'No matching rows.';
      emptyTr.appendChild(emptyTd);
      rowsFrag.appendChild(emptyTr);
    } else {
      for (const r of filtered) {
        const tr = document.createElement('tr');
        if (r.detail) tr.className = 'nsx-row-expandable';
        r.cells.forEach((cellVal, cIdx) => {
          const td = document.createElement('td');
          if (cIdx === 0 && r.detail) {
            const expBtn = document.createElement('button');
            expBtn.type = 'button';
            expBtn.className = 'nsx-row-toggle';
            expBtn.textContent = cellVal;
            expBtn.addEventListener('click', () => {
              if (expandedRows.has(r.origIdx)) expandedRows.delete(r.origIdx);
              else expandedRows.add(r.origIdx);
              renderRows();
            });
            td.appendChild(expBtn);
          } else {
            renderInlineMathText(td, cellVal);
          }
          tr.appendChild(td);
        });
        rowsFrag.appendChild(tr);

        if (r.detail && expandedRows.has(r.origIdx)) {
          const detailTr = document.createElement('tr');
          detailTr.className = 'nsx-row-detail';
          const detailTd = document.createElement('td');
          detailTd.colSpan = spec.columns.length;
          renderInlineMathText(detailTd, r.detail);
          detailTr.appendChild(detailTd);
          rowsFrag.appendChild(detailTr);
        }
      }
    }
    tbody.replaceChildren(rowsFrag);
  };

  renderRows();
  return card;
}

/* ── 7. Comparison Cards ────────────────────────────────────────────────── */

export function buildCompareCard(spec) {
  const { card, body } = createShell('compare_arrows', spec.title, `${spec.items.length} Items`);
  const grid = document.createElement('div');
  grid.className = 'nsx-compare-grid';

  spec.items.forEach(item => {
    const col = document.createElement('div');
    col.className = 'nsx-compare-col';

    const top = document.createElement('div');
    top.className = 'nsx-compare-col-head';
    const name = document.createElement('h4');
    name.textContent = item.name;
    top.appendChild(name);
    if (item.badge) {
      const b = document.createElement('span');
      b.className = 'nsx-ic-pill';
      b.textContent = item.badge;
      top.appendChild(b);
    }
    col.appendChild(top);

    if (item.summary) {
      const p = document.createElement('p');
      p.className = 'nsx-compare-summary';
      renderInlineMathText(p, item.summary);
      col.appendChild(p);
    }

    if (item.points.length) {
      const ul = document.createElement('ul');
      ul.className = 'nsx-compare-list';
      item.points.forEach(pt => {
        const li = document.createElement('li');
        renderInlineMathText(li, pt);
        ul.appendChild(li);
      });
      col.appendChild(ul);
    }

    if (item.pros.length) {
      const h = document.createElement('div');
      h.className = 'nsx-compare-subhead pros';
      h.textContent = 'Strengths';
      const ul = document.createElement('ul');
      ul.className = 'nsx-compare-list';
      item.pros.forEach(p => {
        const li = document.createElement('li');
        renderInlineMathText(li, p);
        ul.appendChild(li);
      });
      col.append(h, ul);
    }

    if (item.cons.length) {
      const h = document.createElement('div');
      h.className = 'nsx-compare-subhead cons';
      h.textContent = 'Limitations';
      const ul = document.createElement('ul');
      ul.className = 'nsx-compare-list';
      item.cons.forEach(c => {
        const li = document.createElement('li');
        renderInlineMathText(li, c);
        ul.appendChild(li);
      });
      col.append(h, ul);
    }

    grid.appendChild(col);
  });

  body.appendChild(grid);
  return card;
}

/* ── 8. Interactive Checklist & Progress ────────────────────────────────── */

export function buildChecklistCard(spec) {
  const { card, header, body } = createShell('checklist', spec.title);
  const progressText = document.createElement('span');
  progressText.className = 'nsx-ic-badge';
  header.appendChild(progressText);

  const barWrap = document.createElement('div');
  barWrap.className = 'nsx-progress-track';
  const barFill = document.createElement('div');
  barFill.className = 'nsx-progress-fill';
  barWrap.appendChild(barFill);

  const list = document.createElement('div');
  list.className = 'nsx-checklist';

  const states = spec.items.map(it => Boolean(it.checked));
  const updateProgress = () => {
    const done = states.filter(Boolean).length;
    const pct = Math.round((done / states.length) * 100);
    progressText.textContent = `${done}/${states.length} (${pct}%)`;
    barFill.style.width = `${pct}%`;
  };

  spec.items.forEach((it, idx) => {
    const row = document.createElement('label');
    row.className = 'nsx-check-item';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = states[idx];
    const textWrap = document.createElement('div');
    const lbl = document.createElement('span');
    lbl.className = 'nsx-check-label';
    renderInlineMathText(lbl, it.label);
    textWrap.appendChild(lbl);
    if (it.detail) {
      const det = document.createElement('small');
      det.className = 'nsx-check-detail';
      renderInlineMathText(det, it.detail);
      textWrap.appendChild(det);
    }

    row.classList.toggle('done', states[idx]);
    cb.addEventListener('change', () => {
      states[idx] = cb.checked;
      row.classList.toggle('done', cb.checked);
      updateProgress();
    });

    row.append(cb, textWrap);
    list.appendChild(row);
  });

  updateProgress();
  body.append(barWrap, list);
  return card;
}

/* ── 9. Formula & Concept Cards ─────────────────────────────────────────── */

export function buildCardsGrid(spec) {
  const { card, body } = createShell('view_agenda', spec.title, `${spec.cards.length} Cards`);
  const grid = document.createElement('div');
  grid.className = 'nsx-info-grid';

  spec.cards.forEach(item => {
    const tile = document.createElement('div');
    tile.className = 'nsx-info-tile';

    const top = document.createElement('div');
    top.className = 'nsx-info-tile-head';
    const title = document.createElement('strong');
    title.textContent = item.title;
    top.appendChild(title);
    if (item.tag) {
      const tag = document.createElement('span');
      tag.className = 'nsx-ic-pill';
      tag.textContent = item.tag;
      top.appendChild(tag);
    }
    tile.appendChild(top);

    if (item.formula) {
      const f = document.createElement('div');
      f.className = 'nsx-step-formula';
      renderKatexSafe(f, item.formula.replace(/^\$\$|\$\$$|^\$|\$$/g, ''), true);
      tile.appendChild(f);
    }

    if (item.body) {
      const p = document.createElement('p');
      p.className = 'nsx-info-tile-body';
      renderInlineMathText(p, item.body);
      tile.appendChild(p);
    }

    grid.appendChild(tile);
  });

  body.appendChild(grid);
  return card;
}

/* ── 10. Tabbed Code Comparison ─────────────────────────────────────────── */

export function buildCodeCompareCard(spec) {
  const { card, body } = createShell('code', spec.title, `${spec.tabs.length} Versions`);
  let active = 0;

  const tabBar = document.createElement('div');
  tabBar.className = 'nsx-code-tabs';
  tabBar.setAttribute('role', 'tablist');

  const codeWrap = document.createElement('div');
  codeWrap.className = 'nsx-code-card';
  const codeHeader = document.createElement('div');
  codeHeader.className = 'nsx-code-header';
  const langSpan = document.createElement('span');
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'nsx-code-copy-btn';
  copyBtn.innerHTML = '<span class="material-symbols-rounded">content_copy</span><span>Copy</span>';
  codeHeader.append(langSpan, copyBtn);

  const pre = document.createElement('pre');
  const codeEl = document.createElement('code');
  pre.appendChild(codeEl);
  codeWrap.append(codeHeader, pre);

  const noteEl = document.createElement('p');
  noteEl.className = 'nsx-step-note';

  const tabBtns = spec.tabs.map((t, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nsx-code-tab-btn';
    b.textContent = t.label;
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => { active = idx; render(); });
    tabBar.appendChild(b);
    return b;
  });

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(spec.tabs[active].code);
      copyBtn.innerHTML = '<span class="material-symbols-rounded">check</span><span>Copied</span>';
      setTimeout(() => {
        copyBtn.innerHTML = '<span class="material-symbols-rounded">content_copy</span><span>Copy</span>';
      }, 1600);
    } catch (_) {}
  });

  const render = () => {
    const tab = spec.tabs[active];
    tabBtns.forEach((b, i) => {
      b.classList.toggle('active', i === active);
      b.setAttribute('aria-selected', String(i === active));
    });
    langSpan.textContent = tab.language;
    codeEl.className = `language-${tab.language}`;
    codeEl.textContent = tab.code;
    if (window.hljs) {
      try { window.hljs.highlightElement(codeEl); } catch (_) {}
    }
    if (tab.note) {
      noteEl.hidden = false;
      renderInlineMathText(noteEl, tab.note);
    } else {
      noteEl.hidden = true;
    }
  };

  body.append(tabBar, codeWrap, noteEl);
  render();
  return card;
}

/* ── 11. Labelled Interactive Scientific Diagram ────────────────────────── */

export function buildDiagramCard(spec) {
  const { card, body } = createShell('biotech', spec.title, `${spec.parts.length} Parts`);
  let activeIdx = 0;

  if (spec.subtitle) {
    const sub = document.createElement('p');
    sub.className = 'nsx-ic-summary';
    renderInlineMathText(sub, spec.subtitle);
    body.appendChild(sub);
  }

  const layout = document.createElement('div');
  layout.className = 'nsx-diagram-interactive-layout';

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 420 260');
  svg.setAttribute('class', 'nsx-labelled-svg');

  const detailBox = document.createElement('div');
  detailBox.className = 'nsx-diagram-detail-box';

  const partsList = document.createElement('div');
  partsList.className = 'nsx-diagram-parts-list';

  // Auto-assign coordinates if AI omitted x/y
  const positioned = spec.parts.map((p, idx) => {
    const cols = Math.min(3, Math.max(2, Math.ceil(Math.sqrt(spec.parts.length))));
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const totalRows = Math.ceil(spec.parts.length / cols);
    const autoX = 18 + (col + 0.5) * (64 / cols);
    const autoY = 18 + (row + 0.5) * (64 / Math.max(1, totalRows));
    return {
      ...p,
      cx: ((p.x ?? autoX) / 100) * 420,
      cy: ((p.y ?? autoY) / 100) * 260
    };
  });

  const renderSvg = () => {
    const ns = 'http://www.w3.org/2000/svg';
    const els = [];

    // Outer schematic boundary
    const frame = document.createElementNS(ns, 'rect');
    frame.setAttribute('x', '24');
    frame.setAttribute('y', '20');
    frame.setAttribute('width', '372');
    frame.setAttribute('height', '220');
    frame.setAttribute('rx', spec.diagramType === 'cell' ? '96' : '16');
    frame.setAttribute('class', 'nsx-svg-frame');
    els.push(frame);

    // Connect sequential parts with subtle dashed guide lines for process/cycle diagrams
    if (spec.diagramType === 'process' || spec.diagramType === 'cycle') {
      for (let i = 0; i < positioned.length - 1; i++) {
        const line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', String(positioned[i].cx));
        line.setAttribute('y1', String(positioned[i].cy));
        line.setAttribute('x2', String(positioned[i + 1].cx));
        line.setAttribute('y2', String(positioned[i + 1].cy));
        line.setAttribute('class', 'nsx-svg-connector');
        els.push(line);
      }
    }

    positioned.forEach((p, idx) => {
      const g = document.createElementNS(ns, 'g');
      g.setAttribute('class', `nsx-svg-hotspot ${idx === activeIdx ? 'active' : ''}`);
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', p.label);

      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('cx', String(p.cx));
      circle.setAttribute('cy', String(p.cy));
      circle.setAttribute('r', idx === activeIdx ? '17' : '14');
      circle.setAttribute('class', 'nsx-svg-node');

      const num = document.createElementNS(ns, 'text');
      num.setAttribute('x', String(p.cx));
      num.setAttribute('y', String(p.cy + 4));
      num.setAttribute('text-anchor', 'middle');
      num.setAttribute('class', 'nsx-svg-node-num');
      num.textContent = String(idx + 1);

      const lbl = document.createElementNS(ns, 'text');
      lbl.setAttribute('x', String(p.cx));
      lbl.setAttribute('y', String(p.cy + 30));
      lbl.setAttribute('text-anchor', 'middle');
      lbl.setAttribute('class', 'nsx-svg-node-label');
      lbl.textContent = p.label.slice(0, 20);

      g.append(circle, num, lbl);
      g.addEventListener('click', () => { activeIdx = idx; update(); });
      g.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activeIdx = idx; update(); }
      });
      els.push(g);
    });

    svg.replaceChildren(...els);
  };

  const chipBtns = positioned.map((p, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nsx-diagram-chip';
    btn.textContent = `${idx + 1}. ${p.label}`;
    btn.addEventListener('click', () => { activeIdx = idx; update(); });
    partsList.appendChild(btn);
    return btn;
  });

  const update = () => {
    const part = positioned[activeIdx];
    renderSvg();
    chipBtns.forEach((b, i) => b.classList.toggle('active', i === activeIdx));

    const h = document.createElement('h4');
    h.className = 'nsx-tl-detail-title';
    h.textContent = `${activeIdx + 1}. ${part.label}`;
    const children = [h];
    if (part.role) {
      const role = document.createElement('span');
      role.className = 'nsx-ic-pill';
      role.textContent = part.role;
      children.push(role);
    }
    const desc = document.createElement('p');
    desc.className = 'nsx-ic-prose';
    renderInlineMathText(desc, part.description);
    children.push(desc);
    detailBox.replaceChildren(...children);

    emitInteraction(card, {
      componentType: 'diagram',
      title: spec.title,
      stateSummary: `Inspecting part "${part.label}": ${part.role || part.description.slice(0, 80)}`
    });
  };

  layout.append(svg, detailBox);
  body.append(partsList, layout);
  update();
  return card;
}

/* ── 12. Interactive Science & Math Simulations ─────────────────────────── */

export function buildSimulationCard(spec) {
  const { card, body } = createShell('science', spec.title, 'Interactive Model');
  const simWrap = document.createElement('div');
  simWrap.className = 'nsx-sim-wrap';

  switch (spec.simType) {
    case 'ohms_law':
      renderOhmsLawSim(simWrap, spec, card);
      break;
    case 'kinematics':
      renderKinematicsSim(simWrap, spec, card);
      break;
    case 'optics':
      renderOpticsSim(simWrap, spec, card);
      break;
    case 'projectile':
      renderProjectileSim(simWrap, spec, card);
      break;
    case 'wave':
      renderWaveSim(simWrap, spec, card);
      break;
    case 'atom':
      renderAtomSim(simWrap, spec, card);
      break;
    case 'chemical_equation':
      renderChemicalEquationSim(simWrap, spec, card);
      break;
    case 'periodic_table':
      renderPeriodicTableSim(simWrap, spec, card);
      break;
    case 'trigonometry':
      renderTrigonometrySim(simWrap, spec, card);
      break;
    case 'geometry':
      renderGeometrySim(simWrap, spec, card);
      break;
    default:
      break;
  }

  const disclaimer = document.createElement('p');
  disclaimer.className = 'nsx-sim-disclaimer';
  disclaimer.textContent = spec.disclaimer;

  body.append(simWrap, disclaimer);
  return card;
}

function makeSliderControl(label, min, max, step, initial, unit, onChange) {
  const row = document.createElement('label');
  row.className = 'nsx-slider-row';

  const top = document.createElement('div');
  top.className = 'nsx-slider-top';
  const lbl = document.createElement('span');
  lbl.textContent = label;
  const valSpan = document.createElement('strong');
  valSpan.textContent = `${initial}${unit ? ` ${unit}` : ''}`;
  top.append(lbl, valSpan);

  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(initial);
  input.addEventListener('input', () => {
    const v = Number(input.value);
    valSpan.textContent = `${v}${unit ? ` ${unit}` : ''}`;
    onChange(v);
  });

  row.append(top, input);
  return row;
}

function makeReadoutGrid(items) {
  const grid = document.createElement('div');
  grid.className = 'nsx-sim-readouts';
  const els = {};
  for (const it of items) {
    const box = document.createElement('div');
    box.className = 'nsx-sim-stat';
    const k = document.createElement('span');
    k.textContent = it.label;
    const v = document.createElement('strong');
    v.textContent = it.value || '—';
    box.append(k, v);
    grid.appendChild(box);
    els[it.key] = v;
  }
  return { grid, els };
}

function renderOhmsLawSim(container, spec, card) {
  let V = Number(spec.params?.voltage ?? 12);
  let R = Number(spec.params?.resistance ?? 4);
  if (!Number.isFinite(V) || V < 1) V = 12;
  if (!Number.isFinite(R) || R < 1) R = 4;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 380 170');
  svg.setAttribute('class', 'nsx-sim-svg');

  const { grid, els } = makeReadoutGrid([
    { key: 'I', label: 'Current (I = V / R)' },
    { key: 'P', label: 'Power (P = V × I)' },
    { key: 'eq', label: 'Ohm\'s Law' }
  ]);

  const controls = document.createElement('div');
  controls.className = 'nsx-sim-controls';

  const update = () => {
    const I = V / R;
    const P = V * I;
    els.I.textContent = `${I.toFixed(2)} A`;
    els.P.textContent = `${P.toFixed(2)} W`;
    els.eq.textContent = `${V} V = ${I.toFixed(2)} A × ${R} Ω`;

    const glowOpacity = Math.min(1, Math.max(0.12, I / 6));
    const speedLabel = I >= 3 ? 'High' : I >= 1 ? 'Moderate' : 'Low';
    svg.innerHTML = `
      <rect x="40" y="28" width="300" height="114" rx="14" fill="none" stroke="currentColor" stroke-opacity="0.35" stroke-width="3"/>
      <rect x="26" y="65" width="28" height="40" rx="6" fill="#6d4bd1"/>
      <text x="40" y="90" text-anchor="middle" fill="#fff" font-size="11" font-weight="700">${V}V</text>
      <rect x="145" y="16" width="90" height="24" rx="6" fill="#0891b2"/>
      <text x="190" y="32" text-anchor="middle" fill="#fff" font-size="11" font-weight="700">R = ${R} Ω</text>
      <circle cx="340" cy="85" r="20" fill="#f59e0b" fill-opacity="${glowOpacity}" stroke="#f59e0b" stroke-width="2"/>
      <text x="340" y="89" text-anchor="middle" fill="currentColor" font-size="10" font-weight="700">Load</text>
      <text x="190" y="132" text-anchor="middle" fill="currentColor" font-size="12" font-weight="600">I = ${I.toFixed(2)} A (${speedLabel} flow)</text>
    `;
    emitInteraction(card, {
      componentType: 'simulation',
      title: spec.title,
      stateSummary: `Ohm's Law adjusted to V=${V}V, R=${R}Ω -> I=${I.toFixed(2)}A, P=${P.toFixed(2)}W`
    });
  };

  controls.append(
    makeSliderControl('Voltage (V)', 1, 24, 1, V, 'V', val => { V = val; update(); }),
    makeSliderControl('Resistance (R)', 1, 50, 1, R, 'Ω', val => { R = val; update(); })
  );

  container.append(svg, grid, controls);
  update();
}

function renderKinematicsSim(container, spec, card) {
  let v0 = Number(spec.params?.v0 ?? 4);
  let a = Number(spec.params?.a ?? 2);
  let t = Number(spec.params?.t ?? 5);

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 400 180');
  svg.setAttribute('class', 'nsx-sim-svg');

  const { grid, els } = makeReadoutGrid([
    { key: 'v', label: 'Velocity v = v₀ + at' },
    { key: 's', label: 'Displacement s = v₀t + ½at²' }
  ]);

  const controls = document.createElement('div');
  controls.className = 'nsx-sim-controls';

  const update = () => {
    const v = v0 + a * t;
    const s = v0 * t + 0.5 * a * t * t;
    els.v.textContent = `${v.toFixed(2)} m/s`;
    els.s.textContent = `${s.toFixed(2)} m`;

    const pts = [];
    const maxT = Math.max(1, t);
    const vals = [];
    for (let i = 0; i <= 30; i++) {
      const ti = (i / 30) * maxT;
      vals.push(v0 * ti + 0.5 * a * ti * ti);
    }
    const minY = Math.min(0, ...vals);
    const maxY = Math.max(1, ...vals);
    const spanY = Math.max(1, maxY - minY);

    for (let i = 0; i <= 30; i++) {
      const px = 40 + (i / 30) * 330;
      const py = 150 - ((vals[i] - minY) / spanY) * 120;
      pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
    }

    svg.innerHTML = `
      <line x1="40" y1="25" x2="40" y2="155" stroke="currentColor" stroke-opacity="0.35"/>
      <line x1="40" y1="150" x2="375" y2="150" stroke="currentColor" stroke-opacity="0.35"/>
      <polyline fill="none" stroke="#8b6ef3" stroke-width="3" points="${pts.join(' ')}"/>
      <text x="205" y="172" text-anchor="middle" fill="currentColor" font-size="11">Time t (0 to ${t} s) — Position-Time Curve</text>
    `;
    emitInteraction(card, {
      componentType: 'simulation',
      title: spec.title,
      stateSummary: `Kinematics: v0=${v0} m/s, a=${a} m/s², t=${t} s -> v=${v.toFixed(2)} m/s, s=${s.toFixed(2)} m`
    });
  };

  controls.append(
    makeSliderControl('Initial Velocity (v₀)', -15, 20, 1, v0, 'm/s', val => { v0 = val; update(); }),
    makeSliderControl('Acceleration (a)', -10, 10, 0.5, a, 'm/s²', val => { a = val; update(); }),
    makeSliderControl('Time (t)', 1, 12, 0.5, t, 's', val => { t = val; update(); })
  );

  container.append(svg, grid, controls);
  update();
}

function renderOpticsSim(container, spec, card) {
  let f = Number(spec.params?.f ?? 50);
  let u = Number(spec.params?.u ?? 110);

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 420 190');
  svg.setAttribute('class', 'nsx-sim-svg');

  const { grid, els } = makeReadoutGrid([
    { key: 'v', label: 'Image Distance (v)' },
    { key: 'm', label: 'Magnification (m)' },
    { key: 'nature', label: 'Image Nature' }
  ]);

  const controls = document.createElement('div');
  controls.className = 'nsx-sim-controls';

  const update = () => {
    const cx = 210;
    const cy = 95;
    const objH = 38;
    const objX = cx - u;
    const denom = u - f;
    const v = Math.abs(denom) < 0.5 ? 9999 : (f * u) / denom;
    const m = -v / u;
    const imgH = Math.max(-75, Math.min(75, objH * m));
    const imgX = Math.max(20, Math.min(400, cx + v));

    els.v.textContent = Math.abs(v) > 900 ? '∞ (at infinity)' : `${v.toFixed(1)} units`;
    els.m.textContent = Math.abs(v) > 900 ? '∞' : `${m.toFixed(2)}×`;
    els.nature.textContent = Math.abs(v) > 900
      ? 'Rays parallel (at infinity)'
      : v > 0
        ? `Real, Inverted, ${Math.abs(m) > 1 ? 'Magnified' : Math.abs(m) < 0.98 ? 'Diminished' : 'Same size'}`
        : 'Virtual, Erect, Magnified';

    svg.innerHTML = `
      <line x1="15" y1="${cy}" x2="405" y2="${cy}" stroke="currentColor" stroke-opacity="0.35" stroke-dasharray="4 4"/>
      <ellipse cx="${cx}" cy="${cy}" rx="8" ry="70" fill="#8b6ef3" fill-opacity="0.22" stroke="#8b6ef3" stroke-width="2"/>
      <circle cx="${cx - f}" cy="${cy}" r="3.5" fill="#f59e0b"/>
      <text x="${cx - f}" y="${cy + 15}" text-anchor="middle" fill="currentColor" font-size="10">F</text>
      <circle cx="${cx + f}" cy="${cy}" r="3.5" fill="#f59e0b"/>
      <text x="${cx + f}" y="${cy + 15}" text-anchor="middle" fill="currentColor" font-size="10">F'</text>
      <line x1="${objX}" y1="${cy}" x2="${objX}" y2="${cy - objH}" stroke="#0891b2" stroke-width="3"/>
      <text x="${objX}" y="${cy + 15}" text-anchor="middle" fill="#0891b2" font-size="10">Object</text>
      ${Math.abs(v) <= 900 ? `
        <line x1="${objX}" y1="${cy - objH}" x2="${cx}" y2="${cy - objH}" stroke="#16a34a" stroke-width="1.5"/>
        <line x1="${cx}" y1="${cy - objH}" x2="${imgX}" y2="${cy - imgH}" stroke="#16a34a" stroke-width="1.5"/>
        <line x1="${objX}" y1="${cy - objH}" x2="${imgX}" y2="${cy - imgH}" stroke="#ec4899" stroke-width="1.5"/>
        <line x1="${imgX}" y1="${cy}" x2="${imgX}" y2="${cy - imgH}" stroke="#ec4899" stroke-width="3"/>
        <text x="${imgX}" y="${cy + (imgH < 0 ? -8 : 15)}" text-anchor="middle" fill="#ec4899" font-size="10">Image</text>
      ` : ''}
    `;

    emitInteraction(card, {
      componentType: 'simulation',
      title: spec.title,
      stateSummary: `Convex lens: f=${f}, u=${u} -> ${els.nature.textContent}`
    });
  };

  controls.append(
    makeSliderControl('Focal Length (f)', 25, 80, 5, f, 'units', val => { f = val; update(); }),
    makeSliderControl('Object Distance (u)', 20, 170, 5, u, 'units', val => { u = val; update(); })
  );

  container.append(svg, grid, controls);
  update();
}

function renderProjectileSim(container, spec, card) {
  let v0 = Number(spec.params?.v0 ?? 25);
  let angle = Number(spec.params?.angle ?? 45);
  const g = 9.81;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 400 175');
  svg.setAttribute('class', 'nsx-sim-svg');

  const { grid, els } = makeReadoutGrid([
    { key: 'R', label: 'Range (R)' },
    { key: 'H', label: 'Max Height (H)' },
    { key: 'T', label: 'Time of Flight (T)' }
  ]);

  const controls = document.createElement('div');
  controls.className = 'nsx-sim-controls';

  const update = () => {
    const rad = (angle * Math.PI) / 180;
    const T = (2 * v0 * Math.sin(rad)) / g;
    const H = (v0 * v0 * Math.sin(rad) * Math.sin(rad)) / (2 * g);
    const R = (v0 * v0 * Math.sin(2 * rad)) / g;

    els.R.textContent = `${R.toFixed(1)} m`;
    els.H.textContent = `${H.toFixed(1)} m`;
    els.T.textContent = `${T.toFixed(2)} s`;

    const maxScale = Math.max(40, R, H * 2.5);
    const pts = [];
    for (let i = 0; i <= 32; i++) {
      const ti = (i / 32) * T;
      const x = v0 * Math.cos(rad) * ti;
      const y = v0 * Math.sin(rad) * ti - 0.5 * g * ti * ti;
      const px = 30 + (x / maxScale) * 340;
      const py = 150 - (y / maxScale) * 180;
      pts.push(`${px.toFixed(1)},${Math.max(15, py).toFixed(1)}`);
    }

    svg.innerHTML = `
      <line x1="25" y1="150" x2="380" y2="150" stroke="currentColor" stroke-opacity="0.35"/>
      <polyline fill="none" stroke="#0891b2" stroke-width="3" points="${pts.join(' ')}"/>
      <text x="200" y="168" text-anchor="middle" fill="currentColor" font-size="11">Trajectory (g = 9.81 m/s²)</text>
    `;
  };

  controls.append(
    makeSliderControl('Launch Speed (v₀)', 10, 45, 1, v0, 'm/s', val => { v0 = val; update(); }),
    makeSliderControl('Launch Angle (θ)', 15, 80, 1, angle, '°', val => { angle = val; update(); })
  );

  container.append(svg, grid, controls);
  update();
}

function renderWaveSim(container, spec) {
  let freq = Number(spec.params?.frequency ?? 2);
  let amp = Number(spec.params?.amplitude ?? 35);

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 400 160');
  svg.setAttribute('class', 'nsx-sim-svg');

  const { grid, els } = makeReadoutGrid([
    { key: 'f', label: 'Frequency (f)' },
    { key: 'T', label: 'Period (T = 1/f)' },
    { key: 'A', label: 'Amplitude (A)' }
  ]);

  const controls = document.createElement('div');
  controls.className = 'nsx-sim-controls';

  const update = () => {
    els.f.textContent = `${freq.toFixed(1)} Hz`;
    els.T.textContent = `${(1 / freq).toFixed(2)} s`;
    els.A.textContent = `${amp} units`;

    const pts = [];
    for (let x = 0; x <= 360; x += 4) {
      const y = 80 - amp * Math.sin((x / 360) * freq * Math.PI * 2);
      pts.push(`${20 + x},${y.toFixed(1)}`);
    }
    svg.innerHTML = `
      <line x1="20" y1="80" x2="380" y2="80" stroke="currentColor" stroke-opacity="0.3" stroke-dasharray="4 4"/>
      <polyline fill="none" stroke="#ec4899" stroke-width="3" points="${pts.join(' ')}"/>
    `;
  };

  controls.append(
    makeSliderControl('Frequency (f)', 0.5, 6, 0.5, freq, 'Hz', val => { freq = val; update(); }),
    makeSliderControl('Amplitude (A)', 10, 60, 2, amp, 'px', val => { amp = val; update(); })
  );

  container.append(svg, grid, controls);
  update();
}

const ELEMENTS_18 = [
  { z: 1, sym: 'H', name: 'Hydrogen', mass: 1, n: 0 },
  { z: 2, sym: 'He', name: 'Helium', mass: 4, n: 2 },
  { z: 3, sym: 'Li', name: 'Lithium', mass: 7, n: 4 },
  { z: 4, sym: 'Be', name: 'Beryllium', mass: 9, n: 5 },
  { z: 5, sym: 'B', name: 'Boron', mass: 11, n: 6 },
  { z: 6, sym: 'C', name: 'Carbon', mass: 12, n: 6 },
  { z: 7, sym: 'N', name: 'Nitrogen', mass: 14, n: 7 },
  { z: 8, sym: 'O', name: 'Oxygen', mass: 16, n: 8 },
  { z: 9, sym: 'F', name: 'Fluorine', mass: 19, n: 10 },
  { z: 10, sym: 'Ne', name: 'Neon', mass: 20, n: 10 },
  { z: 11, sym: 'Na', name: 'Sodium', mass: 23, n: 12 },
  { z: 12, sym: 'Mg', name: 'Magnesium', mass: 24, n: 12 },
  { z: 13, sym: 'Al', name: 'Aluminium', mass: 27, n: 14 },
  { z: 14, sym: 'Si', name: 'Silicon', mass: 28, n: 14 },
  { z: 15, sym: 'P', name: 'Phosphorus', mass: 31, n: 16 },
  { z: 16, sym: 'S', name: 'Sulfur', mass: 32, n: 16 },
  { z: 17, sym: 'Cl', name: 'Chlorine', mass: 35.5, n: 18 },
  { z: 18, sym: 'Ar', name: 'Argon', mass: 40, n: 22 }
];

function renderAtomSim(container, spec, card) {
  let z = Math.max(1, Math.min(18, Number(spec.params?.atomicNumber ?? 6) || 6));

  const selector = document.createElement('select');
  selector.className = 'nsx-sim-select';
  ELEMENTS_18.forEach(el => {
    const opt = document.createElement('option');
    opt.value = String(el.z);
    opt.textContent = `${el.z} — ${el.name} (${el.sym})`;
    if (el.z === z) opt.selected = true;
    selector.appendChild(opt);
  });

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 240 220');
  svg.setAttribute('class', 'nsx-sim-svg nsx-sim-svg-square');

  const { grid, els } = makeReadoutGrid([
    { key: 'shells', label: 'Shell Config (K, L, M)' },
    { key: 'valence', label: 'Valence Electrons' },
    { key: 'particles', label: 'Nucleus' }
  ]);

  const update = () => {
    const el = ELEMENTS_18[z - 1];
    const k = Math.min(2, z);
    const l = Math.min(8, Math.max(0, z - 2));
    const m = Math.max(0, z - 10);
    const shells = [k, l, m].filter(c => c > 0);
    const valence = shells[shells.length - 1];

    els.shells.textContent = shells.join(', ');
    els.valence.textContent = String(valence);
    els.particles.textContent = `${z}p⁺, ${el.n}n⁰, ${z}e⁻`;

    const radii = [38, 64, 90];
    let svgInner = `<circle cx="120" cy="110" r="18" fill="#6d4bd1"/><text x="120" y="115" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">${el.sym}</text>`;
    shells.forEach((count, sIdx) => {
      const r = radii[sIdx];
      svgInner += `<circle cx="120" cy="110" r="${r}" fill="none" stroke="currentColor" stroke-opacity="0.28" stroke-dasharray="3 3"/>`;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 - Math.PI / 2;
        const ex = 120 + r * Math.cos(ang);
        const ey = 110 + r * Math.sin(ang);
        svgInner += `<circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="4.5" fill="#0891b2"/>`;
      }
    });
    svg.innerHTML = svgInner;

    emitInteraction(card, {
      componentType: 'simulation',
      title: spec.title,
      stateSummary: `Inspecting Bohr atom ${el.name} (Z=${z}, shells=${shells.join(',')})`
    });
  };

  selector.addEventListener('change', () => { z = Number(selector.value); update(); });
  container.append(selector, svg, grid);
  update();
}

function renderChemicalEquationSim(container, spec) {
  const reactants = Array.isArray(spec.params?.reactants) && spec.params.reactants.length
    ? spec.params.reactants
    : [{ formula: 'H2', atoms: { H: 2 }, target: 2 }, { formula: 'O2', atoms: { O: 2 }, target: 1 }];
  const products = Array.isArray(spec.params?.products) && spec.params.products.length
    ? spec.params.products
    : [{ formula: 'H2O', atoms: { H: 2, O: 1 }, target: 2 }];

  const rCoeffs = reactants.map(() => 1);
  const pCoeffs = products.map(() => 1);

  const eqRow = document.createElement('div');
  eqRow.className = 'nsx-chem-eq-row';

  const status = document.createElement('div');
  status.className = 'nsx-chem-status';

  const autoBtn = document.createElement('button');
  autoBtn.type = 'button';
  autoBtn.className = 'nsx-ic-btn';
  autoBtn.textContent = 'Show Balanced';
  autoBtn.addEventListener('click', () => {
    reactants.forEach((r, i) => { if (Number.isFinite(Number(r.target))) rCoeffs[i] = Number(r.target); });
    products.forEach((p, i) => { if (Number.isFinite(Number(p.target))) pCoeffs[i] = Number(p.target); });
    render();
  });

  const render = () => {
    eqRow.replaceChildren();
    const makeTerm = (item, arr, idx) => {
      const box = document.createElement('div');
      box.className = 'nsx-chem-term';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'nsx-chem-step';
      minus.textContent = '−';
      minus.addEventListener('click', () => { if (arr[idx] > 1) { arr[idx]--; render(); } });

      const coeff = document.createElement('strong');
      coeff.textContent = String(arr[idx]);

      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'nsx-chem-step';
      plus.textContent = '+';
      plus.addEventListener('click', () => { if (arr[idx] < 12) { arr[idx]++; render(); } });

      const fSpan = document.createElement('span');
      fSpan.className = 'nsx-chem-formula';
      fSpan.textContent = item.formula;

      box.append(minus, coeff, plus, fSpan);
      return box;
    };

    reactants.forEach((r, i) => {
      if (i > 0) eqRow.appendChild(Object.assign(document.createElement('span'), { textContent: '+' }));
      eqRow.appendChild(makeTerm(r, rCoeffs, i));
    });
    eqRow.appendChild(Object.assign(document.createElement('span'), { textContent: '→', className: 'nsx-chem-arrow' }));
    products.forEach((p, i) => {
      if (i > 0) eqRow.appendChild(Object.assign(document.createElement('span'), { textContent: '+' }));
      eqRow.appendChild(makeTerm(p, pCoeffs, i));
    });

    const leftCounts = {};
    const rightCounts = {};
    reactants.forEach((r, i) => {
      for (const [el, cnt] of Object.entries(r.atoms || {})) {
        leftCounts[el] = (leftCounts[el] || 0) + Number(cnt) * rCoeffs[i];
      }
    });
    products.forEach((p, i) => {
      for (const [el, cnt] of Object.entries(p.atoms || {})) {
        rightCounts[el] = (rightCounts[el] || 0) + Number(cnt) * pCoeffs[i];
      }
    });

    const allEls = Array.from(new Set([...Object.keys(leftCounts), ...Object.keys(rightCounts)]));
    const balanced = allEls.length > 0 && allEls.every(el => (leftCounts[el] || 0) === (rightCounts[el] || 0));

    const summary = allEls.map(el => `${el}: ${leftCounts[el] || 0} vs ${rightCounts[el] || 0}`).join('  |  ');
    status.className = `nsx-chem-status ${balanced ? 'balanced' : 'unbalanced'}`;
    status.textContent = `${balanced ? 'Balanced! ' : 'Not balanced yet — '}${summary}`;
  };

  container.append(eqRow, status, autoBtn);
  render();
}

function renderPeriodicTableSim(container) {
  let selectedZ = 6;
  const grid = document.createElement('div');
  grid.className = 'nsx-pt-grid';
  const info = document.createElement('div');
  info.className = 'nsx-tl-detail';

  const btns = ELEMENTS_18.map(el => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nsx-pt-cell';
    b.innerHTML = `<small>${el.z}</small><strong>${el.sym}</strong>`;
    b.addEventListener('click', () => { selectedZ = el.z; update(); });
    grid.appendChild(b);
    return b;
  });

  const update = () => {
    const el = ELEMENTS_18[selectedZ - 1];
    btns.forEach((b, i) => b.classList.toggle('active', i + 1 === selectedZ));
    info.innerHTML = '';
    const h = document.createElement('h4');
    h.className = 'nsx-tl-detail-title';
    h.textContent = `${el.name} (${el.sym}) — Atomic Number ${el.z}`;
    const p = document.createElement('p');
    p.className = 'nsx-ic-prose';
    p.textContent = `Atomic Mass: ~${el.mass} u | Protons: ${el.z} | Neutrons: ~${el.n} | Electrons: ${el.z}`;
    info.append(h, p);
  };

  container.append(grid, info);
  update();
}

function renderTrigonometrySim(container, spec) {
  let deg = Number(spec.params?.angle ?? 45);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 240 220');
  svg.setAttribute('class', 'nsx-sim-svg nsx-sim-svg-square');

  const { grid, els } = makeReadoutGrid([
    { key: 'sin', label: 'sin(θ)' },
    { key: 'cos', label: 'cos(θ)' },
    { key: 'tan', label: 'tan(θ)' }
  ]);

  const controls = document.createElement('div');
  controls.className = 'nsx-sim-controls';

  const update = () => {
    const rad = (deg * Math.PI) / 180;
    const s = Math.sin(rad);
    const c = Math.cos(rad);
    els.sin.textContent = s.toFixed(3);
    els.cos.textContent = c.toFixed(3);
    els.tan.textContent = Math.abs(c) < 0.001 ? 'Undefined' : Math.tan(rad).toFixed(3);

    const cx = 120, cy = 110, r = 78;
    const px = cx + r * c;
    const py = cy - r * s;
    svg.innerHTML = `
      <line x1="20" y1="${cy}" x2="220" y2="${cy}" stroke="currentColor" stroke-opacity="0.3"/>
      <line x1="${cx}" y1="15" x2="${cx}" y2="205" stroke="currentColor" stroke-opacity="0.3"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="currentColor" stroke-opacity="0.4"/>
      <line x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${cy}" stroke="#0891b2" stroke-width="3"/>
      <line x1="${px.toFixed(1)}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#ec4899" stroke-width="3"/>
      <line x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#8b6ef3" stroke-width="2.5"/>
      <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="5" fill="#8b6ef3"/>
    `;
  };

  controls.append(makeSliderControl('Angle (θ)', 0, 360, 5, deg, '°', val => { deg = val; update(); }));
  container.append(svg, grid, controls);
  update();
}

function renderGeometrySim(container, spec) {
  let base = Number(spec.params?.base ?? 6);
  let height = Number(spec.params?.height ?? 4);

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 320 180');
  svg.setAttribute('class', 'nsx-sim-svg');

  const { grid, els } = makeReadoutGrid([
    { key: 'area', label: 'Area (½ × b × h)' },
    { key: 'hyp', label: 'Hypotenuse (√(b²+h²))' },
    { key: 'perim', label: 'Perimeter' }
  ]);

  const controls = document.createElement('div');
  controls.className = 'nsx-sim-controls';

  const update = () => {
    const area = 0.5 * base * height;
    const hyp = Math.sqrt(base * base + height * height);
    const perim = base + height + hyp;
    els.area.textContent = `${area.toFixed(2)} sq units`;
    els.hyp.textContent = `${hyp.toFixed(2)} units`;
    els.perim.textContent = `${perim.toFixed(2)} units`;

    const w = Math.min(220, base * 18);
    const h = Math.min(120, height * 12);
    const x0 = 50, y0 = 150;
    svg.innerHTML = `
      <polygon points="${x0},${y0} ${x0 + w},${y0} ${x0},${y0 - h}" fill="#8b6ef3" fill-opacity="0.2" stroke="#8b6ef3" stroke-width="2.5"/>
      <text x="${x0 + w / 2}" y="${y0 + 16}" text-anchor="middle" fill="currentColor" font-size="11">b = ${base}</text>
      <text x="${x0 - 16}" y="${y0 - h / 2}" text-anchor="middle" fill="currentColor" font-size="11">h = ${height}</text>
    `;
  };

  controls.append(
    makeSliderControl('Base (b)', 2, 12, 0.5, base, 'units', val => { base = val; update(); }),
    makeSliderControl('Height (h)', 2, 10, 0.5, height, 'units', val => { height = val; update(); })
  );

  container.append(svg, grid, controls);
  update();
}
