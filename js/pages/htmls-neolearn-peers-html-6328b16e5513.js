import { auth, checkAccess } from '/js/auth.js';
    import { getNeoLearnPeersPage } from '/js/neolearn-social-service.js';
    import { renderPeerCard } from '/js/neolearn-social-ui.js';

    checkAccess(true);
    const loading = document.getElementById('neoLearnPeersLoading');
    const error = document.getElementById('neoLearnPeersError');
    const errorText = document.getElementById('neoLearnPeersErrorText');
    const empty = document.getElementById('neoLearnPeersEmpty');
    const noMatches = document.getElementById('neoLearnPeersNoMatches');
    const grid = document.getElementById('neoLearnPeersGrid');
    const search = document.getElementById('neoLearnPeerSearch');
    const resultCount = document.getElementById('neoLearnPeerResultCount');
    const loadMoreButton = document.getElementById('loadMoreNeoLearnPeers');
    const retryButton = document.getElementById('retryNeoLearnPeers');
    let peers = [];
    let loadingPeers = false;
    let nextCursor = null;
    let retryCursor = null;

    function filterPeers() {
      const query = search.value.trim().toLocaleLowerCase();
      const matches = peers.filter((peer) => [peer.name, peer.username, peer.bio].join(' ').toLocaleLowerCase().includes(query));
      grid.replaceChildren(...matches.map(renderPeerCard));
      resultCount.textContent = nextCursor
        ? `${matches.length} matching ${matches.length === 1 ? 'peer' : 'peers'} among ${peers.length} loaded`
        : `${matches.length} ${matches.length === 1 ? 'peer' : 'peers'}`;
      noMatches.hidden = peers.length === 0 || matches.length > 0 || Boolean(nextCursor);
      loadMoreButton.hidden = !nextCursor;
    }

    async function loadPeers() {
      if (loadingPeers) return;
      loadingPeers = true;
      loading.hidden = false;
      error.hidden = true;
      empty.hidden = true;
      noMatches.hidden = true;
      peers = [];
      nextCursor = null;
      retryCursor = null;
      let hasRenderedCache = false;
      const cacheKey = `neolearnPeersCache_${auth.currentUser?.uid || ''}`;
      try {
        const cachedPeers = JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
        if (Array.isArray(cachedPeers) || Array.isArray(cachedPeers?.peers)) {
          peers = Array.isArray(cachedPeers) ? cachedPeers : cachedPeers.peers;
          nextCursor = Array.isArray(cachedPeers) ? null : cachedPeers.nextCursor;
          empty.hidden = peers.length > 0 || Boolean(nextCursor);
          filterPeers();
          loading.hidden = true;
          hasRenderedCache = true;
        }
      } catch {}
      if (!hasRenderedCache) grid.replaceChildren();
      try {
        const page = await getNeoLearnPeersPage(auth.currentUser);
        peers = page.peers;
        nextCursor = page.nextCursor;
        retryCursor = null;
        sessionStorage.setItem(cacheKey, JSON.stringify({ peers, nextCursor }));
        empty.hidden = peers.length > 0 || Boolean(nextCursor);
        filterPeers();
      } catch (loadError) {
        errorText.textContent = loadError.message || "Couldn't load peers.";
        error.hidden = false;
        if (!hasRenderedCache) resultCount.textContent = '';
      } finally {
        loading.hidden = true;
        loadingPeers = false;
      }
    }

    async function loadMorePeers(cursor = nextCursor) {
      if (loadingPeers || !cursor) return;
      loadingPeers = true;
      loadMoreButton.disabled = true;
      error.hidden = true;
      const cacheKey = `neolearnPeersCache_${auth.currentUser?.uid || ''}`;
      try {
        const page = await getNeoLearnPeersPage(auth.currentUser, cursor);
        peers = [...peers, ...page.peers];
        nextCursor = page.nextCursor;
        retryCursor = null;
        sessionStorage.setItem(cacheKey, JSON.stringify({ peers, nextCursor }));
        empty.hidden = peers.length > 0 || Boolean(nextCursor);
        filterPeers();
      } catch (loadError) {
        retryCursor = cursor;
        errorText.textContent = loadError.message || "Couldn't load more peers.";
        error.hidden = false;
      } finally {
        loadingPeers = false;
        loadMoreButton.disabled = false;
      }
    }

    search.addEventListener('input', filterPeers);
    retryButton.addEventListener('click', () => retryCursor ? loadMorePeers(retryCursor) : loadPeers());
    loadMoreButton.addEventListener('click', loadMorePeers);
    document.addEventListener('userLoaded', loadPeers, { once: true });
    if (auth.currentUser) loadPeers();
  