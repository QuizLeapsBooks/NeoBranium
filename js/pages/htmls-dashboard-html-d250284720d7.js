import { syncProfilePhoto, isThoughtActive } from '/js/profile-photo-cache.js';

    // Set today's date pill
    const todayEl = document.getElementById('nbTodayDate');
    if (todayEl) {
      todayEl.textContent = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    }

    // Preference toggle widget
    const prefToggleBtn = document.getElementById('nbPrefToggleBtn');
    const prefWidget = document.getElementById('nbPreferenceWidget');
    if (prefToggleBtn && prefWidget) {
      prefToggleBtn.addEventListener('click', () => {
        const expanded = prefToggleBtn.getAttribute('aria-expanded') === 'true';
        prefToggleBtn.setAttribute('aria-expanded', String(!expanded));
        prefWidget.hidden = expanded;
      });
    }

    // Motivational quotes pool (rotated daily by seeding off day-of-year)
    const quotes = [
      '"The secret of getting ahead is getting started." – Mark Twain',
      '"Education is the most powerful weapon you can use to change the world." – Nelson Mandela',
      '"Success is the sum of small efforts, repeated day in and day out." – Robert Collier',
      '"The more that you read, the more things you will know." – Dr. Seuss',
      '"Believe you can and you\'re halfway there." – Theodore Roosevelt',
      '"The only way to do great work is to love what you do." – Steve Jobs',
      '"Don\'t watch the clock; do what it does. Keep going." – Sam Levenson',
      '"You don\'t have to be great to start, but you have to start to be great." – Zig Ziglar',
      '"The beautiful thing about learning is that no one can take it away from you." – B.B. King',
      '"Push yourself, because no one else is going to do it for you." – Anonymous'
    ];
    const quoteEl = document.getElementById('nbMotivationalQuote');
    if (quoteEl) {
      const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
      quoteEl.textContent = quotes[dayOfYear % quotes.length];
    }

    const avatarEl = document.getElementById('dashboardProfileAvatar');
    const thoughtCard = document.getElementById('dashboardThoughtCard');
    const thoughtText = document.getElementById('dashboardThoughtText');

    function setAvatar(url, initial) {
      if (!avatarEl) return;
      if (url) {
        avatarEl.style.backgroundImage = `url('${url}')`;
        avatarEl.textContent = '';
      } else {
        avatarEl.style.backgroundImage = '';
        avatarEl.textContent = initial || '?';
      }
    }

    function setThought(userData) {
      if (!thoughtCard || !thoughtText) return;
      const thought = userData.thoughtOfTheDay || '';
      const expiresAt = userData.thoughtOfTheDayExpiresAt;
      if (isThoughtActive(thought, expiresAt)) {
        thoughtText.textContent = thought;
        thoughtCard.classList.remove('d-none');
      } else {
        thoughtCard.classList.add('d-none');
      }
    }

    document.addEventListener('userLoaded', (e) => {
      const { user, userData } = e.detail || {};
      if (!user || !avatarEl) return;

      const remoteUrl = userData?.profilePhotoUrl || userData?.photoURL || user.photoURL || '';
      const initial = (userData?.fname || userData?.username || user.displayName || '?')[0].toUpperCase();

      syncProfilePhoto(user.uid, remoteUrl, (displayUrl) => {
        setAvatar(displayUrl, initial);
      });

      if (!remoteUrl) setAvatar('', initial);

      setThought(userData || {});

      // userLoaded is dispatched only after Firebase Auth resolves a signed-in user.
      document.getElementById('neolearnDashboardAction')?.classList.remove('d-none');
      document.getElementById('dropdownNeoLearnLink')?.classList.remove('d-none');
    });

    // ═══ SAVED QUESTIONS WIDGET ═════════════════════════════════════════
    const BOOKMARKS_KEY = "neobranium_quiz_bookmarks";

    function sanitizeQuizPage(page) {
      if (typeof page === 'string' && /^\/htmls\/quiz_htmls\/[a-zA-Z0-9_\-]+\.html$/.test(page)) {
        return page;
      }
      return '/htmls/quiz_htmls/class10-physics-chapter-1.html';
    }

    function loadSavedQuestions() {
      const container = document.getElementById('savedQuestionsContainer');
      const badge = document.getElementById('savedQuestionsBadge');
      if (!container) return;

      let bookmarks = [];
      try {
        bookmarks = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '[]');
      } catch (e) {
        bookmarks = [];
      }

      if (badge) {
        if (bookmarks.length > 0) {
          badge.textContent = bookmarks.length;
          badge.classList.remove('d-none');
        } else {
          badge.classList.add('d-none');
        }
      }

      if (bookmarks.length === 0) {
        container.innerHTML = `
          <div class="text-center py-5">
            <i class="bi bi-bookmark-check fs-1 text-muted mb-3 d-block"></i>
            <h5 class="text-light">No saved questions yet</h5>
            <p class="text-muted small">When taking quizzes, click the bookmark icon on any difficult question to save it for revision here.</p>
            <a href="/htmls/quiz_htmls/class9-10science.html" class="btn btn-primary btn-sm mt-2">Take a Science Quiz ⚡</a>
          </div>
        `;
        return;
      }

      container.replaceChildren();

      bookmarks.forEach((b, idx) => {
        const card = document.createElement('div');
        card.className = 'nb-saved-q-card';
        card.id = `savedQCard_${idx}`;

        const header = document.createElement('div');
        header.className = 'nb-saved-q-header';

        const badge = document.createElement('span');
        badge.className = 'badge bg-primary';
        badge.textContent = b.quizTitle || 'Quiz Question';

        const btnGroup = document.createElement('div');

        const toggleBtn = document.createElement('button');
        toggleBtn.className = 'btn btn-sm btn-outline-warning toggle-ans-btn me-2';
        toggleBtn.style.fontSize = '0.75rem';
        toggleBtn.innerHTML = '<i class="bi bi-eye"></i> Answer';

        const removeBtn = document.createElement('button');
        removeBtn.className = 'btn btn-sm btn-outline-danger remove-bm-btn';
        removeBtn.style.fontSize = '0.75rem';
        removeBtn.title = 'Remove from saved';
        removeBtn.innerHTML = '<i class="bi bi-trash"></i>';

        btnGroup.appendChild(toggleBtn);
        btnGroup.appendChild(removeBtn);
        header.appendChild(badge);
        header.appendChild(btnGroup);

        const qText = document.createElement('div');
        qText.className = 'nb-saved-q-text';
        qText.textContent = b.question || '';

        const ansBox = document.createElement('div');
        ansBox.className = 'nb-saved-q-ans d-none';
        ansBox.id = `ans_${idx}`;
        const strong = document.createElement('strong');
        strong.textContent = 'Correct Answer: ';
        ansBox.appendChild(strong);
        ansBox.appendChild(document.createTextNode(b.answer || ''));

        toggleBtn.addEventListener('click', () => {
          const isHidden = ansBox.classList.contains('d-none');
          ansBox.classList.toggle('d-none', !isHidden);
          toggleBtn.innerHTML = isHidden ? '<i class="bi bi-eye-slash"></i> Hide' : '<i class="bi bi-eye"></i> Answer';
        });

        removeBtn.addEventListener('click', () => {
          let list = [];
          try { list = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '[]'); } catch (e) { }
          list = list.filter(item => item.id !== b.id);
          localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(list));
          loadSavedQuestions();
        });

        const footer = document.createElement('div');
        footer.className = 'd-flex justify-content-between align-items-center mt-2 pt-2 border-top border-secondary border-opacity-25';

        const dateSmall = document.createElement('small');
        dateSmall.className = 'text-muted';
        dateSmall.textContent = b.savedAt ? 'Saved ' + new Date(b.savedAt).toLocaleDateString() : '';

        const link = document.createElement('a');
        link.className = 'btn btn-sm btn-outline-info py-0 px-2';
        link.style.fontSize = '0.75rem';
        link.href = sanitizeQuizPage(b.quizPage);
        link.innerHTML = 'Practice Quiz <i class="bi bi-arrow-right"></i>';

        footer.appendChild(dateSmall);
        footer.appendChild(link);

        card.appendChild(header);
        card.appendChild(qText);
        card.appendChild(ansBox);
        card.appendChild(footer);

        container.appendChild(card);
      });
    }

    // Load initial badge count
    loadSavedQuestions();

    // Reload when modal opens
    document.getElementById('savedQuestionsModal')?.addEventListener('show.bs.modal', loadSavedQuestions);
  