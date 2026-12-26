// Marker arrows point at the marker from every camera angle; old saves with a skipped intro go back to the first unfinished step.
const { chromium, devices } = require('playwright'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = '/tmp/claude-0/s/276319733315/scratchpad/'; let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const dev of ['pc', 'phone']) {
    const ctx = await b.newContext(dev === 'pc' ? { viewport: { width: 1280, height: 800 } } : { ...devices['iPhone 13'] }); const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
    await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'M'); await page.evaluate(() => document.getElementById('cDone').click()); await page.waitForSelector('#hud:not(.hidden)'); await sleep(800);
    await page.evaluate(() => { if (__rm.R.interior) __rm.exitInterior(); }); await sleep(900);
    const p = await page.evaluate(() => ({ x: __rm.R.player.pos.x, z: __rm.R.player.pos.z }));
    // camera looks along (-sin yaw, -cos yaw): at yaw 0 it faces -z, so +x is to the right
    for (const [name, dx, dz, want] of [['ahead', 0, -80, 0], ['right', 80, 0, 90], ['behind', 0, 80, 180], ['left', -80, 0, -90]]) {
      await page.evaluate(([x, z]) => { const s = __rm.game.state; s.waypoint = { x, z, cityId: s.cityId, name: '' }; __rm.R.cam.yaw = 0; }, [p.x + dx, p.z + dz]); await sleep(500);
      const r = await page.evaluate(() => ({ t: document.querySelector('#wayChip svg').style.transform, vis: document.getElementById('wayChip').offsetWidth > 0, txt: document.getElementById('wayChip').textContent }));
      const got = parseFloat(r.t.replace('rotate(', '')), diff = Math.abs(((got - want) % 360 + 540) % 360 - 180);
      ok(r.vis && diff < 6 && /\d+ m/.test(r.txt), `${dev}: marker ${name} → arrow ${got}° (want ${want}°)`);
      if (name === 'right') await page.screenshot({ path: OUT + `dir-${dev}.png` });
    }
    // the reported save: step 8, song written but never recorded
    await page.evaluate(() => { const s = __rm.game.state; s.music.songs = [{ id: 's1', title: 'T', genre: 'emo', beatId: 'b', sections: [{ type: 'verse', bars: Array(16).fill('one two three four five six') }] }]; s.stats.metersWalked = 800; s.social = s.social || {}; s.social.posts = [{ text: 'x', comments: [] }];
      s.intro = { step: 8, done: false, skipped: false, seen: { map: true, music: true, phone: true, industry: true }, v2: true }; }); await page.waitForFunction(() => __rm.game.state.intro.at === 'record', null, { timeout: 15000 }).catch(() => {});
    const st = await page.evaluate(() => ({ at: __rm.game.state.intro.at, step: __rm.game.state.intro.step })); ok(st.at === 'record' && st.step === 2, `${dev}: skipped save goes back to recording (${JSON.stringify(st)})`);
    await page.evaluate(() => { __rm.game.state.intro.step = 7; }); await page.waitForFunction(() => __rm.game.state.intro.step === 2, null, { timeout: 15000 }).catch(() => {});
    ok(await page.evaluate(() => __rm.game.state.intro.step) === 2, `${dev}: a wrong step number is corrected by name`);
    ok(!errs.length, `${dev}: no errors ${errs.join('|')}`); await ctx.close();
  }
  await b.close(); console.log(fails ? `MARKER-DIR ${fails} FAILED` : 'MARKER-DIR DONE');
})();
