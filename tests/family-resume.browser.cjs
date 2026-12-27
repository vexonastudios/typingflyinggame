// Offline check with a synthetic family. Set PLAYWRIGHT_CORE_PATH if installed externally.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium, webkit } = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
const hub = 'https://games.bodeebooks.com';
const endpoint = 'https://www.bodeebooks.com/api/family-game-profile/';
for (const engine of [chromium,webkit]) {
  test(engine.name()+' shows an accessible exit during checks, then restores the game', async t => {
    const browser = await engine.launch();
    t.after(()=>browser.close());
    const key = 'a'.repeat(32);
    const context = await browser.newContext({serviceWorkers:'block', viewport:{width:320,height:540},
      storageState:{cookies:[],origins:[{origin:hub,localStorage:[{name:'bbg_family_player_v1',value:key}]}]}});
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    let release;
    const waiting = new Promise(resolve=>{ release=resolve; });
    const actions=[];
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',async route=>{
      const req=route.request();
      const url=new URL(req.url());
      if (req.url()===endpoint) {
        const {action}=req.postDataJSON();
        actions.push(action);
        const headers={'access-control-allow-origin':hub,'access-control-allow-credentials':'true'};
        if (action==='start') await waiting;
        return route.fulfill({headers,json:action==='player' ?
          {player:{name:'Test',allowed:true,remainingSeconds:120,key}} : {id:'sample',remainingSeconds:45}});
      }
      const file=url.pathname.slice(1);
      if (url.origin===hub && /^[a-z0-9.-]+\.(js|html|css|svg)$/.test(file) && fs.existsSync(file)) return route.fulfill({path:file});
      return route.abort();
    });
    await page.goto(hub+'/math-ascent.html');
    const status=page.getByRole('dialog',{name:'Game time'});
    await status.getByText('Checking game time…').waitFor();
    const back=status.getByRole('link',{name:'Back to Game Hub'});
    assert.equal(await back.getAttribute('href'),'/');
    assert.ok(await back.evaluate(a=>document.activeElement===a));
    assert.ok(await back.evaluate(a=>{
      const r = a.getBoundingClientRect();
      return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===a;
    }));
    assert.ok(await status.evaluate(el=> {
      const rect=el.getBoundingClientRect();
      return document.documentElement.inert && rect.left>=0 && rect.right<=innerWidth;
    }));
    await page.keyboard.press('Escape');
    assert.ok(await status.isVisible());
    release();
    await status.waitFor({state:'hidden'});
    await page.locator('#btn-launch').click();
    await page.locator('#answer-input').waitFor();
    assert.match(await page.locator('#problem-text').innerText(), /[0-9]+ × [0-9]+/);
    assert.deepEqual(actions,['player','start']);
    assert.deepEqual(errors,[]);
  });
}
