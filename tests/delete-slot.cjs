// Deleting a slot: asks first, removes only that slot (device, backup, cloud), stays gone, slot is reusable. Close button is easy to see.
const { chromium, devices } = require('playwright'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all([['pc', { viewport: { width: 1280, height: 800 } }], ['phone', devices['iPhone 13']], ['land', devices['iPhone 13 landscape']]].map(async ([dev, o]) => {
    const page = await (await b.newContext(o)).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    // a stand-in for the hosted private cloud copy
    await page.addInitScript(() => { const K = 'fakecloud:'; window.claude = { use: async (w) => w === 'user' ? { id: async () => 'u' } : { doc: (p) => ({ get: async () => { const v = localStorage.getItem(K + p); return { exists: !!v, data: () => JSON.parse(v) }; }, set: async (d) => localStorage.setItem(K + p, JSON.stringify(d)), delete: async () => localStorage.removeItem(K + p) }) } }; });
    const home = async () => { await page.goto('http://localhost:8765/?nointro'); await page.waitForSelector('#title:not(.hidden)'); await sleep(900); };
    const make = async (n, name) => { await home(); await page.click(`[data-slot="${n}"][data-do="new"]`); await page.fill('#f_artistName', name); await page.evaluate(() => document.getElementById('cDone').click()); await page.waitForSelector('#hud:not(.hidden)'); await sleep(1000); await page.evaluate(() => __rm.saveNow('t')); await sleep(400); };
    await make(1, 'Keeper'); await make(2, 'Goner'); await home();
    ok(await page.evaluate(() => [...document.querySelectorAll('.slot')].every((e) => e.offsetHeight < 190 && e.scrollWidth <= e.clientWidth + 1)), `${dev}: save slots are tidy`); await page.screenshot({ path: `/tmp/claude-0/s/276319733315/scratchpad/slots-${dev}.png` });
    await page.click('[data-slot="2"][data-do="delete"]'); ok(/Goner/.test(await page.textContent('#panelCard')), `${dev}: asks first, naming the career`);
    const x = await page.locator('#panelCard .pX').boundingBox(), vp = page.viewportSize(); ok(x.width >= 48 && x.x + x.width <= vp.width && x.y >= 0, `${dev}: close button is big and on screen`); await page.screenshot({ path: `/tmp/claude-0/s/276319733315/scratchpad/del-${dev}.png` });
    await page.click('#panelCard .row [data-action="close"]'); ok(/Goner/.test(await page.textContent('#slots')), `${dev}: Keep it keeps it`);
    await page.click('[data-slot="2"][data-do="delete"]'); await page.click('[data-action="del"]'); await sleep(900);
    ok(!/Goner/.test(await page.textContent('#slots')) && /Keeper/.test(await page.textContent('#slots')), `${dev}: only that slot is gone`);
    ok(await page.evaluate(() => Object.keys(localStorage).filter((k) => /slot2/.test(k) && !/deleted/.test(k)).length === 0), `${dev}: device and cloud copies removed`);
    await home(); ok(!/Goner/.test(await page.textContent('#slots')) && /Keeper/.test(await page.textContent('#slots')), `${dev}: still gone after reload`);
    await make(2, 'Newbie'); await home(); ok(/Newbie/.test(await page.textContent('#slots')), `${dev}: the slot can be used again`);
    await page.click('[data-slot="1"][data-do="continue"]'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(500); await page.evaluate(() => document.querySelector('#hudbtns [data-ui="music"]').click()); await sleep(600); await page.screenshot({ path: `/tmp/claude-0/s/276319733315/scratchpad/close-${dev}.png` });
    ok(!errs.length, `${dev}: no errors ${errs.join('|')}`);
  }));
  await b.close(); console.log(fails ? `DELETE FAIL (${fails})` : 'DELETE DONE');
})();
