// Toggle the existing sidebar on mobile.
    const sidebarToggle = document.getElementById('contactSidebarToggle');
    const sidebar = document.getElementById('contactSidebar');
    const sidebarBackdrop = document.getElementById('contactSidebarBackdrop');
    const closeSidebar = () => {
      sidebar.classList.remove('active');
      sidebarBackdrop.hidden = true;
      sidebarToggle.setAttribute('aria-expanded', 'false');
    };
    sidebarToggle.addEventListener('click', () => {
      const isOpen = sidebar.classList.toggle('active');
      sidebarBackdrop.hidden = !isOpen;
      sidebarToggle.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) sidebar.querySelector('a')?.focus();
    });
    sidebarBackdrop.addEventListener('click', closeSidebar);
    sidebar.querySelectorAll('a').forEach(link => link.addEventListener('click', closeSidebar));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && sidebar.classList.contains('active')) {
        closeSidebar();
        sidebarToggle.focus();
      }
    });
  