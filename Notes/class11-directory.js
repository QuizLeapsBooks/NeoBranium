(() => {
  const raw = document.documentElement.dataset.class11Directory;
  if (!raw) return;
  const config = JSON.parse(raw);
  const grid = document.querySelector('[data-chapter-grid]') || document.querySelector('.chapters-grid');
  if (!grid) return;
  const title = document.querySelector('[data-directory-title]');
  const count = document.querySelector('[data-chapter-count]');
  if (title) title.textContent = `Class 11 ${config.subject} — Chapter Notes`;
  document.title = `Class 11 ${config.subject} — Chapter Notes | NeoBranium`;

  fetch(`notes-${config.slug}-class11.html`)
    .then(response => {
      if (!response.ok) throw new Error('Unable to load chapters');
      return response.text();
    })
    .then(html => {
      const notes = new DOMParser().parseFromString(html, 'text/html');
      const seen = new Set();
      const chapters = [...notes.querySelectorAll('a[href^="#ch"]')]
        .map(link => ({ name: link.textContent.trim(), id: link.getAttribute('href').slice(3) }))
        .filter(chapter => chapter.name && !seen.has(chapter.id) && seen.add(chapter.id));
      if (!chapters.length) throw new Error('No chapters found');
      if (count) count.textContent = `${chapters.length} chapters`;
      grid.innerHTML = chapters.map(chapter => `<a class="chapter-card" href="class11-${config.slug}/chapter-${chapter.id}.html"><div class="card-header"><h3>${chapter.name}</h3><span class="chapter-number">${config.subject}</span></div><div class="card-footer"><span class="btn-read">Open Chapter <i class="fas fa-arrow-right"></i></span></div></a>`).join('');
    })
    .catch(() => {
      grid.innerHTML = `<p class="directory-error">Chapter links are being prepared. Please check back shortly.</p>`;
    });
})();
