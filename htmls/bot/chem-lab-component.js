/**
 * NeoMind Virtual Chemistry Laboratory — Three Synchronized Experiment Views
 * Uses a shared experiment-state controller so Lab View, Molecular View,
 * Equation View, and the Reaction Timeline remain 100% synchronized.
 */

import { emitInteraction } from './interactive-components.js';
import { createChemLabController } from './chem-lab-data.js';

export function buildChemLabCard(spec) {
  if (spec.mode === 'safe_conceptual') {
    return buildSafeConceptualLabCard(spec);
  }

  const rxn = spec.reaction;
  const controller = createChemLabController(rxn);
  const card = document.createElement('section');
  card.className = 'nsx-visual-card nsx-chem-lab-card';

  // Header
  const header = document.createElement('div');
  header.className = 'nsx-visual-header';
  const titleEl = document.createElement('div');
  titleEl.className = 'nsx-visual-title';
  titleEl.innerHTML = `<span class="material-symbols-rounded">science</span>`;
  const titleSpan = document.createElement('span');
  titleSpan.textContent = `Virtual Chemistry Lab — ${rxn.title}`;
  titleEl.appendChild(titleSpan);

  const badge = document.createElement('span');
  badge.className = 'nsx-ic-badge';
  badge.textContent = 'Virtual Lab';
  header.append(titleEl, badge);

  const body = document.createElement('div');
  body.className = 'nsx-visual-body nsx-cl-body';

  // Shared Experiment Progress Indicator
  const progressRow = document.createElement('div');
  progressRow.className = 'nsx-cl-progress-row';
  const phaseBadge = document.createElement('span');
  phaseBadge.className = 'nsx-ic-pill';
  const progressTrack = document.createElement('div');
  progressTrack.className = 'nsx-progress-track nsx-cl-progress-track';
  const progressFill = document.createElement('div');
  progressFill.className = 'nsx-progress-fill';
  progressTrack.appendChild(progressFill);
  const progressPct = document.createElement('span');
  progressPct.className = 'nsx-ic-counter';
  progressRow.append(phaseBadge, progressTrack, progressPct);

  // Top Controls: View Switcher + Playback + View Tools
  const topBar = document.createElement('div');
  topBar.className = 'nsx-cl-topbar';

  const viewTabs = document.createElement('div');
  viewTabs.className = 'nsx-cl-view-tabs';
  viewTabs.setAttribute('role', 'tablist');
  const views = [
    { id: 'lab', label: 'Lab View', icon: 'experiment' },
    { id: 'molecular', label: 'Molecular View', icon: 'grain' },
    { id: 'equation', label: 'Equation View', icon: 'functions' }
  ];
  const viewTabBtns = views.map(v => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nsx-cl-tab';
    b.setAttribute('role', 'tab');
    b.innerHTML = `<span class="material-symbols-rounded">${v.icon}</span><span>${v.label}</span>`;
    b.addEventListener('click', () => {
      controller.setView(v.id);
      const st = controller.getState();
      emitInteraction(card, {
        componentType: 'chem-lab',
        title: rxn.title,
        stateSummary: `Switched Virtual Chemistry Lab to ${v.label} (Stage ${st.stageIndex + 1}: ${rxn.stages[st.stageIndex].title})`
      });
    });
    viewTabs.appendChild(b);
    return { id: v.id, btn: b };
  });

  const toolGroup = document.createElement('div');
  toolGroup.className = 'nsx-cl-tools';
  const angleBtn = makeTool('3d_rotation', 'Angle');
  const zoomOutBtn = makeTool('zoom_out', '');
  const zoomInBtn = makeTool('zoom_in', '');
  const rotateBtn = makeTool('rotate_right', 'Rotate');
  const playBtn = makeTool('play_arrow', 'Play');
  const restartBtn = makeTool('replay', 'Restart');
  toolGroup.append(angleBtn, zoomOutBtn, zoomInBtn, rotateBtn, playBtn, restartBtn);
  topBar.append(viewTabs, toolGroup);

  // Viewport Panels
  const stageArea = document.createElement('div');
  stageArea.className = 'nsx-cl-stage-area';

  const labPane = document.createElement('div');
  labPane.className = 'nsx-cl-pane';
  const molPane = document.createElement('div');
  molPane.className = 'nsx-cl-pane';
  const eqPane = document.createElement('div');
  eqPane.className = 'nsx-cl-pane';

  stageArea.append(labPane, molPane, eqPane);

  // ── 1. LAB VIEW ──
  const labCanvasWrap = document.createElement('div');
  labCanvasWrap.className = 'nsx-cl-canvas-wrap';
  const labSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  labSvg.setAttribute('viewBox', '0 0 640 310');
  labSvg.setAttribute('class', 'nsx-cl-svg');
  labCanvasWrap.appendChild(labSvg);

  const actionBar = document.createElement('div');
  actionBar.className = 'nsx-cl-action-bar';
  const invLabel = document.createElement('span');
  invLabel.className = 'nsx-cl-inv-label';
  invLabel.textContent = 'Apparatus & Samples:';
  actionBar.appendChild(invLabel);

  rxn.reactants.forEach(r => {
    const chip = document.createElement('span');
    chip.className = 'nsx-cl-sample-chip';
    chip.textContent = `${r.formula}${r.state} — ${r.name}`;
    actionBar.appendChild(chip);
  });

  const pourBtn = document.createElement('button');
  pourBtn.type = 'button';
  pourBtn.className = 'nsx-ic-btn nsx-ic-btn-primary';
  pourBtn.innerHTML = '<span class="material-symbols-rounded">water_drop</span><span>Pour / Add Reactant</span>';
  pourBtn.addEventListener('click', () => {
    controller.triggerPour();
    const st = controller.getState();
    emitInteraction(card, {
      componentType: 'chem-lab',
      title: rxn.title,
      stateSummary: `Poured reactant into vessel (Stage ${st.stageIndex + 1})`
    });
  });
  actionBar.appendChild(pourBtn);

  let heatBtn = null;
  if (rxn.effects.heating?.required) {
    heatBtn = document.createElement('button');
    heatBtn.type = 'button';
    heatBtn.className = 'nsx-ic-btn';
    heatBtn.innerHTML = '<span class="material-symbols-rounded">local_fire_department</span><span>Toggle Burner</span>';
    heatBtn.addEventListener('click', () => {
      controller.toggleHeater();
      const st = controller.getState();
      emitInteraction(card, {
        componentType: 'chem-lab',
        title: rxn.title,
        stateSummary: `Virtual burner turned ${st.heaterOn ? 'ON' : 'OFF'} at stage ${st.stageIndex + 1}`
      });
    });
    actionBar.appendChild(heatBtn);
  }

  const dragHint = document.createElement('span');
  dragHint.className = 'nsx-cl-drag-hint';
  dragHint.textContent = 'Tip: Drag the source beaker over the reaction vessel or click Pour.';
  labPane.append(labCanvasWrap, actionBar, dragHint);

  // ── 2. MOLECULAR VIEW ──
  const molSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  molSvg.setAttribute('viewBox', '0 0 600 230');
  molSvg.setAttribute('class', 'nsx-cl-mol-svg');

  const molInspector = document.createElement('div');
  molInspector.className = 'nsx-mindmap-detail';
  molInspector.textContent = 'Click any atom or molecule to inspect its role. Use Zoom/Rotate controls above.';

  const molExplain = document.createElement('p');
  molExplain.className = 'nsx-ic-prose';
  molExplain.textContent = rxn.molecular.explanation;

  const molModelNote = document.createElement('p');
  molModelNote.className = 'nsx-sim-disclaimer';
  molModelNote.textContent = 'Simplified educational molecular model showing stoichiometric species and bond changes (not to scale).';

  molPane.append(molSvg, molInspector, molExplain, molModelNote);

  // ── 3. EQUATION VIEW ──
  const eqDisplay = document.createElement('div');
  eqDisplay.className = 'nsx-cl-eq-box';
  const eqStatesLegend = document.createElement('div');
  eqStatesLegend.className = 'nsx-cl-states-legend';
  eqStatesLegend.textContent = 'Physical States: (s) Solid  •  (l) Liquid  •  (g) Gas  •  (aq) Aqueous';
  const eqMetaGrid = document.createElement('div');
  eqMetaGrid.className = 'nsx-cl-eq-grid';
  eqPane.append(eqDisplay, eqStatesLegend, eqMetaGrid);

  // ── Reaction Timeline (6 Stages) ──
  const timelineWrap = document.createElement('div');
  timelineWrap.className = 'nsx-cl-timeline';
  const stageRail = document.createElement('div');
  stageRail.className = 'nsx-step-rail';
  const stageButtons = rxn.stages.map((st, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nsx-step-pill';
    b.textContent = `${idx + 1}. ${st.title}`;
    b.addEventListener('click', () => {
      stopAutoPlay();
      controller.setStage(idx);
    });
    stageRail.appendChild(b);
    return b;
  });

  const stageInfo = document.createElement('div');
  stageInfo.className = 'nsx-tl-detail';
  const stageFooter = document.createElement('div');
  stageFooter.className = 'nsx-step-footer';
  const prevStageBtn = document.createElement('button');
  prevStageBtn.type = 'button';
  prevStageBtn.className = 'nsx-ic-btn';
  prevStageBtn.innerHTML = '<span class="material-symbols-rounded">arrow_back</span><span>Prev Stage</span>';
  const stageCounter = document.createElement('span');
  stageCounter.className = 'nsx-ic-counter';
  const nextStageBtn = document.createElement('button');
  nextStageBtn.type = 'button';
  nextStageBtn.className = 'nsx-ic-btn nsx-ic-btn-primary';
  nextStageBtn.innerHTML = '<span>Next Stage</span><span class="material-symbols-rounded">arrow_forward</span>';
  stageFooter.append(prevStageBtn, stageCounter, nextStageBtn);
  timelineWrap.append(stageRail, stageInfo, stageFooter);

  // Safety Disclaimer (safe DOM textContent, no HTML interpolation)
  const safetyBanner = createSafetyBanner(rxn.safetyNote);

  body.append(progressRow, topBar, stageArea, timelineWrap, safetyBanner);
  card.append(header, body);

  // Particle state for bubbles / precipitate
  const bubbles = Array.from({ length: 18 }, (_, i) => ({
    x: 278 + ((i * 19) % 44),
    y: 230 - ((i * 13) % 70),
    r: 2.2 + (i % 3) * 1.1,
    speed: 0.7 + (i % 4) * 0.35
  }));
  const precipitates = Array.from({ length: 24 }, (_, i) => ({
    x: 274 + ((i * 17) % 52),
    y: 165 + ((i * 11) % 60),
    targetY: 236 - (i % 3) * 3,
    r: 2.4 + (i % 2) * 1.1
  }));

  let beakerPos = { x: 85, y: 155 };
  let draggingBeaker = false;
  let dragOffset = { x: 0, y: 0 };
  let playTimer = null;

  labSvg.addEventListener('pointerdown', e => {
    const target = e.target.closest('[data-draggable="source-beaker"]');
    if (!target) return;
    draggingBeaker = true;
    const pt = svgPoint(labSvg, e);
    dragOffset = { x: pt.x - beakerPos.x, y: pt.y - beakerPos.y };
    labSvg.setPointerCapture(e.pointerId);
  });

  labSvg.addEventListener('pointermove', e => {
    if (!draggingBeaker) return;
    const pt = svgPoint(labSvg, e);
    beakerPos.x = Math.max(40, Math.min(240, pt.x - dragOffset.x));
    beakerPos.y = Math.max(60, Math.min(190, pt.y - dragOffset.y));
    renderLabSvg(controller.getState());
    if (beakerPos.x > 195 && beakerPos.y < 145 && !controller.getState().poured) {
      draggingBeaker = false;
      controller.triggerPour();
    }
  });

  const endDrag = () => {
    if (!draggingBeaker) return;
    draggingBeaker = false;
    beakerPos = { x: 85, y: 155 };
    renderLabSvg(controller.getState());
  };
  labSvg.addEventListener('pointerup', endDrag);
  labSvg.addEventListener('pointercancel', endDrag);

  function stopAutoPlay() {
    clearInterval(playTimer);
    playTimer = null;
    controller.setPlaying(false);
  }

  playBtn.addEventListener('click', () => {
    const st = controller.getState();
    if (st.isPlaying) {
      stopAutoPlay();
      return;
    }
    if (st.stageIndex >= rxn.stages.length - 1) controller.setStage(0);
    controller.setPlaying(true);
    playTimer = setInterval(() => {
      const cur = controller.getState();
      if (cur.stageIndex < rxn.stages.length - 1) {
        controller.nextStage();
      } else {
        stopAutoPlay();
      }
    }, 2400);
  });

  restartBtn.addEventListener('click', () => {
    stopAutoPlay();
    controller.restart();
  });

  angleBtn.addEventListener('click', () => controller.toggleLabAngle());
  rotateBtn.addEventListener('click', () => controller.rotateMolecular(30));
  zoomInBtn.addEventListener('click', () => {
    if (controller.getState().activeView === 'molecular') controller.adjustMolecularZoom(0.15);
    else controller.adjustLabZoom(0.15);
  });
  zoomOutBtn.addEventListener('click', () => {
    if (controller.getState().activeView === 'molecular') controller.adjustMolecularZoom(-0.15);
    else controller.adjustLabZoom(-0.15);
  });

  prevStageBtn.addEventListener('click', () => { stopAutoPlay(); controller.prevStage(); });
  nextStageBtn.addEventListener('click', () => { stopAutoPlay(); controller.nextStage(); });

  // Synchronized UI Renderers
  function renderLabSvg(st) {
    const hasGas = Boolean(rxn.effects.gas);
    const hasPrecip = Boolean(rxn.effects.precipitate);
    const hasColor = Boolean(rxn.effects.colourChange);
    const hasHeat = Boolean(rxn.effects.heating);
    const hasDissolve = Boolean(rxn.effects.dissolution);

    const liquidColor = hasColor
      ? interpolateRgba(rxn.effects.colourChange.initialColor, rxn.effects.colourChange.finalColor, st.progress)
      : (rxn.reactants.find(r => r.role === 'liquid')?.color || 'rgba(186, 230, 253, 0.42)');

    const liquidLevel = st.poured ? 92 : (rxn.reactants.some(r => r.role === 'liquid') && rxn.reactants.length === 1 ? 82 : 42);
    const liquidTopY = 240 - liquidLevel;

    let tempVal = 25;
    if (hasHeat) {
      const { initialTemp, peakTemp } = rxn.effects.heating;
      tempVal = Math.round(initialTemp + (peakTemp - initialTemp) * st.progress);
    }
    const thermHeight = Math.max(18, Math.min(96, 20 + ((tempVal - 10) / (hasHeat && rxn.effects.heating.peakTemp > 100 ? 850 : 50)) * 75));

    const beakerTransform = st.pouringAnim > 0.05
      ? `translate(205, 88) rotate(38)`
      : `translate(${beakerPos.x}, ${beakerPos.y})`;

    const showGasBubbles = hasGas && st.stageIndex >= 2 && st.stageIndex <= 5;
    const gasVolumeH = hasGas ? Math.round(st.progress * 64) : 0;

    let parts = `
      <defs>
        <linearGradient id="nsxGlassGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
          <stop offset="35%" stop-color="#ffffff" stop-opacity="0.05"/>
          <stop offset="100%" stop-color="#94a3b8" stop-opacity="0.16"/>
        </linearGradient>
      </defs>
      <rect x="20" y="268" width="600" height="12" rx="6" fill="currentColor" fill-opacity="0.14"/>
      <rect x="220" y="254" width="160" height="14" rx="4" fill="#334155"/>
      <rect x="236" y="48" width="8" height="210" rx="3" fill="#475569"/>
      <rect x="244" y="128" width="38" height="6" rx="2" fill="#64748b"/>
    `;

    if (!st.poured || st.pouringAnim > 0.05) {
      const srcColor = rxn.reactants[rxn.reactants.length - 1]?.color || 'rgba(186,230,253,0.45)';
      parts += `
        <g data-draggable="source-beaker" transform="${beakerTransform}" style="cursor:grab">
          <rect x="-32" y="-36" width="64" height="78" rx="6" fill="url(#nsxGlassGrad)" stroke="#94a3b8" stroke-width="2"/>
          <rect x="-29" y="0" width="58" height="39" rx="3" fill="${srcColor}"/>
          <text x="0" y="56" text-anchor="middle" fill="currentColor" font-size="11" font-weight="600">Reactant Beaker</text>
        </g>
      `;
    }

    if (st.pouringAnim > 0.1) {
      parts += `<path d="M 242 104 Q 285 112 296 ${liquidTopY}" fill="none" stroke="rgba(125,211,252,0.8)" stroke-width="5" stroke-linecap="round"/>`;
    }

    parts += `
      <g>
        <path d="M 270 88 L 270 228 A 30 22 0 0 0 330 228 L 330 88" fill="url(#nsxGlassGrad)" stroke="#94a3b8" stroke-width="2.4"/>
        <ellipse cx="300" cy="88" rx="30" ry="6" fill="none" stroke="#94a3b8" stroke-width="2"/>
        ${rxn.reactants.some(r => r.role === 'liquid') || st.poured ? `
          <rect x="272" y="${liquidTopY}" width="56" height="${240 - liquidTopY}" rx="12" fill="${liquidColor}"/>
          <ellipse cx="300" cy="${liquidTopY}" rx="28" ry="4" fill="${liquidColor}" stroke="#ffffff" stroke-opacity="0.3"/>
        ` : ''}
    `;

    if (hasDissolve || rxn.reactants.some(r => r.role === 'solid')) {
      const solidColor = rxn.effects.dissolution?.solidColor || rxn.reactants.find(r => r.role === 'solid')?.color || '#94a3b8';
      const solidScale = hasDissolve ? Math.max(0.15, 1 - st.progress * 0.85) : 1;
      parts += `
        <g transform="translate(300, 232) scale(${solidScale.toFixed(2)})">
          <polygon points="-14,6 -8,-6 4,-4 14,6" fill="${solidColor}" stroke="#475569" stroke-width="1"/>
        </g>
      `;
    }

    if (hasPrecip && st.stageIndex >= 3) {
      const pColor = rxn.effects.precipitate.color;
      const settledH = Math.round(st.progress * 16);
      parts += `<rect x="274" y="${242 - settledH}" width="52" height="${settledH}" rx="8" fill="${pColor}" fill-opacity="0.9"/>`;
      for (const pt of precipitates) {
        parts += `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${pt.r}" fill="${pColor}" fill-opacity="0.85"/>`;
      }
    }

    if (showGasBubbles) {
      for (const b of bubbles) {
        parts += `<circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${b.r}" fill="#ffffff" fill-opacity="0.68" stroke="#bae6fd" stroke-width="0.8"/>`;
      }
    }
    parts += `</g>`;

    if (hasGas) {
      parts += `
        <path d="M 300 86 L 300 54 L 465 54 L 465 112" fill="none" stroke="#94a3b8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="435" y="96" width="60" height="148" rx="8" fill="url(#nsxGlassGrad)" stroke="#94a3b8" stroke-width="2"/>
        <rect x="437" y="98" width="56" height="${gasVolumeH}" rx="6" fill="${rxn.effects.gas.color}" fill-opacity="0.35"/>
        <text x="465" y="262" text-anchor="middle" fill="currentColor" font-size="11" font-weight="600">Gas Collector: ${rxn.effects.gas.formula}</text>
      `;
    }

    if (hasHeat && rxn.effects.heating.required) {
      parts += `
        <rect x="288" y="248" width="24" height="20" rx="3" fill="#475569"/>
        ${st.heaterOn ? `
          <path d="M 294 248 Q 300 226 306 248 Z" fill="#38bdf8" fill-opacity="0.85"/>
          <path d="M 297 248 Q 300 234 303 248 Z" fill="#facc15" fill-opacity="0.9"/>
        ` : ''}
      `;
    }

    if (hasHeat) {
      parts += `
        <g transform="translate(555, 86)">
          <rect x="0" y="0" width="14" height="126" rx="7" fill="url(#nsxGlassGrad)" stroke="#94a3b8" stroke-width="1.8"/>
          <circle cx="7" cy="132" r="11" fill="#ef4444" stroke="#94a3b8" stroke-width="1.5"/>
          <rect x="4" y="${124 - thermHeight}" width="6" height="${thermHeight}" rx="3" fill="#ef4444"/>
          <text x="7" y="158" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">${tempVal}°C (virtual)</text>
        </g>
      `;
    }

    labSvg.innerHTML = parts;
    labSvg.style.transform = `scale(${st.labZoom})`;
    labCanvasWrap.classList.toggle('angled', st.labAngled);
  }

  function renderMolecularSvg(st) {
    const isProducts = st.molecularMode === 'products';
    const isTransition = st.molecularMode === 'transition';
    const atoms = isProducts ? rxn.molecular.productAtoms : rxn.molecular.reactantAtoms;

    const ns = 'http://www.w3.org/2000/svg';
    const els = [];

    const title = document.createElementNS(ns, 'text');
    title.setAttribute('x', '300');
    title.setAttribute('y', '24');
    title.setAttribute('text-anchor', 'middle');
    title.setAttribute('fill', 'currentColor');
    title.setAttribute('font-size', '13');
    title.setAttribute('font-weight', '700');
    title.textContent = isProducts
      ? 'Product Species Formed'
      : isTransition
        ? 'Chemical Transformation — Bonds Breaking & Forming'
        : 'Initial Reactant Species';
    els.push(title);

    const group = document.createElementNS(ns, 'g');
    group.setAttribute(
      'transform',
      `translate(300, 120) scale(${st.molecularZoom}) rotate(${st.molecularRotation}) translate(-300, -120)`
    );

    const coords = [];
    let cursorX = 95;
    atoms.forEach((sp, gIdx) => {
      for (let i = 0; i < sp.count; i++) {
        const cx = Math.min(520, cursorX);
        const cy = 96 + ((gIdx + i) % 2) * 52;
        coords.push({ cx, cy, sp });
        cursorX += 56;
      }
    });

    // Show bond-breaking/forming lines during transition or product formation
    for (let i = 0; i < coords.length - 1; i++) {
      const a = coords[i];
      const b = coords[i + 1];
      if (isTransition || (isProducts && (a.sp.bonded || b.sp.bonded))) {
        const bond = document.createElementNS(ns, 'line');
        bond.setAttribute('x1', String(a.cx));
        bond.setAttribute('y1', String(a.cy));
        bond.setAttribute('x2', String(b.cx));
        bond.setAttribute('y2', String(b.cy));
        bond.setAttribute('stroke', isTransition ? '#f59e0b' : '#8b6ef3');
        bond.setAttribute('stroke-width', isTransition ? '2' : '2.8');
        if (isTransition) bond.setAttribute('stroke-dasharray', '4 4');
        group.appendChild(bond);
      }
    }

    coords.forEach(({ cx, cy, sp }) => {
      const node = document.createElementNS(ns, 'g');
      node.style.cursor = 'pointer';
      const selected = st.selectedSpecies === sp.label;

      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('cx', String(cx));
      circle.setAttribute('cy', String(cy));
      circle.setAttribute('r', String(selected ? sp.r + 3 : sp.r));
      circle.setAttribute('fill', sp.color);
      circle.setAttribute('stroke', selected ? '#8b6ef3' : sp.bonded ? '#a78bfa' : '#ffffff');
      circle.setAttribute('stroke-width', selected ? '3.5' : sp.bonded ? '2.5' : '1.5');
      if (!selected && !sp.bonded) circle.setAttribute('stroke-opacity', '0.45');

      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', String(cx));
      txt.setAttribute('y', String(cy + 4));
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('fill', '#0f172a');
      txt.setAttribute('font-size', '10');
      txt.setAttribute('font-weight', '700');
      txt.textContent = sp.label;

      node.append(circle, txt);
      node.addEventListener('click', () => {
        controller.selectSpecies(sp.label);
        molInspector.textContent = `Selected Species: ${sp.label} (${isProducts ? 'Product state' : 'Reactant state'}${sp.bonded ? ', covalently/ionically bonded' : ', atomic/ionic'})`;
      });
      group.appendChild(node);
    });

    els.push(group);
    molSvg.replaceChildren(...els);
  }

  function renderEquationView(st) {
    const hl = st.equationHighlight;
    const rHighlight = hl === 'reactants' || hl === 'all' ? 'nsx-eq-glow' : '';
    const arrowHighlight = hl === 'arrow' || hl === 'all' ? 'nsx-eq-glow' : '';
    const pHighlight = hl === 'products' || hl === 'all' ? 'nsx-eq-glow' : '';

    const rText = rxn.reactants.map(r => `${r.formula}${r.state}`).join(' + ');
    const pText = rxn.products.map(p => `${p.formula}${p.state}`).join(' + ');

    eqDisplay.innerHTML = '';
    const rSpan = document.createElement('span');
    rSpan.className = `nsx-cl-eq-part ${rHighlight}`;
    rSpan.textContent = rText;

    const arrowSpan = document.createElement('span');
    arrowSpan.className = `nsx-cl-eq-arrow ${arrowHighlight}`;
    arrowSpan.textContent = '→';

    const pSpan = document.createElement('span');
    pSpan.className = `nsx-cl-eq-part ${pHighlight}`;
    pSpan.textContent = pText;

    eqDisplay.append(rSpan, arrowSpan, pSpan);

    eqMetaGrid.innerHTML = '';
    const addMetaBox = (title, items) => {
      const box = document.createElement('div');
      box.className = 'nsx-compare-col';
      const h = document.createElement('h4');
      h.textContent = title;
      const ul = document.createElement('ul');
      ul.className = 'nsx-compare-list';
      items.forEach(txt => {
        const li = document.createElement('li');
        li.textContent = txt;
        ul.appendChild(li);
      });
      box.append(h, ul);
      eqMetaGrid.appendChild(box);
    };

    addMetaBox('Reactants', rxn.reactants.map(r => `${r.formula}${r.state} — ${r.name}`));
    addMetaBox('Products', rxn.products.map(p => `${p.formula}${p.state} — ${p.name}`));
    addMetaBox('Reaction Details', [
      `Type: ${rxn.category}`,
      st.conceptualConditions,
      `Observation: ${rxn.stages[st.stageIndex].summary}`
    ]);
  }

  function renderAll(st) {
    // Progress indicator
    phaseBadge.textContent = `Phase: ${st.phase.toUpperCase()}`;
    progressFill.style.width = `${st.percent}%`;
    progressPct.textContent = `${st.percent}%`;

    // Tabs
    viewTabBtns.forEach(({ id, btn }) => {
      const active = id === st.activeView;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    labPane.hidden = st.activeView !== 'lab';
    molPane.hidden = st.activeView !== 'molecular';
    eqPane.hidden = st.activeView !== 'equation';

    // Toolbar visibility per view
    angleBtn.hidden = st.activeView !== 'lab';
    rotateBtn.hidden = st.activeView !== 'molecular';
    zoomInBtn.hidden = st.activeView === 'equation';
    zoomOutBtn.hidden = st.activeView === 'equation';
    playBtn.innerHTML = st.isPlaying
      ? '<span class="material-symbols-rounded">pause</span><span>Pause</span>'
      : '<span class="material-symbols-rounded">play_arrow</span><span>Play</span>';

    if (heatBtn) heatBtn.classList.toggle('nsx-ic-btn-primary', st.heaterOn);

    // Timeline
    stageButtons.forEach((b, i) => {
      b.classList.toggle('active', i === st.stageIndex);
      b.classList.toggle('visited', i < st.stageIndex);
    });
    const curStage = rxn.stages[st.stageIndex];
    const h = document.createElement('h4');
    h.className = 'nsx-tl-detail-title';
    h.textContent = `Stage ${st.stageIndex + 1}: ${curStage.title}`;
    const p = document.createElement('p');
    p.className = 'nsx-ic-prose';
    p.textContent = curStage.summary;
    stageInfo.replaceChildren(h, p);
    stageCounter.textContent = `Stage ${st.stageIndex + 1} / ${rxn.stages.length}`;
    prevStageBtn.disabled = st.stageIndex === 0;
    nextStageBtn.disabled = st.stageIndex === rxn.stages.length - 1;

    renderLabSvg(st);
    renderMolecularSvg(st);
    renderEquationView(st);
  }

  controller.subscribe(st => {
    renderAll(st);
    emitInteraction(card, {
      componentType: 'chem-lab',
      title: rxn.title,
      stateSummary: `Virtual Chemistry Lab (${st.activeView} view, Stage ${st.stageIndex + 1}/6 - ${rxn.stages[st.stageIndex].title}): ${rxn.stages[st.stageIndex].summary}`
    });
  });

  // Lightweight, visibility-aware rAF loop with reduced-motion support
  const prefersReducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  let isVisible = true;
  let lastTick = 0;

  const observer = typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(entries => {
        isVisible = entries.some(e => e.isIntersecting);
      }, { threshold: 0.05 })
    : null;
  observer?.observe(card);

  function tick(now) {
    if (!card.isConnected) {
      stopAutoPlay();
      observer?.disconnect();
      return;
    }
    if (!prefersReducedMotion && isVisible && document.visibilityState !== 'hidden' && now - lastTick >= 45) {
      lastTick = now;
      const st = controller.getState();
      let needsRedraw = controller.stepAnimation(0.06);
      if (rxn.effects.gas && st.stageIndex >= 2 && st.stageIndex <= 5) {
        for (const b of bubbles) {
          b.y -= b.speed;
          if (b.y < 152) b.y = 232;
        }
        needsRedraw = true;
      }
      if (rxn.effects.precipitate && st.stageIndex >= 3) {
        for (const pt of precipitates) {
          if (pt.y < pt.targetY) {
            pt.y = Math.min(pt.targetY, pt.y + 0.8);
            needsRedraw = true;
          }
        }
      }
      if (needsRedraw && st.activeView === 'lab') {
        renderLabSvg(controller.getState());
      }
    }
    requestAnimationFrame(tick);
  }

  renderAll(controller.getState());
  if (!prefersReducedMotion) {
    requestAnimationFrame(tick);
  }

  return card;
}

function buildSafeConceptualLabCard(spec) {
  const card = document.createElement('section');
  card.className = 'nsx-visual-card nsx-chem-lab-card';

  const header = document.createElement('div');
  header.className = 'nsx-visual-header';
  const titleEl = document.createElement('div');
  titleEl.className = 'nsx-visual-title';
  titleEl.innerHTML = `<span class="material-symbols-rounded">science</span>`;
  const titleSpan = document.createElement('span');
  titleSpan.textContent = spec.title;
  titleEl.appendChild(titleSpan);

  const badge = document.createElement('span');
  badge.className = 'nsx-ic-badge';
  badge.textContent = 'Conceptual Overview';
  header.append(titleEl, badge);

  const body = document.createElement('div');
  body.className = 'nsx-visual-body';

  if (spec.equation) {
    const eq = document.createElement('div');
    eq.className = 'nsx-cl-eq-box';
    eq.textContent = spec.equation;
    body.appendChild(eq);
  }

  const p = document.createElement('p');
  p.className = 'nsx-ic-prose';
  p.textContent = spec.explanation;

  const safety = createSafetyBanner(spec.safetyNote);

  body.append(p, safety);
  card.append(header, body);
  return card;
}

function createSafetyBanner(noteText) {
  const banner = document.createElement('div');
  banner.className = 'nsx-cl-safety';
  const icon = document.createElement('span');
  icon.className = 'material-symbols-rounded';
  icon.textContent = 'verified_user';
  const text = document.createElement('span');
  text.textContent = String(noteText || '');
  banner.append(icon, text);
  return banner;
}

function makeTool(icon, label) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'nsx-visual-tool-btn';
  btn.innerHTML = `<span class="material-symbols-rounded">${icon}</span>${label ? `<span>${label}</span>` : ''}`;
  return btn;
}

function svgPoint(svg, evt) {
  const pt = svg.createSVGPoint();
  pt.x = evt.clientX;
  pt.y = evt.clientY;
  const ctm = svg.getScreenCTM();
  return ctm ? pt.matrixTransform(ctm.inverse()) : { x: 0, y: 0 };
}

function interpolateRgba(c1, c2, t) {
  const parse = str => {
    const m = String(str).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
    if (!m) return [186, 230, 253, 0.45];
    return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
  };
  const a = parse(c1);
  const b = parse(c2);
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  const al = (a[3] + (b[3] - a[3]) * t).toFixed(2);
  return `rgba(${r}, ${g}, ${bl}, ${al})`;
}
