(function () {
  function hidePreloader() {
    var el = document.getElementById('preloader');
    if (!el) return;
    el.style.transition = 'opacity 0.4s ease';
    el.style.opacity = '0';
    setTimeout(function () {
      el.style.display = 'none';
    }, 400);
  }
  if (document.readyState === 'complete') {
    setTimeout(hidePreloader, 300);
  } else {
    window.addEventListener('load', function () {
      setTimeout(hidePreloader, 300);
    });
  }
})();
