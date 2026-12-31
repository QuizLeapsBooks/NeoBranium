function toggleReadMore(btn) {
    const card = btn.closest('.blog-card');
    const content = card.querySelector('.blog-full-content');
    const isVisible = content.style.display === 'block';

    content.style.display = isVisible ? 'none' : 'block';
    btn.innerHTML = isVisible ? 'Read More <i class="fas fa-chevron-down"></i>' : 'Read Less <i class="fas fa-chevron-up"></i>';

    if (!isVisible) {
      content.classList.add('animate__animated', 'animate__fadeIn');
    }
  }

  function filterBlogs(category, btn) {
    const cards = document.querySelectorAll('.blog-card');
    const btns = document.querySelectorAll('.filter-btn');

    btns.forEach(b => b.classList.remove('active'));
    if (btn) {
      btn.classList.add('active');
    }

    cards.forEach(card => {
      if (category === 'all' || card.getAttribute('data-category') === category) {
        card.style.display = 'flex';
        card.classList.add('animate__animated', 'animate__fadeIn');
      } else {
        card.style.display = 'none';
      }
    });
  }

  // Preloader logic
  window.addEventListener('load', () => {
    const preloader = document.getElementById('preloader');
    setTimeout(() => {
      if (preloader) {
        preloader.style.opacity = '0';
        setTimeout(() => preloader.style.display = 'none', 500);
      }
    }, 1000);
  });
