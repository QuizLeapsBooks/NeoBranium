import { auth, db, checkAccess, rtdb } from '/js/auth.js';
    import { ref, onValue } from 'https://www.gstatic.com/firebasejs/11.9.1/firebase-database.js';
    import { doc, setDoc, serverTimestamp, Timestamp } from 'https://www.gstatic.com/firebasejs/11.9.1/firebase-firestore.js';
    import {
      blockNeoLearnUser,
      getNeoLearnConnections,
      getNeoLearnBlockedUsers,
      getNeoLearnProfile,
      reportNeoLearnProfile,
      toggleLearn,
      unblockNeoLearnUser
    } from '/js/neolearn-social-service.js';
    import { renderPostCard, showConfirmDialog, showReportDialog, showSocialToast, getSavedPosts } from '/js/neolearn-social-ui.js';

    checkAccess(true);
    const loading = document.getElementById('neoLearnProfileLoading');
    const error = document.getElementById('neoLearnProfileError');
    const errorText = document.getElementById('neoLearnProfileErrorText');
    const missing = document.getElementById('neoLearnProfileMissing');
    const content = document.getElementById('neoLearnProfileContent');
    const targetIdFromUrl = new URLSearchParams(location.search).get('uid');
    const detailDialog = document.getElementById('neoLearnPostDetailDialog');
    const connectionsDialog = document.getElementById('neoLearnConnectionsDialog');
    const connectionsTitle = document.getElementById('neoLearnConnectionsTitle');
    const connectionsStatus = document.getElementById('neoLearnConnectionsStatus');
    const connectionsList = document.getElementById('neoLearnConnectionsList');
    const blockedUsersSection = document.getElementById('neoLearnBlockedUsersSection');
    const blockedUsersStatus = document.getElementById('neoLearnBlockedUsersStatus');
    const blockedUsersList = document.getElementById('neoLearnBlockedUsersList');
    const thoughtSection = document.getElementById('thoughtSection');
    const thoughtText = document.getElementById('neoLearnPeerThoughtText');
    const thoughtEditor = document.getElementById('neoLearnThoughtEditor');
    const thoughtInput = document.getElementById('neoLearnThoughtInput');
    const thoughtCount = document.getElementById('neoLearnThoughtCount');
    const thoughtStatus = document.getElementById('neoLearnThoughtStatus');
    let activeUser = null;
    let postsCursor = null;
    let profileTargetId = null;
    let savedThought = '';
    let viewingOwner = false;
    let savingThought = false;
    let profileLoadVersion = 0;
    let scrolledToPostId = null;
    let profileStartedForUid = null;
    let currentResult = null;
    let activeProfileTab = 'posts';

    async function openConnections(type) {
      const isLearners = type === 'learn';
      connectionsTitle.textContent = isLearners ? 'Learners' : 'Learning';
      connectionsStatus.textContent = 'Loading...';
      connectionsList.replaceChildren();
      connectionsDialog.showModal();
      try {
        const profiles = await getNeoLearnConnections(profileTargetId, type, activeUser);
        if (!profiles.length) {
          connectionsStatus.textContent = isLearners ? 'No learners yet.' : 'Not learning any profiles yet.';
          return;
        }
        connectionsStatus.textContent = '';
        profiles.forEach((profile) => {
          const link = document.createElement('a');
          link.className = 'nl-connection-item';
          link.href = `/htmls/neolearn/profile.html?uid=${encodeURIComponent(profile.userId)}`;
          const avatar = document.createElement(profile.profilePhotoUrl ? 'img' : 'span');
          avatar.className = 'nl-social-avatar nl-social-avatar--small' + (profile.profilePhotoUrl ? '' : ' nl-social-avatar-fallback');
          if (profile.profilePhotoUrl) {
            avatar.src = profile.profilePhotoUrl;
            avatar.alt = `${profile.name || 'Learner'} profile photo`;
            avatar.loading = 'lazy';
          } else {
            avatar.textContent = (profile.name || 'L').trim().charAt(0).toUpperCase();
            avatar.setAttribute('aria-label', `${profile.name || 'Learner'} profile photo unavailable`);
          }
          const identity = document.createElement('span');
          identity.className = 'nl-connection-identity';
          const name = document.createElement('strong');
          name.textContent = profile.name || 'NeoLearn learner';
          identity.append(name);
          if (profile.username) {
            const username = document.createElement('span');
            username.textContent = `@${profile.username}`;
            identity.append(username);
          }
          link.append(avatar, identity);
          connectionsList.append(link);
        });
      } catch (loadError) {
        connectionsStatus.textContent = loadError.message || 'Connections could not be loaded.';
      }
    }

    async function loadBlockedUsers() {
      blockedUsersStatus.textContent = 'Loading blocked users...';
      blockedUsersList.replaceChildren();
      try {
        const blockedUsers = await getNeoLearnBlockedUsers(activeUser);
        if (!blockedUsers.length) {
          blockedUsersStatus.textContent = 'You have not blocked anyone.';
          return;
        }

        blockedUsersStatus.textContent = '';
        blockedUsers.forEach((profile) => {
          const row = document.createElement('div');
          row.className = 'nl-blocked-user-row';

          const link = document.createElement('a');
          link.className = 'nl-connection-item';
          link.href = `/htmls/neolearn/profile.html?uid=${encodeURIComponent(profile.userId)}`;
          const avatar = document.createElement(profile.profilePhotoUrl ? 'img' : 'span');
          avatar.className = 'nl-social-avatar nl-social-avatar--small' + (profile.profilePhotoUrl ? '' : ' nl-social-avatar-fallback');
          if (profile.profilePhotoUrl) {
            avatar.src = profile.profilePhotoUrl;
            avatar.alt = `${profile.name || 'Learner'} profile photo`;
            avatar.loading = 'lazy';
          } else {
            avatar.textContent = (profile.name || 'L').trim().charAt(0).toUpperCase();
            avatar.setAttribute('aria-hidden', 'true');
          }
          const identity = document.createElement('span');
          identity.className = 'nl-connection-identity';
          const name = document.createElement('strong');
          name.textContent = profile.name || profile.username || profile.userId;
          identity.append(name);
          if (profile.username) {
            const username = document.createElement('span');
            username.textContent = `@${profile.username}`;
            identity.append(username);
          }
          link.append(avatar, identity);

          const unblockButton = document.createElement('button');
          unblockButton.type = 'button';
          unblockButton.className = 'nl-social-button nl-social-button--secondary';
          unblockButton.textContent = 'Unblock';
          unblockButton.setAttribute('aria-label', `Unblock ${profile.name || profile.username || profile.userId}`);
          unblockButton.addEventListener('click', () => {
            showConfirmDialog({
              title: 'Unblock User',
              message: `Unblock ${profile.name || profile.username || 'this user'}? They will be able to see your shared learning moments again.`,
              confirmText: 'Unblock',
              onConfirm: async () => {
                await unblockNeoLearnUser(profile.userId, activeUser);
                await loadBlockedUsers();
              }
            });
          });

          row.append(link, unblockButton);
          blockedUsersList.append(row);
        });
      } catch (loadError) {
        blockedUsersStatus.textContent = loadError.message || 'Blocked users could not be loaded.';
      }
    }

    const renderProfileData = (result, loadMore) => {
        const profile = result.profile;
        document.title = `${profile.name || 'NeoProfile'} | NeoLearn`;
        document.getElementById('neoLearnProfilePageTitle').textContent = result.isOwner ? 'NeoProfile' : 'Learner profile';
        document.getElementById('neoLearnPeerName').textContent = profile.name || 'NeoLearn learner';
        const avatarHost = document.getElementById('neoLearnPeerAvatar');
        avatarHost.replaceChildren();
        if (profile.profilePhotoUrl) {
          const avatar = document.createElement('img');
          avatar.className = 'nl-social-avatar';
          avatar.src = profile.profilePhotoUrl;
          avatar.alt = `${profile.name || 'Learner'} profile photo`;
          avatar.loading = 'lazy';
          avatarHost.append(avatar);
        } else {
          const fallback = document.createElement('span');
          fallback.className = 'nl-social-avatar nl-social-avatar-fallback';
          fallback.textContent = (profile.name || 'L').trim().charAt(0).toUpperCase();
          fallback.setAttribute('aria-label', `${profile.name || 'Learner'} profile photo unavailable`);
          avatarHost.append(fallback);
        }

        document.getElementById('neoLearnPeerUsername').textContent = profile.username ? `@${profile.username}` : '';
        document.getElementById('neoLearnPeerBio').textContent = profile.bio || '';
        document.getElementById('neoLearnPeerPostsCount').textContent = String(profile.postsCount ?? result.posts.length);
        document.getElementById('neoLearnPeerLearnCount').textContent = String(profile.learnCount ?? 0);
        document.getElementById('neoLearnPeerLearningCount').textContent = String(profile.learningCount ?? 0);

        // Render presence and last seen if permitted by peer's privacy setting
        const presenceEl = document.getElementById('neoLearnPeerPresence');
        if (presenceEl) {
          if (!result.isOwner && profile.showLastSeen !== false) {
            presenceEl.style.display = 'flex';
            presenceEl.className = 'nl-presence-status';
            presenceEl.innerHTML = '<span class="nl-presence-dot"></span><span>Checking presence…</span>';
            const presenceRef = ref(rtdb, `/neolearn_realtime/presence/` + profile.userId);
            onValue(presenceRef, (snap) => {
              const status = snap.val();
              if (status && status.state === 'online') {
                presenceEl.className = 'nl-presence-status is-online';
                presenceEl.innerHTML = '<span class="nl-presence-dot online"></span><span>Online</span>';
              } else if (status && status.last_changed) {
                const date = new Date(status.last_changed);
                const now = new Date();
                const isToday = now.toDateString() === date.toDateString();
                const yesterday = new Date(now);
                yesterday.setDate(now.getDate() - 1);
                const isYesterday = yesterday.toDateString() === date.toDateString();
                const timeStr = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
                const formatted = isToday ? `today at ${timeStr}` : (isYesterday ? `yesterday at ${timeStr}` : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date));
                presenceEl.className = 'nl-presence-status';
                presenceEl.innerHTML = `<span class="nl-presence-dot"></span><span>Last seen ${formatted}</span>`;
              } else {
                presenceEl.className = 'nl-presence-status';
                presenceEl.innerHTML = '<span class="nl-presence-dot"></span><span>Offline</span>';
              }
            }, { onlyOnce: true });
          } else {
            presenceEl.style.display = 'none';
            presenceEl.innerHTML = '';
          }
        }

        const actions = document.getElementById('neoLearnPeerActions');
        actions.replaceChildren();

        const shareButton = document.createElement('button');
        shareButton.type = 'button';
        shareButton.className = 'nl-social-button nl-social-button--secondary';
        shareButton.innerHTML = '<i class="bi bi-share" aria-hidden="true"></i> Share';
        shareButton.setAttribute('aria-label', `Share ${profile.name || 'Learner'}'s profile`);
        shareButton.addEventListener('click', async () => {
          const shareUrl = `${location.origin}/htmls/neolearn/profile.html?uid=${encodeURIComponent(profile.userId)}`;
          const shareText = `Check out ${profile.name || 'this profile'} on NeoLearn!`;
          if (navigator.share) {
            try {
              await navigator.share({ title: profile.name || 'NeoProfile', text: shareText, url: shareUrl });
              return;
            } catch (e) {
              if (e.name === 'AbortError') return;
            }
          }
          try {
            await navigator.clipboard.writeText(shareUrl);
            showSocialToast('Profile link copied to clipboard!');
          } catch (e) {
            showSocialToast('Failed to copy link');
          }
        });

        if (result.isOwner) {
          const editButton = document.createElement('a');
          editButton.className = 'nl-social-button nl-social-button--secondary';
          editButton.href = '/htmls/setting.html#neolearnSection';
          editButton.innerHTML = '<i class="bi bi-pencil" aria-hidden="true"></i> Edit Profile &amp; Privacy';
          actions.append(editButton, shareButton);
        } else {
          const learnButton = document.createElement('button');
          learnButton.type = 'button';
          learnButton.className = `nl-social-button ${profile.isLearning ? 'nl-social-button--secondary' : 'nl-social-button--primary'}`;
          learnButton.textContent = profile.isLearning ? 'Learning' : 'Learn';
          const messageButton = document.createElement('a');
          messageButton.className = 'nl-social-button nl-social-button--secondary';
          messageButton.href = `/htmls/neolearn/messages.html?uid=${encodeURIComponent(profile.userId)}`;
          const canReceiveMessages = profile.messagePrivacy !== 'none' && (profile.messagePrivacy !== 'learning_only' || profile.isLearning);
          messageButton.hidden = !profile.isLearning || !canReceiveMessages;
          messageButton.innerHTML = '<i class="bi bi-chat-dots" aria-hidden="true"></i> Message';
          learnButton.addEventListener('click', async () => {
            const wasLearning = profile.isLearning === true;
            learnButton.disabled = true;
            learnButton.textContent = '...';
            try {
              const summary = await toggleLearn(profile.userId, wasLearning);
              profile.isLearning = summary.isLearning;
              messageButton.hidden = !summary.isLearning;
              learnButton.className = `nl-social-button ${summary.isLearning ? 'nl-social-button--secondary' : 'nl-social-button--primary'}`;
              learnButton.textContent = summary.isLearning ? 'Learning' : 'Learn';
              document.getElementById('neoLearnPeerLearnCount').textContent = String(summary.learnCount);
            } catch (err) {
              learnButton.textContent = wasLearning ? 'Learning' : 'Learn';
              alert(err.message || 'Could not update learn status.');
            } finally {
              learnButton.disabled = false;
            }
          });

          const status = document.createElement('span');
          status.className = 'nl-profile-learns-you';
          status.textContent = profile.isLearnedByViewer ? 'Learns you' : '';

          const menuWrap = document.createElement('div');
          menuWrap.className = 'nl-post-menu-wrap';
          const menuBtn = document.createElement('button');
          menuBtn.type = 'button';
          menuBtn.className = 'nl-post-menu-btn nl-social-button nl-social-button--secondary';
          menuBtn.setAttribute('aria-label', 'Profile options');
          menuBtn.setAttribute('aria-haspopup', 'true');
          menuBtn.setAttribute('aria-expanded', 'false');
          menuBtn.innerHTML = '<i class="bi bi-three-dots" aria-hidden="true"></i>';

          const menuDropdown = document.createElement('div');
          menuDropdown.className = 'nl-post-menu-dropdown';
          menuDropdown.hidden = true;

          const blockedBadge = document.createElement('span');
          blockedBadge.className = 'nl-social-inline-status';
          blockedBadge.style.color = 'var(--account-danger)';
            blockedBadge.textContent = result.isBlocked ? 'Blocked' : '';

          const unblockBtn = document.createElement('button');
          unblockBtn.type = 'button';
          unblockBtn.className = 'nl-social-button nl-social-button--secondary';
          unblockBtn.textContent = 'Unblock';
          unblockBtn.hidden = !result.isBlocked;
          unblockBtn.addEventListener('click', () => {
             showConfirmDialog({
              title: 'Unblock User',
              message: 'Are you sure you want to unblock this user? They will be able to see your shared learning moments again.',
              confirmText: 'Unblock',
              onConfirm: async () => {
                await unblockNeoLearnUser(profile.userId, activeUser);
                await loadProfile();
              }
            });
          });

          if (result.isBlocked) {
            actions.append(blockedBadge, unblockBtn);
          } else {
            const blockItem = document.createElement('button');
            blockItem.type = 'button';
            blockItem.className = 'nl-post-menu-item';
            blockItem.innerHTML = '<i class="bi bi-slash-circle me-2" aria-hidden="true"></i> Block User';
            blockItem.addEventListener('click', (e) => {
              e.stopPropagation();
              menuDropdown.hidden = true;
              showConfirmDialog({
                title: 'Block User',
                message: 'Are you sure you want to block this user?',
                confirmText: 'Block User',
                danger: true,
                onConfirm: async () => {
                  await blockNeoLearnUser(profile.userId, activeUser);
                  await loadProfile();
                }
              });
            });

            const reportItem = document.createElement('button');
            reportItem.type = 'button';
            reportItem.className = 'nl-post-menu-item';
            reportItem.innerHTML = '<i class="bi bi-flag me-2" aria-hidden="true"></i> Report Profile';
            reportItem.addEventListener('click', (e) => {
              e.stopPropagation();
              menuDropdown.hidden = true;
              showReportDialog({
                title: 'Report Profile',
                itemType: 'profile',
                onReport: (reason) => reportNeoLearnProfile(profile.userId, reason, activeUser)
              });
            });

            menuDropdown.append(blockItem, reportItem);
            menuBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              const isHidden = menuDropdown.hidden;
              document.querySelectorAll('.nl-post-menu-dropdown').forEach((d) => { d.hidden = true; });
              menuDropdown.hidden = !isHidden;
              menuBtn.setAttribute('aria-expanded', String(!isHidden));
            });
            menuWrap.append(menuBtn, menuDropdown);
            actions.append(learnButton, messageButton, shareButton, status, menuWrap);
          }
        }

        currentResult = result;
        const profileTabs = document.getElementById('neoLearnProfileTabs');
        if (profileTabs) {
          profileTabs.hidden = !result.isOwner;
        }

        savedThought = profile.thoughtOfTheDay || '';
        viewingOwner = result.isOwner;
        thoughtText.textContent = savedThought;
        thoughtText.hidden = !savedThought;
        thoughtSection.hidden = result.isBlocked || (!savedThought && !result.isOwner);
        document.getElementById('editNeoLearnThought').hidden = !result.isOwner || !savedThought;
        thoughtEditor.hidden = !result.isOwner || Boolean(savedThought);
        thoughtInput.value = savedThought;
        thoughtCount.textContent = `${thoughtInput.value.length}/280`;

        if (activeProfileTab === 'saved' && result.isOwner) {
          renderSavedTab();
          return;
        }

        const postsGrid = document.getElementById('neoLearnPeerPostsGrid');
        document.getElementById('neoLearnPeerPostsHeading').textContent = result.isOwner ? 'My Posts' : 'Learning moments';
        document.getElementById('neoLearnPeerPostsSubtitle').textContent = result.isOwner ? 'Posts you have shared on NeoLearn.' : 'Posts shared on NeoLearn.';
        if (!loadMore) {
          Array.from(postsGrid.children).forEach((child) => {
            if (child.cleanupRtdb) child.cleanupRtdb();
          });
          postsGrid.replaceChildren();
        }
        const fragment = document.createDocumentFragment();
        (Array.isArray(result.posts) ? result.posts : []).forEach((post) => {
          const card = renderPostCard(post, profile, detailDialog, { isOwner: result.isOwner });
          card.id = `post-${post.postId}`;
          fragment.append(card);
        });
        postsGrid.append(fragment);
        postsCursor = result.nextPostCursor || null;
        document.getElementById('loadMoreNeoLearnPeerPosts').hidden = result.isBlocked || !result.hasMorePosts;
        const emptyState = document.getElementById('neoLearnPeerPostsEmpty');
        if (result.isBlocked) {
          emptyState.hidden = false;
          emptyState.querySelector('h3').textContent = 'User blocked';
          emptyState.querySelector('p').textContent = 'You have blocked this user. Unblock to view their shared moments.';
          document.getElementById('neoLearnPeerPostsSubtitle').textContent = 'Posts are hidden because this user is blocked.';
        } else {
          emptyState.hidden = (profile.postsCount ?? result.posts.length) > 0;
          emptyState.querySelector('h3').textContent = 'No posts yet';
          emptyState.querySelector('p').textContent = result.isOwner ? 'You have not shared any posts yet.' : 'There are no shared learning moments here yet.';
          document.getElementById('neoLearnPeerPostsSubtitle').textContent = result.isOwner ? 'Your posts shared on NeoLearn.' : 'Posts shared on NeoLearn.';
        }
        content.hidden = false;
        blockedUsersSection.hidden = !result.isOwner;
        if (result.isOwner) loadBlockedUsers();
        if (location.hash && !scrolledToPostId) {
          let requestedPostId = '';
          try {
            requestedPostId = decodeURIComponent(location.hash.slice(1));
          } catch {}
          const requestedPost = requestedPostId ? document.getElementById(requestedPostId) : null;
          if (requestedPost) {
            scrolledToPostId = requestedPostId;
            requestedPost.classList.add('is-deep-linked');
            requestAnimationFrame(() => requestedPost.scrollIntoView({
              behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
              block: 'center'
            }));
            window.setTimeout(() => requestedPost.classList.remove('is-deep-linked'), 1800);
          }
        }
    };

    async function loadProfile(loadMore = false) {
      if (!activeUser) return;
      const loadVersion = ++profileLoadVersion;
      const cursorToSend = loadMore ? postsCursor : null;
      let hasRenderedCache = false;
      const cacheKey = `neolearnProfileCache_${activeUser.uid}_${targetIdFromUrl || activeUser.uid}`;
      
      if (!loadMore) {
        profileTargetId = targetIdFromUrl || activeUser.uid;
        postsCursor = null;
        const cachedStr = sessionStorage.getItem(cacheKey);
        if (cachedStr) {
          try {
            const cachedResult = JSON.parse(cachedStr);
            if (cachedResult?.profile?.userId === profileTargetId && Array.isArray(cachedResult.posts)) {
              renderProfileData(cachedResult, loadMore);
              hasRenderedCache = true;
            }
          } catch(e) {}
        }
      }
      
      if (!hasRenderedCache) {
        loading.hidden = false;
        error.hidden = true;
        missing.hidden = true;
        if (!loadMore) {
          content.hidden = true;
        }
      } else {
        loading.hidden = true;
      }
      
      try {
        const result = await getNeoLearnProfile(activeUser, profileTargetId, cursorToSend);
        if (loadVersion !== profileLoadVersion) return;
        if (!loadMore) sessionStorage.setItem(cacheKey, JSON.stringify(result));
        renderProfileData(result, loadMore);

      } catch (loadError) {
        if (loadVersion !== profileLoadVersion) return;
        if (loadError.message === 'NeoLearn profile not found.') {
          missing.hidden = false;
        } else {
          errorText.textContent = loadError.message || 'Something went wrong.';
          error.hidden = false;
        }
      } finally {
        loading.hidden = true;
      }
    }

    function renderSavedTab() {
      const postsGrid = document.getElementById('neoLearnPeerPostsGrid');
      Array.from(postsGrid.children).forEach((child) => {
        if (child.cleanupRtdb) child.cleanupRtdb();
      });
      postsGrid.replaceChildren();

      document.getElementById('neoLearnPeerPostsHeading').textContent = 'Saved Posts';
      document.getElementById('neoLearnPeerPostsSubtitle').textContent = 'Posts you have saved to your collection.';
      document.getElementById('loadMoreNeoLearnPeerPosts').hidden = true;

      const savedPosts = getSavedPosts(activeUser?.uid);
      const emptyState = document.getElementById('neoLearnPeerPostsEmpty');
      if (savedPosts.length === 0) {
        emptyState.hidden = false;
        emptyState.querySelector('h3').textContent = 'No saved posts';
        emptyState.querySelector('p').textContent = 'When you save posts, they will appear here.';
      } else {
        emptyState.hidden = true;
        const fragment = document.createDocumentFragment();
        savedPosts.forEach((post) => {
          const card = renderPostCard(post, post.author || currentResult?.profile || {}, detailDialog, { isOwner: false });
          card.id = `post-${post.postId}`;
          fragment.append(card);
        });
        postsGrid.append(fragment);
      }
    }

    const tabPosts = document.getElementById('profileTabPosts');
    const tabSaved = document.getElementById('profileTabSaved');
    if (tabPosts && tabSaved) {
      tabPosts.addEventListener('click', () => {
        if (activeProfileTab === 'posts') return;
        activeProfileTab = 'posts';
        tabPosts.classList.add('is-active');
        tabSaved.classList.remove('is-active');
        if (currentResult) renderProfileData(currentResult, false);
      });
      tabSaved.addEventListener('click', () => {
        if (activeProfileTab === 'saved') return;
        activeProfileTab = 'saved';
        tabSaved.classList.add('is-active');
        tabPosts.classList.remove('is-active');
        renderSavedTab();
      });
    }

    document.getElementById('retryNeoLearnProfile').addEventListener('click', loadProfile);
    document.getElementById('neoLearnPeerLearnCountButton').addEventListener('click', () => openConnections('learn'));
    document.getElementById('neoLearnPeerLearningCountButton').addEventListener('click', () => openConnections('learning'));
    document.getElementById('loadMoreNeoLearnPeerPosts').addEventListener('click', () => loadProfile(true));
    document.addEventListener('neolearn:post-deleted', (event) => {
      if (!event.detail?.postId) return;
      // A deleted card must not be restored from the profile's session cache.
      sessionStorage.removeItem(`neolearnProfileCache_${activeUser?.uid}_${profileTargetId || targetIdFromUrl || activeUser?.uid}`);
      loadProfile();
    });
    document.addEventListener('neolearn:post-updated', (event) => {
      if (!event.detail?.postId || !viewingOwner) return;
      sessionStorage.removeItem(`neolearnProfileCache_${activeUser?.uid}_${profileTargetId || targetIdFromUrl || activeUser?.uid}`);
    });
    document.getElementById('editNeoLearnThought').addEventListener('click', () => {
      thoughtInput.value = savedThought;
      thoughtCount.textContent = `${thoughtInput.value.length}/280`;
      thoughtEditor.hidden = false;
      thoughtInput.focus();
    });
    thoughtInput.addEventListener('input', () => {
      thoughtCount.textContent = `${thoughtInput.value.length}/280`;
    });
    document.getElementById('cancelNeoLearnThought').addEventListener('click', () => {
      thoughtInput.value = savedThought;
      thoughtCount.textContent = `${thoughtInput.value.length}/280`;
      thoughtStatus.textContent = '';
      thoughtEditor.hidden = Boolean(savedThought);
    });
    document.getElementById('saveNeoLearnThought').addEventListener('click', async () => {
      if (!viewingOwner || !activeUser || savingThought) return;
      const text = thoughtInput.value.trim();
      if (!text) {
        thoughtStatus.textContent = 'Please enter your thought before saving.';
        return;
      }
      savingThought = true;
      const saveButton = document.getElementById('saveNeoLearnThought');
      saveButton.disabled = true;
      saveButton.textContent = 'Saving...';
      try {
        const expiresAtMillis = Date.now() + 24 * 60 * 60 * 1000;
        await setDoc(doc(db, 'users', activeUser.uid), {
          thoughtOfTheDay: text,
          thoughtOfTheDayCreatedAt: serverTimestamp(),
          thoughtOfTheDayExpiresAt: Timestamp.fromMillis(expiresAtMillis),
          updatedAt: serverTimestamp()
        }, { merge: true });
        savedThought = text;
        thoughtText.textContent = text;
        thoughtText.hidden = false;
        document.getElementById('editNeoLearnThought').hidden = false;
        thoughtSection.hidden = false;
        thoughtStatus.textContent = 'Thought of the Day saved.';
        thoughtEditor.hidden = true;
      } catch (saveError) {
        thoughtStatus.textContent = `Thought could not be saved: ${saveError.message}`;
      } finally {
        savingThought = false;
        saveButton.disabled = false;
        saveButton.textContent = 'Save Thought';
      }
    });
    document.querySelector('[data-post-detail-close]').addEventListener('click', () => detailDialog.close());
    document.querySelector('[data-connections-close]').addEventListener('click', () => connectionsDialog.close());
    detailDialog.addEventListener('click', (event) => {
      if (event.target === detailDialog) detailDialog.close();
    });
    connectionsDialog.addEventListener('click', (event) => {
      if (event.target === connectionsDialog) connectionsDialog.close();
    });
    document.addEventListener('userLoaded', (event) => {
      const user = event.detail?.user || auth.currentUser;
      if (!user || profileStartedForUid === user.uid) return;
      activeUser = user;
      profileStartedForUid = user.uid;
      loadProfile();
    }, { once: true });
    if (auth.currentUser) {
      activeUser = auth.currentUser;
      profileStartedForUid = activeUser.uid;
      loadProfile();
    }
  