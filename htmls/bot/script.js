import { auth, onAuthStateChanged, signOut, loadUserData, buildSignInUrl } from '/js/auth.js';
import { AiHistorySDK } from '/js/ai-history-sdk.js';
import { renderRichResponse } from './visual-renderer.js';

class NsxWorkspace {
  constructor() {
    this.apiBaseUrl = this.resolveApiBaseUrl();
    this.chatHistory = []; // { role: 'user' | 'assistant', content: string, attachments?: [], documentMeta?: {} }
    this.conversations = [];
    this.nextCursor = null;
    this.hasMoreConversations = false;
    this.activeConversationId = null;
    this.activeTitle = 'New Chat';

    this.isStreaming = false;
    this.imageMode = false;
    this.imageUsage = null;
    this.imageUploadUsage = null;
    this.imageLibraryType = 'uploaded';
    this.imageLibraryItems = [];
    this.imageLibraryLoadSequence = 0;
    this.abortController = null;
    this.pendingImages = []; // { file, dataUrl, mimeType, name }
    this.pendingDocument = null; // { fileName, fileType, text, charCount, truncated }
    this.pendingDeleteId = null;
    this.searchQuery = '';
    this.autoScrollEnabled = true;
    this.latestInteractiveContext = null;

    this.aiHistory = new AiHistorySDK({
      feature: 'ai_assistant',
      getAuthToken: () => auth.currentUser?.getIdToken()
    });

    this.cacheDom();
    this.initTheme();
    this.initSidebarState();
    this.initVoiceInput();
    this.bindEvents();
    this.initAuth();
  }

  resolveApiBaseUrl() {
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return `http://${window.location.hostname}:3000/api`;
    }
    return 'https://neobranium.onrender.com/api';
  }

  cacheDom() {
    this.appEl = document.getElementById('nsx-app');
    this.sidebarEl = document.getElementById('sidebar');
    this.backdropEl = document.getElementById('sidebar-backdrop');
    this.sidebarCollapseBtn = document.getElementById('sidebar-collapse-btn');
    this.sidebarExpandBtn = document.getElementById('sidebar-expand-btn');

    this.newChatBtn = document.getElementById('new-chat-btn');
    this.openImageLibraryBtn = document.getElementById('open-image-library-btn');
    this.imageLibraryModal = document.getElementById('image-library-modal');
    this.imageLibraryCloseBtn = document.getElementById('image-library-close');
    this.imageLibraryGrid = document.getElementById('image-library-grid');
    this.imageLibrarySearch = document.getElementById('image-library-search');
    this.imageLibraryTabs = [...document.querySelectorAll('.nsx-image-library-tab')];
    this.topbarNewChatBtn = document.getElementById('topbar-new-chat-btn');
    this.convSearchInput = document.getElementById('conv-search');
    this.convSearchClear = document.getElementById('conv-search-clear');
    this.convListEl = document.getElementById('conv-list');
    this.convLoadMoreBtn = document.getElementById('conv-load-more');

    this.userAvatarEl = document.getElementById('user-avatar');
    this.userNameEl = document.getElementById('user-name');
    this.userSubEl = document.getElementById('user-sub');
    this.authActionBtn = document.getElementById('auth-action-btn');
    this.authActionIcon = document.getElementById('auth-action-icon');
    this.authActionLabel = document.getElementById('auth-action-label');
    this.authBannerEl = document.getElementById('auth-banner');

    this.activeConvTitleEl = document.getElementById('active-conv-title');
    this.themeToggleBtn = document.getElementById('theme-toggle-btn');
    this.topbarThemeBtn = document.getElementById('topbar-theme-btn');
    this.themeToggleIcon = document.getElementById('theme-toggle-icon');
    this.topbarThemeIcon = document.getElementById('topbar-theme-icon');

    this.chatScrollEl = document.getElementById('chat-scroll-area');
    this.welcomeEl = document.getElementById('welcome-screen');
    this.chatBodyEl = document.getElementById('chat-body');
    this.scrollBottomBtn = document.getElementById('scroll-bottom-btn');

    this.attachmentStripEl = document.getElementById('attachment-strip');
    this.attachImageBtn = document.getElementById('attach-image-btn');
    this.attachDocBtn = document.getElementById('attach-doc-btn');
    this.imageFileInput = document.getElementById('image-file-input');
    this.docFileInput = document.getElementById('doc-file-input');
    this.chatInput = document.getElementById('chat-input');
    this.generateImageBtn = document.getElementById('generate-image-btn');
    this.imageUsagePill = document.getElementById('image-usage-pill');
    this.voiceBtn = document.getElementById('voice-btn');
    this.sendBtn = document.getElementById('send-btn');
    this.stopBtn = document.getElementById('stop-btn');

    this.confirmModalEl = document.getElementById('confirm-modal');
    this.confirmCancelBtn = document.getElementById('confirm-cancel-btn');
    this.confirmOkBtn = document.getElementById('confirm-ok-btn');

    this.visualModalEl = document.getElementById('visual-modal');
    this.visualModalTitle = document.getElementById('visual-modal-title');
    this.visualModalBody = document.getElementById('visual-modal-body');
    this.visualModalClose = document.getElementById('visual-modal-close');

    this.toastEl = document.getElementById('nsx-toast');
  }

  /* ── Theme ──────────────────────────────────────────────────────────── */

  isDark() {
    return document.body.classList.contains('dark-mode');
  }

  initTheme() {
    const saved = localStorage.getItem('theme');
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const dark = saved ? saved === 'dark' : prefersDark;
    document.body.classList.toggle('dark-mode', dark);
    this.updateThemeIcons(dark);
  }

  toggleTheme() {
    const nextDark = !this.isDark();
    document.body.classList.toggle('dark-mode', nextDark);
    localStorage.setItem('theme', nextDark ? 'dark' : 'light');
    this.updateThemeIcons(nextDark);
    // Re-render AI messages so charts and Mermaid diagrams adopt the new theme
    this.rerenderAiVisuals();
  }

  updateThemeIcons(dark) {
    const icon = dark ? 'light_mode' : 'dark_mode';
    if (this.themeToggleIcon) this.themeToggleIcon.textContent = icon;
    if (this.topbarThemeIcon) this.topbarThemeIcon.textContent = icon;
  }

  async rerenderAiVisuals() {
    const aiNodes = this.chatBodyEl.querySelectorAll('.nsx-msg-ai');
    for (const node of aiNodes) {
      const idx = Number(node.dataset.msgIndex);
      const msg = this.chatHistory[idx];
      const contentEl = node.querySelector('.nsx-msg-ai-render');
      if (msg && msg.role === 'assistant' && contentEl) {
        await renderRichResponse(contentEl, msg.content, {
          isStreaming: false,
          isDark: this.isDark(),
          onFullscreen: (title, svgEl) => this.openVisualModal(title, svgEl)
        });
      }
    }
  }

  /* ── Sidebar State ──────────────────────────────────────────────────── */

  initSidebarState() {
    if (localStorage.getItem('nsx_sidebar_collapsed') === '1') {
      this.appEl.classList.add('sidebar-collapsed');
    }
  }

  toggleSidebar(forceOpen = null) {
    const isMobile = window.innerWidth <= 900;
    if (isMobile) {
      const open = forceOpen !== null ? forceOpen : !this.appEl.classList.contains('sidebar-mobile-open');
      this.appEl.classList.toggle('sidebar-mobile-open', open);
    } else {
      const collapsed = forceOpen !== null ? !forceOpen : !this.appEl.classList.contains('sidebar-collapsed');
      this.appEl.classList.toggle('sidebar-collapsed', collapsed);
      localStorage.setItem('nsx_sidebar_collapsed', collapsed ? '1' : '0');
    }
  }

  /* ── Events ─────────────────────────────────────────────────────────── */

  bindEvents() {
    this.sidebarCollapseBtn.addEventListener('click', () => this.toggleSidebar(false));
    this.sidebarExpandBtn.addEventListener('click', () => this.toggleSidebar(true));
    this.backdropEl.addEventListener('click', () => this.toggleSidebar(false));

    this.newChatBtn.addEventListener('click', () => this.startNewChat());
    this.topbarNewChatBtn.addEventListener('click', () => this.startNewChat());
    this.openImageLibraryBtn.addEventListener('click', () => this.openImageLibrary());
    this.imageLibraryCloseBtn.addEventListener('click', () => { this.imageLibraryModal.hidden = true; });
    this.imageLibraryModal.addEventListener('click', event => {
      if (event.target === this.imageLibraryModal) this.imageLibraryModal.hidden = true;
    });
    this.imageLibraryTabs.forEach(tab => tab.addEventListener('click', () => {
      this.imageLibraryType = tab.dataset.imageType;
      this.imageLibraryTabs.forEach(item => {
        const selected = item === tab;
        item.classList.toggle('active', selected);
        item.setAttribute('aria-selected', String(selected));
      });
      void this.loadImageLibrary();
    }));
    this.imageLibrarySearch.addEventListener('input', () => void this.loadImageLibrary());

    this.themeToggleBtn.addEventListener('click', () => this.toggleTheme());
    this.topbarThemeBtn.addEventListener('click', () => this.toggleTheme());

    this.convSearchInput.addEventListener('input', () => {
      this.searchQuery = this.convSearchInput.value.trim().toLowerCase();
      this.convSearchClear.hidden = !this.searchQuery;
      this.renderConversationList();
    });

    this.convSearchClear.addEventListener('click', () => {
      this.convSearchInput.value = '';
      this.searchQuery = '';
      this.convSearchClear.hidden = true;
      this.renderConversationList();
    });

    this.convLoadMoreBtn.addEventListener('click', () => this.loadConversations({ append: true }));

    this.authActionBtn.addEventListener('click', async () => {
      if (auth.currentUser && !auth.currentUser.isAnonymous) {
        await signOut(auth);
        sessionStorage.removeItem('isGuestMode');
        window.location.href = buildSignInUrl();
      } else {
        window.location.href = buildSignInUrl();
      }
    });

    // Local interactive component state tracking (zero network calls)
    this.chatBodyEl.addEventListener('nsx:interaction', e => {
      if (e.detail && typeof e.detail.stateSummary === 'string') {
        this.latestInteractiveContext = {
          componentType: e.detail.componentType || 'visual',
          title: e.detail.title || '',
          stateSummary: e.detail.stateSummary
        };
      }
    });

    // Starter prompt cards
    document.getElementById('starter-grid').addEventListener('click', e => {
      const card = e.target.closest('.nsx-starter-card');
      if (!card) return;
      const prompt = card.dataset.prompt;
      if (!prompt) return;
      this.chatInput.value = prompt;
      this.autoResizeInput();
      this.updateComposerButtons();
      this.handleSend();
    });

    // Composer
    this.chatInput.addEventListener('input', () => {
      this.autoResizeInput();
      this.updateComposerButtons();
    });

    this.chatInput.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.handleSend();
      }
    });

    this.sendBtn.addEventListener('click', () => this.handleSend());
    this.stopBtn.addEventListener('click', () => this.stopGeneration());

    if (this.generateImageBtn) {
      this.generateImageBtn.addEventListener('click', () => {
        if (this.imageUsage && this.imageUsage.remainingGenerations <= 0) {
          this.showToast('Daily image generation limit reached. Try again tomorrow.');
          return;
        }
        this.imageMode = !this.imageMode;
        this.updateImageModeUi();
        this.chatInput.focus();
      });
    }

    // Attachments
    this.attachImageBtn.addEventListener('click', () => this.imageFileInput.click());
    this.attachDocBtn.addEventListener('click', () => this.docFileInput.click());

    this.imageFileInput.addEventListener('change', e => {
      this.handleImageFiles(Array.from(e.target.files || []));
      this.imageFileInput.value = '';
    });

    this.docFileInput.addEventListener('change', e => {
      const file = e.target.files?.[0];
      if (file) this.handleDocumentFile(file);
      this.docFileInput.value = '';
    });

    // Smart auto-scroll tracking
    this.chatScrollEl.addEventListener('scroll', () => {
      const distanceFromBottom = this.chatScrollEl.scrollHeight - this.chatScrollEl.scrollTop - this.chatScrollEl.clientHeight;
      this.autoScrollEnabled = distanceFromBottom < 90;
      this.scrollBottomBtn.hidden = distanceFromBottom < 180;
    });

    this.scrollBottomBtn.addEventListener('click', () => {
      this.autoScrollEnabled = true;
      this.scrollToBottom(true);
    });

    // Modals
    this.confirmCancelBtn.addEventListener('click', () => this.closeDeleteModal());
    this.confirmOkBtn.addEventListener('click', () => this.confirmDeleteConversation());
    this.visualModalClose.addEventListener('click', () => this.closeVisualModal());
    this.visualModalEl.addEventListener('click', e => {
      if (e.target === this.visualModalEl) this.closeVisualModal();
    });
  }

  /* ── Auth (NeoBranium /js/auth.js) ──────────────────────────────────── */

  async initAuth() {
    this.chatInput.disabled = true;
    const bannerLink = this.authBannerEl.querySelector('.nsx-auth-banner-btn');
    if (bannerLink) bannerLink.href = buildSignInUrl();

    const applyAuthState = async (user, prefetchedUserData = null) => {
      const signedIn = Boolean(user && !user.isAnonymous);
      this.chatInput.disabled = !signedIn;
      this.attachImageBtn.disabled = !signedIn;
      this.attachDocBtn.disabled = !signedIn;
      this.authBannerEl.hidden = signedIn;
      this.openImageLibraryBtn.disabled = !signedIn;

      if (signedIn) {
        const userData = prefetchedUserData || await loadUserData(user).catch(() => null);
        const fullName = [userData?.fname, userData?.lname].filter(Boolean).join(' ').trim();
        const displayName = fullName || userData?.username || user.displayName || user.email?.split('@')[0] || 'Student';
        const photoUrl = userData?.profilePhotoUrl || userData?.photoURL || user.photoURL || '';

        this.userNameEl.textContent = displayName;
        this.userSubEl.textContent = user.email || 'NeoBranium Account';
        if (photoUrl) {
          const img = document.createElement('img');
          img.src = photoUrl;
          img.alt = displayName;
          this.userAvatarEl.replaceChildren(img);
        } else {
          this.userAvatarEl.textContent = displayName.charAt(0).toUpperCase();
        }
        this.authActionIcon.textContent = 'logout';
        this.authActionLabel.textContent = 'Sign Out';
        this.updateImageModeUi();

        this.wakeUpServer();
        void this.fetchImageUsage();
        if (!this.conversationsLoadedForUid || this.conversationsLoadedForUid !== user.uid) {
          this.conversationsLoadedForUid = user.uid;
          await this.loadConversations();
        }
      } else {
        this.conversationsLoadedForUid = null;
        this.imageLibraryItems = [];
        this.imageLibraryModal.hidden = true;
        this.imageUsage = null;
        this.imageMode = false;
        this.updateImageUsageUi();
        this.userNameEl.textContent = user?.isAnonymous ? 'Guest Mode' : 'Not Signed In';
        this.userSubEl.textContent = 'Sign in required';
        this.userAvatarEl.textContent = '?';
        this.authActionIcon.textContent = 'login';
        this.authActionLabel.textContent = 'Sign In';
        this.chatInput.placeholder = 'Sign in to use NeoMind AI Workspace';
        this.conversations = [];
        this.convListEl.innerHTML = '<div class="nsx-conv-empty">Sign in to view your saved chats.</div>';
        this.convLoadMoreBtn.hidden = true;
      }

      this.updateComposerButtons();
    };

    onAuthStateChanged(auth, user => {
      void applyAuthState(user);
    });

    document.addEventListener('userLoaded', event => {
      const { user, userData } = event.detail || {};
      if (user) void applyAuthState(user, userData);
    });

    try {
      await auth.authStateReady();
      if (auth.currentUser) {
        await applyAuthState(auth.currentUser);
      }
    } catch (_) {}
  }

  async wakeUpServer() {
    try {
      await fetch(`${this.apiBaseUrl}/health`, { signal: AbortSignal.timeout(5000) });
    } catch (_) {}
  }

  /* ── Conversations Sidebar ──────────────────────────────────────────── */

  async loadConversations({ append = false } = {}) {
    const user = auth.currentUser;
    if (!user || user.isAnonymous) return;

    if (!append) {
      this.nextCursor = null;
      this.convListEl.innerHTML = '<div class="nsx-conv-empty">Loading chats...</div>';
    } else {
      this.convLoadMoreBtn.disabled = true;
    }

    try {
      const token = await user.getIdToken();
      const params = new URLSearchParams({ feature: 'ai_assistant', limit: '50' });
      if (append && this.nextCursor) params.set('cursor', this.nextCursor);

      const res = await fetch(`${this.apiBaseUrl}/ai/conversations?${params}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Failed to fetch conversations');
      const data = await res.json();
      const items = Array.isArray(data.conversations) ? data.conversations : [];

      this.conversations = append ? [...this.conversations, ...items] : items;
      this.nextCursor = data.nextCursor || null;
      this.hasMoreConversations = Boolean(data.hasMore);
      this.convLoadMoreBtn.hidden = !this.hasMoreConversations;
      this.convLoadMoreBtn.disabled = false;
      this.renderConversationList();
    } catch (err) {
      console.error('Load conversations failed:', err);
      if (!append) {
        this.convListEl.innerHTML = '<div class="nsx-conv-empty">Could not load conversations.</div>';
      }
      this.convLoadMoreBtn.disabled = false;
    }
  }

  renderConversationList() {
    const filtered = this.searchQuery
      ? this.conversations.filter(c =>
          (c.title || '').toLowerCase().includes(this.searchQuery) ||
          (c.lastMessagePreview || '').toLowerCase().includes(this.searchQuery)
        )
      : this.conversations;

    if (!filtered.length) {
      this.convListEl.innerHTML = `<div class="nsx-conv-empty">${this.searchQuery ? 'No matching chats.' : 'No conversations yet. Start a new chat!'}</div>`;
      return;
    }

    const groups = { Today: [], Yesterday: [], 'Previous 7 Days': [], Older: [] };
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dayMs = 86400000;

    for (const conv of filtered) {
      const ts = new Date(conv.updatedAt || conv.createdAt || Date.now()).getTime();
      if (ts >= startOfToday) groups.Today.push(conv);
      else if (ts >= startOfToday - dayMs) groups.Yesterday.push(conv);
      else if (ts >= startOfToday - 7 * dayMs) groups['Previous 7 Days'].push(conv);
      else groups.Older.push(conv);
    }

    const frag = document.createDocumentFragment();
    for (const [label, items] of Object.entries(groups)) {
      if (!items.length) continue;
      const groupHeader = document.createElement('div');
      groupHeader.className = 'nsx-conv-group-label';
      groupHeader.textContent = label;
      frag.appendChild(groupHeader);

      for (const conv of items) {
        frag.appendChild(this.createConversationRow(conv));
      }
    }
    this.convListEl.replaceChildren(frag);
  }

  createConversationRow(conv) {
    const row = document.createElement('div');
    row.className = `nsx-conv-item${conv.id === this.activeConversationId ? ' active' : ''}`;
    row.dataset.id = conv.id;

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'nsx-conv-open-btn';
    openBtn.textContent = conv.title || 'New Conversation';
    openBtn.title = conv.title || 'New Conversation';
    openBtn.addEventListener('click', () => this.openConversation(conv));

    const actions = document.createElement('div');
    actions.className = 'nsx-conv-actions';

    const renameBtn = document.createElement('button');
    renameBtn.type = 'button';
    renameBtn.className = 'nsx-conv-action-btn';
    renameBtn.title = 'Rename';
    renameBtn.setAttribute('aria-label', 'Rename conversation');
    renameBtn.innerHTML = '<span class="material-symbols-rounded">edit</span>';
    renameBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.startInlineRename(row, conv);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'nsx-conv-action-btn delete';
    delBtn.title = 'Delete';
    delBtn.setAttribute('aria-label', 'Delete conversation');
    delBtn.innerHTML = '<span class="material-symbols-rounded">delete</span>';
    delBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.openDeleteModal(conv.id);
    });

    actions.append(renameBtn, delBtn);
    row.append(openBtn, actions);
    return row;
  }

  startInlineRename(row, conv) {
    const openBtn = row.querySelector('.nsx-conv-open-btn');
    const actions = row.querySelector('.nsx-conv-actions');
    if (!openBtn) return;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'nsx-conv-rename-input';
    input.value = conv.title || 'New Conversation';
    input.maxLength = 120;

    openBtn.hidden = true;
    if (actions) actions.hidden = true;
    row.insertBefore(input, openBtn);
    input.focus();
    input.select();

    let committed = false;
    const commit = async () => {
      if (committed) return;
      committed = true;
      const nextTitle = input.value.trim();
      input.remove();
      openBtn.hidden = false;
      if (actions) actions.hidden = false;

      if (!nextTitle || nextTitle === conv.title) return;
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const res = await fetch(`${this.apiBaseUrl}/ai/conversations`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            conversationId: conv.id,
            feature: 'ai_assistant',
            title: nextTitle
          })
        });
        if (!res.ok) throw new Error('Rename failed');
        conv.title = nextTitle;
        openBtn.textContent = nextTitle;
        openBtn.title = nextTitle;
        if (this.activeConversationId === conv.id) {
          this.activeTitle = nextTitle;
          this.activeConvTitleEl.textContent = nextTitle;
        }
      } catch (_) {
        this.showToast('Could not rename conversation.');
      }
    };

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); commit(); }
      if (e.key === 'Escape') { committed = true; input.remove(); openBtn.hidden = false; if (actions) actions.hidden = false; }
    });
    input.addEventListener('blur', commit);
  }

  openDeleteModal(conversationId) {
    this.pendingDeleteId = conversationId;
    this.confirmModalEl.hidden = false;
    this.confirmOkBtn.focus();
  }

  closeDeleteModal() {
    this.pendingDeleteId = null;
    this.confirmModalEl.hidden = true;
  }

  async confirmDeleteConversation() {
    const id = this.pendingDeleteId;
    this.closeDeleteModal();
    if (!id) return;

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch(`${this.apiBaseUrl}/ai/conversations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Delete failed');

      this.conversations = this.conversations.filter(c => c.id !== id);
      if (this.activeConversationId === id) {
        await this.startNewChat();
      } else {
        this.renderConversationList();
      }
      this.showToast('Conversation deleted.');
    } catch (_) {
      this.showToast('Could not delete conversation.');
    }
  }

  async startNewChat() {
    if (this.isStreaming) this.stopGeneration();
    this.activeConversationId = null;
    this.activeTitle = 'New Chat';
    this.activeConvTitleEl.textContent = 'New Chat';
    this.chatHistory = [];
    this.chatBodyEl.replaceChildren();
    this.welcomeEl.hidden = false;
    this.pendingImages = [];
    this.pendingDocument = null;
    this.renderAttachmentStrip();
    await this.aiHistory.newConversation();
    this.renderConversationList();
    if (window.innerWidth <= 900) this.toggleSidebar(false);
    this.chatInput.focus();
  }

  async openConversation(conv) {
    if (this.isStreaming) this.stopGeneration();
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch(
        `${this.apiBaseUrl}/ai/conversations/${encodeURIComponent(conv.id)}/messages?limit=200&direction=desc`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) throw new Error('Failed to load messages');
      const data = await res.json();
      const messages = Array.isArray(data.messages) ? data.messages : [];

      await this.aiHistory.startConversation({ conversationId: conv.id });
      this.activeConversationId = conv.id;
      this.activeTitle = conv.title || 'Conversation';
      this.activeConvTitleEl.textContent = this.activeTitle;

      this.chatHistory = [];
      this.chatBodyEl.replaceChildren();
      this.welcomeEl.hidden = messages.length > 0;

      for (const m of messages) {
        if (m.role === 'user') {
          this.appendUserMessage(m.text || '', {
            attachments: m.attachments || [],
            documentMeta: m.metadata?.document || null,
            recordHistory: true
          });
        } else if (m.role === 'assistant') {
          if (m.messageType === 'image' && m.metadata?.generatedImage?.url) {
            const { renderTarget } = this.appendAiMessageShell(m.text || '', true);
            this.renderGeneratedImageCard(renderTarget, m.metadata.generatedImage);
          } else {
            const { renderTarget } = this.appendAiMessageShell(m.text || '', true);
            await renderRichResponse(renderTarget, m.text || '', {
              isStreaming: false,
              isDark: this.isDark(),
              onFullscreen: (title, svgEl) => this.openVisualModal(title, svgEl)
            });
          }
        }
      }

      this.renderConversationList();
      this.scrollToBottom(false);
      if (window.innerWidth <= 900) this.toggleSidebar(false);
    } catch (err) {
      console.error('Open conversation failed:', err);
      this.showToast('Could not load conversation.');
    }
  }

  async openImageLibrary() {
    if (!auth.currentUser || auth.currentUser.isAnonymous) {
      this.showToast('Sign in to open your image library.');
      return;
    }
    this.imageLibraryModal.hidden = false;
    await this.loadImageLibrary();
  }

  async loadImageLibrary() {
    if (!auth.currentUser || auth.currentUser.isAnonymous) return;
    const loadSequence = ++this.imageLibraryLoadSequence;
    this.imageLibraryGrid.replaceChildren();
    const loading = document.createElement('p');
    loading.className = 'nsx-image-library-state';
    loading.textContent = 'Loading images...';
    this.imageLibraryGrid.append(loading);

    try {
      const token = await auth.currentUser.getIdToken();
      const params = new URLSearchParams({
        type: this.imageLibraryType,
        q: this.imageLibrarySearch.value.trim()
      });
      const response = await fetch(`${this.apiBaseUrl}/ai/images?${params}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not load images.');
      if (loadSequence !== this.imageLibraryLoadSequence) return;
      this.imageLibraryItems = Array.isArray(data.images) ? data.images : [];
      this.renderImageLibrary();
    } catch (error) {
      if (loadSequence !== this.imageLibraryLoadSequence) return;
      this.imageLibraryGrid.replaceChildren();
      const message = document.createElement('p');
      message.className = 'nsx-image-library-state';
      message.textContent = error.message || 'Could not load images.';
      this.imageLibraryGrid.append(message);
    }
  }

  renderImageLibrary() {
    const fragment = document.createDocumentFragment();
    for (const image of this.imageLibraryItems) {
      const rawUrl = image.url || image.secure_url;
      let parsedUrl;
      try {
        parsedUrl = new URL(rawUrl);
      } catch {
        continue;
      }
      if (parsedUrl.protocol !== 'https:') continue;

      const card = document.createElement('article');
      card.className = 'nsx-image-library-card';
      const thumbnailButton = document.createElement('button');
      thumbnailButton.type = 'button';
      thumbnailButton.className = 'nsx-image-library-thumb';
      thumbnailButton.setAttribute('aria-label', `Preview ${image.filename || 'image'}`);
      const img = document.createElement('img');
      img.src = parsedUrl.href;
      img.alt = image.filename || (image.imageType === 'generated' ? 'Generated image' : 'Uploaded image');
      img.loading = 'lazy';
      thumbnailButton.append(img);
      thumbnailButton.addEventListener('click', () => {
        const preview = document.createElement('img');
        preview.src = parsedUrl.href;
        preview.alt = img.alt;
        preview.className = 'nsx-visual-modal-img';
        this.openVisualModal(img.alt, preview);
      });

      const detail = document.createElement('div');
      detail.className = 'nsx-image-library-detail';
      const name = document.createElement('strong');
      name.textContent = image.filename || img.alt;
      const date = document.createElement('time');
      const createdAt = image.createdAt ? new Date(image.createdAt) : null;
      date.textContent = createdAt && !Number.isNaN(createdAt.getTime())
        ? createdAt.toLocaleString()
        : 'Date unavailable';
      detail.append(name, date);

      const actions = document.createElement('div');
      actions.className = 'nsx-image-library-actions';
      const download = document.createElement('button');
      download.type = 'button';
      download.className = 'nsx-image-library-action';
      download.textContent = 'Download';
      download.addEventListener('click', async () => {
        try {
          const response = await fetch(parsedUrl.href);
          if (!response.ok) throw new Error('Image download failed.');
          const blobUrl = URL.createObjectURL(await response.blob());
          const link = document.createElement('a');
          link.href = blobUrl;
          link.download = image.filename || 'neomind-image';
          link.click();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
        } catch {
          window.open(parsedUrl.href, '_blank', 'noopener,noreferrer');
        }
      });
      actions.append(download);
      if (image.conversationId) {
        const conversation = this.conversations.find(item => item.id === image.conversationId);
        const openChat = document.createElement('button');
        openChat.type = 'button';
        openChat.className = 'nsx-image-library-action';
        openChat.textContent = 'Open chat';
        openChat.addEventListener('click', async () => {
          this.imageLibraryModal.hidden = true;
          let targetConversation = conversation;
          if (!targetConversation) {
            try {
              const token = await auth.currentUser?.getIdToken();
              const response = await fetch(`${this.apiBaseUrl}/ai/conversations/${encodeURIComponent(image.conversationId)}`, {
                headers: { Authorization: `Bearer ${token}` }
              });
              const data = await response.json();
              if (response.ok && data.conversation) targetConversation = data.conversation;
            } catch (_) {}
          }
          if (targetConversation) await this.openConversation(targetConversation);
          else this.showToast('The originating conversation could not be loaded.');
        });
        actions.append(openChat);
      }
      const hide = document.createElement('button');
      hide.type = 'button';
      hide.className = 'nsx-image-library-action danger';
      hide.textContent = 'Hide';
      hide.title = 'Hide from your library. The Cloudinary image and chat attachment remain unchanged.';
      hide.addEventListener('click', () => void this.hideLibraryImage(image.imageId));
      actions.append(hide);

      card.append(thumbnailButton, detail, actions);
      fragment.append(card);
    }
    this.imageLibraryGrid.replaceChildren(fragment);
    if (!this.imageLibraryItems.length) {
      const empty = document.createElement('p');
      empty.className = 'nsx-image-library-state';
      empty.textContent = this.imageLibrarySearch.value.trim()
        ? 'No images match that filename.'
        : 'No images here yet.';
      this.imageLibraryGrid.append(empty);
    }
  }

  async hideLibraryImage(imageId) {
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sign in to manage your image library.');
      const response = await fetch(`${this.apiBaseUrl}/ai/images/${encodeURIComponent(imageId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not hide image.');
      this.imageLibraryItems = this.imageLibraryItems.filter(image => image.imageId !== imageId);
      this.renderImageLibrary();
      this.showToast('Image hidden from your library. Its Cloudinary asset and chat history are unchanged.');
    } catch (error) {
      this.showToast(error.message || 'Could not hide image.');
    }
  }

  /* ── Attachments (Images & Documents) ───────────────────────────────── */

  handleImageFiles(files) {
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
    for (const file of files) {
      if (this.pendingImages.length >= 4) {
        this.showToast('Maximum 4 images per message.');
        break;
      }
      if (!allowed.has(file.type)) {
        this.showToast(`Unsupported image format: ${file.name}`);
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        this.showToast(`${file.name} exceeds the 5 MiB image limit.`);
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        this.pendingImages.push({
          file,
          dataUrl: reader.result,
          mimeType: file.type,
          name: file.name
        });
        this.renderAttachmentStrip();
        this.updateComposerButtons();
      };
      reader.readAsDataURL(file);
    }
  }

  async handleDocumentFile(file) {
    if (file.size > 10 * 1024 * 1024) {
      this.showToast('Document must be 10 MiB or smaller.');
      return;
    }

    const lower = file.name.toLowerCase();

    try {
      this.showToast(`Reading ${file.name}...`);
      const base64 = await this.fileToBase64(file);
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sign in required.');

      const res = await fetch(`${this.apiBaseUrl}/ai/extract-document`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          base64,
          fileName: file.name,
          mimeType: file.type
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || (res.status === 429 ? 'Daily document attachment limit reached. Try again tomorrow.' : 'Could not read document.'));
      }

      this.pendingDocument = {
        fileName: file.name,
        fileType: data.fileType,
        text: data.text,
        charCount: data.charCount,
        truncated: data.truncated
      };
      this.renderAttachmentStrip();
      this.updateComposerButtons();
    } catch (err) {
      this.showToast(err.message || 'Failed to attach document.');
    }
  }

  fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.readAsDataURL(file);
    });
  }

  renderAttachmentStrip() {
    const hasAny = this.pendingImages.length > 0 || Boolean(this.pendingDocument);
    this.attachmentStripEl.hidden = !hasAny;
    if (!hasAny) {
      this.attachmentStripEl.replaceChildren();
      return;
    }

    const frag = document.createDocumentFragment();

    this.pendingImages.forEach((img, idx) => {
      const chip = document.createElement('div');
      chip.className = 'nsx-attach-chip';
      const thumb = document.createElement('img');
      thumb.src = img.dataUrl;
      thumb.alt = img.name;
      const nameSpan = document.createElement('span');
      nameSpan.className = 'nsx-attach-name';
      nameSpan.textContent = img.name;
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'nsx-attach-remove';
      rmBtn.setAttribute('aria-label', `Remove ${img.name}`);
      rmBtn.innerHTML = '<span class="material-symbols-rounded">close</span>';
      rmBtn.addEventListener('click', () => {
        this.pendingImages.splice(idx, 1);
        this.renderAttachmentStrip();
        this.updateComposerButtons();
      });
      chip.append(thumb, nameSpan, rmBtn);
      frag.appendChild(chip);
    });

    if (this.pendingDocument) {
      const chip = document.createElement('div');
      chip.className = 'nsx-attach-chip';
      chip.innerHTML = '<span class="material-symbols-rounded">description</span>';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'nsx-attach-name';
      nameSpan.textContent = this.pendingDocument.fileName;
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'nsx-attach-remove';
      rmBtn.setAttribute('aria-label', `Remove ${this.pendingDocument.fileName}`);
      rmBtn.innerHTML = '<span class="material-symbols-rounded">close</span>';
      rmBtn.addEventListener('click', () => {
        this.pendingDocument = null;
        this.renderAttachmentStrip();
        this.updateComposerButtons();
      });
      chip.append(nameSpan, rmBtn);
      frag.appendChild(chip);
    }

    this.attachmentStripEl.replaceChildren(frag);
  }

  /* ── Voice Input ────────────────────────────────────────────────────── */

  initVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;

    this.voiceBtn.hidden = false;
    let recognition = null;
    let listening = false;

    this.voiceBtn.addEventListener('click', () => {
      if (listening && recognition) {
        recognition.stop();
        return;
      }
      recognition = new SpeechRec();
      recognition.lang = 'en-IN';
      recognition.interimResults = true;
      recognition.continuous = false;

      const baseText = this.chatInput.value;
      recognition.onstart = () => {
        listening = true;
        this.voiceBtn.classList.add('recording');
      };
      recognition.onresult = event => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        this.chatInput.value = baseText ? `${baseText} ${transcript}` : transcript;
        this.autoResizeInput();
        this.updateComposerButtons();
      };
      recognition.onerror = () => {
        listening = false;
        this.voiceBtn.classList.remove('recording');
      };
      recognition.onend = () => {
        listening = false;
        this.voiceBtn.classList.remove('recording');
      };
      recognition.start();
    });
  }

  /* ── Composer Helpers ───────────────────────────────────────────────── */

  autoResizeInput() {
    this.chatInput.style.height = 'auto';
    this.chatInput.style.height = Math.min(this.chatInput.scrollHeight, 160) + 'px';
  }

  updateComposerButtons() {
    const signedIn = Boolean(auth.currentUser && !auth.currentUser.isAnonymous);
    const hasContent = this.chatInput.value.trim().length > 0 || this.pendingImages.length > 0 || Boolean(this.pendingDocument);
    this.sendBtn.hidden = this.isStreaming;
    this.stopBtn.hidden = !this.isStreaming;
    this.sendBtn.disabled = !signedIn || !hasContent || this.isStreaming;
  }

  /* ── Image Generation & Quota ──────────────────────────────────────── */

  async fetchImageUsage() {
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const headers = { Authorization: `Bearer ${token}` };
      const [generationRes, uploadRes] = await Promise.all([
        fetch(`${this.apiBaseUrl}/ai/image-generation/usage`, { headers }),
        fetch(`${this.apiBaseUrl}/ai/upload-image/usage`, { headers })
      ]);
      if (generationRes.ok) {
        const data = await generationRes.json();
        if (data.success && data.usage) this.imageUsage = data.usage;
      }
      if (uploadRes.ok) {
        const data = await uploadRes.json();
        if (data.success && data.usage) this.imageUploadUsage = data.usage;
      }
      this.updateImageUsageUi();
    } catch (_) {}
  }

  updateImageUsageUi() {
    if (!this.imageUsagePill || !this.generateImageBtn) return;
    const signedIn = Boolean(auth.currentUser && !auth.currentUser.isAnonymous);
    if (!signedIn) {
      this.generateImageBtn.disabled = true;
      this.imageUsagePill.textContent = 'Sign in for 5 daily AI image uploads and generations';
      this.imageUsagePill.classList.remove('exhausted');
      return;
    }

    const remaining = this.imageUsage ? Number(this.imageUsage.remainingGenerations) : 5;
    const limit = this.imageUsage ? Number(this.imageUsage.dailyLimit) : 5;
    const uploadRemaining = this.imageUploadUsage ? Number(this.imageUploadUsage.remainingUploads) : 5;
    const uploadLimit = this.imageUploadUsage ? Number(this.imageUploadUsage.dailyLimit) : 5;
    const exhausted = remaining <= 0;

    this.generateImageBtn.disabled = exhausted || this.isStreaming;
    if (exhausted) {
      this.imageMode = false;
      this.updateImageModeUi();
      this.imageUsagePill.textContent = 'Daily image generation limit reached. Try again tomorrow.';
      this.imageUsagePill.classList.add('exhausted');
    } else {
      this.imageUsagePill.textContent = `${uploadRemaining}/${uploadLimit} image uploads remaining · ${remaining}/${limit} generations remaining today`;
      this.imageUsagePill.classList.remove('exhausted');
    }
  }

  updateImageModeUi() {
    if (!this.generateImageBtn) return;
    this.generateImageBtn.classList.toggle('active', this.imageMode);
    if (auth.currentUser && !auth.currentUser.isAnonymous) {
      this.chatInput.placeholder = this.imageMode
        ? 'Describe the image you want NeoMind to generate...'
        : 'Ask NeoMind anything — math, science, code, diagrams, images, or upload a file...';
    }
  }

  isImageGenerationPrompt(text) {
    if (!text) return false;
    const lower = text.trim().toLowerCase();
    if (/^\/(imagine|image)\b/.test(lower)) return true;
    // Do not hijack structured chart/diagram/mindmap requests
    if (/\b(flowchart|mind\s*map|mermaid|sequence\s+diagram|bar\s+chart|line\s+graph|pie\s+chart|scatter\s+plot|histogram|plot\s+y\s*=)\b/i.test(lower)) {
      return false;
    }
    return /\b(generate|create|draw|make|paint|render|illustrate|design)\s+(an?\s+)?([a-z]+\s+){0,3}(image|picture|photo|photograph|illustration|artwork|painting|drawing|sketch|poster|wallpaper|portrait|scene)\b/i.test(lower) ||
      /\b(image|picture|photo|illustration|drawing|tasveer|chitra)\s+(banao|banado|bana\s+do|generate\s+karo|create\s+karo)\b/i.test(lower);
  }

  async generateImageInChat(prompt) {
    this.isStreaming = true;
    this.autoScrollEnabled = true;
    this.abortController = new AbortController();
    this.updateComposerButtons();
    this.updateImageUsageUi();

    const { msgEl, renderTarget, actionsEl } = this.appendAiMessageShell('', false);
    const loadingCard = document.createElement('div');
    loadingCard.className = 'nsx-gen-image-card';
    loadingCard.innerHTML = `
      <div class="nsx-gen-image-loading">
        <span class="material-symbols-rounded">auto_awesome</span>
        <span>Generating image with NeoMind...</span>
      </div>
    `;
    renderTarget.replaceChildren(loadingCard);
    this.scrollToBottom(true);

    const idempotencyKey = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `imgreq_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    let finalMessageText = '';
    let generatedImage = null;

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sign in required.');

      const cleanPrompt = prompt.replace(/^\/(imagine|image)\s+/i, '').trim();
      const res = await fetch(`${this.apiBaseUrl}/ai/image-generation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        signal: this.abortController.signal,
        body: JSON.stringify({
          prompt: cleanPrompt,
          conversationId: this.activeConversationId,
          idempotencyKey
        })
      });

      const data = await res.json().catch(() => ({}));
      if (data.usage) {
        this.imageUsage = data.usage;
      }

      if (!res.ok || !data.success || !data.image) {
        const msg = res.status === 404
          ? 'Image generation endpoint not found on the backend. Restart your backend server (node server.js) so the new routes are loaded.'
          : (data.error || 'Image generation failed.');
        throw new Error(msg);
      }

      generatedImage = data.image;
      finalMessageText = `Generated image for: "${cleanPrompt}"`;
      this.renderGeneratedImageCard(renderTarget, generatedImage);
    } catch (err) {
      if (err.name === 'AbortError') {
        finalMessageText = '*Image generation cancelled.*';
      } else {
        finalMessageText = `> **Image generation failed:** ${err.message || 'Please try again.'}`;
      }
      await renderRichResponse(renderTarget, finalMessageText, {
        isStreaming: false,
        isDark: this.isDark()
      });
    } finally {
      this.isStreaming = false;
      this.imageMode = false;
      this.abortController = null;
      this.updateComposerButtons();
      this.updateImageModeUi();
      this.updateImageUsageUi();
    }

    const msgIndex = this.chatHistory.length;
    this.chatHistory.push({
      role: 'assistant',
      content: finalMessageText,
      generatedImage
    });
    msgEl.dataset.msgIndex = String(msgIndex);
    actionsEl.hidden = false;
    this.bindAiActions(actionsEl, msgIndex);

    if (this.autoScrollEnabled) this.scrollToBottom(false);

    if (this.activeConversationId && finalMessageText) {
      this.aiHistory.saveMessage({
        conversationId: this.activeConversationId,
        role: 'assistant',
        messageType: generatedImage ? 'image' : 'text',
        text: finalMessageText,
        metadata: generatedImage ? { generatedImage } : {}
      }).catch(() => {});
    }
  }

  renderGeneratedImageCard(container, imageRecord) {
    const rawUrl = typeof imageRecord?.url === 'string' ? imageRecord.url : '';
    const safeUrl = rawUrl.startsWith('https://') ? rawUrl : '';
    if (!safeUrl) {
      const errEl = document.createElement('div');
      errEl.className = 'nsx-visual-error';
      errEl.textContent = 'Generated image URL is unavailable.';
      container.replaceChildren(errEl);
      return;
    }

    const card = document.createElement('div');
    card.className = 'nsx-gen-image-card';

    const img = document.createElement('img');
    img.className = 'nsx-gen-image-media';
    img.src = safeUrl;
    img.alt = imageRecord.prompt || 'Generated AI image';
    img.loading = 'lazy';

    const openPreview = () => {
      const previewImg = document.createElement('img');
      previewImg.src = safeUrl;
      previewImg.alt = imageRecord.prompt || 'Generated AI image';
      previewImg.className = 'nsx-visual-modal-img';
      this.openVisualModal(imageRecord.prompt || 'Generated Image', previewImg);
    };
    img.addEventListener('click', openPreview);

    const footer = document.createElement('div');
    footer.className = 'nsx-gen-image-footer';

    const promptSpan = document.createElement('span');
    promptSpan.className = 'nsx-gen-image-prompt';
    promptSpan.textContent = imageRecord.prompt || 'Generated Image';
    promptSpan.title = imageRecord.prompt || 'Generated Image';

    const actions = document.createElement('div');
    actions.className = 'nsx-gen-image-actions';

    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'nsx-visual-tool-btn';
    previewBtn.title = 'Preview larger image';
    previewBtn.innerHTML = '<span class="material-symbols-rounded">zoom_in</span><span>Preview</span>';
    previewBtn.addEventListener('click', openPreview);

    const downloadBtn = document.createElement('button');
    downloadBtn.type = 'button';
    downloadBtn.className = 'nsx-visual-tool-btn';
    downloadBtn.title = 'Download image';
    downloadBtn.innerHTML = '<span class="material-symbols-rounded">download</span><span>Download</span>';
    downloadBtn.addEventListener('click', async () => {
      try {
        const resp = await fetch(safeUrl);
        const blob = await resp.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `${(imageRecord.imageId || 'neomind-image')}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      } catch (_) {
        window.open(safeUrl, '_blank', 'noopener,noreferrer');
      }
    });

    actions.append(previewBtn, downloadBtn);
    footer.append(promptSpan, actions);
    card.append(img, footer);
    container.replaceChildren(card);
  }

  /* ── Sending & Streaming ────────────────────────────────────────────── */

  async handleSend(overridePrompt = null) {
    if (this.isStreaming) return;
    const user = auth.currentUser;
    if (!user || user.isAnonymous) {
      this.showToast('Please sign in to use NeoMind AI Workspace.');
      return;
    }

    const userText = (overridePrompt !== null ? overridePrompt : this.chatInput.value).trim();
    const imagesToSend = overridePrompt !== null ? [] : [...this.pendingImages];
    const docToSend = overridePrompt !== null ? null : this.pendingDocument;

    if (!userText && !imagesToSend.length && !docToSend) return;
    const effectiveText = userText || (imagesToSend.length ? 'Analyze the attached image(s).' : `Summarize and explain ${docToSend.fileName}.`);
    const shouldGenerateImage = (this.imageMode || this.isImageGenerationPrompt(effectiveText)) && !imagesToSend.length && !docToSend;

    this.welcomeEl.hidden = true;
    if (overridePrompt === null) {
      this.chatInput.value = '';
      this.autoResizeInput();
      this.pendingImages = [];
      this.pendingDocument = null;
      this.renderAttachmentStrip();
    }

    // Ensure conversation exists before uploading images or saving messages
    const isNewConv = !this.activeConversationId;
    if (isNewConv) {
      const autoTitle = `${effectiveText.slice(0, 48).trim()}${effectiveText.length > 48 ? '…' : ''}`;
      try {
        this.activeConversationId = await this.aiHistory.startConversation({ title: autoTitle });
        this.activeTitle = autoTitle;
        this.activeConvTitleEl.textContent = autoTitle;
      } catch (err) {
        this.showToast('Could not initialize conversation history.');
      }
    }

    // Upload images to Cloudinary for persistence (best-effort)
    const uploadedAttachments = [];
    for (const img of imagesToSend) {
      try {
        const uploaded = await this.aiHistory.uploadImage(img.file, { conversationId: this.activeConversationId });
        if (uploaded) uploadedAttachments.push(uploaded);
      } catch (_) {}
    }
    if (imagesToSend.length) void this.fetchImageUsage();

    const docMeta = docToSend ? { name: docToSend.fileName, fileType: docToSend.fileType, charCount: docToSend.charCount } : null;

    this.appendUserMessage(effectiveText, {
      attachments: imagesToSend.map(i => ({ url: i.dataUrl, name: i.name })),
      documentMeta: docMeta,
      recordHistory: true
    });

    if (this.activeConversationId) {
      this.aiHistory.saveMessage({
        conversationId: this.activeConversationId,
        role: 'user',
        text: effectiveText,
        attachments: uploadedAttachments,
        metadata: docMeta ? { document: docMeta } : {}
      }).then(() => {
        if (isNewConv) this.loadConversations();
      }).catch(() => {});
    }

    if (shouldGenerateImage) {
      await this.generateImageInChat(effectiveText);
    } else {
      await this.streamAssistantResponse(effectiveText, imagesToSend, docToSend);
    }
  }

  async streamAssistantResponse(userText, imagesToSend = [], docToSend = null) {
    this.isStreaming = true;
    this.autoScrollEnabled = true;
    this.abortController = new AbortController();
    this.updateComposerButtons();

    const { msgEl, renderTarget, actionsEl } = this.appendAiMessageShell('', false);
    renderTarget.innerHTML = `<div class="nsx-thinking"><div class="nsx-thinking-dots"><span></span><span></span><span></span></div><span>Thinking...</span></div>`;
    this.scrollToBottom(true);

    let fullText = '';
    let lastRenderTime = 0;
    let renderPending = false;

    const scheduleRender = (final = false) => {
      const now = performance.now();
      if (final || now - lastRenderTime >= 90) {
        lastRenderTime = now;
        renderPending = false;
        renderRichResponse(renderTarget, fullText, {
          isStreaming: !final,
          isDark: this.isDark(),
          onFullscreen: (title, svgEl) => this.openVisualModal(title, svgEl)
        }).then(() => {
          if (this.autoScrollEnabled) this.scrollToBottom(false);
        });
      } else if (!renderPending) {
        renderPending = true;
        setTimeout(() => {
          if (renderPending) scheduleRender(false);
        }, 90);
      }
    };

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sign in required.');

      const historyPayload = this.chatHistory
        .slice(0, -1) // exclude current user message just pushed
        .slice(-12)
        .map(m => ({ role: m.role, content: m.content }));

      const res = await fetch(`${this.apiBaseUrl}/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        credentials: 'include',
        signal: this.abortController.signal,
        body: JSON.stringify({
          message: userText,
          history: historyPayload,
          images: imagesToSend.map(i => ({ base64: i.dataUrl, mimeType: i.mimeType })),
          documentContext: docToSend ? { fileName: docToSend.fileName, text: docToSend.text } : null,
          interactiveContext: this.latestInteractiveContext
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || errData.reply || `Server returned HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload) continue;
          try {
            const parsed = JSON.parse(payload);
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.chunk) {
              fullText += parsed.chunk;
              scheduleRender(false);
            }
          } catch (e) {
            if (e.message && !e.message.includes('JSON')) throw e;
          }
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        if (!fullText) fullText = '*Generation stopped.*';
      } else {
        console.error('Stream error:', err);
        if (!fullText) {
          fullText = `> **Could not complete response:** ${err.message || 'Please try again.'}`;
        }
      }
    } finally {
      this.isStreaming = false;
      this.abortController = null;
      this.updateComposerButtons();
    }

    const msgIndex = this.chatHistory.length;
    this.chatHistory.push({ role: 'assistant', content: fullText });
    msgEl.dataset.msgIndex = String(msgIndex);

    await renderRichResponse(renderTarget, fullText, {
      isStreaming: false,
      isDark: this.isDark(),
      onFullscreen: (title, svgEl) => this.openVisualModal(title, svgEl)
    });
    this.attachFollowupChips(renderTarget, actionsEl);
    actionsEl.hidden = false;
    this.bindAiActions(actionsEl, msgIndex);

    if (this.autoScrollEnabled) this.scrollToBottom(false);

    if (this.activeConversationId && fullText) {
      this.aiHistory.saveMessage({
        conversationId: this.activeConversationId,
        role: 'assistant',
        text: fullText
      }).catch(() => {});
    }
  }

  stopGeneration() {
    if (this.abortController) {
      this.abortController.abort();
    }
  }

  /* ── Message DOM Builders ───────────────────────────────────────────── */

  appendUserMessage(text, { attachments = [], documentMeta = null, recordHistory = true } = {}) {
    const idx = this.chatHistory.length;
    if (recordHistory) {
      this.chatHistory.push({ role: 'user', content: text, attachments, documentMeta });
    }

    const msgEl = document.createElement('div');
    msgEl.className = 'nsx-msg nsx-msg-user';
    msgEl.dataset.msgIndex = String(idx);

    const bubble = document.createElement('div');
    bubble.className = 'nsx-msg-bubble-user';

    if (attachments.length > 0 || documentMeta) {
      const attWrap = document.createElement('div');
      attWrap.className = 'nsx-msg-attachments';
      for (const att of attachments) {
        if (att.url) {
          const img = document.createElement('img');
          img.src = att.url;
          img.alt = att.name || 'Uploaded image';
          img.className = 'nsx-msg-img-thumb';
          attWrap.appendChild(img);
        }
      }
      if (documentMeta) {
        const pill = document.createElement('div');
        pill.className = 'nsx-msg-doc-pill';
        pill.innerHTML = `<span class="material-symbols-rounded">description</span>`;
        const span = document.createElement('span');
        span.textContent = documentMeta.name || 'Document';
        pill.appendChild(span);
        attWrap.appendChild(pill);
      }
      bubble.appendChild(attWrap);
    }

    const textNode = document.createElement('div');
    textNode.textContent = text;
    bubble.appendChild(textNode);

    msgEl.appendChild(bubble);
    this.chatBodyEl.appendChild(msgEl);
    this.scrollToBottom(true);
  }

  appendAiMessageShell(initialText = '', finalized = false) {
    const msgEl = document.createElement('div');
    msgEl.className = 'nsx-msg nsx-msg-ai';

    let msgIndex = -1;
    if (finalized) {
      msgIndex = this.chatHistory.length;
      this.chatHistory.push({ role: 'assistant', content: initialText });
      msgEl.dataset.msgIndex = String(msgIndex);
    }

    const avatar = document.createElement('div');
    avatar.className = 'nsx-ai-avatar';
    avatar.innerHTML = '<span class="material-symbols-rounded">psychology</span>';

    const contentWrap = document.createElement('div');
    contentWrap.className = 'nsx-msg-ai-content';

    const renderTarget = document.createElement('div');
    renderTarget.className = 'nsx-msg-ai-render';

    const actionsEl = document.createElement('div');
    actionsEl.className = 'nsx-msg-actions';
    actionsEl.hidden = !finalized;
    actionsEl.innerHTML = `
      <button type="button" class="nsx-msg-action-btn" data-action="copy" title="Copy response">
        <span class="material-symbols-rounded">content_copy</span><span>Copy</span>
      </button>
      <button type="button" class="nsx-msg-action-btn" data-action="regenerate" title="Regenerate response">
        <span class="material-symbols-rounded">refresh</span><span>Regenerate</span>
      </button>
      <button type="button" class="nsx-msg-action-btn" data-action="up" title="Helpful">
        <span class="material-symbols-rounded">thumb_up</span>
      </button>
      <button type="button" class="nsx-msg-action-btn" data-action="down" title="Needs improvement">
        <span class="material-symbols-rounded">thumb_down</span>
      </button>
    `;

    if (finalized) {
      this.bindAiActions(actionsEl, msgIndex);
    }

    contentWrap.append(renderTarget, actionsEl);
    msgEl.append(avatar, contentWrap);
    this.chatBodyEl.appendChild(msgEl);

    return { msgEl, renderTarget, actionsEl };
  }

  attachFollowupChips(renderTarget, actionsEl) {
    if (!renderTarget || !actionsEl) return;
    const existing = actionsEl.parentElement?.querySelector('.nsx-followup-bar');
    if (existing) existing.remove();
    if (!renderTarget.querySelector('.nsx-visual-card')) return;

    const bar = document.createElement('div');
    bar.className = 'nsx-followup-bar';
    const prompts = [
      'Explain this visual',
      'Show another example',
      'Give me a practice question',
      'Make it simpler'
    ];
    for (const text of prompts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nsx-followup-chip';
      btn.textContent = text;
      btn.addEventListener('click', () => {
        if (this.isStreaming) return;
        this.handleSend(text);
      });
      bar.appendChild(btn);
    }
    actionsEl.parentElement.insertBefore(bar, actionsEl);
  }

  bindAiActions(actionsEl, msgIndex) {
    actionsEl.addEventListener('click', async e => {
      const btn = e.target.closest('.nsx-msg-action-btn');
      if (!btn) return;
      const action = btn.dataset.action;
      const msg = this.chatHistory[msgIndex];
      if (!msg) return;

      if (action === 'copy') {
        try {
          await navigator.clipboard.writeText(msg.content);
          this.showToast('Response copied to clipboard.');
        } catch (_) {}
      } else if (action === 'regenerate') {
        if (this.isStreaming) return;
        // Find preceding user message
        for (let i = msgIndex - 1; i >= 0; i--) {
          if (this.chatHistory[i].role === 'user') {
            this.handleSend(this.chatHistory[i].content);
            break;
          }
        }
      } else if (action === 'up' || action === 'down') {
        const upBtn = actionsEl.querySelector('[data-action="up"]');
        const downBtn = actionsEl.querySelector('[data-action="down"]');
        if (action === 'up') {
          btn.classList.toggle('active');
          downBtn?.classList.remove('active');
        } else {
          btn.classList.toggle('active');
          upBtn?.classList.remove('active');
        }
        this.showToast('Thanks for your feedback!');
      }
    });
  }

  /* ── Modals & Scroll & Toast ────────────────────────────────────────── */

  openVisualModal(title, svgEl) {
    this.visualModalTitle.textContent = title || 'Visual View';
    this.visualModalBody.replaceChildren(svgEl);
    this.visualModalEl.hidden = false;
  }

  closeVisualModal() {
    this.visualModalEl.hidden = true;
    this.visualModalBody.replaceChildren();
  }

  scrollToBottom(smooth = false) {
    this.chatScrollEl.scrollTo({
      top: this.chatScrollEl.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto'
    });
  }

  showToast(message) {
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.hidden = true;
    }, 3500);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new NsxWorkspace();
});
