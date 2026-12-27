// Pink marker: ✕ on the chip removes it. Gold quest marker: ground arrow points at the target; can be hidden and shown; choice is saved.
const { chromium, devices } = require('playwright'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = '/tmp/claude-0/s/276319733315/scratchpad/'; let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all(['pc', 'phone', 'land'].map(async (dev) => {
    const ctx = await b.newContext(dev === 'pc' ? { viewport: { width: 1280, height: 800 } } : { ...devices[dev === 'phone' ? 'iPhone 13' : 'iPhone 13 landscape'] }); const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    const until = (f, a) => page.waitForFunction(f, a, { timeout: 15000 }).then(() => true).catch(() => false), press = (q) => dev === 'pc' ? page.click(q) : page.tap(q);
    await page.goto('http://localhost:8765/'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
    await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'M'); await page.evaluate(() => document.getElementById('cDone').click()); await page.waitForSelector('#hud:not(.hidden)'); await sleep(600);
    await page.evaluate(() => { __rm.closePanel(); if (__rm.R.interior) __rm.exitInterior(); const s = __rm.game.state; s.intro.step = 7; s.intro.at = 'job'; s.intro.popped = { job: true }; __rm.R.cam.yaw = 0; });
    const gold = () => { let g = null; __rm.R.player.group || 0; const root = __rm.scene; root.traverse((o) => { if (o.isMesh && o.geometry.type === 'ShapeGeometry' && o.material.color.getHex() === 0xffd23f) g = o.parent; }); return g && { v: g.visible, x: g.position.x, z: g.position.z, r: g.rotation.y }; };
    const q = `(${gold})()`;
    ok(await until(`(() => { const g = ${q}; return g && g.v; })()`), `${dev}: gold ground arrow shows`);
    const r = await page.evaluate(`(() => { const g = ${q}, t = __rm.intro.introTarget(), p = __rm.R.player.pos; return { rot: g.r, want: Math.atan2(t.x - p.x, t.z - p.z), near: Math.hypot(g.x - p.x, g.z - p.z) }; })()`);
    ok(Math.abs(Math.sin((r.rot - r.want) / 2)) < 0.05 && r.near < 3, `${dev}: it points at the quest target (${r.rot.toFixed(2)} vs ${r.want.toFixed(2)})`);
    await page.evaluate(() => { const s = __rm.game.state, p = __rm.R.player.pos; s.waypoint = { x: p.x + 60, z: p.z - 60, cityId: s.cityId, name: '' }; });
    ok(await until(() => !document.getElementById('wayChip').classList.contains('hidden')), `${dev}: pink chip shows`);
    ok(await page.evaluate(() => { const r = (e) => e.getBoundingClientRect(), a = r(document.getElementById('wayChip')); return [...document.querySelectorAll('#introCard, #minimap, #tbtns button, #prompt, #hudbtns button')].filter((e) => e.offsetWidth).every((e) => { const b = r(e); return a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top; }); }), `${dev}: chip covers nothing`); await page.screenshot({ path: OUT + `off-${dev}.png` });
    await press('#wayChip b'); ok(await until(() => !__rm.game.state.waypoint && document.getElementById('wayChip').classList.contains('hidden')), `${dev}: tapping ✕ removes the pink marker`);
    if (dev !== 'pc') { await until(() => document.getElementById('introCard').classList.contains('compact')); await press('#introCard .iHead b'); await sleep(500); }
    await press('#introCard [data-i="marker"]');
    ok(await until(`!(${q}).v && document.querySelector('[data-i="marker"]').textContent === 'Show marker'`), `${dev}: Hide marker turns the gold one off`);
    await page.evaluate(() => __rm.saveNow('t')); ok(await page.evaluate(() => JSON.parse(localStorage.getItem('rapperman.save.slot1')).intro.markerOff === true), `${dev}: choice is saved`);
    
    await press('#introCard [data-i="marker"]'); ok(await until(`(${q}).v`), `${dev}: Show marker brings it back`);
    ok(!errs.length, `${dev}: no errors ${errs.join('|')}`); await ctx.close();
  }));
  await b.close(); console.log(fails ? `MARKER-OFF ${fails} FAILED` : 'MARKER-OFF DONE');
})();
