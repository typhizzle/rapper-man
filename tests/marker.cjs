// Map marker: tap the big map to drop one, see it on the minimap / beacon / chip, mark-nearest, clear by tapping, auto-clear on arrival, survives reload.
const { chromium, devices } = require('playwright'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const dev of ['pc', 'phone']) {
    const ctx = await b.newContext(dev === 'pc' ? { viewport: { width: 1280, height: 800 } } : { ...devices['iPhone 13'] }); const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
    await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Marky'); await page.evaluate(() => document.getElementById('cDone').click()); await page.waitForSelector('#hud:not(.hidden)'); await sleep(800);
    await page.evaluate(() => { const h = __rm.R.city.interactables.find((i) => i.target === 'home' && i.mine); if (__rm.R.interior) __rm.exitInterior(); }); await sleep(800);
    const inside = await page.evaluate(() => !!__rm.R.interior); if (inside) { await page.evaluate(() => __rm.exitInterior()); await sleep(800); }
    await page.evaluate(() => document.querySelector('#hudbtns [data-ui="map"]').click()); await page.waitForSelector('#bigmap');
    const box = await page.locator('#bigmap').boundingBox();
    await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.2); await sleep(300);
    const w = await page.evaluate(() => __rm.game.state.waypoint);
    ok(w && Math.abs(w.x) > 10 && w.cityId, `${dev}: tapping the map drops a marker (${w && Math.round(w.x)},${w && Math.round(w.z)})`);
    ok(await page.isVisible('#clearMark'), `${dev}: Clear marker button appears`);
    // tap the same spot removes it
    await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.2 - 8); await sleep(300);
    ok(!(await page.evaluate(() => __rm.game.state.waypoint)), `${dev}: tapping the marker again removes it`);
    // mark nearest studio
    await page.click('[data-action="marknear"][data-k="studio"]'); await sleep(300);
    const w2 = await page.evaluate(() => __rm.game.state.waypoint);
    const near = await page.evaluate(() => { const p = __rm.R.player.pos; let bd = 1e9, best; for (const i of __rm.R.city.interactables) if (i.target === 'studio') { const d = Math.hypot(i.x - p.x, i.z - p.z); if (d < bd) { bd = d; best = i; } } return best; });
    ok(w2 && w2.x === near.x && w2.z === near.z && /studio/i.test(w2.name), `${dev}: "mark nearest studio" marks the closest studio`);
    await page.evaluate(() => __rm.closePanel()); await sleep(800);
    ok(await page.evaluate(() => !document.getElementById('wayChip').classList.contains('hidden') && /◆ .*\d+ m/.test(document.getElementById('wayChip').textContent)), `${dev}: distance chip shows (${await page.textContent('#wayChip')})`);
    // reload keeps it
    await page.evaluate(() => __rm.saveNow('t')); await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="continue"]'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(1200);
    ok(await page.evaluate(() => !!__rm.game.state.waypoint), `${dev}: marker survives save and reload`);
    // walk there -> clears
    await page.evaluate(() => { if (__rm.R.interior) __rm.exitInterior(); }); await sleep(800);
    await page.evaluate(() => { const w = __rm.game.state.waypoint; __rm.R.player.place(w.x + 2, 0.15, w.z + 2, 0); }); await sleep(800);
    ok(!(await page.evaluate(() => __rm.game.state.waypoint)), `${dev}: arriving clears the marker`);
    ok(await page.evaluate(() => document.getElementById('wayChip').classList.contains('hidden')), `${dev}: chip hides after arriving`);
    await page.screenshot({ path: `/tmp/claude-0/s/276319733315/scratchpad/marker-${dev}.png` });
    ok(errs.length === 0, `${dev}: no errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close(); console.log(fails ? `MARKER: ${fails} FAILED` : 'MARKER DONE');
})();
