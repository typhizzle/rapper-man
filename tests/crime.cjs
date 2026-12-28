// Phase 6 crime & combat in the browser: gun store (age/felony check), drawing/aiming/firing, sight circles,
// police posts, witnesses, wanted level, surrender -> court -> prison (work, yard, serve) -> release,
// shootout survivability, robbery, mugging, drugs (buy/use/addiction/rehab), jewelry, hospital,
// celebrity killed in the open world dies in the industry, permanent death + memorial slot.
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' '))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('dialog', (d) => d.accept());
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Crime Tester');
  await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)');
  const ev = (f, a) => page.evaluate(f, a);
  const ok = (label, cond, extra = '') => console.log(cond ? 'ok  ' : 'FAIL', label, extra);
  const closeP = () => ev(() => { if (!document.getElementById('panel').classList.contains('hidden')) document.querySelector('#panel [data-action="close"]')?.click(); });
  const go = (t) => ev((t) => { const { R } = window.__rm; const d = R.city.interactables.find((i) => i.target === t); R.player.place(d.x, 0, d.z, d.ry); }, t);
  await page.waitForFunction(() => window.__rm && window.__rm.ind.scanResult(), null, { timeout: 120000 });
  await ev(() => { const { game, R, exitInterior, cal } = window.__rm; game.state.finances.cash = 2_000_000; if (R.interior) exitInterior(); const m = cal.minuteOfDay(); cal.advance(((12 * 60 - m) + 1440) % 1440); });
  // gun store at 18: refused
  await go('gunstore'); await sleep(300); await page.keyboard.press('KeyE'); await sleep(400);
  ok('gun store refuses under 21', await page.$eval('#panel [data-action="gun"][data-id="pistol"]', (b) => b.disabled));
  await closeP();
  await ev(() => { window.__rm.game.state.player.age = 24; });
  await page.keyboard.press('KeyE'); await sleep(400);
  await page.click('#panel [data-action="gun"][data-id="pistol"]'); await sleep(300);
  await page.click('#panel [data-action="ammo"][data-id="pistol"]'); await sleep(200);
  await page.click('#panel [data-action="armor"]'); await sleep(200);
  await page.screenshot({ path: OUT + '/90-gunstore.png' });
  const cs = await ev(() => { const c = window.__rm.game.state.combat; return { guns: c.guns, ammo: c.ammo.pistol, armor: c.armor }; });
  ok('bought pistol, ammo, armor', cs.guns.includes('pistol') && cs.ammo > 30 && cs.armor === 100, JSON.stringify(cs));
  await closeP();
  // draw (G), gun in hand, crosshair; police posts with sight rings nearby
  await page.keyboard.press('KeyG'); await sleep(500);
  const drawn = await ev(() => ({ drawn: window.__rm.game.state.combat.drawn, inHand: !!window.__rm.R.player.avatar.getObjectByName('heldGun'), cross: document.getElementById('crosshair').classList.contains('on') }));
  ok('gun drawn and in hand, crosshair on', drawn.drawn && drawn.inHand && drawn.cross, JSON.stringify(drawn));
  await sleep(3500);
  await ev(() => { window.__rm.game.state.settings.alwaysRings = true; }); await sleep(600);
  const cops = await ev(() => { const { R } = window.__rm; return { cops: R.peds.list.filter((p) => p.cop).length, rings: R.city.group.parent.children.filter((o) => o.geometry && o.geometry.type === 'RingGeometry' && o.visible).length }; });
  ok('police posted nearby with sight rings', cops.cops >= 1 && cops.rings >= 1, JSON.stringify(cops));
  // aim with right mouse + fire at a civilian placed right in front of the camera
  await page.mouse.move(640, 400); await page.mouse.down({ button: 'right' }); await sleep(800);
  // put a civilian right under the crosshair, 8 m out
  await ev(() => { const { R, street } = window.__rm; const { o, d } = street._dbg.aimRay(); const p = R.peds.list.find((q) => !q.free && q.state !== 'dead'); p.victimTest = true; p.ext = (dt, q) => { q.avatar.userData.animate(dt, 0); }; const pl = R.player.pos; const pd = (pl.x - o.x) * d.x + (pl.z - o.z) * d.z + 8; p.x = o.x + d.x * pd; p.z = o.z + d.z * pd; p.avatar.position.set(p.x, R.world.groundY(p.x, p.z), p.z); });
  await sleep(200);
  await page.screenshot({ path: OUT + '/91-aim.png' });
  for (let i = 0; i < 6; i++) {
    // keep the (fleeing) target under the crosshair
    await ev(() => { const { R, street } = window.__rm; const p = R.peds.list.find((q) => q.victimTest); if (!p || p.state === 'dead') return; const { o, d } = street._dbg.aimRay(); const pl = R.player.pos; const pd = (pl.x - o.x) * d.x + (pl.z - o.z) * d.z + 8; p.x = o.x + d.x * pd; p.z = o.z + d.z * pd; p.ext = (dt, q) => { q.avatar.position.set(q.x, R.world.groundY(q.x, q.z), q.z); q.avatar.userData.animate(dt, 0); }; });
    await page.mouse.down({ button: 'left' }); await sleep(120); await page.mouse.up({ button: 'left' }); await sleep(320); }
  await page.mouse.up({ button: 'right' }); await sleep(300);
  await page.screenshot({ path: OUT + '/92-fired.png' });
  const after = await ev(() => { const { game, R } = window.__rm; return { kills: game.state.combat.kills, mag: game.state.combat.mags.pistol, cases: game.state.crime.cases.map((k) => k.type + ':' + k.witnesses + '/' + k.evidence), dead: R.peds.list.filter((p) => p.state === 'dead').length }; });
  ok('shots fired used ammo', after.mag < 15, JSON.stringify(after));
  ok('civilian was shot dead', after.dead >= 1 && after.kills >= 1);
  ok('murder recorded as a case (witnesses decide evidence)', after.cases.some((c) => c.startsWith('murder')), after.cases.join(' '));
  // force a cop witness: wanted goes up; cops chase; surrender with X
  await ev(() => { const { crime } = window.__rm; crime.report('assault', { witnesses: [{ c: { id: 'x' }, cop: true }] }); });
  ok('cop witness gives wanted level', await ev(() => window.__rm.crime.wanted()) >= 1);
  await sleep(4000);
  ok('wanted HUD showing', await ev(() => !document.getElementById('wanted').classList.contains('hidden')));
  // put a cop next to the player and surrender
  await ev(() => { const { R } = window.__rm; let c = R.peds.list.find((p) => p.cop); if (c) { c.x = R.player.pos.x + 3; c.z = R.player.pos.z; } });
  await page.keyboard.press('KeyX'); await sleep(800);
  await page.screenshot({ path: OUT + '/93-court.png' });
  const court = await ev(() => document.querySelector('#panel h2')?.textContent || '');
  ok('arrest leads to court', court.includes('Court'), court);
  ok('guns confiscated on arrest', await ev(() => window.__rm.game.state.combat.guns.length) === 0);
  await page.click('#panel [data-action="plea"]'); await sleep(400);
  console.log('verdict:', await ev(() => document.querySelector('#panel p')?.textContent));
  await page.click('#panel [data-action="ok"]'); await sleep(1200);
  const pr = await ev(() => ({ where: window.__rm.R.interiorKind, st: window.__rm.crime.prisonStatus() }));
  ok('in prison after conviction', pr.where === 'prison' && pr.st, JSON.stringify(pr));
  await page.screenshot({ path: OUT + '/94-prison.png' });
  const pt = (k) => ev((k) => { const { R } = window.__rm; const p = R.interior.points.find((q) => q.kind === k); R.player.place(p.x, 0, p.z, 0); }, k);
  await pt('p_work'); await sleep(200); await page.keyboard.press('KeyE'); await sleep(300);
  await pt('p_yard'); await sleep(200); await page.keyboard.press('KeyE'); await sleep(300);
  // prison clock runs 8x
  const t0 = await ev(() => window.__rm.cal.totalMinutes()); await sleep(3000); const t1 = await ev(() => window.__rm.cal.totalMinutes());
  ok('time runs faster in prison', t1 - t0 >= 12, `${t1 - t0} game minutes in 3 s`);
  await pt('p_serve'); await sleep(200); await page.keyboard.press('KeyE'); await sleep(300);
  await page.click('#panel [data-action="all"]'); await sleep(3000);
  await pt('p_release'); await sleep(200); await page.keyboard.press('KeyE'); await sleep(1200);
  const rel = await ev(() => ({ where: window.__rm.R.interiorKind, interior: !!window.__rm.R.interior, prison: !!window.__rm.game.state.crime.prison, rec: window.__rm.game.state.crime.record.length }));
  ok('released after serving time', !rel.interior && !rel.prison && rel.rec > 0, JSON.stringify(rel));
  // shootout survivability: count enemy pistol hits to go down
  const surv = await ev(() => { const { cb, game } = window.__rm; const c = game.state.combat; c.hp = 100; c.armor = 0; let n = 0; while (c.hp > 0 && n < 100) { cb.hurtPlayer(34, { enemiesNear: 0 }); n++; } c.hp = 100; c.bleed = null; return n; });
  ok('player takes many shots before going down', surv >= 8, `${surv} pistol hits`);
  // live shootout event: hostiles spawn and shoot; player is downed or survives but doesn't die quickly
  await ev(() => { const { cb, game, street, cal } = window.__rm; game.state.combat.hp = 100; const m = cal.minuteOfDay(); cal.advance(((22 * 60 - m) + 1440) % 1440); street.startShootout('b', 3); });
  await page.waitForFunction(() => { const c = window.__rm.game.state.combat; return (window.__rm.street.debug.enemyShots || 0) >= 3 && (c.hp < 100 || c.armor < 100); }, null, { timeout: 40000 }).catch(() => {});
  const so = await ev(() => { const { R, game, street } = window.__rm; return { hostiles: R.peds.list.filter((p) => p.hostile).length, shots: street.debug.enemyShots, hp: Math.round(game.state.combat.hp), armor: Math.round(game.state.combat.armor), dead: !!game.state.dead }; });
  await page.screenshot({ path: OUT + '/95-shootout.png' });
  ok('shootout spawns attackers that shoot and hit you', so.hostiles >= 1 && so.shots >= 3 && (so.hp < 100 || so.armor < 100) && !so.dead, JSON.stringify(so));
  await ev(() => { const { R, street } = window.__rm; for (const p of R.peds.list.filter((q) => q.hostile)) R.peds.despawn(p); window.__rm.game.state.combat.hp = 100; });
  await sleep(500);
  // robbery at gunpoint: buy a street gun at the trap at night, aim, rob
  await go('trap'); await sleep(300); await page.keyboard.press('KeyE'); await sleep(400);
  await page.screenshot({ path: OUT + '/96-trap.png' });
  await page.click('#panel [data-action="sgun"][data-id="pistol"]'); await sleep(300);
  await page.click('#panel [data-action="drug"][data-id="weed"]'); await sleep(200);
  await page.click('#panel [data-action="drug"][data-id="lean"]'); await sleep(200);
  ok('bought street gun + drugs at the trap', await ev(() => window.__rm.game.state.combat.guns.includes('pistol') && window.__rm.game.state.drugs.weed === 1));
  await page.click('#panel [data-action="corner"]'); await sleep(300);
  await closeP();
  await ev(() => { const { cb, street } = window.__rm; cb.select('pistol'); street.refreshHeld(true); });
  const robbed = await ev(async () => { const { R, street, game } = window.__rm; const p = R.peds.list.find((q) => !q.free && q.state !== 'dead' && q.state !== 'down'); p.ext = (dt, q) => q.avatar.userData.animate(dt, 0); p.x = R.player.pos.x + 2; p.z = R.player.pos.z; const f = street.focus(R.player.pos.x, R.player.pos.z); const c0 = game.state.finances.cash; street.rob(f.ped); await new Promise((r) => setTimeout(r, 1600)); return { label: f.label, got: game.state.finances.cash - c0 }; });
  ok('robbed someone at gunpoint', robbed.got > 0, JSON.stringify(robbed));
  // drugs: use from bag
  await page.keyboard.press('KeyI'); await sleep(400);
  await page.screenshot({ path: OUT + '/97-bag.png' });
  await page.click('#panel [data-action="usedrug"][data-id="lean"]'); await sleep(300);
  const body = await ev(() => { const b = window.__rm.game.state.body; return { add: Math.round(b.addiction.lean), high: !!window.__rm.lifestyle.highNow(), health: b.health }; });
  ok('using lean: high + addiction', body.high && body.add > 0, JSON.stringify(body));
  await closeP(); await sleep(1500); await page.screenshot({ path: OUT + '/98-high.png' });
  // jewelry changes the look
  await ev(() => { const { cb, street } = window.__rm; cb.ensureCombat().drawn = false; street.refreshHeld(true); });
  await go('jeweler'); await sleep(300); await page.keyboard.press('KeyE'); await sleep(300);
  await page.click('#panel [data-action="buy"][data-id="cuban"]'); await sleep(300);
  ok('wearing a Cuban link', await ev(() => window.__rm.game.state.player.appearance.chain === 'cuban'));
  await closeP();
  // hospital heal
  await ev(() => { window.__rm.game.state.combat.hp = 40; });
  await go('hospital'); await sleep(300); await page.keyboard.press('KeyE'); await sleep(300);
  await page.click('#panel [data-action="heal"]'); await sleep(300);
  ok('hospital heals', await ev(() => window.__rm.game.state.combat.hp) > 90);
  await closeP();
  // mugging in the hood with drip
  await ev(() => { const { street } = window.__rm; street.startMugging(); });
  await sleep(4000);
  const mug = await ev(() => window.__rm.R.peds.list.some((p) => p.mode === 'mug'));
  ok('mugger approaches when you wear jewelry in the hood', mug);
  await page.keyboard.press('KeyX'); await sleep(800);
  // celebrity sighting: killing one ends their career in the industry
  await ev(() => { const { R } = window.__rm; const d = R.city.interactables.find((i) => i.target === 'hospital'); R.player.place(d.x + Math.sin(d.ry) * 7, 0, d.z + Math.cos(d.ry) * 7, d.ry); R.cam.yaw = d.ry + Math.PI; });
  await sleep(300);
  const celeb = await ev(async () => { const { street, R, ind } = window.__rm; street.celebSighting(); const p = R.peds.list.find((q) => q.celeb); if (!p) return null; const id = p.c.artistId; p.hp = 1; return { id, name: p.c.name }; });
  if (celeb) {
    const killed = await ev(async (c) => { const { ind, R, cb, street } = window.__rm; const p = R.peds.list.find((q) => q.celeb); cb.select('pistol'); street.refreshHeld(true); p.ext = (dt, q) => q.avatar.userData.animate(dt, 0); for (const g of R.peds.list.filter((q) => q.guard)) R.peds.despawn(g); return true; }, celeb);
    await page.mouse.down({ button: 'right' }); await sleep(800);
    await ev(() => { const { R, street } = window.__rm; const { o, d } = street._dbg.aimRay(); const p = R.peds.list.find((q) => q.celeb); const pl = R.player.pos; const pd = (pl.x - o.x) * d.x + (pl.z - o.z) * d.z + 6; p.x = o.x + d.x * pd; p.z = o.z + d.z * pd; p.avatar.position.set(p.x, R.world.groundY(p.x, p.z), p.z); }); await sleep(200); for (let i = 0; i < 3; i++) { await page.mouse.down(); await sleep(100); await page.mouse.up(); await sleep(300); } await page.mouse.up({ button: 'right' });
    const dead = await ev((id) => ({ dbg: JSON.stringify({ mag: window.__rm.game.state.combat.mags, eq: window.__rm.game.state.combat.equipped, drawn: window.__rm.game.state.combat.drawn, cel: window.__rm.R.peds.list.filter((q) => q.celeb).map((q) => q.state + ':' + q.hp), panel: !document.getElementById('panel').classList.contains('hidden') }), dead: window.__rm.ind.isDeadNow(id), news: window.__rm.game.state.industry.news.slice(-3).map((n) => n.text).join(' | ') }), celeb.id);
    ok('celebrity killed in the open world dies in the industry', dead.dead, `${celeb.name}: ${dead.dbg} ${dead.news.slice(0, 160)}`);
  } else ok('celebrity sighting spawned', false);
  // permanent death
  await ev(() => { const { cb } = window.__rm; cb.die('was shot and killed'); });
  await sleep(2600);
  ok('death screen shows', await ev(() => !!document.getElementById('deathscreen')));
  await page.screenshot({ path: OUT + '/99-death.png' });
  await page.click('#deathNew'); await sleep(1500);
  const slot = await ev(() => document.querySelector('[data-slot="1"][data-do="continue"]')?.textContent);
  ok('slot becomes a memorial', slot === 'Memorial', slot);
  console.log('errors', errors.slice(0, 8));
  console.log(errors.length ? 'CRIME FAIL' : 'CRIME DONE');
  await browser.close();
})();
