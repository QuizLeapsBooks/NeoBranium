// Toggle sidebar
    document.querySelector('.sidebar-toggle')?.addEventListener('click', function () {
      const sidebar = document.querySelector('.sidebar');
      const main = document.querySelector('main');
      sidebar?.classList.toggle('active');
      main?.classList.toggle('shifted');
    });

    // Notes rendering and filtering
    function renderNotes() {
      const classVal = document.getElementById('classFilter')?.value || 'all';
      const query = (document.getElementById('searchNotes')?.value || '').toLowerCase().trim();
      const cards = document.querySelectorAll('.notes-cards');
      let matchCount = 0;

      cards.forEach(card => {
        const cardClass = card.getAttribute('data-class') || '';
        const text = card.textContent.toLowerCase();
        const classMatches = (classVal === 'all' || cardClass === classVal);
        const queryMatches = (!query || text.includes(query));

        if (classMatches && queryMatches) {
          card.style.display = '';
          matchCount++;
        } else {
          card.style.display = 'none';
        }
      });

      let emptyEl = document.getElementById('notesEmptyState');
      if (matchCount === 0) {
        if (!emptyEl) {
          emptyEl = document.createElement('div');
          emptyEl.id = 'notesEmptyState';
          emptyEl.className = 'text-center py-5 w-100';
          emptyEl.innerHTML = '<i class="bi bi-search fs-1 text-muted mb-3 d-block"></i><h5 class="text-light">No notes found</h5><p class="text-muted">Try adjusting your search query or class filter.</p>';
          document.getElementById('notesGrid')?.appendChild(emptyEl);
        }
        emptyEl.style.display = 'block';
      } else if (emptyEl) {
        emptyEl.style.display = 'none';
      }
    }

    // Attach search and filter events
    document.getElementById('searchNotes')?.addEventListener('input', renderNotes);
    document.getElementById('classFilter')?.addEventListener('change', renderNotes);

    // Initial render
    window.addEventListener('load', () => renderNotes());
    window.addEventListener('resize', () => {
      const main = document.querySelector('main');
      if (!main) return;
      if (window.innerWidth < 768) main.style.marginLeft = '0';
      else if (window.innerWidth < 1024) main.style.marginLeft = '200px';
      else main.style.marginLeft = '250px';
    });

    // PDF / chapter view function
    function viewPDF(button) {
      const pdfPath = button.parentElement.querySelector('.pdf-path')?.getAttribute('data-pdf');
      if (pdfPath) window.open(pdfPath, '_blank');
    }

    // Bind viewPDF to view-notes buttons
    document.querySelectorAll('.view-notes').forEach(button => {
      button.addEventListener('click', () => viewPDF(button));
    });
  