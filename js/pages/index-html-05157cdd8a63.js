(function () {
        const banner = document.getElementById('cookieConsentBanner');
        const acceptBtn = document.getElementById('btnAcceptCookies');
        const rejectBtn = document.getElementById('btnRejectCookies');

        if (!banner || !acceptBtn || !rejectBtn) return;

        const consent = localStorage.getItem('cookieConsent');

        if (!consent) {
          setTimeout(() => {
            banner.style.display = 'block';
            // Force layout reflow
            banner.offsetHeight;
            banner.classList.add('show');
          }, 1500);
        }

        acceptBtn.addEventListener('click', () => {
          localStorage.setItem('cookieConsent', 'accepted');
          hideBanner();
        });

        rejectBtn.addEventListener('click', () => {
          localStorage.setItem('cookieConsent', 'rejected');
          hideBanner();
        });

        function hideBanner() {
          banner.classList.remove('show');
          setTimeout(() => {
            banner.style.display = 'none';
          }, 400);
        }
      })();
    