// Optional best records. The authenticated clock owns identity and time enforcement.
(() => {
  'use strict';
  const endpoint = 'https://www.bodeebooks.com/api/family-game-profile/';
  let key, subscription, listener, outfit = false;
  const pending = [];
  function deliver() {
    if (!listener || window.BodeeFamily?.key !== key) return;
    for (const { item, amount } of pending.splice(0)) listener(item, amount);
  }
  async function request(input) {
    const response = await fetch(endpoint, {
      method: 'POST', credentials: 'include', cache: 'no-store', redirect: 'error',
      signal: AbortSignal.timeout(5000), headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'progress', area: 'games', playerKey: key, ...input })
    });
    if (!response.ok) throw new Error('Record sync unavailable');
    return response.json();
  }
  window.FamilyRecords = {
    connect(playerKey) {
      if (subscription || !window.BodeeFamily?.connected || window.BodeeFamily.key !== playerKey) return;
      key = playerKey;
      subscription = request({operation:'read'}).then(result => {
        if (!result.enabled || !Number.isInteger(result.version) || !Array.isArray(result.entries)) return;
        if (window.BodeeFamily.key !== key) return;
        for (const {item,amount} of result.entries) {
          if (typeof item === 'string' && Number.isInteger(amount) && amount > 0) pending.push({item, amount});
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
        await request({operation:'save', item, amount, version});
      } catch { /* Device records remain usable. Never retry as another player. */ }
    }
  };
})();
