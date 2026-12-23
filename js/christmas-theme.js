/* Builds lightweight seasonal layers only on explicitly selected overview pages. */
(() => {
  const body = document.body;
  const page = body?.dataset.christmasPage;
  const layouts = {
    home: { snow: 28, hero: true },
    dashboard: { snow: 28, hero: true },
    neolearn: { snow: 12 },
    neobot: { lights: true },
    neobook: { snow: 8 }
  };
  const layout = page && layouts[page];

  if (!body || !layout || body.dataset.christmasThemeMounted) return;
  body.dataset.christmasThemeMounted = 'true';

  const scene = document.createElement('div');
  scene.className = `nb-christmas-scene nb-christmas-scene--${page}`;
  scene.setAttribute('aria-hidden', 'true');

  if (layout.snow) {
    scene.insertAdjacentHTML('beforeend', `<div class="nb-christmas-snow">${'<i></i>'.repeat(layout.snow)}</div>`);
  }
  if (layout.lights) {
    scene.insertAdjacentHTML('beforeend', `<div class="nb-christmas-lights">${'<b></b>'.repeat(12)}</div>`);
  }
  body.append(scene);

  if (layout.hero) {
    const target = page === 'home'
      ? body.querySelector('.hero')
      : body.querySelector('.nbs-hero-wrap');
    if (!target) {
      scene.remove();
      delete body.dataset.christmasThemeMounted;
      console.warn(`[Christmas theme] Missing decoration target for ${page}.`);
      return;
    }

    const heroDecor = document.createElement('div');
    heroDecor.className = 'nb-christmas-hero-decor';
    heroDecor.setAttribute('aria-hidden', 'true');
    heroDecor.innerHTML = `
      <div class="nb-christmas-lights">${'<b></b>'.repeat(12)}</div>
      <span class="nb-christmas-sprig nb-christmas-sprig--left"></span>
      <span class="nb-christmas-sprig nb-christmas-sprig--right"></span>
      <span class="nb-christmas-ornament nb-christmas-ornament--left"></span>
      <span class="nb-christmas-ornament nb-christmas-ornament--right"></span>
      <span class="nb-christmas-star nb-christmas-star--left">✦</span>
      <span class="nb-christmas-star nb-christmas-star--right">✦</span>
      <span class="nb-christmas-hanging nb-christmas-hanging--one"></span>
      <span class="nb-christmas-hanging nb-christmas-hanging--two"></span>
      <svg class="nb-christmas-tree" viewBox="0 0 100 132" focusable="false">
        <path class="tree-star" d="M50 4l4 10 11 .2-8.7 6.7 3.3 10.4L50 25l-9.6 6.3 3.3-10.4-8.7-6.7 11-.2z"/>
        <path class="tree-foliage" d="M50 22L18 69h17L10 103h80L65 69h17z"/>
        <path class="tree-trunk" d="M43 103h14v22H43z"/>
        <circle cx="38" cy="62" r="4"/><circle cx="60" cy="76" r="4"/><circle cx="49" cy="91" r="4"/>
      </svg>`;
    target.append(heroDecor);
  }
})();
