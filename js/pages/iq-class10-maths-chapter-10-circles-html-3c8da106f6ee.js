// Toggle individual answer
    function toggleAnswer(id, btn) {
      const container = document.getElementById(id);
      const isOpen = container.classList.contains('open');
      if (isOpen) {
        container.classList.remove('open');
        btn.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
        btn.querySelector('.btn-text').textContent = 'View Answer';
      } else {
        container.classList.add('open');
        btn.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
        btn.querySelector('.btn-text').textContent = 'Hide Answer';
      }
    }

    // Toggle All answers
    let allExpanded = false;
    function toggleAllAnswers() {
      allExpanded = !allExpanded;
      const containers = document.querySelectorAll('.eq-answer-container');
      const buttons = document.querySelectorAll('.toggle-btn');
      const toggleAllText = document.getElementById('toggleAllText');

      containers.forEach(c => {
        if (allExpanded) c.classList.add('open');
        else c.classList.remove('open');
      });

      buttons.forEach(b => {
        if (allExpanded) {
          b.classList.add('open');
          b.setAttribute('aria-expanded', 'true');
          b.querySelector('.btn-text').textContent = 'Hide Answer';
        } else {
          b.classList.remove('open');
          b.setAttribute('aria-expanded', 'false');
          b.querySelector('.btn-text').textContent = 'View Answer';
        }
      });

      toggleAllText.textContent = allExpanded ? 'Collapse All' : 'Expand All';
    }

    // Filter by marks
    function filterMarks(filter, btn) {
      document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');

      const cards = document.querySelectorAll('.eq-card');
      cards.forEach(card => {
        const marks = card.getAttribute('data-marks');
        if (filter === 'all') {
          card.classList.remove('hidden');
        } else if (filter === '2,3') {
          card.classList.toggle('hidden', marks !== '2' && marks !== '3');
        } else if (filter === '4,5') {
          card.classList.toggle('hidden', marks !== '4' && marks !== '5');
        } else {
          card.classList.toggle('hidden', marks !== filter);
        }
      });
    }

    // Mobile nav
    const menuToggle = document.querySelector('.menu-toggle');
    const navMenu = document.querySelector('header .nav-menu');
    if (menuToggle && navMenu) {
      menuToggle.addEventListener('click', () => {
        navMenu.classList.toggle('open');
        menuToggle.setAttribute('aria-expanded', navMenu.classList.contains('open'));
      });
    }

    document.getElementById('copyright-year').textContent = new Date().getFullYear();
  