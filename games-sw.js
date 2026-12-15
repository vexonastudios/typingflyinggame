// Only the two public launch pages need a network failure screen. Don't
// intercept game files, authentication, LAN sessions or analytics.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !['/', '/family-paintball'].includes(url.pathname)) return;

  event.respondWith(fetch(request).catch(() => new Response(`<!doctype html>
    <html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Bodee Games · Offline</title>
    <style>
      body { margin:0; display:grid; place-items:center; min-height:100vh; text-align:center;
        font:1rem/1.5 system-ui; background:#060c1a; color:#f2f6ff }
      main { max-width:22rem; padding:24px } p { color:#c8d7ee }
      button { background:#7154db; color:white; padding:14px 28px; border:0;
        border-radius:14px; font:inherit; font-weight:700; cursor:pointer }
    </style>
    <main><h1>Bodee Games</h1><p>Can't reach the games library. Check your connection and try again.</p>
    <button onclick="location.reload()">Try again</button></main></html>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })));
});
