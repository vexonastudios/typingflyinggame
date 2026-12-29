// The parent login and the pairing cookie stay on www. This site can only
// see the selected player and manage one short Game Hub time receipt.
(() => {
  'use strict';
  if (location.origin !== 'https://games.bodeebooks.com' || window.BodeeFamily) return;
  const root = document.documentElement;
  const hub = /^\/(?:index(?:\.html)?)?$/.test(location.pathname);
  const title = location.pathname.split('/').filter(Boolean)[0]?.replace(/\.html$/, '');
  const marker = 'bbg_family_player_v1';
  const storage = (() => {
    try { return localStorage; } catch { return null; }
  })();
  let previous = '';
  try { previous = storage?.getItem(marker) || ''; } catch { /* restricted storage */ }
  const family = window.BodeeFamily = { connected: !!previous, key: previous, profile: null };
  const ready = document.readyState === 'loading' ?
    new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true })) : Promise.resolve();
  let receipt, timer, expiry, verifying, generation = 0, stopped = false;
  let recheck = false, poll, releasing, statusDialog;
  // A single availability check covers all three titles. Never launch a
  // game, reserve a slot or spend trial time on an automatic retry.
  const demoDelays = [15000, 30000, 60000];
  let demoAttempts = 0;
  const clockNotice = '__Secure-bb-game-update=';
  function notice() {
    try { return document.cookie?.split('; ').find(item => item.startsWith(clockNotice)) || ''; }
    catch { return ''; }
  }
  let lastNotice = hub && notice();
  function changed() {
    const next = notice();
    if (next === lastNotice) return;
    lastNotice = next;
    if (next) void verify();
  }
  function balance(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(whole / 60), rest = whole % 60;
    if (!rest) return minutes + ' min';
    return minutes ? minutes + 'm ' + String(rest).padStart(2, '0') + 's' : rest + 's';
  }
  const endpoint = 'https://www.bodeebooks.com/api/family-game-profile/';
  async function call(action, id, retry = true) {
    const response = await fetch(endpoint, {
      method: 'POST', mode: 'cors', credentials: 'include', cache: 'no-store', redirect: 'error',
      keepalive: action === 'finish', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, id, playerKey: action === 'start' ? previous : undefined, title: action === 'start' ? title : undefined }),
    });
    if (response.status === 403) {
      const {code} = await response.json().catch(() => ({}));
      if (code === 'check_parent' && retry) {
        // Clerk refreshes on GET. Retry only a request the gateway already
        // refused, and never turn an unconfirmed parent into a guest.
        const refresh = await fetch(endpoint, {method:'GET',credentials:'include',
          cache:'no-store',redirect:'error',signal:AbortSignal.timeout(4500)}).catch(() => null);
        if (refresh?.status === 204) return call(action, id, false);
      }
      if (['different_family', 'check_parent', 'choose_player'].includes(code)) {
        throw Object.assign(new Error('403'), {familyIssue: code});
      }
    }
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }

  // A native modal remains accessible even while the game itself is inert.
  function showStatus() {
    if (!root.inert || !document.body) return;
    if (!statusDialog) {
      statusDialog = document.createElement('dialog');
      statusDialog.className = 'family-clock-status';
      statusDialog.setAttribute('aria-label', 'Game time');
      statusDialog.addEventListener('cancel', event => event.preventDefault());
      const message = document.createElement('p');
      message.setAttribute('role', 'status');
      const home = document.createElement('a');
      home.href = '/';
      home.textContent = 'Back to Game Hub';
      statusDialog.append(message, home);
      document.body.append(statusDialog);
    }
    statusDialog.firstChild.textContent = stopped ? 'Returning to Game Hub…' :
      previous ? 'Checking game time…' : 'Opening game…';
    if (!statusDialog.open) statusDialog.showModal();
  }
  function pause(value) {
    if (hub) return;
    root.inert = value;
    root.style.visibility = value ? 'hidden' : '';
    if (value) void ready.then(showStatus);
    else statusDialog?.close();
  }
  function release(id) {
    // A quick tab switch can otherwise race the old receipt against the new start.
    releasing = call('finish', id).catch(() => {});
  }
  function finish() {
    ++generation;
    clearTimeout(timer);
    clearTimeout(expiry);
    clearTimeout(poll);
    if (receipt) release(receipt);
    receipt = undefined;
  }
  function close(reason) {
    if (stopped) return;
    stopped = true;
    pause(true);
    finish();
    location.replace('/?game=' + reason);
  }
  async function tick(version) {
    try {
      const started = Date.now();
      const renewing = !!receipt;
      const grant = await call(renewing ? 'renew' : 'start', receipt);
      if (generation !== version || stopped) {
        if (!renewing && grant.id) release(grant.id);
        return;
      }
      const ms = Math.min(45, grant.remainingSeconds) * 1000 - (Date.now() - started);
      if (!grant.id || !Number.isFinite(ms) || ms <= 0) return close('ended');
      receipt = grant.id;
      clearTimeout(expiry);
      expiry = setTimeout(() => close('ended'), ms);
      timer = setTimeout(() => tick(version), Math.min(15000, ms));
      pause(false);
    } catch (e) {
      if (generation === version) close(e.familyIssue ? 'reconnect' : e.message === '409' ? 'busy' : e.message === '403' ? 'ended' : 'offline');
    }
  }

  function render(player, offline, reconnect = false, issue, demoEligible = false, demoRunning = false, demoBusy = false) {
    const timer = document.getElementById('kid-timer-btn');
    const overlay = document.getElementById('timer-main-overlay');
    if (family.connected) {
      timer?.remove();
      overlay?.remove();
      window.ProfileManager?.stopPlayTime();
    }
    if (!hub) return;
    const guest = !(player || previous || offline || reconnect || issue);
    const waiting = guest && demoBusy === true;
    if (!waiting) demoAttempts = 0;
    const manual = waiting && demoAttempts >= demoDelays.length;
    const messageForGuests = waiting
      ? (manual ? 'Guest demos are still busy. Check again or sign in to play.'
        : 'Lots of families are playing right now. We’ll check again automatically for a guest spot.')
      : demoRunning ? 'Continue your 5-minute guest trial' : 'One free 5-minute trial across all three games';
    for (const offer of document.querySelectorAll('.demo-offer')) {
      offer.hidden = !guest || (!waiting && demoEligible !== true);
      offer.classList.toggle('demo-busy', waiting);
      if (!offer.hidden && offer.textContent !== messageForGuests) offer.textContent = messageForGuests;
    }
    for (const button of document.querySelectorAll('.demo-retry')) {
      button.hidden = !manual;
      button.onclick = manual ? () => {
        if (verifying || stopped) return;
        demoAttempts = 0;
        void verify();
      } : null;
    }
    if (waiting && !manual && !document.hidden) {
      // Spread retries after a rush and stop polling unattended tabs.
      poll = setTimeout(() => {
        if (document.hidden || stopped) return;
        demoAttempts++;
        void verify();
      }, demoDelays[demoAttempts] + Math.floor(Math.random() * 10000));
    }
    const set = (id, value) => { document.getElementById(id).textContent = value; };
    if (player || previous) {
      for (const link of document.querySelectorAll('a[href*="/play/bodee-bikes/"], a[href$="/bmx/"]'))
        link.href = 'https://www.bodeebooks.com/play/family-bikes/';
    }
    if (player) {
      set('welcomeName', player.name);
      set('welcomeAvatar', '🎮');
      set('familyTitle', player.name + ' · ' + balance(player.remainingSeconds) + ' left today');
      set('familyHint', player.allowed ? 'Your games share this time. Select your name to change players.' :
        'Game time is paused or used up. A parent can check your settings.');
      set('familyLink', 'Manage family →');
    }
    const message = {
      busy: 'Another game is open. Close it first, then try again in a few seconds.',
      offline: 'Could not verify game time. Check your connection and try again.',
      ended: 'This game has ended. Check your remaining time or ask a parent.',
    }[new URLSearchParams(location.search).get('game')];
    if (reconnect || offline) {
      set('welcomeName', 'Player');
      document.getElementById('familyResults').hidden = true;
      set('familyLink', 'Connect a browser →');
    }
    if (issue) {
      const different = issue === 'different_family';
      const confirm = issue === 'check_parent';
      set('familyTitle', different ? 'This browser is connected to another family' :
        confirm ? 'Confirm your family account' : 'Choose a player');
      set('familyHint', different ?
        'Games are paused. The parent who connected this browser needs to disconnect it before you can choose your child.' :
        confirm ? 'Open your family account to confirm who’s signed in, then return to Game Hub.' :
        'Choose a child in your family account to reconnect this browser.');
      set('familyLink', different ? 'Review connection →' : confirm ? 'Open family account →' : 'Choose a child →');
    }
    else if (reconnect) {
      set('familyTitle', 'Ask a parent to reconnect');
      set('familyHint', 'This browser needs a family profile before you can play. Your parent can use a device code or sign in here.');
    }
    else if (offline) {
      set('familyTitle', 'Game time unavailable');
      set('familyHint', 'Reconnect to check your family’s time before playing.');
    }
    else if (message) set('familyHint', message);
    if (message) history.replaceState(null, '', '/');
  }

  async function verify() {
    if (stopped || (!hub && document.hidden)) return;
    clearTimeout(poll);
    if (verifying) { recheck = true; return; }
    verifying = true;
    const version = generation;
    pause(true);
    try {
      if (releasing) {
        await releasing;
        if (version !== generation) return;
        releasing = undefined;
      }
      const { player, disconnected, revoked, issue, demoEligible, demoRunning, demoBusy } = await call('player').catch(error => {
        if (error.familyIssue) return { player: null, revoked: true, issue: error.familyIssue };
        if (error.message === '401') return { player: null, revoked: true };
        throw error;
      });
      if (version !== generation) return;
      if (player !== null && (!player || !/^[0-9a-f]{32}$/.test(player.key))) throw new Error();
      // Only an explicit, parent-approved release on this browser clears the
      // managed marker. Expiry, revocation and missing cookies never do.
      const reconnect = !player && (revoked || (!!previous && disconnected !== true));
      const key = player?.key || (reconnect ? 'reconnect' : '');
      if (key !== previous) {
        if (!storage) throw new Error();
        if (key) storage.setItem(marker, key);
        else storage.removeItem(marker);
        stopped = true;
        finish();
        if (reconnect && !hub) location.replace('/?game=reconnect');
        else location.reload();
        return;
      }
      if (reconnect && !hub) return close('reconnect');
      family.profile = player && { name: player.name, id: 'family_' + key, avatar: '🎮' };
      await ready;
      if (generation !== version) return;
      render(player, false, reconnect, issue, demoEligible, demoRunning, demoBusy);
      if (hub && player?.progress) void window.FamilyRecords?.showSummary(key);
      if (hub || !player) return pause(false);
      if (!player.allowed) return close('ended');
      if (window.FamilyRecords) {
        window.FamilyRecords.setOutfit(player.orchardOutfit === true);
        if (player.progress) void window.FamilyRecords.connect(key);
      }
      if (!receipt) await tick(version);
      else pause(false);
    } catch {
      if (generation !== version) return;
      // An unverified first visit may be a newly connected child.
      if (!hub) return close('offline');
      await ready;
      render(null, true);
      pause(false);
    } finally {
      verifying = false;
      if (recheck) { recheck = false; void verify(); }
      else if (hub && previous && !document.hidden && version === generation) {
        // Other devices cannot send a browser notice. Read the server periodically
        // only for visible, paired hubs. This never starts or renews play.
        poll = setTimeout(() => { if (!document.hidden) void verify(); }, 30000);
      }
    }
  }
  window.cookieStore?.addEventListener('change', event => {
    if ([...event.changed, ...event.deleted].some(cookie => /^__client_uat(?:_|$)/.test(cookie.name))) void verify();
  });
  if (hub) {
    // A change is a reason to ask the server, never a source of minutes.
    if (window.cookieStore) window.cookieStore.addEventListener('change', changed);
    window.setInterval(changed, 2000);
    window.addEventListener('focus', () => { if (!document.hidden) void verify(); });
    window.addEventListener('online', () => void verify());
  }
  window.addEventListener('pagehide', () => { pause(true); finish(); });
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  window.addEventListener('storage', e => {
    if ((e.key === marker && e.newValue !== previous) || (e.key === null && previous)) {
      if (stopped) return;
      stopped = true;
      pause(true);
      finish();
      location.reload();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void verify();
    else if (!hub) { pause(true); finish(); }
    else clearTimeout(poll);
  });
  pause(true);
  void verify();
})();
