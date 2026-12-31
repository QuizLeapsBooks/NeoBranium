// Preloader
    window.addEventListener('load', function() {
      var p = document.getElementById('preloader');
      if (p) { p.style.opacity = '0'; setTimeout(function(){ p.style.display='none'; }, 500); }
    });

    // Mobile menu
    var menuToggle = document.querySelector('.menu-toggle');
    var navMenuEl = document.querySelector('header .nav-menu');
    if (menuToggle && navMenuEl) {
      menuToggle.addEventListener('click', function() {
        navMenuEl.classList.toggle('open');
        menuToggle.setAttribute('aria-expanded', navMenuEl.classList.contains('open'));
      });
    }

    // Class tab switching
    function switchClass(cls, btn) {
      document.querySelectorAll('.class-panel').forEach(function(p){ p.classList.remove('active'); });
      document.querySelectorAll('.class-tab').forEach(function(b){ b.classList.remove('active'); b.setAttribute('aria-selected','false'); });
      document.getElementById('panel-' + cls).classList.add('active');
      btn.classList.add('active');
      btn.setAttribute('aria-selected','true');
    }

    // Subject filter
    var currentSubject = 'all';
    function filterSubject(subj) {
      currentSubject = subj;
      var allBtn   = document.getElementById('btn-all');
      var mathBtn  = document.getElementById('btn-maths');
      var sciBtn   = document.getElementById('btn-science');
      [allBtn, mathBtn, sciBtn].forEach(function(b){
        b.style.background = ''; b.style.color = ''; b.style.borderColor = '';
      });
      if (subj === 'all') {
        allBtn.style.background = 'var(--primary)'; allBtn.style.color = '#fff'; allBtn.style.borderColor = 'var(--primary)';
      } else if (subj === 'maths') {
        mathBtn.style.background = '#7c3aed'; mathBtn.style.color = '#fff'; mathBtn.style.borderColor = '#7c3aed';
      } else {
        sciBtn.style.background = '#0ea5e9'; sciBtn.style.color = '#fff'; sciBtn.style.borderColor = '#0ea5e9';
      }
      document.querySelectorAll('.subject-section').forEach(function(sec){
        if (subj === 'all') sec.classList.remove('hidden');
        else if (subj === 'maths') sec.classList.toggle('hidden', sec.id.indexOf('maths') === -1);
        else sec.classList.toggle('hidden', sec.id.indexOf('science') === -1);
      });
    }

    // Init "All" button style
    document.addEventListener('DOMContentLoaded', function(){
      filterSubject('all');
    });

    // Coming Soon Toast
    var toastTimer = null;
    function comingSoon(e, chapterName) {
      e.preventDefault();
      document.getElementById('cs-chapter-name').textContent = chapterName + ' – Class ' + (document.getElementById('panel-9').classList.contains('active') ? '9' : '10');
      var toast = document.getElementById('cs-toast');
      toast.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(hideToast, 4000);
    }
    function hideToast() {
      document.getElementById('cs-toast').classList.remove('show');
    }

    // Copyright year
    document.getElementById('copyright-year').textContent = new Date().getFullYear();
  