window.addEventListener('load', () => {
            const preloader = document.getElementById('preloader');
            if (preloader) {
                setTimeout(() => {
                    preloader.style.opacity = '0';
                    setTimeout(() => preloader.style.display = 'none', 500);
                }, 800);
            }
        });

        const toggleBtn = document.querySelector('.menu-toggle');
        const navMenu = document.querySelector('.nav-menu');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', () => {
                navMenu.classList.toggle('show');
                toggleBtn.setAttribute('aria-expanded', navMenu.classList.contains('show'));
            });
        }

        // Smooth scrolling for anchor jumps in footer
        document.querySelectorAll('.chapter-jump-card').forEach(anchor => {
            anchor.addEventListener('click', function (e) {
                const targetId = this.getAttribute('href');
                if (targetId && targetId !== '#') {
                    e.preventDefault();
                    const targetElement = document.querySelector(targetId);
                    if (targetElement) {
                        targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    } else {
                        window.location.href = 'notes-science-class10.html' + targetId;
                    }
                }
            });
        });
    