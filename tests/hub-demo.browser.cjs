// Isolated Chrome regression test. No live accounts, traffic or demo reservations.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
const hub = 'https://games.bodeebooks.com';
const endpoint = 'https://www.bodeebooks.com/api/family-game-profile/';

for (const width of [390, 1280]) {
  test('guest availability on the Games Hub at ' + width + 'px', async t => {
    const browser = await chromium.launch({channel:'chrome'});
    t.after(() => browser.close());
    const context = await browser.newContext({serviceWorkers:'block',viewport:{width,height:860}});
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const actions = [], errors = [];
    let busy = true;
    page.on('pageerror', e => errors.push(e.message));
    await context.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (req.url() === endpoint) {
        actions.push(req.postDataJSON().action);
        return route.fulfill({
          headers:{'Access-Control-Allow-Origin':hub,'Access-Control-Allow-Credentials':'true'},
          json: busy ? {player:null,demoBusy:true} : {player:null,demoEligible:true},
        });
      }
      const file = url.pathname.slice(1) || 'index.html';
      if (url.origin === hub && /^(images\/app\/)?[a-z0-9.-]+\.(js|css|html|webp|jpg|png|svg)$/i.test(file) && fs.existsSync(file))
        return route.fulfill({path:file});
      return route.abort();
    });
    await page.clock.install();
    await page.goto(hub + '/');
    const notices = page.locator('.demo-offer:visible');
    const buttons = page.locator('.demo-retry:visible');
    await notices.last().waitFor();
    assert.equal(await notices.count(),3);
    for (const message of await notices.allTextContents()) assert.match(message,/automatically/);
    for (const el of await notices.all()) {
      const rect = await el.boundingBox();
      assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= width);
    }
    assert.equal(await buttons.count(),0);
    assert.deepEqual(actions,['player']);
    if (width === 390) {
      busy = false;
      await page.clock.fastForward(25000);
    } else {
      for (const delay of [25000,40000,70000]) {
        await Promise.all([page.waitForResponse(endpoint), page.clock.fastForward(delay)]);
        await page.waitForLoadState('networkidle');
      }
      await buttons.first().waitFor();
      await page.clock.fastForward(120000);
      assert.equal(await buttons.count(),3);
      assert.equal(actions.length,4);
      busy = false;
      await buttons.nth(1).click();
    }
    await page.getByText(/One free 5-minute trial/).last().waitFor();
    assert.equal(await notices.count(),3);
    assert.equal(await buttons.count(),0);
    await page.clock.fastForward(120000);
    assert.deepEqual(actions,Array(width === 390 ? 2 : 5).fill('player'));
    assert.deepEqual(errors,[]);
  });
}
