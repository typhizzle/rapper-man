// Every venue builds and is walkable; celebrity party with an invite; approaching artists.
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Venue Tester');
  await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)');
  const ev = (f, a) => page.evaluate(f, a);
  const ok = (label, cond, extra = '') => console.log(cond ? 'ok  ' : 'FAIL', label, extra);
  await page.waitForFunction(() => window.__rm && window.__rm.ind.scanResult(), null, { timeout: 120000 });
  await ev(() => { const { game, R, exitInterior, cal } = window.__rm; game.state.finances.cash = 100000; game.state.player.age = 25; if (R.interior) exitInterior();
    // next Saturday 10 PM
    const d = cal.dateOf().getDay(); cal.advance(((6 - d + 7) % 7) * 1440); const m = cal.minuteOfDay(); cal.advance(((22 * 60 - m) + 1440) % 1440); });
  for (const kind of ['bar', 'stripclub', 'houseparty', 'club']) {
    const r = await ev((k) => { const { R, night, interact } = window.__rm; const d = R.city.interactables.find((i) => i.venue === k); R.player.place(d.x, 0, d.z, d.ry); interact({ type: 'city', it: d }); return { kind: R.interiorKind, people: R.interior && R.interior.people ? R.interior.people.length : 0, open: night.isOpen(k), why: night.whyClosed(k) }; }, kind);
    ok('enter ' + kind, r.kind === 'venue:' + kind, JSON.stringify(r));
    await sleep(700); await page.screenshot({ path: `${OUT}/7${kind.length}-${kind}.png` });
    // walk around a bit inside: no stuck/NaN
    await page.keyboard.down('KeyW'); await sleep(800); await page.keyboard.up('KeyW');
    const pos = await ev(() => window.__rm.R.player.pos); ok('  walkable', Number.isFinite(pos.x) && Number.isFinite(pos.z));
    await ev(() => window.__rm.exitInterior());
  }
  // restaurant: daytime
  await ev(() => { const { cal } = window.__rm; const m = cal.minuteOfDay(); cal.advance(((13 * 60 - m) + 1440) % 1440); });
  const rr = await ev(() => { const { R, interact } = window.__rm; const d = R.city.interactables.find((i) => i.venue === 'restaurant'); interact({ type: 'city', it: d }); return R.interiorKind; });
  ok('enter restaurant', rr === 'venue:restaurant'); await sleep(500); await page.screenshot({ path: `${OUT}/76-restaurant.png` });
  await ev(() => { const { R } = window.__rm; const p = R.interior.points.find((q) => q.kind === 'table'); R.player.place(p.x, 0, p.z, 0); }); await sleep(200);
  await page.keyboard.press('KeyE'); await sleep(200); await page.click('[data-action="eat"][data-f="1"]'); await sleep(200);
  ok('ate out', await ev(() => window.__rm.game.state.finances.ledger.some((l) => /Tasting/.test(l.label))));
  await ev(() => window.__rm.exitInterior());
  // celebrity party: hidden without an invite, open with one
  await ev(() => { const { cal } = window.__rm; const m = cal.minuteOfDay(); cal.advance(((22 * 60 - m) + 1440) % 1440); });
  ok('no party door without invite', await ev(() => { const { R, findFocus } = window.__rm; const d = R.city.interactables.find((i) => i.venue === 'celebparty'); R.player.place(d.x, 0, d.z, d.ry); const f = findFocus(); return !f || f.type !== 'city' || f.it.venue !== 'celebparty'; }));
  await ev(() => { const { night } = window.__rm; const n = night.ensureNight(); n.invites.push({ day: night.nightDay ? night.nightDay() : window.__rm.cal.dayIndex(), host: 'Test Host', used: false }); });
  const cp = await ev(() => { const { R, interact, findFocus } = window.__rm; const f = findFocus(); if (f) interact(f); return { kind: R.interiorKind, celebs: R.interior && R.interior.people ? R.interior.people.filter((p) => p.celeb).map((p) => p.c.name + ' (' + p.c.tier + ')') : [] }; });
  ok('celeb party', cp.kind === 'venue:celebparty' && cp.celebs.length >= 3, JSON.stringify(cp));
  await sleep(700); await page.screenshot({ path: `${OUT}/77-celebparty.png` });
  // approach every artist; count successes
  const res = [];
  for (let i = 0; i < cp.celebs.length; i++) {
    await ev((i) => { const { R, interact } = window.__rm; const o = R.interior.people.filter((p) => p.celeb)[i]; R.player.place(o.x + 1, 0, o.z, 0); interact({ type: 'person', o }); }, i);
    await sleep(200);
    res.push(await page.textContent('#dialog .say'));
    await page.click('#dialog [data-opt] >> nth=0'); await sleep(200);
    res.push(await ev(() => document.getElementById('dialog').classList.contains('hidden') ? document.getElementById('toast')?.textContent : document.querySelector('#dialog .say').textContent));
    if (await ev(() => !document.getElementById('dialog').classList.contains('hidden'))) await page.keyboard.press('Escape');
    await sleep(150);
  }
  console.log(res.map((x) => '   ' + (x || '').slice(0, 120)).join('\n'));
  ok('artist contacts', true, String(await ev(() => Object.values(window.__rm.game.state.contacts).filter((k) => k.artistId != null).map((k) => k.name + ' ' + k.friendship))));
  console.log('errors', errors.slice(0, 10));
  await browser.close();
})();
