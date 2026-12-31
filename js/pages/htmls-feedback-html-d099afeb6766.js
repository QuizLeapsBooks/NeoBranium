function setType(type) {
      // Update hidden input value
      document.getElementById('type').value = type;

      // Toggle active class for buttons
      const feedbackBtn = document.getElementById('feedbackBtn');
      const complaintBtn = document.getElementById('complaintBtn');
      feedbackBtn.classList.toggle('active', type === 'Feedback');
      complaintBtn.classList.toggle('active', type === 'Complaint');

      // Update form title
      document.getElementById('formTitle').textContent = `${type} Form`;

      // Show/hide stars and category based on type
      document.getElementById('starsRow').style.display = type === 'Feedback' ? 'flex' : 'none';
      document.getElementById('categoryRow').style.display = type === 'Complaint' ? 'block' : 'none';

      // Reset form fields specific to the other type
      if (type === 'Feedback') {
        document.getElementById('category').value = '';
      } else {
        document.querySelectorAll('.stars input').forEach(input => input.checked = false);
      }
    }

    // Initialize form to Feedback on page load
    window.onload = () => setType('Feedback');

    // Mobile navigation controls for the existing sidebar destinations
    const feedbackSidebar = document.getElementById('feedbackSidebar');
    const feedbackSidebarToggle = document.getElementById('feedbackSidebarToggle');
    const feedbackSidebarBackdrop = document.getElementById('feedbackSidebarBackdrop');
    const closeFeedbackSidebar = (restoreFocus = false) => {
      feedbackSidebar.classList.remove('active');
      feedbackSidebarBackdrop.hidden = true;
      feedbackSidebarToggle.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('feedback-sidebar-open');
      if (restoreFocus) feedbackSidebarToggle.focus();
    };
    feedbackSidebarToggle.addEventListener('click', () => {
      const open = !feedbackSidebar.classList.contains('active');
      feedbackSidebar.classList.toggle('active', open);
      feedbackSidebarBackdrop.hidden = !open;
      feedbackSidebarToggle.setAttribute('aria-expanded', String(open));
      document.body.classList.toggle('feedback-sidebar-open', open);
      if (open) feedbackSidebar.querySelector('a')?.focus();
    });
    feedbackSidebarBackdrop.addEventListener('click', () => closeFeedbackSidebar(true));
    feedbackSidebar.querySelectorAll('a').forEach(link => link.addEventListener('click', () => closeFeedbackSidebar()));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && feedbackSidebar.classList.contains('active')) closeFeedbackSidebar(true);
    });

    // Dark mode toggle
    document.getElementById('dark-mode-toggle').addEventListener('change', function () {
      document.body.classList.toggle('dark-mode');
      const mode = document.body.classList.contains('dark-mode') ? 'dark' : 'light';
      localStorage.setItem('theme', mode);
    });

    // Load saved theme on page load
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      document.body.classList.add('dark-mode');
      document.getElementById('dark-mode-toggle').checked = true;
    }
  