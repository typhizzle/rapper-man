// Phase 6 cars: dealer/gas/mechanic doors exist, buy a car at the dealer, get in, drive with the keyboard,
// crash damage, refuel at a gas station, repair + mod at the mechanic, garage app, save/reload keeps it all.
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1])); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
  page.on('dialog', (d) => d.accept());
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Car Tester');
  await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)');
  const ev = (f, a) => page.evaluate(f, a);
  const ok = (label, cond, extra = '') => console.log(cond ? 'ok  ' : 'FAIL', label, extra);
  await ev(() => { const { game, R, exitInterior, cal } = window.__rm; game.state.finances.cash = 3_000_000; if (R.interior) exitInterior(); const m = cal.minuteOfDay(); cal.advance(((11 * 60 - m) + 1440) % 1440); });
  const doors = await ev(() => window.__rm.R.city.interactables.filter((i) => ['dealer', 'gas', 'mechanic', 'gunstore', 'jeweler', 'police', 'hospital'].includes(i.target)).map((i) => i.target + (i.dealer ? ':' + i.dealer : '')));
  ok('new place doors', ['dealer:luxury', 'dealer:used', 'gas', 'mechanic', 'gunstore', 'jeweler', 'police', 'hospital'].every((d) => doors.includes(d)), doors.join(' '));
  ok('dealer display cars', await ev(() => window.__rm.R.city.group.parent.children.filter((c) => c.userData && c.userData.shape).length) >= 3);
  // walk to the used dealer, press E, buy the cheapest car
  await ev(() => { const { R } = window.__rm; const d = R.city.interactables.find((i) => i.dealer === 'used'); R.player.place(d.x, 0, d.z, d.ry); });
  await sleep(300); console.log('prompt:', await ev(() => document.getElementById('prompt')?.textContent));
  await page.keyboard.press('KeyE'); await sleep(500);
  await page.screenshot({ path: OUT + '/80-dealer.png' });
  const btns = await page.$$('#panel [data-action="buy"]'); ok('dealer stock listed', btns.length > 0, String(btns.length));
  await btns[0].click(); await sleep(400);
  const g = await ev(() => { const g = window.__rm.game.state.garage; return { n: g.cars.length, active: g.active, cash: window.__rm.game.state.finances.cash }; });
  ok('bought a car', g.n === 1 && g.active, JSON.stringify(g));
  await ev(() => { if (!document.getElementById('panel').classList.contains('hidden')) document.querySelector('#panel [data-action="close"]')?.click(); }); await sleep(200);
  // walk to the parked car and get in
  const cp = await ev(() => window.__rm.game.state.garage.cars[0].pos);
  await ev((p) => { const { R } = window.__rm; R.player.place(p.x + 2.2, 0, p.z, 0); }, cp); await sleep(300);
  console.log('prompt near car:', await ev(() => document.getElementById('prompt')?.textContent));
  await page.keyboard.press('KeyE'); await sleep(400);
  ok('in the car', await ev(() => window.__rm.drive.driving()) && await ev(() => !document.getElementById('drivehud').classList.contains('hidden')));
  // drive forward for 3s with W
  const start = await ev(() => ({ ...window.__rm.game.state.garage.cars[0].pos, fuel: window.__rm.game.state.garage.cars[0].fuel }));
  await page.keyboard.down('KeyW'); await page.waitForFunction(([x, z]) => { const p = window.__rm.game.state.garage.cars[0].pos; return Math.hypot(p.x - x, p.z - z) > 4; }, [start.x, start.z], { timeout: 12000 }).catch(() => {});   // frame rate varies on the test machine
  const mph = await ev(() => Number(document.getElementById('dhSpeed').textContent));
  await page.keyboard.down('KeyA'); await sleep(700); await page.keyboard.up('KeyA');
  await page.keyboard.up('KeyW');
  await page.screenshot({ path: OUT + '/81-driving.png' });
  const after = await ev(() => ({ ...window.__rm.game.state.garage.cars[0].pos, fuel: window.__rm.game.state.garage.cars[0].fuel, miles: window.__rm.game.state.garage.cars[0].miles }));
  const dist = Math.hypot(after.x - start.x, after.z - start.z);
  ok('car moved under W', dist > 4,   // the software-rendered test browser runs ~5 fps, so real-time distance is low; the fixed-step physics check below measures speed
     `dist ${dist.toFixed(1)} m, speed ${mph} mph`);
  ok('turned with A', Math.abs(after.ry - start.ry) > 0.05, `${start.ry.toFixed(2)} -> ${after.ry.toFixed(2)}`);
  ok('fuel burned', after.fuel < start.fuel, `${start.fuel} -> ${after.fuel.toFixed(2)}`);
  const phys = await ev(() => { const { drive, input } = window.__rm; const v = drive.vehicle(); const x0 = v.x, z0 = v.z; v.v = 0;
    const res = []; for (let i = 0; i < 120; i++) { v.update(1 / 60, { throttle: 1, steer: 0, handbrake: false }, { resolve: (x, z) => ({ x, z }), carHits: (x, z) => ({ x, z, hit: false }) }); }
    res.push(Math.round(v.v * 2.237)); for (let i = 0; i < 60; i++) v.update(1 / 60, { throttle: -1, steer: 0, handbrake: false }, { resolve: (x, z) => ({ x, z }), carHits: (x, z) => ({ x, z, hit: false }) });
    res.push(Math.round(v.v * 2.237)); const d = Math.hypot(v.x - x0, v.z - z0); v.place(x0, z0, v.ry); v.v = 0; return { mphAfter2s: res[0], mphAfterBrake1s: res[1], metres: Math.round(d) }; });
  ok('physics: 0-60ish acceleration and braking', phys.mphAfter2s > 15 && phys.mphAfterBrake1s < phys.mphAfter2s, JSON.stringify(phys));
  // brake to stop, reverse
  await page.keyboard.down('KeyS'); await sleep(2500); await page.keyboard.up('KeyS');
  const rev = await ev(() => Number(document.getElementById('dhName').textContent.includes('R')));
  console.log('reverse indicator seen:', rev);
  await page.keyboard.down('Space'); await sleep(1500); await page.keyboard.up('Space');
  // crash: aim at a building at speed via direct physics
  const crash = await ev(() => {
    const { drive, game, R } = window.__rm; const v = drive.vehicle(); const c = game.state.garage.cars[0]; const before = c.condition;
    const d = R.city.interactables.find((i) => i.target === 'mechanic');
    let best = 0;
    for (const face of [d.ry, d.ry + Math.PI]) {
      v.place(d.x + Math.sin(d.ry) * 9, d.z + Math.cos(d.ry) * 9, face); v.v = 0;
      for (let i = 0; i < 90; i++) { v.v = Math.max(v.v, 0); drive.update(1 / 30, false); if (i < 40) v.v = 22; }
      best = Math.max(best, before - c.condition);
    }
    return { before, after: c.condition, lost: best };
  });
  ok('crashing into a building damages the car', crash.after < crash.before, JSON.stringify(crash));
  // stop and get out
  await ev(() => { const v = window.__rm.drive.vehicle(); if (v) v.v = 0; });
  await sleep(100); await page.keyboard.press('KeyE'); await sleep(400);
  ok('got out', !(await ev(() => window.__rm.drive.driving())) && await ev(() => window.__rm.R.player.avatar.visible));
  // drive the car next to a gas station (teleport the parked car) and refuel
  await ev(() => { const { R, game, drive } = window.__rm; const gs = R.city.interactables.find((i) => i.target === 'gas'); const c = game.state.garage.cars[0]; c.fuel = 3; const sp = drive.curbSpot(gs.x, gs.z); c.pos = { x: sp.x, z: sp.z, ry: sp.ry }; drive.refreshParked(); R.player.place(gs.x, 0, gs.z, gs.ry); });
  await sleep(300); await page.keyboard.press('KeyE'); await sleep(400);
  await page.screenshot({ path: OUT + '/82-gas.png' });
  const fillBtn = await page.$('#panel [data-action="full"]'); ok('gas panel has fill up', !!fillBtn);
  if (fillBtn) { await fillBtn.click(); await sleep(300); }
  const fuel = await ev(() => window.__rm.game.state.garage.cars[0].fuel); ok('refueled', fuel > 20, String(fuel));
  await ev(() => { if (!document.getElementById('panel').classList.contains('hidden')) document.querySelector('#panel [data-action="close"]')?.click(); }); await sleep(200);
  // mechanic: damage, repair, add a mod
  await ev(() => { const { R, game, drive } = window.__rm; const m = R.city.interactables.find((i) => i.target === 'mechanic'); const c = game.state.garage.cars[0]; c.condition = 40; const sp = drive.curbSpot(m.x, m.z); c.pos = { x: sp.x, z: sp.z, ry: sp.ry }; drive.refreshParked(); R.player.place(m.x, 0, m.z, m.ry); });
  await sleep(300); await page.keyboard.press('KeyE'); await sleep(400);
  const rep = await page.$('#panel [data-action="repair"]'); ok('mechanic repair button', !!rep);
  if (rep) { await rep.click(); await sleep(300); }
  ok('repaired', await ev(() => window.__rm.game.state.garage.cars[0].condition) > 95);
  const tabs = await page.$$eval('#panel [data-action="tab"]', (b) => b.map((x) => x.dataset.tab));
  console.log('mechanic tabs:', tabs.join(','));
  if (tabs.includes('mods')) { await page.click('#panel [data-action="tab"][data-tab="mods"]'); await sleep(300); }
  await page.screenshot({ path: OUT + '/83-mechanic.png' });
  const modBtn = await page.$('#panel [data-action="mod"][data-m="tint"]') || await page.$('#panel [data-action="mod"]:not([data-m="paint"])');
  if (modBtn) { await modBtn.click(); await sleep(300); }
  const mods = await ev(() => window.__rm.game.state.garage.cars[0].mods); ok('mod installed', Object.keys(mods || {}).length > 0, JSON.stringify(mods));
  await ev(() => { if (!document.getElementById('panel').classList.contains('hidden')) document.querySelector('#panel [data-action="close"]')?.click(); }); await sleep(200);
  // buy a second car at the luxury dealer, check garage app
  await ev(() => { const { R } = window.__rm; const d = R.city.interactables.find((i) => i.dealer === 'luxury'); R.player.place(d.x, 0, d.z, d.ry); });
  await sleep(300); await page.keyboard.press('KeyE'); await sleep(400);
  const lb = await page.$$('#panel [data-action="buy"]'); if (lb.length) { await lb[0].click(); await sleep(300); }
  await ev(() => { if (!document.getElementById('panel').classList.contains('hidden')) document.querySelector('#panel [data-action="close"]')?.click(); }); await sleep(200);
  await ev(() => window.__rm.life.openPhone('garage')); await sleep(300);
  await page.screenshot({ path: OUT + '/84-garage.png' });
  const gcount = await page.$$eval('#panel .item', (x) => x.length); ok('garage lists 2 cars', gcount === 2, String(gcount));
  const sellBefore = await ev(() => window.__rm.game.state.finances.cash);
  const sells = await page.$$('#panel [data-action="sell"]'); await sells[1].click(); await sleep(300);
  ok('sold a car', await ev(() => window.__rm.game.state.garage.cars.length) === 1 && await ev(() => window.__rm.game.state.finances.cash) > sellBefore);
  await ev(() => { if (!document.getElementById('panel').classList.contains('hidden')) document.querySelector('#panel [data-action="close"]')?.click(); });
  // weekly costs run
  const c0 = await ev(() => window.__rm.game.state.finances.cash);
  await ev(() => window.__rm.cal.advance(7 * 1440)); await sleep(200);
  console.log('cash change over a week (rent+insurance etc):', (await ev(() => window.__rm.game.state.finances.cash)) - c0);
  // save + reload, car persists and is parked
  await ev(() => window.__rm.saveNow('test')); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="continue"]'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(800);
  const back = await ev(() => ({ n: window.__rm.game.state.garage.cars.length, mods: window.__rm.game.state.garage.cars[0].mods, driving: window.__rm.drive.driving(), parked: !!window.__rm.game.state.garage.cars[0].pos }));
  ok('car survives reload', back.n === 1 && Object.keys(back.mods || {}).length > 0 && !back.driving && back.parked, JSON.stringify(back));
  console.log('errors', errors.slice(0, 8));
  console.log(errors.length ? 'CARS FAIL' : 'CARS DONE');
  await browser.close();
})();
