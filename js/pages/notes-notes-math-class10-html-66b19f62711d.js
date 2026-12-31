let selectedClass = '';

    function openSubjectModal(cls) {
      selectedClass = cls;
      const modal = new bootstrap.Modal(document.getElementById('subjectModal'));
      modal.show();
    }

    function goToSubjectPage() {
      const subject = document.getElementById('subjectSelect').value;
      if (subject && subject !== '#') {
        window.location.href = `/htmls/quiz_htmls/${selectedClass}_mathematics-chapter-${subject}.html`;
      }
    }

    // Toggle sidebar logic
    document.querySelector('.navbar-toggler').addEventListener('click', function () {
      const sidebar = document.querySelector('.sidebar');
      const main = document.querySelector('main');
      sidebar.classList.toggle('active');
      main.classList.toggle('shifted');
    });

    // Load saved theme
    document.getElementById('dark-mode-toggle').addEventListener('change', function () {
      document.body.classList.toggle('dark-mode');
      const mode = document.body.classList.contains('dark-mode') ? 'dark' : 'light';
      localStorage.setItem('theme', mode);
    });

    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      document.body.classList.add('dark-mode');
      document.getElementById('dark-mode-toggle').checked = true;
    }

    // Adjust layout on resize
    window.addEventListener('resize', function () {
      const sidebar = document.querySelector('.sidebar');
      const main = document.querySelector('main');
      if (window.innerWidth >= 1024) {
        sidebar.classList.remove('active');
        main.classList.remove('shifted');
        main.style.marginLeft = '250px';
      } else if (window.innerWidth >= 768) {
        main.style.marginLeft = sidebar.classList.contains('active') ? '0' : '200px';
      } else {
        main.style.marginLeft = '0';
      }
    });

    // Initial load adjustment
    window.addEventListener('load', function () {
      const sidebar = document.querySelector('.sidebar');
      const main = document.querySelector('main');
      if (window.innerWidth >= 1024) {
        main.style.marginLeft = '250px';
      } else if (window.innerWidth >= 768) {
        main.style.marginLeft = '200px';
      } else {
        main.style.marginLeft = '0';
      }
    });
  