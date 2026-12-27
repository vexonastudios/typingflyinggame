// Optional best records. The authenticated clock owns identity and time enforcement.
(() => {
  'use strict';
  const endpoint = 'https://www.bodeebooks.com/api/family-game-profile/';
  let key, subscription, listener, outfit = false;
  const pending = [];
  const bests = new Map();
  const lowWins = new Set(['chess','connect4','pool','tower','math-race','racer','bridge']);
  let refreshing = false;
  function displayTime(value) {
    const minutes = Math.floor(value / 60);
    return minutes ? minutes + 'm ' + value % 60 + 's' : value + 's';
  }
  function renderGames(games) {
    const root = document.getElementById('familyResults');
    const list = document.getElementById('familyScores');
    if (!root || !list) return;
    list.replaceChildren();
    root.hidden = !games?.length;
    for (const game of games || []) {
      const row = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = game.name;
      const time = document.createElement('span');
      time.textContent = displayTime(game.week) + ' in 7 days · ' + displayTime(game.seconds) + ' total';
      row.append(name, time);
      if (game.best != null) {
        const score = document.createElement('span');
        score.textContent = 'Best ' + game.best.toLocaleString() + ' ' + game.unit;
        row.append(score);
      }
      list.append(row);
    }
  }
  function deliver() {
    if (!listener || window.BodeeFamily?.key !== key) return;
    for (const { item, amount } of pending.splice(0)) listener(item, amount);
  }
  async function request(input) {
    const response = await fetch(endpoint, {
      method: 'POST', credentials: 'include', cache: 'no-store', redirect: 'error',
      keepalive: input.operation === 'save', signal: AbortSignal.timeout(5000), headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'progress', area: 'games', playerKey: key, ...input })
    });
    if (!response.ok) throw new Error('Record sync unavailable');
    return response.json();
  }
  window.FamilyRecords = {
    async showSummary(playerKey) {
      if (refreshing || window.BodeeFamily?.key !== playerKey || !playerKey) return;
      refreshing = true;
      key = playerKey;
      try {
        const data = await request({operation:'read',summary:true});
        if (window.BodeeFamily?.key !== key) return;
        renderGames(data.enabled && Array.isArray(data.games) ? data.games : []);
      } catch { renderGames([]); }
      finally { refreshing = false; }
    },
    async best(item, value) {
      if (!subscription || !await subscription || window.BodeeFamily?.key !== key) return;
      const amount = Math.floor(value);
      if (!Number.isSafeInteger(amount) || amount <= 0) return;
      const previous = bests.get(item);
      if (previous && (lowWins.has(item) ? previous <= amount : previous >= amount)) return;
      if (await this.save(item,amount)) bests.set(item,amount);
    },
    connect(playerKey) {
      if (subscription || !window.BodeeFamily?.connected || window.BodeeFamily.key !== playerKey) return;
      key = playerKey;
      subscription = request({operation:'read'}).then(result => {
        if (!result.enabled || !Number.isInteger(result.version) || !Array.isArray(result.entries)) return;
        if (window.BodeeFamily.key !== key) return;
        for (const {item,amount} of result.entries) {
          if (typeof item === 'string' && Number.isInteger(amount) && amount > 0) { bests.set(item,amount); pending.push({item, amount}); }
        }
        deliver();
        return result.version;
      }).catch(() => undefined);
      return subscription;
    },
    receive(callback) { listener = callback; deliver(); },
    setOutfit(enabled) {
      outfit = enabled === true;
      const button = document.getElementById('orchardOutfit');
      if (!button) return;
      button.hidden = !outfit;
      if (!outfit) button.setAttribute('aria-pressed', 'false');
    },
    hasOutfit() { return outfit; },
    async save(item, amount) {
      const version = await subscription;
      if (!version || window.BodeeFamily?.key !== key) return;
      try {
        return (await request({operation:'save', item, amount, version})).enabled;
      } catch { /* Device records remain usable. Never retry as another player. */ }
    }
  };
})();
