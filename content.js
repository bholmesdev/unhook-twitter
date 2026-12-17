// Unhook Twitter - Content Script
// Handles dynamic CSS injection for hiding feeds, sidebars, and notifications

(function () {
  'use strict';

  // Configuration - will be updated from storage
  let config = {
    hideNotifications: true,
    feedHideMode: 'home' // 'none', 'home', 'all'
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
      feedHideMode: 'home' // 'none', 'home', 'all'
    }, function (items) {
      config.hideNotifications = items.hideNotifications;
      config.feedHideMode = items.feedHideMode;

      // Update CSS based on loaded settings
      updateCSS('hideNotifications', config.hideNotifications);
      updateFeedHiding();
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

  // Initialize when DOM is ready
  function init() {
    loadSettings();
    observeRouteChanges();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
