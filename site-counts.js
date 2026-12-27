// Shared by the standalone sites. Counters have no visitor, user or device ID.
// Keep this file in sync with public/bodee-analytics.js in BodeeBooks.
(() => {
  'use strict';
  const hosts = {
    'games.bodeebooks.com': 'games', 'fit.bodeebooks.com': 'fit',
    'math.bodeebooks.com': 'math', 'letters.bodeebooks.com': 'letters',
    'grammar.bodeebooks.com': 'grammar', 'numerals.bodeebooks.com': 'numerals',
  };
  const site = hosts[location.hostname];
  if (!site || window !== window.top || window.__bodeeCounts ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1' ||
      /^\/(?:api|admin|parent|preview|login|sign-in|bodeeguard)(?:\/|$)/.test(location.pathname)) return;
  window.__bodeeCounts = true;
  const post = event => {
    try {
      void fetch('https://www.bodeebooks.com/api/analytics/', {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
        cache: 'no-store', redirect: 'error', keepalive: true, body: JSON.stringify({site, ...event}),
      }).catch(() => {});
    } catch { /* Offline and private browsing must work without counters. */ }
  };

  // One local date per site, never sent to the server. No cross-site linkage.
  let counted = false;
  let start;
  function visible() {
    if (document.hidden || start != null) return;
    start = performance.now();
    if (counted) return;
    counted = true;
    let visit;
    try {
      const key = 'bb:seen:' + site;
      const day = Math.floor(Date.now() / 86400000);
      const previous = Number(localStorage.getItem(key));
      if (day !== previous) {
        localStorage.setItem(key, String(day));
        visit = previous > 0 && day > previous && day - previous <= 28 ? 'return' : 'first';
      }
    } catch { /* Storage unavailable: count only the view. */ }
    post({kind: 'view', visit});
  }
  function flush() {
    if (start == null) return;
    const seconds = Math.min(120, Math.floor((performance.now() - start) / 1000));
    start = undefined;
    if (seconds) post({kind: 'time', seconds});
  }
  document.addEventListener('visibilitychange', () => document.hidden ? flush() : visible());
  window.addEventListener('pagehide', flush);
  window.addEventListener('pageshow', visible);
  if (site === 'fit') window.addEventListener('bodee:workout-completed', () => post({kind:'workout'}));
  setInterval(() => { flush(); visible(); }, 60000);
  visible();
})();
