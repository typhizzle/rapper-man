// Cops walk the sidewalk like everyone else, with no ring or map dot until you're armed or wanted.
const { chromium } = require('playwright'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const page = await b.newPage({ viewport: { width: 900, height: 600 } }); const errs = []; page.on('pageerror', (e) => errs.push(e.message)); const ev = (f, a) => page.evaluate(f, a);
  await page.goto('http://localhost:8765/?nointro'); await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'C'); await ev(() => document.getElementById('cDone').click()); await page.waitForSelector('#hud:not(.hidden)');
  await ev(() => { __rm.closePanel(); if (__rm.R.interior) __rm.exitInterior(); }); await page.waitForFunction(() => __rm.R.peds.list.some((p) => p.cop), null, { timeout: 25000 });
  const rings = () => ev(() => __rm.scene.children.filter((o) => o.geometry && o.geometry.type === 'RingGeometry' && o.visible && o.scale.x > 5).map((o) => o.scale.x));
  const snap = () => ev(() => __rm.R.peds.list.filter((p) => p.cop).map((p) => [p.c.id, p.x, p.z]));
  // simulate a minute of patrol quickly, checking it never teleports
  const sim = await ev(() => { const p = __rm.R.peds.list.find((q) => q.cop); let far = 0, jump = 0, sx = p.x, sz = p.z, inWall = 0; for (let i = 0; i < 1800; i++) { const x = p.x, z = p.z; p.ext(1 / 30, p, 50); jump = Math.max(jump, Math.hypot(p.x - x, p.z - z)); far = Math.max(far, Math.hypot(p.x - sx, p.z - sz)); const q = __rm.R.world.resolve(p.x, p.z, 0.2); if (Math.hypot(q.x - p.x, q.z - p.z) > 0.6) inWall++; } return { far, jump, inWall }; });
  ok(sim.far > 20, `a cop strolls around (${sim.far.toFixed(0)} m in a minute)`); ok(sim.jump < 0.3, `without jumping (${sim.jump.toFixed(2)} m max step)`); ok(sim.inWall === 0, 'and never inside a building');
  await sleep(600); ok((await rings()).length === 0, 'no rings while you mind your business'); ok(await ev(() => __rm.street.mapDots().every((d) => d.color !== '#5aa0ff')), 'cops are not on the minimap');
  await ev(() => __rm.crime.raiseWanted(1)); await sleep(2500);
  { const w = await rings(); ok(w.length > 0 && w.every((x) => x === 16), `wanted: only cops have rings, 16 m (${w})`); }
  ok(await ev(() => { const d = __rm.street.mapDots().filter((x) => x.color === '#5aa0ff'); return d.length > 0 && d.every((x) => x.ring === 16); }), 'wanted: map shows cop circles');
  await ev(() => { __rm.game.state.settings.alwaysRings = true; }); await page.waitForFunction(() => __rm.scene.children.some((o) => o.geometry && o.geometry.type === 'RingGeometry' && o.visible && o.scale.x === 16), null, { timeout: 15000 }).catch(() => {});
  const r = await rings(); ok(r.includes(16) && Math.max(...r) === 16, `turned on in Settings: rings show, at the shorter 16 m (${r})`); ok(await ev(() => __rm.street.mapDots().some((d) => d.color === '#5aa0ff')), 'wanted: cops show on the minimap');
  ok(!errs.length, 'no errors ' + errs.join('|')); await b.close(); console.log(fails ? `COPS FAIL (${fails})` : 'COPS DONE');
})();
