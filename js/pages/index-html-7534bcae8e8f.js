// This lightweight check prevents the legacy loader from flashing before
    // the optional intro. Storage-restricted browsers retain normal loading.
    try {
      if (localStorage.getItem('neobranium.brandIntro.v1.completed') !== '1' &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.documentElement.classList.add('brand-intro-pending');
      }
    } catch (_) { /* Use the normal page if storage is unavailable. */ }
  