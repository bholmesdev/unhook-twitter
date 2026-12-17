// Unhook Twitter - Content Script
// Handles dynamic CSS injection, redirects and title cleanup

(function () {
  'use strict';

  // Configuration - will be updated from storage
  let config = {
    hideNotifications: true,
    feedHideMode: 'home', // 'none', 'home', 'all'
    quickAccountSwitcher: true
  };

  // CSS Rules for different features
  const cssRules = {
    hideNotifications: `
      /* Hide notification button and badges (legacy + new x-web layout) */
      a[href="/notifications"],
      a[href*="/notifications"],
      a[data-testid="AppTabBar_Notifications_Link"],
      a[aria-label*="Notifications"],
      a[aria-label*="notifications"],
      nav a[href="/notifications"],
      nav a[href*="/notifications"],
      [role="navigation"] a[href="/notifications"],
      [role="navigation"] a[href*="/notifications"] {
        display: none !important;
      }

      li:has(a[href="/notifications"]),
      li:has(a[href*="/notifications"]),
      li:has(a[data-testid="AppTabBar_Notifications_Link"]),
      [role="listitem"]:has(a[href="/notifications"]),
      [role="listitem"]:has(a[href*="/notifications"]),
      div[role="tab"]:has(a[href="/notifications"]) {
        display: none !important;
      }

      [data-testid="notification-badge"],
      nav [aria-label*="notification"],
      .notification-badge,
      .badge[data-count],
      [data-testid="AppTabBar_Notifications_Link"] [data-testid="badge"] {
        display: none !important;
      }
    `,

    hideFeeds: `
      /* === Legacy responsive-web layout === */
      /* Hide For You and Following navigation tabs (but not compose toolbar) */
      [aria-label*="Home timeline"] nav[role="navigation"]:not([data-testid="toolBar"] *) {
        display: none !important;
      }

      /* Hide home feed timeline */
      /* For some reason, display: none causes performance issues */
      /* the longer the page is open. Likely some JS looking for elements. */
      [aria-label*="Timeline"] {
        height: 0 !important;
        overflow: hidden !important;
      }

      /* Hide "new posts" notification badge */
      [aria-label*="New posts are available"] {
        display: none !important;
      }

      /* === New x-web layout === */
      /* Hide For You / Following / topic tabs and manage-timelines button */
      main:not(:has([data-testid="primaryColumn"])) header [role="tablist"],
      main:not(:has([data-testid="primaryColumn"])) header button[aria-label="Manage timelines"] {
        display: none !important;
      }

      /* Hide timeline feed section while preserving the post composer form */
      main:not(:has([data-testid="primaryColumn"])) section:not(:has(form)) {
        display: none !important;
      }
    `,

    hideSidebar: `
      /* === Legacy responsive-web right sidebar (keep Search box) === */
      [data-testid="sidebarColumn"] [data-testid="trend"],
      [data-testid="sidebarColumn"] [data-testid="UserCell"],
      [aria-label*="Timeline: Trending now"],
      [aria-label*="Who to follow"],
      [data-testid="sidebarColumn"] aside:not(:has(form[role="search"])),
      [data-testid="sidebarColumn"] section:not(:has(form[role="search"])),
      [data-testid="sidebarColumn"] div:has(> div form[role="search"]) > div:not(:has(form[role="search"])):has(h1, h2, h3, [role="heading"], aside, section) {
        display: none !important;
      }

      /* === New x-web right sidebar (keep Search box, hide topic/account/news cards) === */
      aside section:not(:has(form[role="search"])),
      div:has(> div form[role="search"]) > section,
      aside div:has(> div form[role="search"]) > div:not(:has(form[role="search"])):has(h1, h2, h3, [role="heading"], aside, section) {
        display: none !important;
      }
    `,

    quickAccountSwitcher: `
      /* Keep native switcher button in layout for popover anchoring, but invisible */
      .unhook-native-switcher-host {
        position: relative !important;
      }

      .unhook-native-switcher-hidden {
        position: absolute !important;
        inset: 0 !important;
        width: 100% !important;
        height: 100% !important;
        opacity: 0 !important;
        pointer-events: none !important;
        overflow: hidden !important;
      }

      /* Hide popover briefly during automated discovery/switching */
      html.unhook-silent-switch [role="menu"],
      html.unhook-silent-switch [data-testid="Dropdown"],
      html.unhook-silent-switch [data-radix-popper-content-wrapper] {
        opacity: 0 !important;
        pointer-events: none !important;
      }

      #unhook-account-charms {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        padding: 8px 6px;
        position: relative;
        z-index: 2;
      }

      .unhook-charm-btn {
        position: relative;
        width: 36px;
        height: 36px;
        padding: 0;
        border: none;
        border-radius: 9999px;
        background: transparent;
        cursor: pointer;
        opacity: 0.72;
        transition: transform 0.14s ease, opacity 0.14s ease, box-shadow 0.14s ease;
        flex-shrink: 0;
      }

      .unhook-charm-btn.unhook-charm-square {
        border-radius: 8px;
      }

      .unhook-charm-btn:hover {
        opacity: 1;
        transform: translateY(-1px) scale(1.05);
        box-shadow: 0 0 0 2px rgba(29, 155, 240, 0.55);
      }

      .unhook-charm-btn.unhook-charm-active {
        opacity: 1;
        box-shadow: 0 0 0 2px #1d9bf0;
      }

      .unhook-charm-btn.unhook-charm-loading {
        opacity: 0.5;
        animation: unhook-pulse 0.8s ease-in-out infinite;
      }

      .unhook-charm-btn img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        border-radius: inherit;
        display: block;
      }

      .unhook-charm-fallback {
        width: 100%;
        height: 100%;
        border-radius: inherit;
        background: rgba(113, 118, 123, 0.25);
        color: inherit;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 13px;
        font-weight: 700;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }

      .unhook-charm-delegate-dot {
        position: absolute;
        right: -2px;
        bottom: -2px;
        width: 11px;
        height: 11px;
        border-radius: 9999px;
        background: #1d9bf0;
        border: 2px solid #ffffff;
        box-sizing: border-box;
      }

      .unhook-menu-btn {
        width: 32px;
        height: 32px;
        padding: 0;
        border: none;
        border-radius: 9999px;
        background: transparent;
        color: inherit;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        opacity: 0.7;
        transition: background-color 0.14s ease, opacity 0.14s ease;
        flex-shrink: 0;
      }

      .unhook-menu-btn:hover {
        opacity: 1;
        background: rgba(113, 118, 123, 0.18);
      }

      .unhook-menu-btn svg {
        width: 18px;
        height: 18px;
        fill: currentColor;
      }

      @keyframes unhook-pulse {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(0.92); }
      }
    `,
  };

  let injectedStyles = new Map();

  // Inject or remove CSS based on feature toggle
  function updateCSS(feature, enabled) {
    const styleId = `unhook-twitter-${feature}`;

    if (enabled) {
      // Inject CSS if not already present
      if (!injectedStyles.has(feature)) {
        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = cssRules[feature];
        (document.head || document.documentElement).appendChild(style);
        injectedStyles.set(feature, style);
      }
    } else {
      // Remove CSS if present
      if (injectedStyles.has(feature)) {
        const style = injectedStyles.get(feature);
        if (style && style.parentNode) {
          style.parentNode.removeChild(style);
        }
        injectedStyles.delete(feature);
      }
    }
  }

  // Detect current route type
  function getCurrentRoute() {
    const path = window.location.pathname;
    if (path === '/home' || path === '/') {
      return 'home';
    } else if (path.startsWith('/') && path.match(/^\/.+$/)) {
      return 'profile';
    }
    return 'other';
  }

  // Update feed and sidebar hiding based on current route and settings
  function updateFeedHiding() {
    const currentRoute = getCurrentRoute();
    const { feedHideMode } = config;

    const shouldHideFeeds =
      (feedHideMode === 'home' && currentRoute === 'home') ||
      feedHideMode === 'all';
    const shouldHideSidebar = feedHideMode !== 'none';

    updateCSS('hideFeeds', shouldHideFeeds);
    updateCSS('hideSidebar', shouldHideSidebar);
  }

  // Load settings from storage and apply
  function loadSettings() {
    chrome.storage.sync.get({
      hideNotifications: true,
      feedHideMode: 'home', // 'none', 'home', 'all'
      quickAccountSwitcher: true
    }, function (items) {
      config.hideNotifications = items.hideNotifications;
      config.feedHideMode = items.feedHideMode;
      config.quickAccountSwitcher = items.quickAccountSwitcher;

      // Update CSS based on loaded settings
      updateCSS('hideNotifications', config.hideNotifications);
      updateFeedHiding();
      updateAccountSwitcherState();
    });
  }

  // Listen for messages from popup
  chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
    if (request.action === 'updateCSS') {
      const settings = request.settings;
      if (settings.hideNotifications !== undefined) {
        config.hideNotifications = settings.hideNotifications;
        updateCSS('hideNotifications', config.hideNotifications);
      }
      if (settings.feedHideMode !== undefined) {
        config.feedHideMode = settings.feedHideMode;
        updateFeedHiding();
      }
      if (settings.quickAccountSwitcher !== undefined) {
        config.quickAccountSwitcher = settings.quickAccountSwitcher;
        updateAccountSwitcherState();
      }
    }
  });

  // Track SPA route changes without observing <title> (which causes a loop on x-web)
  let currentPath = window.location.pathname;

  function handleRouteChange() {
    if (window.location.pathname !== currentPath) {
      currentPath = window.location.pathname;
      updateFeedHiding();
    }
  }

  function observeRouteChanges() {
    if (window.navigation && typeof window.navigation.addEventListener === 'function') {
      window.navigation.addEventListener('currententrychange', handleRouteChange);
      window.navigation.addEventListener('navigatesuccess', handleRouteChange);
    }

    window.addEventListener('popstate', handleRouteChange);

    // Fallback for pushState/replaceState if Navigation API isn't triggered
    const origPushState = history.pushState;
    const origReplaceState = history.replaceState;
    history.pushState = function () {
      const result = origPushState.apply(this, arguments);
      handleRouteChange();
      return result;
    };
    history.replaceState = function () {
      const result = origReplaceState.apply(this, arguments);
      handleRouteChange();
      return result;
    };
  }

  // =========================================================================
  // Quick Account Switcher (Charm Bar + 1-click Delegate Switching)
  // =========================================================================

  const ACCOUNTS_STORAGE_KEY = 'unhookAccountsV3';
  const PENDING_SWITCH_KEY = 'unhookPendingSwitch';
  const PENDING_SWITCH_TTL_MS = 15000;

  let cachedAccounts = [];
  let isBusySwitching = false;
  let hasScannedCurrentAccount = false;
  let switcherWatchInterval = null;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function normalizeHandle(h) {
    return (h || '').replace(/^@/, '').trim();
  }

  function sameHandle(a, b) {
    return normalizeHandle(a).toLowerCase() === normalizeHandle(b).toLowerCase();
  }

  function extractHandleFromElement(el) {
    if (!el) return null;

    // 1. aria-label="Switch to @handle"
    const aria = el.getAttribute('aria-label') || '';
    const ariaMatch = aria.match(/@([A-Za-z0-9_]+)\b/);
    if (ariaMatch) return ariaMatch[1];

    // 2. Exact leaf text node "@handle" (never concatenates adjacent unread badge digits)
    const leaf = [...el.querySelectorAll('*')].find(
      (c) =>
        c.children.length === 0 &&
        /^@[A-Za-z0-9_]+$/.test((c.textContent || '').trim()) &&
        !c.closest('a[href="/logout"], [data-testid="AccountSwitcher_Logout_Button"]')
    );
    if (leaf) return normalizeHandle(leaf.textContent);

    // 3. Legacy UserAvatar-Container-<handle>
    const avatarContainer = el.querySelector('[data-testid^="UserAvatar-Container-"]');
    if (avatarContainer && !avatarContainer.closest('a[href]')) {
      const h = (avatarContainer.getAttribute('data-testid') || '')
        .replace('UserAvatar-Container-', '')
        .trim();
      if (h) return h;
    }

    // 4. x-web <img alt="@handle">
    const altImg = [...el.querySelectorAll('img')].find(
      (im) => im.alt && /^@[A-Za-z0-9_]+$/.test(im.alt.trim()) && !im.closest('a[href]')
    );
    if (altImg) return normalizeHandle(altImg.alt);

    return null;
  }

  function isLikelyAvatarImg(img) {
    if (!img || !img.src) return false;
    // Affiliate badges on x-web live inside an <a aria-label="OrgName">
    if (img.closest('a[href]')) return false;
    const rect = img.getBoundingClientRect();
    // Profile avatars are 32-48px; affiliate badges are 14-20px
    if (rect.width > 0 && rect.width < 26) return false;
    return true;
  }

  function findAvatarImgInContainer(container, handle) {
    if (!container) return null;
    const norm = normalizeHandle(handle).toLowerCase();

    // 1. Legacy exact UserAvatar-Container-<handle>
    const legacyContainers = [...container.querySelectorAll('[data-testid^="UserAvatar-Container-"]')];
    for (const c of legacyContainers) {
      const h = (c.getAttribute('data-testid') || '').replace('UserAvatar-Container-', '');
      if (sameHandle(h, norm)) {
        const img = c.querySelector('img');
        if (img && img.src) return img;
      }
    }

    // 2. x-web exact alt="@handle"
    const imgs = [...container.querySelectorAll('img')];
    const byAlt = imgs.find((im) => im.src && sameHandle(im.alt, norm) && !im.closest('a[href]'));
    if (byAlt) return byAlt;

    // 3. First full-sized non-badge avatar image
    return imgs.find(isLikelyAvatarImg) || null;
  }

  function getNativeSwitcherButton() {
    return document.querySelector(
      'button[aria-label="Account menu"], [data-testid="SideNav_AccountSwitcher_Button"]'
    );
  }

  function getCurrentAccountInfo() {
    const btn = getNativeSwitcherButton();
    let handle = btn ? extractHandleFromElement(btn) : null;
    let avatar = null;
    let isSquare = false;

    if (!handle) {
      const profileLink = document.querySelector(
        'a[data-testid="AppTabBar_Profile_Link"], nav a[aria-label="Profile"]'
      );
      if (profileLink) {
        const href = profileLink.getAttribute('href') || '';
        const m = href.match(/^\/([A-Za-z0-9_]+)$/);
        if (m) handle = m[1];
      }
    }

    if (btn) {
      const img = handle
        ? findAvatarImgInContainer(btn, handle)
        : [...btn.querySelectorAll('img')].find(isLikelyAvatarImg) || btn.querySelector('img');
      if (img) {
        avatar = img.src || null;
        if (!handle && img.alt && img.alt.startsWith('@')) {
          handle = normalizeHandle(img.alt);
        }
        if (/square/i.test(img.alt || '')) {
          isSquare = true;
        }
      }
    }

    return handle ? { handle, avatar, isSquare } : null;
  }

  function findOpenAccountPopover() {
    const logoutEl = [...document.querySelectorAll('a, button, [role="menuitem"], [role="button"]')]
      .find((el) => /Log out/i.test(el.textContent || ''));
    if (!logoutEl) return null;

    let pop = logoutEl;
    while (
      pop &&
      pop.parentElement &&
      pop.parentElement !== document.body &&
      !/Add an existing account/i.test(pop.textContent || '')
    ) {
      pop = pop.parentElement;
    }
    return pop && /Add an existing account/i.test(pop.textContent || '') ? pop : null;
  }

  async function closeOpenPopover() {
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })
    );
    await sleep(60);
    if (findOpenAccountPopover()) {
      const btn = getNativeSwitcherButton();
      if (btn) btn.click();
    }
  }

  async function expandPopoverSections(pop) {
    if (!pop) return;
    // Legacy layout has collapsible "Delegate accounts" and "Personal accounts" headers
    const headers = [...pop.querySelectorAll('*')].filter((el) => {
      if (el.children.length > 3) return false;
      const t = (el.textContent || '').trim();
      return t === 'Delegate accounts' || t === 'Personal accounts';
    });

    for (const h of headers) {
      const btn = h.closest('button, [role="button"], [tabindex]') || h;
      const expanded = btn.getAttribute('aria-expanded');
      if (expanded === 'false') {
        btn.click();
        await sleep(200);
      }
    }
  }

  function parseAccountsFromPopover(pop, activeHandle) {
    if (!pop) return [];
    const found = new Map();

    // Determine whether a node sits inside the "Delegate accounts" section
    const delegateHeader = [...pop.querySelectorAll('*')].find(
      (el) => el.children.length === 0 && (el.textContent || '').trim() === 'Delegate accounts'
    );
    const personalHeader = [...pop.querySelectorAll('*')].find(
      (el) => el.children.length === 0 && (el.textContent || '').trim() === 'Personal accounts'
    );

    function isNodeUnderDelegates(node) {
      if (!delegateHeader) return false;
      const afterDelegate =
        Boolean(delegateHeader.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (!afterDelegate) return false;
      if (personalHeader) {
        const beforePersonal =
          Boolean(personalHeader.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING);
        return beforePersonal;
      }
      return true;
    }

    function recordAccount(handle, img, node) {
      const norm = normalizeHandle(handle);
      if (!norm) return;
      const key = norm.toLowerCase();
      const isDelegate = isNodeUnderDelegates(node) && !sameHandle(norm, activeHandle);
      const isSquare = Boolean(img && /square/i.test(img.alt || ''));
      const avatar = img && img.src ? img.src : null;
      const prev = found.get(key);
      if (prev) {
        if (!prev.avatar && avatar) prev.avatar = avatar;
        if (isSquare) prev.isSquare = true;
        if (isDelegate) {
          prev.isDelegate = true;
          prev.delegateOf = activeHandle ? normalizeHandle(activeHandle) : prev.delegateOf;
        }
      } else {
        found.set(key, {
          handle: norm,
          avatar,
          isDelegate,
          delegateOf: isDelegate && activeHandle ? normalizeHandle(activeHandle) : null,
          isSquare
        });
      }
    }

    // 1. x-web account rows: [role="menuitemradio"]
    const radioRows = [...pop.querySelectorAll('[role="menuitemradio"]')];
    for (const row of radioRows) {
      const handle = extractHandleFromElement(row);
      if (!handle) continue;
      const img = findAvatarImgInContainer(row, handle);
      recordAccount(handle, img, row);
    }

    // 2. Legacy expanded account rows: [data-testid="UserCell"]
    const userCells = [...pop.querySelectorAll('[data-testid="UserCell"]')];
    for (const cell of userCells) {
      const handle = extractHandleFromElement(cell);
      if (!handle) continue;
      const img = findAvatarImgInContainer(cell, handle);
      recordAccount(handle, img, cell);
    }

    // 3. Legacy avatar containers (covers active row + collapsed Personal accounts icon)
    const avatarContainers = [...pop.querySelectorAll('[data-testid^="UserAvatar-Container-"]')];
    for (const container of avatarContainers) {
      if (container.closest('a[href]')) continue;
      const tid = container.getAttribute('data-testid') || '';
      const handle = tid.replace('UserAvatar-Container-', '').trim();
      if (!handle) continue;
      const img = container.querySelector('img');
      recordAccount(handle, img, container);
    }

    return [...found.values()];
  }

  function mergeAccounts(existingList, discoveredList) {
    const map = new Map();
    for (const acc of existingList) {
      if (acc && acc.handle) {
        map.set(acc.handle.toLowerCase(), { ...acc });
      }
    }
    for (const acc of discoveredList) {
      if (!acc || !acc.handle) continue;
      const key = acc.handle.toLowerCase();
      const prev = map.get(key);
      if (prev) {
        map.set(key, {
          handle: acc.handle || prev.handle,
          avatar: acc.avatar || prev.avatar,
          isDelegate: acc.isDelegate ? true : prev.isDelegate,
          delegateOf: acc.delegateOf || prev.delegateOf || null,
          isSquare: acc.isSquare || prev.isSquare || false
        });
      } else {
        map.set(key, { ...acc });
      }
    }
    return [...map.values()];
  }

  function saveCachedAccounts(accounts) {
    cachedAccounts = accounts;
    chrome.storage.local.set({ [ACCOUNTS_STORAGE_KEY]: accounts });
  }

  function loadCachedAccounts() {
    return new Promise((resolve) => {
      chrome.storage.local.get({ [ACCOUNTS_STORAGE_KEY]: [] }, (res) => {
        cachedAccounts = Array.isArray(res[ACCOUNTS_STORAGE_KEY]) ? res[ACCOUNTS_STORAGE_KEY] : [];
        resolve(cachedAccounts);
      });
    });
  }

  function findClickableAccountInPopover(pop, targetHandle) {
    if (!pop) return null;
    const normTarget = normalizeHandle(targetHandle);

    // 1. Exact aria-label="Switch to @handle" button (legacy layout)
    const switchBtns = [...pop.querySelectorAll('button[aria-label], [role="button"][aria-label]')];
    for (const b of switchBtns) {
      const aria = b.getAttribute('aria-label') || '';
      if (!/switch to/i.test(aria)) continue;
      const h = extractHandleFromElement(b);
      if (h && sameHandle(h, normTarget)) return b;
    }

    // 2. x-web [role="menuitemradio"] matching @handle
    const radios = [...pop.querySelectorAll('[role="menuitemradio"]')];
    for (const r of radios) {
      const h = extractHandleFromElement(r);
      if (h && sameHandle(h, normTarget)) return r;
    }

    // 3. Legacy expanded clickable UserCell (skip non-clickable LI for active account)
    const userCells = [...pop.querySelectorAll('button[data-testid="UserCell"], [role="button"][data-testid="UserCell"]')];
    for (const cell of userCells) {
      const h = extractHandleFromElement(cell);
      if (h && sameHandle(h, normTarget)) return cell;
    }

    return null;
  }

  function findSectionToggleButtons(pop) {
    if (!pop) return [];
    const seen = new Set();
    const btns = [];
    const labels = [...pop.querySelectorAll('*')].filter((el) => {
      if (el.children.length !== 0) return false;
      return /^(Delegate|Personal) accounts$/i.test((el.textContent || '').trim());
    });
    for (const lbl of labels) {
      const b = lbl.closest('button, [role="button"], [tabindex]') || lbl.parentElement;
      if (b && !seen.has(b)) {
        seen.add(b);
        btns.push(b);
      }
    }
    return btns;
  }

  async function silentScanPopover(activeHandle) {
    if (isBusySwitching) return;
    const btn = getNativeSwitcherButton();
    if (!btn) return;

    isBusySwitching = true;
    document.documentElement.classList.add('unhook-silent-switch');
    try {
      btn.click();
      let pop = null;
      for (let i = 0; i < 12; i++) {
        await sleep(80);
        pop = findOpenAccountPopover();
        if (pop) break;
      }
      if (pop) {
        await expandPopoverSections(pop);
        const discovered = parseAccountsFromPopover(pop, activeHandle);
        if (discovered.length > 0) {
          saveCachedAccounts(mergeAccounts(cachedAccounts, discovered));
          renderAccountCharms();
        }
        await closeOpenPopover();
      }
    } finally {
      document.documentElement.classList.remove('unhook-silent-switch');
      isBusySwitching = false;
    }
  }

  async function switchToAccount(targetHandle, allowTwoHop = true) {
    if (isBusySwitching) return;
    const current = getCurrentAccountInfo();
    if (current && sameHandle(current.handle, targetHandle)) return;

    const btn = getNativeSwitcherButton();
    if (!btn) return;

    const targetAcc = cachedAccounts.find((a) => sameHandle(a.handle, targetHandle));
    const currentAcc = current
      ? cachedAccounts.find((a) => sameHandle(a.handle, current.handle))
      : null;

    // Mark target charm as loading
    const charmEl = document.querySelector(
      `#unhook-account-charms [data-handle="${normalizeHandle(targetHandle).toLowerCase()}"]`
    );
    if (charmEl) charmEl.classList.add('unhook-charm-loading');

    isBusySwitching = true;
    document.documentElement.classList.add('unhook-silent-switch');

    try {
      btn.click();
      let pop = null;
      for (let i = 0; i < 15; i++) {
        await sleep(80);
        pop = findOpenAccountPopover();
        if (pop) break;
      }
      if (!pop) return;

      // Wait briefly for delegate accounts (which can populate asynchronously)
      let targetEl = null;
      for (let attempt = 0; attempt < 8; attempt++) {
        await expandPopoverSections(pop);
        targetEl = findClickableAccountInPopover(pop, targetHandle);
        if (targetEl) break;
        await sleep(120);
      }

      // Refresh cache while popover is open
      const discovered = parseAccountsFromPopover(pop, current ? current.handle : null);
      if (discovered.length > 0) {
        saveCachedAccounts(mergeAccounts(cachedAccounts, discovered));
      }

      // If not found directly, expand collapsed Delegate/Personal accounts sections and re-check
      if (!targetEl) {
        const sectionBtns = findSectionToggleButtons(pop);
        for (const sb of sectionBtns) {
          sb.click();
          await sleep(260);
          targetEl = findClickableAccountInPopover(pop, targetHandle);
          if (targetEl) break;
        }
      }

      if (targetEl) {
        targetEl.click();
        await sleep(250);
        return;
      }

      // 2-hop switch: target is a delegate of another account (e.g. Warp -> Ben -> Zach)
      // OR we're currently on a delegate and need to hop back to parent first (e.g. Zach -> Ben -> Warp)
      if (allowTwoHop) {
        const hopHandle =
          (targetAcc && targetAcc.delegateOf && !sameHandle(targetAcc.delegateOf, current?.handle)
            ? targetAcc.delegateOf
            : null) ||
          (currentAcc && currentAcc.delegateOf ? currentAcc.delegateOf : null);

        if (hopHandle) {
          const hopEl = findClickableAccountInPopover(pop, hopHandle);
          if (hopEl) {
            chrome.storage.local.set({
              [PENDING_SWITCH_KEY]: {
                targetHandle: normalizeHandle(targetHandle),
                viaHandle: normalizeHandle(hopHandle),
                ts: Date.now()
              }
            });
            hopEl.click();
            await sleep(250);
            return;
          }
        }
      }

      // Could not find target — close popover cleanly
      await closeOpenPopover();
    } finally {
      document.documentElement.classList.remove('unhook-silent-switch');
      isBusySwitching = false;
      if (charmEl) charmEl.classList.remove('unhook-charm-loading');
    }
  }

  function checkPendingSwitch() {
    chrome.storage.local.get({ [PENDING_SWITCH_KEY]: null }, async (res) => {
      const pending = res[PENDING_SWITCH_KEY];
      if (!pending || !pending.targetHandle) return;

      // Clear immediately so it can never loop
      chrome.storage.local.remove(PENDING_SWITCH_KEY);

      if (Date.now() - (pending.ts || 0) > PENDING_SWITCH_TTL_MS) return;

      // Wait for switcher button to mount on the reloaded page
      for (let i = 0; i < 30; i++) {
        if (getNativeSwitcherButton()) break;
        await sleep(150);
      }

      const current = getCurrentAccountInfo();
      if (current && sameHandle(current.handle, pending.targetHandle)) return;

      // Complete the second hop (no further 2-hop chaining)
      await switchToAccount(pending.targetHandle, false);
    });
  }

  function renderAccountCharms() {
    const bar = document.getElementById('unhook-account-charms');
    if (!bar) return;

    const current = getCurrentAccountInfo();
    if (current) {
      const merged = mergeAccounts(cachedAccounts, [
        {
          handle: current.handle,
          avatar: current.avatar,
          isDelegate: false,
          delegateOf: null,
          isSquare: current.isSquare
        }
      ]);
      if (merged.length !== cachedAccounts.length || !cachedAccounts.some((a) => sameHandle(a.handle, current.handle) && a.avatar)) {
        saveCachedAccounts(merged);
      }
    }

    bar.innerHTML = '';

    for (const acc of cachedAccounts) {
      const isActive = Boolean(current && sameHandle(current.handle, acc.handle));
      const charm = document.createElement('button');
      charm.type = 'button';
      charm.className = 'unhook-charm-btn';
      charm.dataset.handle = acc.handle.toLowerCase();
      if (isActive) charm.classList.add('unhook-charm-active');
      if (acc.isSquare) charm.classList.add('unhook-charm-square');

      const roleLabel = acc.isDelegate && acc.delegateOf
        ? ` (delegate via @${acc.delegateOf})`
        : '';
      charm.title = isActive
        ? `@${acc.handle} (active)`
        : `Switch to @${acc.handle}${roleLabel}`;
      charm.setAttribute('aria-label', charm.title);

      if (acc.avatar) {
        const img = document.createElement('img');
        img.src = acc.avatar;
        img.alt = `@${acc.handle}`;
        charm.appendChild(img);
      } else {
        const fb = document.createElement('div');
        fb.className = 'unhook-charm-fallback';
        fb.textContent = acc.handle.slice(0, 2).toUpperCase();
        charm.appendChild(fb);
      }

      if (acc.isDelegate) {
        const dot = document.createElement('span');
        dot.className = 'unhook-charm-delegate-dot';
        charm.appendChild(dot);
      }

      charm.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        switchToAccount(acc.handle);
      });

      bar.appendChild(charm);
    }

    // Native account menu button (•••)
    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'unhook-menu-btn';
    menuBtn.title = 'Account menu';
    menuBtn.setAttribute('aria-label', 'Open X account menu');
    menuBtn.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2zm9 2c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm7 0c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z"></path></svg>';
    menuBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const nativeBtn = getNativeSwitcherButton();
      if (!nativeBtn) return;
      nativeBtn.click();
      // Passively refresh account cache when user opens native menu
      setTimeout(() => {
        const pop = findOpenAccountPopover();
        const cur = getCurrentAccountInfo();
        if (pop) {
          const discovered = parseAccountsFromPopover(pop, cur ? cur.handle : null);
          if (discovered.length > 0) {
            saveCachedAccounts(mergeAccounts(cachedAccounts, discovered));
            renderAccountCharms();
          }
        }
      }, 450);
    });
    bar.appendChild(menuBtn);
  }

  function unmountAccountSwitcher() {
    const bar = document.getElementById('unhook-account-charms');
    if (bar) bar.remove();
    const nativeBtn = getNativeSwitcherButton();
    if (nativeBtn) {
      nativeBtn.classList.remove('unhook-native-switcher-hidden');
      if (nativeBtn.parentElement) {
        nativeBtn.parentElement.classList.remove('unhook-native-switcher-host');
      }
    }
  }

  async function mountAccountSwitcher() {
    if (!config.quickAccountSwitcher) return;

    const nativeBtn = getNativeSwitcherButton();
    if (!nativeBtn || !nativeBtn.parentElement) return;

    const host = nativeBtn.parentElement;
    host.classList.add('unhook-native-switcher-host');
    nativeBtn.classList.add('unhook-native-switcher-hidden');

    if (!document.getElementById('unhook-account-charms')) {
      const bar = document.createElement('div');
      bar.id = 'unhook-account-charms';
      host.appendChild(bar);
    }

    await loadCachedAccounts();
    renderAccountCharms();

    // Auto-discover sibling/delegate accounts once per page load if we haven't scanned yet
    const current = getCurrentAccountInfo();
    if (!hasScannedCurrentAccount && current && cachedAccounts.length < 3) {
      hasScannedCurrentAccount = true;
      setTimeout(() => silentScanPopover(current.handle), 600);
    }
  }

  function updateAccountSwitcherState() {
    updateCSS('quickAccountSwitcher', config.quickAccountSwitcher);

    if (config.quickAccountSwitcher) {
      mountAccountSwitcher();
      if (!switcherWatchInterval) {
        switcherWatchInterval = setInterval(() => {
          if (!config.quickAccountSwitcher) return;
          const nativeBtn = getNativeSwitcherButton();
          if (nativeBtn && !document.getElementById('unhook-account-charms')) {
            mountAccountSwitcher();
          }
        }, 1200);
      }
    } else {
      if (switcherWatchInterval) {
        clearInterval(switcherWatchInterval);
        switcherWatchInterval = null;
      }
      unmountAccountSwitcher();
    }
  }

  // Initialize when DOM is ready
  function init() {
    loadSettings();
    observeRouteChanges();
    checkPendingSwitch();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
