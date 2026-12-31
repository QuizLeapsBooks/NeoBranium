// Toggle sidebar logic
        document.querySelector('.navbar-toggler')?.addEventListener('click', function () {
            const sidebar = document.querySelector('.sidebar');
            const main = document.querySelector('main');
            sidebar?.classList.toggle('active');
            main?.classList.toggle('shifted');
        });

        // Adjust layout on resize
        window.addEventListener('resize', function () {
            const sidebar = document.querySelector('.sidebar');
            const main = document.querySelector('main');
            if (window.innerWidth >= 1024) {
                sidebar?.classList.remove('active');
                main?.classList.remove('shifted');
                if (main) main.style.marginLeft = '250px';
            } else if (window.innerWidth >= 768) {
                if (main) main.style.marginLeft = sidebar?.classList.contains('active') ? '0' : '200px';
            } else {
                if (main) main.style.marginLeft = '0';
            }
        });

        // Initial load adjustment
        window.addEventListener('load', function () {
            const sidebar = document.querySelector('.sidebar');
            const main = document.querySelector('main');
            if (window.innerWidth >= 1024) {
                if (main) main.style.marginLeft = '250px';
            } else if (window.innerWidth >= 768) {
                if (main) main.style.marginLeft = '200px';
            } else {
                if (main) main.style.marginLeft = '0';
            }
        });
    