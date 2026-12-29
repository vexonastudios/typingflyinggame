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

  // One broad source for the first 30 minutes across the BodeeBooks sites.
  // No URL, free text, timestamp or identifier is written or sent.
  function captureSource() {
    try {
      const cookies = document.cookie.split(/;\s*/);
      if (cookies.some(c => c.startsWith('bb_entry_v1=') || c === '__Host-bodee-private=1')) return;
      const tag = new URLSearchParams(location.search).get('utm_source')?.trim().toLowerCase();
      const host = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : '';
      const matches = (/** @type {string} */ name) => host === name || host.endsWith('.' + name);
      let source = 'direct';
      if (tag) {
        if (['youtube', 'spotify', 'google', 'social', 'search'].includes(tag)) source = tag;
        else if (tag === 'x' || tag === 'twitter') source = 'x';
        else if (['facebook', 'instagram', 'pinterest', 'tiktok'].includes(tag)) source = 'social';
        else source = 'other';
      } else if (host && !matches('bodeebooks.com') && !matches('clerk.com') && !matches('accounts.google.com')) {
        if (matches('youtube.com') || matches('youtu.be')) source = 'youtube';
        else if (matches('spotify.com') || matches('spotify.link')) source = 'spotify';
        else if (/(^|\.)google\.(?:com|[a-z]{2}|(?:com|co)\.[a-z]{2})$/.test(host)) source = 'google';
        else if (['bing.com', 'duckduckgo.com', 'search.yahoo.com', 'brave.com', 'ecosia.org'].some(matches)) source = 'search';
        else if (['x.com', 'twitter.com', 't.co'].some(matches)) source = 'x';
        else if (['facebook.com', 'instagram.com', 'pinterest.com', 'tiktok.com', 'reddit.com'].some(matches)) source = 'social';
        else source = 'other';
      }
      const value = 'bb_entry_v1=' + source;
      document.cookie = value + '; Domain=bodeebooks.com; Path=/; Max-Age=1800; SameSite=Lax; Secure';
      if (document.cookie.split(/;\s*/).includes(value)) return source;
    } catch { /* No referral measurement when storage is unavailable. */ }
  }

  let counted = false;
  let start;
  function visible() {
    if (document.hidden || start != null) return;
    start = performance.now();
    if (counted) return;
    counted = true;
    const source = captureSource();
    if (source) post({kind: 'arrival', source});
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
