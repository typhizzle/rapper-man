// End-to-end: new game -> home -> outside -> walk -> talk -> store -> night -> reload/continue keeps position.
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto('http://localhost:8765/index.html?nointro');
  await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Lil Testy');
  await page.click('[data-tab="start"]'); await page.click('[data-home="hoodhouse"]');
  await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(800);
  await page.screenshot({ path: OUT + '/10-home.png' });
  // walk to the exit point and use it
  const pos0 = await ev(() => __rm.R.player.pos.clone());
  await page.keyboard.down('KeyS'); await sleep(400); await page.keyboard.up('KeyS');
  await page.keyboard.press('KeyE'); await sleep(600);
  let st = await ev(() => ({ loc: __rm.game.state.player.location, p: __rm.R.player.pos }));
  console.log('after exit:', JSON.stringify(st));
  if (st.loc !== 'city') { // fall back: teleport onto exit point
    await ev(() => { const e = __rm.R.interior.points.find((p) => p.kind === 'exit'); __rm.R.player.place(e.x, 0, e.z, Math.PI); });
    await sleep(100); await page.keyboard.press('KeyE'); await sleep(600);
    st = await ev(() => ({ loc: __rm.game.state.player.location }));
    console.log('after exit (2nd):', st.loc);
  }
  await sleep(1500);
  await page.screenshot({ path: OUT + '/11-outside.png' });
  // walk forward a while, turning the camera
  await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft'); await sleep(2500);
  await page.mouse.move(640, 380); await page.mouse.down(); await page.mouse.move(820, 360, { steps: 8 }); await page.mouse.up();
  await sleep(2000); await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft'); await sleep(400);
  const walked = await ev(() => __rm.game.state.stats.metersWalked);
  console.log('walked m:', walked.toFixed(1), 'peds:', await ev(() => __rm.R.peds.list.length), 'cars:', await ev(() => __rm.R.traffic.cars.length));
  await page.screenshot({ path: OUT + '/12-street.png' });
  // overview shots of districts from the air (test camera only)
  for (const [name, x, z] of [['downtown', -40, -60], ['entertainment', 210, -60], ['luxury', -280, -290], ['suburbs', 190, -290]]) {
    await ev(([x, z]) => { __rm.R.player.place(x, 0.15, z, 0); __rm.R.cam.snap(__rm.R.player.pos, Math.PI * 0.8); __rm.R.cam.pitch = 0.5; __rm.R.cam.dist = 12; }, [x, z]);
    await sleep(1800); await page.screenshot({ path: OUT + `/13-${name}.png` });
  }
  // talk to the nearest pedestrian
  const talked = await ev(() => { const p = __rm.R.peds.list[0]; if (!p) return null; __rm.R.player.place(p.x + 1, 0.15, p.z, 0); return p.c.name; });
  await sleep(300); await page.keyboard.press('KeyE'); await sleep(300);
  const dlg = await page.isVisible('#dialog');
  if (dlg) { await page.keyboard.press('Digit1'); await sleep(200); await page.screenshot({ path: OUT + '/14-talk.png' }); await page.keyboard.press('Escape'); }
  console.log('talk to', talked, 'dialog shown:', dlg, 'contacts:', await ev(() => Object.keys(__rm.game.state.contacts).length));
  // map panel
  await page.keyboard.press('KeyM'); await sleep(400); await page.screenshot({ path: OUT + '/15-map.png' });
  // take a taxi to downtown
  await page.click('[data-action="taxi"][data-d="downtown"]').catch(() => {});
  await sleep(500);
  console.log('after taxi cash', await ev(() => __rm.game.state.finances.cash), 'district', await ev(() => __rm.R.city.districtAt(__rm.R.player.pos.x, __rm.R.player.pos.z)));
  // night
  await ev(() => __rm.cal.advance(12 * 60)); await sleep(1500);
  await ev(() => { __rm.R.cam.pitch = 0.25; __rm.R.cam.dist = 9; }); await sleep(800);
  await page.screenshot({ path: OUT + '/16-night.png' });
  // save + reload + continue
  const before = await ev(() => { __rm.saveNow('test'); const s = __rm.game.state; return { x: s.player.pos.x, z: s.player.pos.z, min: s.calendar.minutes, cash: s.finances.cash, contacts: Object.keys(s.contacts).length }; });
  await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await sleep(500);
  console.log('title after reload:', await page.textContent('#titleStatus'));
  await page.click('[data-slot="1"][data-do="continue"]'); await sleep(800);
  const after = await ev(() => { const s = __rm.game.state; return { x: s.player.pos.x, z: s.player.pos.z, min: s.calendar.minutes, cash: s.finances.cash, contacts: Object.keys(s.contacts).length, loc: s.player.location }; });
  console.log('before', JSON.stringify(before)); console.log('after ', JSON.stringify(after));
  const ok = Math.abs(before.x - after.x) < 0.5 && Math.abs(before.z - after.z) < 0.5 && after.min >= before.min && after.cash === before.cash && after.contacts === before.contacts;
  console.log('SAVE/CONTINUE', ok ? 'PASS' : 'FAIL');
  // second slot: start another career in slot 2, check slot 1 untouched
  await page.keyboard.press('Escape'); await sleep(300); await page.click('[data-action="quit"]'); await page.waitForSelector('#title:not(.hidden)'); await sleep(500);
  await page.click('[data-slot="2"][data-do="new"]'); await page.fill('#f_artistName', 'Slot Two'); await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(1500);
  await page.keyboard.press('Escape'); await sleep(300); await page.click('[data-action="quit"]'); await page.waitForSelector('#title:not(.hidden)'); await sleep(500);
  const slotsText = await page.textContent('#slots');
  console.log('SLOTS', /Lil Testy/.test(slotsText) && /Slot Two/.test(slotsText) ? 'PASS' : 'FAIL', '|', slotsText.replace(/\s+/g, ' ').slice(0, 300));
  await page.screenshot({ path: OUT + '/17-title-slots.png' });
  // IndexedDB mirror restore: at the title nothing is autosaving, so wipe localStorage and reload
  await ev(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await sleep(800);
  const t2 = await page.textContent('#slots');
  console.log('MIRROR RESTORE', /Lil Testy/.test(t2) && /backup copy/.test(t2) ? 'PASS' : 'FAIL');
  console.log('errors', errors.slice(0, 10));
  await browser.close();
})();
