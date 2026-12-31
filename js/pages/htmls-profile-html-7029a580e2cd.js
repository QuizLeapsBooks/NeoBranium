import { auth, showStatus, checkAccess } from '/js/auth.js';
    import { syncProfilePhoto, uploadProfilePhotoToServer, removeProfilePhotoFromServer } from '/js/profile-photo-cache.js';

    // Immediate access check for guest protection
    checkAccess(true);

    const usernameDisplay = document.getElementById('usernameDisplay');
    const bioDisplay = document.getElementById('bioDisplay');
    const emailDisplay = document.getElementById('emailDisplay');
    const profilePicContainer = document.getElementById('profilePicContainer');
    const logoutBtn = document.getElementById('logoutBtn');
    const highScore = document.getElementById('highScore');
    const userScore = document.getElementById('userScore');
    const userRank = document.getElementById('userRank');
    const themeToggle = document.getElementById('themeToggle');
    const profileAccountActions = document.getElementById('profileAccountActions');

    // Profile photo upload elements
    const profilePhotoInput = document.getElementById('profilePhotoInput');
    const profileAvatarOwnerActions = document.getElementById('profileAvatarOwnerActions');
    const profileChangePhotoBtn = document.getElementById('profileChangePhotoBtn');
    const profileChangePhotoText = document.getElementById('profileChangePhotoText');
    const profileRemovePhotoBtn = document.getElementById('profileRemovePhotoBtn');
    const profilePhotoStatus = document.getElementById('profilePhotoStatus');

    let currentUserData = null;

    function showPhotoFeedback(msg, isError = false) {
      if (!profilePhotoStatus) return;
      profilePhotoStatus.textContent = msg;
      profilePhotoStatus.style.color = isError ? 'var(--account-danger, #ef4444)' : 'var(--account-success, #16a34a)';
      setTimeout(() => {
        if (profilePhotoStatus.textContent === msg) profilePhotoStatus.textContent = '';
      }, 4000);
    }

    function renderAvatar(url, name) {
      if (!profilePicContainer) return;
      const firstLetter = (name || 'User').charAt(0).toUpperCase();
      if (url) {
        profilePicContainer.innerHTML = '';
        const img = document.createElement('img');
        img.className = 'w-28 h-28 rounded-full mx-auto shadow-lg border-4 border-white profile-avatar-image';
        img.alt = 'Profile Picture';
        img.src = url;
        profilePicContainer.appendChild(img);
        if (profileRemovePhotoBtn) {
          profileRemovePhotoBtn.classList.remove('d-none');
        }
      } else {
        profilePicContainer.innerHTML = `<div class="avatar">${firstLetter}</div>`;
        if (profileRemovePhotoBtn) {
          profileRemovePhotoBtn.classList.add('d-none');
        }
      }
    }

    // Owner Profile Photo Upload Handlers
    if (profileChangePhotoBtn && profilePhotoInput) {
      profileChangePhotoBtn.addEventListener('click', () => {
        profilePhotoInput.click();
      });

      profilePhotoInput.addEventListener('change', async () => {
        const file = profilePhotoInput.files?.[0];
        if (!file) return;

        const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        if (!allowed.includes(file.type)) {
          return showPhotoFeedback("Invalid image format. Supported formats: JPEG, PNG, WebP, GIF.", true);
        }
        if (file.size > 5 * 1024 * 1024) {
          return showPhotoFeedback("Image size must be less than 5MB.", true);
        }

        const user = auth.currentUser;
        if (!user) return;

        // Immediate preview
        const previewUrl = URL.createObjectURL(file);
        renderAvatar(previewUrl, currentUserData?.username || user.displayName);

        profileChangePhotoBtn.disabled = true;
        if (profileRemovePhotoBtn) profileRemovePhotoBtn.disabled = true;
        profileChangePhotoText.textContent = "Uploading...";
        showPhotoFeedback("Uploading to Cloudinary...");

        try {
          const secureUrl = await uploadProfilePhotoToServer(user, file);
          currentUserData = { ...currentUserData, profilePhotoUrl: secureUrl, photoURL: secureUrl };
          renderAvatar(secureUrl, currentUserData?.username || user.displayName);
          showPhotoFeedback("Profile photo updated!");
        } catch (err) {
          console.error("Profile photo upload failed:", err);
          showPhotoFeedback(err.message || "Upload failed", true);
          const active = currentUserData?.profilePhotoUrl || currentUserData?.photoURL;
          renderAvatar(active, currentUserData?.username || user.displayName);
        } finally {
          profileChangePhotoBtn.disabled = false;
          if (profileRemovePhotoBtn) profileRemovePhotoBtn.disabled = false;
          profileChangePhotoText.textContent = "Change";
          profilePhotoInput.value = "";
        }
      });
    }

    if (profileRemovePhotoBtn) {
      profileRemovePhotoBtn.addEventListener('click', async () => {
        const user = auth.currentUser;
        if (!user) return;

        profileRemovePhotoBtn.disabled = true;
        profileChangePhotoBtn.disabled = true;
        showPhotoFeedback("Removing photo...");

        try {
          await removeProfilePhotoFromServer(user);
          currentUserData = { ...currentUserData, profilePhotoUrl: '', photoURL: '' };
          renderAvatar(null, currentUserData?.username || user.displayName);
          showPhotoFeedback("Profile photo removed.");
        } catch (err) {
          console.error("Photo removal failed:", err);
          showPhotoFeedback(err.message || "Failed to remove photo", true);
        } finally {
          profileChangePhotoBtn.disabled = false;
          profileRemovePhotoBtn.disabled = false;
        }
      });
    }

    document.addEventListener('userLoaded', (e) => {
      const { user, userData } = e.detail;
      currentUserData = userData;
      emailDisplay.textContent = userData.email || user.email || 'No email';
      usernameDisplay.textContent = userData.username || user.displayName || 'User';
      bioDisplay.textContent = userData.bio || 'No bio added yet';
      userScore.textContent = userData.score ?? 0;
      highScore.textContent = userData.highScore ?? 0;
      userRank.textContent = userData.rank ?? '-';

      profileAvatarOwnerActions.classList.remove('d-none');
      profileAccountActions.classList.remove('d-none');

      const photoUrl = userData.profilePhotoUrl || userData.photoURL || user.photoURL || null;
      syncProfilePhoto(user.uid, photoUrl, (displayUrl) => {
        renderAvatar(displayUrl, userData.username || user.displayName);
      });
    });

    logoutBtn.addEventListener("click", async () => {
      try {
        await auth.signOut();
        window.location.href = "/index.html";
      } catch (error) {
        showStatus("Failed to logout: " + error.message, true);
      }
    });

    themeToggle.addEventListener("click", () => {
      document.body.classList.toggle("dark");
      if (document.body.classList.contains("dark")) {
        document.body.style.background = "linear-gradient(135deg, #111827 0%, #6366f1 100%)";
      } else {
        document.body.style.background = "linear-gradient(135deg, #6366f1 0%, #a5b4fc 100%)";
      }
    });

    // ─── Render Saved Questions in Profile ──────────────────────────────────
    const BOOKMARKS_KEY = "neobranium_quiz_bookmarks";

    function sanitizeQuizPage(page) {
      if (typeof page === 'string' && /^\/htmls\/quiz_htmls\/[a-zA-Z0-9_\-]+\.html$/.test(page)) {
        return page;
      }
      return '/htmls/quiz_htmls/class10-physics-chapter-1.html';
    }

    function renderProfileSavedQuestions() {
      const container = document.getElementById('profileSavedQuestionsContainer');
      const countEl = document.getElementById('profileSavedCount');
      if (!container) return;

      let list = [];
      try { list = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '[]'); } catch (e) {}

      if (countEl) countEl.textContent = list.length;

      if (list.length === 0) {
        container.innerHTML = `
          <div class="text-center py-4">
            <i class="bi bi-bookmark-dash fs-2 text-muted mb-2 d-block"></i>
            <p class="account-muted mb-2">No questions saved yet.</p>
            <a href="/htmls/quiz_htmls/class10-physics-chapter-1.html" class="btn btn-sm btn-outline-primary" style="border-radius:20px;">Try a Quiz &amp; Bookmark Tricky Questions</a>
          </div>
        `;
        return;
      }

      container.replaceChildren();

      list.forEach((item, idx) => {
        const card = document.createElement('div');
        card.className = 'nb-saved-q-card mb-3 p-3 rounded';
        card.style.cssText = 'background:var(--account-surface, rgba(255,255,255,0.04)); border:1px solid var(--account-border, rgba(255,255,255,0.08));';

        const header = document.createElement('div');
        header.className = 'd-flex justify-content-between align-items-center mb-2';

        const badge = document.createElement('span');
        badge.className = 'badge bg-primary';
        badge.style.fontSize = '0.75rem';
        badge.textContent = item.quizTitle || 'Quiz Question';

        const btnGroup = document.createElement('div');

        const toggleBtn = document.createElement('button');
        toggleBtn.className = 'btn btn-sm btn-outline-warning prof-toggle-ans me-2';
        toggleBtn.style.cssText = 'font-size:0.75rem; border-radius:6px;';
        toggleBtn.innerHTML = '<i class="bi bi-eye"></i> Answer';

        const removeBtn = document.createElement('button');
        removeBtn.className = 'btn btn-sm btn-outline-danger prof-remove-bm';
        removeBtn.style.cssText = 'font-size:0.75rem; border-radius:6px;';
        removeBtn.title = 'Remove bookmark';
        removeBtn.innerHTML = '<i class="bi bi-trash"></i>';

        btnGroup.appendChild(toggleBtn);
        btnGroup.appendChild(removeBtn);
        header.appendChild(badge);
        header.appendChild(btnGroup);

        const qText = document.createElement('p');
        qText.className = 'mb-2 fw-semibold';
        qText.style.cssText = 'font-size:0.92rem; color:var(--account-text, #f1f5f9);';
        qText.textContent = item.question || '';

        const ansBox = document.createElement('div');
        ansBox.className = 'd-none p-2 mb-2 rounded prof-ans-box';
        ansBox.id = `prof_ans_${idx}`;
        ansBox.style.cssText = 'background:rgba(16,185,129,0.12); color:#6ee7b7; font-size:0.85rem; border:1px solid rgba(16,185,129,0.25);';

        const strong = document.createElement('strong');
        strong.textContent = 'Correct Answer: ';
        ansBox.appendChild(strong);
        ansBox.appendChild(document.createTextNode(item.answer || ''));

        toggleBtn.addEventListener('click', () => {
          const isHidden = ansBox.classList.contains('d-none');
          ansBox.classList.toggle('d-none', !isHidden);
          toggleBtn.innerHTML = isHidden ? '<i class="bi bi-eye-slash"></i> Hide' : '<i class="bi bi-eye"></i> Answer';
        });

        removeBtn.addEventListener('click', () => {
          let current = [];
          try { current = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '[]'); } catch (e) {}
          current = current.filter(x => x.id !== item.id);
          localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(current));
          renderProfileSavedQuestions();
        });

        const footer = document.createElement('div');
        footer.className = 'd-flex justify-content-between align-items-center pt-2';
        footer.style.cssText = 'border-top:1px solid rgba(255,255,255,0.06); font-size:0.78rem;';

        const dateSpan = document.createElement('span');
        dateSpan.className = 'account-muted';
        dateSpan.textContent = item.savedAt ? 'Bookmarked ' + new Date(item.savedAt).toLocaleDateString() : '';

        const quizLink = document.createElement('a');
        quizLink.className = 'btn btn-sm btn-outline-info py-0 px-2';
        quizLink.style.cssText = 'font-size:0.75rem; border-radius:6px;';
        quizLink.href = sanitizeQuizPage(item.quizPage);
        quizLink.innerHTML = 'Open Quiz <i class="bi bi-arrow-right"></i>';

        footer.appendChild(dateSpan);
        footer.appendChild(quizLink);

        card.appendChild(header);
        card.appendChild(qText);
        card.appendChild(ansBox);
        card.appendChild(footer);

        container.appendChild(card);
      });
    }

    renderProfileSavedQuestions();
  