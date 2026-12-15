'use strict';

(() => {
  const button = document.querySelector('.games-install');
  if (!button || !window.isSecureContext) return;

  const app = matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)');
  let installEvent;
  let installed = false;
  let help;

  function update() {
    button.hidden = installed || app.matches || navigator.standalone === true;
    if (button.hidden) help?.close();
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installEvent = event;
    update();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    installEvent = null;
    update();
  });
  app.addEventListener('change', update);
  window.addEventListener('pageshow', update);
  update();

  function showHelp() {
    if (!help) {
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const android = /Android/i.test(navigator.userAgent);
      const steps = ios
        ? ['Open this page in Safari and tap Share.', 'Choose Add to Home Screen.', 'Turn on Open as Web App if shown, then tap Add.']
        : android
          ? ['Open this page in Chrome, outside any other app.', 'Tap the ⋮ menu, then Add to Home screen.', 'Choose Install if offered, then confirm.']
          : ['Open this page in Chrome or Edge.', 'Select the install icon in the address bar, then Install. If the app is already installed, open it from your apps list.'];
      help = document.createElement('dialog');
      help.className = 'games-help';
      help.setAttribute('aria-labelledby', 'games-install-title');
      help.innerHTML = `
        <img alt="" src="/images/app/games-192.png" width="60" height="60">
        <h2 id="games-install-title">Install Bodee Games</h2>
        <p>One icon for Family Paintball and the rest of your games.</p>
        <ol>${steps.map(step => '<li>' + step + '</li>').join('')}</ol>
        <p>Family Paintball is a private beta. Only invited parents can sign in, even after installation.</p>
        <form method="dialog"><button type="submit" autofocus>Got it</button></form>`;
      document.body.append(help);
    }
    help.showModal();
  }

  button.addEventListener('click', async () => {
    if (!installEvent) return showHelp();

    // The browser prompt is single-use and must run during this tap.
    const event = installEvent;
    installEvent = null;
    button.disabled = true;
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === 'accepted') {
        installed = true;
        update();
      }
    } catch {
      if (!button.hidden) showHelp();
    } finally {
      button.disabled = false;
    }
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/games-sw.js').catch(error => {
      console.warn('Bodee Games offline screen unavailable:', error);
    });
  }
})();
