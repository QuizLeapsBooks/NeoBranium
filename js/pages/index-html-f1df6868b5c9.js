(function () {
        const STORAGE_KEY = 'neobook_intro_shown_count';
        const MAX_OPENS = 5;

        const overlay = document.getElementById('neobookIntroOverlay');
        const closeBtn = document.getElementById('neobookModalClose');
        const dismissBtn = document.getElementById('neobookModalDismiss');
        const exploreBtn = document.getElementById('neobookModalExplore');

        if (!overlay || !closeBtn) return;

        function getViews() {
          try {
            const raw = localStorage.getItem(STORAGE_KEY);
            return raw ? parseInt(raw, 10) || 0 : 0;
          } catch (_) {
            return 0;
          }
        }

        function setViews(count) {
          try {
            localStorage.setItem(STORAGE_KEY, String(count));
          } catch (_) {}
        }

        function showModal() {
          overlay.removeAttribute('hidden');
          overlay.style.display = 'flex';
          overlay.offsetHeight; // Force layout reflow
          overlay.classList.add('nb-show');
        }

        function hideModal() {
          overlay.classList.remove('nb-show');
          setTimeout(() => {
            overlay.style.display = 'none';
            overlay.setAttribute('hidden', '');
          }, 320);
        }

        // Check if user has seen it fewer than 5 times
        const currentCount = getViews();
        if (currentCount < MAX_OPENS) {
          setViews(currentCount + 1);

          // Give a short delay so the user sees the page first
          // If brand intro overlay is actively displaying, wait until it finishes
          const brandIntro = document.getElementById('brand-intro');
          const isBrandIntroActive = brandIntro && !brandIntro.hasAttribute('hidden');
          const delay = isBrandIntroActive ? 6800 : 1400;

          setTimeout(showModal, delay);
        }

        // Close actions
        closeBtn.addEventListener('click', hideModal);
        if (dismissBtn) dismissBtn.addEventListener('click', hideModal);
        if (exploreBtn) exploreBtn.addEventListener('click', hideModal);

        // Click outside the modal card (backdrop click)
        overlay.addEventListener('click', function (e) {
          if (e.target === overlay) {
            hideModal();
          }
        });

        // Press Escape to dismiss
        document.addEventListener('keydown', function (e) {
          if (e.key === 'Escape' && overlay.classList.contains('nb-show')) {
            hideModal();
          }
        });
      })();
    