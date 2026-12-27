// Fast travel: only visited places, from pins and list, indoors, with your van, blocked when wanted/jailed, saved, old saves seeded.
const { chromium, devices } = require('playwright'); const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all([['pc', { viewport: { width: 1280, height: 800 } }], ['phone', devices['iPhone 13']], ['sideways', devices['iPhone 13 landscape']]].map(async ([dev, o]) => {
    const page = await (await b.newContext(o)).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message)); const ev = (f, a) => page.evaluate(f, a);
    await page.goto('http://localhost:8765/?nointro'); await page.waitForSelector('#title:not(.hidden)');
    await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Trav'); await ev(() => document.getElementById('cDone').click()); await page.waitForSelector('#hud:not(.hidden)'); await sleep(600);
    await ev(() => { __rm.closePanel(); if (__rm.R.interior) __rm.exitInterior(); });
    const map = async () => { await ev(() => { __rm.closePanel(); document.querySelector('#hudbtns [data-ui="map"]').click(); }); await page.waitForSelector('#bigmap'); await sleep(200); };
    const names = () => ev(() => [...document.querySelectorAll('.ft span')].map((e) => e.firstChild.textContent));
    await map(); ok((await names()).join() === 'Home', `${dev}: a new player can only fast travel home (${await names()})`);
    // walk into a store and a studio with the real Use action
    const use = async (t) => { await ev((t) => { __rm.closePanel(); if (__rm.R.interior) __rm.exitInterior(); const i = __rm.R.city.interactables.filter((i) => i.target === t).pop(); __rm.R.player.place(i.x, 0.15, i.z, 0); }, t); await page.waitForFunction(() => /Enter 24|studio|battle/i.test(document.getElementById('prompt').textContent) && !document.getElementById('prompt').classList.contains('hidden'), null, { timeout: 15000 }).catch(() => {}); await ev(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }))); await sleep(1200); };
    await use('battle'); await map(); ok((await names()).length === 1, `${dev}: a place that turned you away doesn't count`);
    await use('store'); ok(await ev(() => /store/.test(__rm.R.interiorKind || '')), `${dev}: went into a store`);
    await use('studio'); await map(); const n = await names(); ok(n.length === 3 && n.includes('24/7 Store'), `${dev}: store and studio now listed (${n})`);
    // tap the home pin on the map, then Go
    const tapPin = async (t) => { await page.locator('#bigmap').scrollIntoViewIfNeeded(); const p = await ev((t) => { const i = t === 'home' ? __rm.R.city.interactables.find((i) => i.mine) : __rm.R.city.interactables.filter((i) => i.target === t).pop(); const c = document.getElementById('bigmap'); const [u, v] = __rm.R.city.toMap(i.x, i.z, 520); return [u / 520 * c.clientWidth, v / 520 * c.clientHeight, i.x, i.z]; }, t); await page.locator('#bigmap').click({ position: { x: p[0], y: p[1] } }); await sleep(250); return p; };
    const h = await tapPin('home'); ok(await page.isVisible('#ftPick [data-action="ft"]') && /Home/.test(await page.textContent('#ftPick')), `${dev}: tapping a visited pin offers Go`);
    ok(!(await ev(() => __rm.game.state.waypoint)), `${dev}: and doesn't drop a marker`);
    await page.screenshot({ path: `/tmp/claude-0/s/276319733315/scratchpad/ft-${dev}.png` });
    const before = await ev(() => [__rm.game.state.calendar.minutes, __rm.game.state.finances.cash]);
    await page.click('#ftPick [data-action="ft"]'); await sleep(500);
    const a = await ev(() => ({ p: __rm.R.player.pos, m: __rm.game.state.calendar.minutes, c: __rm.game.state.finances.cash, int: !!__rm.R.interior }));
    ok(Math.hypot(a.p.x - h[2], a.p.z - h[3]) < 3 && !a.int, `${dev}: lands at the front door`); ok(a.m > before[0] + 1 && a.c === before[1], `${dev}: free, and a few minutes pass`);
    // from indoors
    await ev(() => __rm.interact ? 0 : 0); await use('store'); await map(); await ev(() => [...document.querySelectorAll('.ft')].find((e) => /studio|Record|Sound|Booth/i.test(e.textContent) || !/Home|24/.test(e.textContent)).click()); await sleep(500);
    ok(await ev(() => { const i = __rm.R.city.interactables.filter((i) => i.target === 'studio').pop(), p = __rm.R.player.pos; return !__rm.R.interior && Math.hypot(i.x - p.x, i.z - p.z) < 3; }), `${dev}: works from inside a building`);
    // your job is listed as soon as you have it; on the clock it's blocked
    await ev(() => { __rm.closePanel(); __rm.game.state.job = { id: 'retail' }; }); await map(); ok((await names()).length === 4, `${dev}: your job is on the list (${await names()})`);
    await ev(() => { __rm.game.state.job = { id: 'delivery', task: { phase: 'deliver', x: 0, z: 0, cargo: [], drops: 0, endMinute: 1e9 } }; }); await map();
    ok(/on the clock/.test(await page.textContent('.ftbar')) && await ev(() => [...document.querySelectorAll('.ft')].every((x) => x.disabled)), `${dev}: blocked on the clock`);
    await tapPin('home'); ok(await page.isDisabled('#ftPick [data-action="ft"]') && /on the clock/.test(await page.textContent('#ftPick')), `${dev}: map pins blocked on the clock too`);
    // driving your own car: it comes along
    await ev(() => { const s = __rm.game.state, p = __rm.R.player.pos, sp = __rm.drive.curbSpot(p.x, p.z); s.job = null; const c = { id: 'tc', model: 'workvan', color: '#f3efe6', fuel: 80, condition: 100, miles: 0, mods: {}, pos: sp, cityId: s.cityId }; __rm.game.state.garage = Object.assign(__rm.game.state.garage || {}, { cars: [c], active: 'tc' }); __rm.drive.refreshParked(); __rm.R.player.place(sp.x, 0, sp.z, 0); __rm.drive.enter(); });
    ok(await ev(() => __rm.drive.driving()), `${dev}: driving your car`); await map(); await ev(() => document.querySelector('.ft').click()); await sleep(400);
    ok(await ev(() => { const v = __rm.drive.parkedPos(), p = __rm.R.player.pos; return !__rm.drive.driving() && __rm.R.player.avatar.visible && Math.hypot(v.x - p.x, v.z - p.z) < 45; }), `${dev}: your car comes along and is parked near you`);
    // blocked while wanted
    await ev(() => __rm.crime.raiseWanted(2)); await map(); ok(/Lose the cops/.test(await page.textContent('.ftbar')) && await ev(() => [...document.querySelectorAll('.ft')].every((x) => x.disabled)), `${dev}: blocked while wanted`);
    // save + reload keeps places
    await ev(() => { __rm.closePanel(); __rm.saveNow('t'); }); await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="continue"]'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(800); await map(); ok((await names()).length === 3, `${dev}: places kept after reload`);
    ok(!errs.length, `${dev}: no errors ${errs.join(' | ')}`);
  }));
  const own = '/tmp/claude-0/s/276319733315/scratchpad/usersave3.json';
  if (fs.existsSync(own)) { const page = await (await b.newContext(devices['iPhone 13'])).newPage(); await page.goto('http://localhost:8765/'); await page.evaluate((j) => { localStorage.clear(); localStorage.setItem('rapperman.save.slot1', j); }, fs.readFileSync(own, 'utf8')); await page.reload(); await page.click('[data-slot="1"][data-do="continue"]'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(800); await page.evaluate(() => { __rm.closePanel(); document.querySelector('#hudbtns [data-ui="map"]').click(); }); await sleep(400); console.log('   old save lists:', await page.evaluate(() => [...document.querySelectorAll('.ft')].map((e) => e.innerText.replace(/\n/g, ' / ')).join(', '))); }
  await b.close(); console.log(fails ? `FASTTRAVEL FAIL (${fails})` : 'FASTTRAVEL DONE');
})();
