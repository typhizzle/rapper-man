// Plays each job for real: restaurant + retail minigames (answers read from the screen), delivery in the world.
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto('http://localhost:8765/index.html?nointro'); await page.waitForSelector('#title:not(.hidden)'); await sleep(400);
  await page.click('[data-slot="4"][data-do="new"]'); await page.fill('#f_artistName', 'Worker Bee'); await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(500);
  await ev(() => { const e = __rm.R.interior.points.find((p) => p.kind === 'exit'); __rm.R.player.place(e.x, 0, e.z, Math.PI); }); await sleep(100); await page.keyboard.press('KeyE'); await sleep(400);
  const goDoor = (job) => ev((job) => { const d = __rm.R.city.interactables.find((i) => i.target === 'work' && i.job === job); __rm.R.player.place(d.x, 0.15, d.z, d.ry + Math.PI); }, job);
  const cash = () => ev(() => __rm.game.state.finances.cash);
  // ---- restaurant ----
  await goDoor('restaurant'); await sleep(300);
  console.log('prompt:', await page.textContent('#prompt'));
  await page.keyboard.press('KeyE'); await sleep(300); await page.click('[data-action="apply"]'); await sleep(200);
  const c0 = await cash(), m0 = await ev(() => __rm.cal.totalMinutes());
  await page.click('[data-action="start"]'); await sleep(300);
  await page.screenshot({ path: OUT + '/30-restaurant.png' });
  const t0 = Date.now();
  while (Date.now() - t0 < 63000 && !(await page.isVisible('#mDone'))) {
    const order = (await page.textContent('#mini .ticket b').catch(() => '')).split(' + ').map((x) => x.trim()).filter(Boolean);
    for (const it of order) await page.click(`#mini [data-item="${it}"]`).catch(() => {});
    await page.click('#mServe').catch(() => {}); await sleep(250);
  }
  await page.waitForSelector('#mDone', { timeout: 10000 }); await page.screenshot({ path: OUT + '/31-restaurant-done.png' }); await page.click('#mDone'); await sleep(300);
  const c1 = await cash(), m1 = await ev(() => __rm.cal.totalMinutes());
  console.log('RESTAURANT', c1 > c0 ? 'PASS' : 'FAIL', `earned $${(c1 - c0).toFixed(0)}, time +${((m1 - m0) / 60).toFixed(1)}h`, JSON.stringify(await ev(() => __rm.game.state.job)));
  // same day again must be refused
  await page.keyboard.press('KeyE'); await sleep(300);
  console.log('second shift same day blocked:', await page.isDisabled('[data-action="start"]'));
  // ---- quit, switch to retail next day ----
  await page.click('[data-action="quit"]'); await sleep(200); await page.click('[data-action="close"]');
  await ev(() => { __rm.cal.skipTo(9); __rm.game.state.needs.energy = 100; }); // next day, rested (test shortcut)
  await goDoor('retail'); await sleep(300); await page.keyboard.press('KeyE'); await sleep(300); await page.click('[data-action="apply"]'); await sleep(200);
  const c2 = await cash(); await page.click('[data-action="start"]'); await sleep(300);
  const t1 = Date.now(); let shot = false;
  while (Date.now() - t1 < 63000 && !(await page.isVisible('#mDone'))) {
    const n = await page.$$eval('#mini [data-i]', (bs) => bs.length).catch(() => 0);
    for (let i = 0; i < n; i++) await page.click(`#mini [data-i="${i}"]`).catch(() => {});
    if (!shot) { await page.screenshot({ path: OUT + '/32-retail.png' }); shot = true; }
    const right = await ev(() => { const t = document.querySelector('#mini .ticket'); if (!t) return -1; const m = t.textContent.match(/Total \$([\d.]+).*pays \$([\d.]+)/); if (!m) return -1; const ch = Math.round((parseFloat(m[2]) - parseFloat(m[1])) * 100) / 100; return [...document.querySelectorAll('#mini [data-o]')].findIndex((b) => b.textContent.includes('$' + ch.toFixed(2))); });
    if (right >= 0) await page.click(`#mini [data-o="${right}"]`).catch(() => {});
    await sleep(150);
  }
  await page.waitForSelector('#mDone', { timeout: 10000 }); await page.click('#mDone'); await sleep(300);
  const c3 = await cash();
  console.log('RETAIL', c3 > c2 ? 'PASS' : 'FAIL', `earned $${(c3 - c2).toFixed(0)}`, JSON.stringify(await ev(() => __rm.game.state.job)));
  // ---- delivery ----
  await goDoor('retail'); await sleep(200); await page.keyboard.press('KeyE'); await sleep(200); await page.click('[data-action="quit"]'); await sleep(100); await page.click('[data-action="close"]');
  await ev(() => { __rm.cal.skipTo(9); __rm.game.state.needs.energy = 100; });
  await goDoor('delivery'); await sleep(300); await page.keyboard.press('KeyE'); await sleep(300); await page.click('[data-action="apply"]'); await sleep(200);
  const c4 = await cash(); await page.click('[data-action="start"]'); await sleep(1200);
  await page.screenshot({ path: OUT + '/33-delivery.png' });
  for (let k = 0; k < 3; k++) {
    await ev(() => { const t = __rm.game.state.job.task; __rm.R.player.place(t.x, 0.15, t.z, 0); }); await sleep(300);
    const p = await page.textContent('#prompt'); await page.keyboard.press('KeyE'); await sleep(300);
    if (k === 0) console.log('drop prompt:', p);
  }
  // save & reload mid-shift: the task must survive
  const before = await ev(() => { __rm.saveNow('t'); return JSON.stringify(__rm.game.state.job.task); });
  await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await sleep(400); await page.click('[data-slot="4"][data-do="continue"]'); await sleep(600);
  const after = await ev(() => JSON.stringify(__rm.game.state.job.task));
  console.log('DELIVERY RESUME', JSON.parse(before).drops === JSON.parse(after).drops && JSON.parse(before).x === JSON.parse(after).x ? 'PASS' : 'FAIL', 'marker:', await ev(() => !!__rm.R.city.group.children.find((c) => c.isGroup && c.children.length === 2)));
  await ev(() => { __rm.cal.advance(5 * 60); const t = __rm.game.state.job.task; __rm.R.player.place(t.x, 0.15, t.z, 0); }); await sleep(300); await page.keyboard.press('KeyE'); await sleep(400);
  const c5 = await cash();
  console.log('DELIVERY', c5 > c4 && !(await ev(() => __rm.game.state.job.task)) ? 'PASS' : 'FAIL', `earned $${(c5 - c4).toFixed(0)}`, JSON.stringify(await ev(() => __rm.game.state.job)));
  console.log('errors', errors);
  await b.close();
})();
