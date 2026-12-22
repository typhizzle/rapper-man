// Phone combat: Gun button draws, holding Aim auto-fires at someone shooting at you, and turning auto-fire off stops it.
const { chromium, devices } = require('playwright');
const OUT = '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto('http://localhost:8765/?nointro'); await ev(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
  await page.tap('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Phone Shooter'); await page.tap('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(800);
  await ev(() => { const { R, exitInterior, game, cb } = window.__rm; if (R.interior) exitInterior(); const c = cb.ensureCombat(game.state); c.guns = ['pistol']; c.ammo = { pistol: 60 }; c.mags = { pistol: 15 }; c.equipped = 'fists'; c.drawn = false; });
  await sleep(600);
  const cdp = await ctx.newCDPSession(page);
  const box = async (sel) => { const bb = await (await page.$(sel)).boundingBox(); return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }; };
  const tapBtn = async (sel) => { const p = await box(sel); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 7 }] }); await sleep(120); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  ok(await page.isVisible('#tbtns [data-act="weapon"]'), 'Gun button shows when you own a gun');
  await tapBtn('#tbtns [data-act="weapon"]'); await sleep(600);
  const drawn = await ev(() => window.__rm.game.state.combat.drawn);
  ok(drawn && await page.isVisible('#tbtns [data-act="aim"]') && await page.isVisible('#tbtns [data-act="fire"]'), 'gun drawn: Aim / Fire / Reload buttons appear');
  // an attacker standing under the crosshair
  const place = () => ev(() => { const { R, street } = window.__rm; street.startShootout('a', 1); const p = R.peds.list.filter((q) => q.hostile).pop(); const { o, d } = street._dbg.aimRay(); const pl = R.player.pos; const pd = (pl.x - o.x) * d.x + (pl.z - o.z) * d.z + 9; p.x = o.x + d.x * pd; p.z = o.z + d.z * pd; p.cool = 99; p.pin = true; p.ext = (dt, q) => { q.cool = 99; q.avatar.position.set(q.x, R.world.groundY(q.x, q.z), q.z); q.avatar.userData.animate(dt, 0); }; return p.hp; });
  const hold = async (ms) => { const p = await box('#tbtns [data-act="aim"]'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 9 }] });
    const t0 = Date.now(); while (Date.now() - t0 < ms) { await ev(() => { const { R, street } = window.__rm; const p = R.peds.list.find((q) => q.pin && q.state !== 'dead'); if (!p) return; const { o, d } = street._dbg.aimRay(); const pl = R.player.pos; const pd = (pl.x - o.x) * d.x + (pl.z - o.z) * d.z + 9; p.x = o.x + d.x * pd; p.z = o.z + d.z * pd; }); await sleep(250); }
    await page.screenshot({ path: OUT + '/m-combat.png' }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  await place(); const ammo0 = await ev(() => window.__rm.game.state.combat.mags.pistol + window.__rm.game.state.combat.ammo.pistol);
  await hold(5000);
  const r1 = await ev(() => { const { R, game } = window.__rm; const p = R.peds.list.find((q) => q.pin); return { ammo: game.state.combat.mags.pistol + game.state.combat.ammo.pistol, state: p ? p.state : 'gone', hp: p ? Math.round(p.hp) : null }; });
  ok(r1.ammo < ammo0 && (r1.state === 'dead' || r1.hp < 100), `holding Aim auto-fires at the attacker: ${JSON.stringify(r1)} (ammo before ${ammo0})`);
  // auto-fire off
  await ev(() => { const { R, game } = window.__rm; for (const p of R.peds.list.filter((q) => q.hostile || q.pin)) R.peds.despawn(p); game.state.settings.autoFire = false; });
  await place(); const a0 = await ev(() => window.__rm.game.state.combat.mags.pistol + window.__rm.game.state.combat.ammo.pistol);
  await hold(3000);
  const a1 = await ev(() => window.__rm.game.state.combat.mags.pistol + window.__rm.game.state.combat.ammo.pistol);
  ok(a1 === a0, `auto-fire off: aiming alone doesn't shoot (${a0} -> ${a1})`);
  await tapBtn('#tbtns [data-act="fire"]'); await sleep(400);
  const a2 = await ev(() => window.__rm.game.state.combat.mags.pistol + window.__rm.game.state.combat.ammo.pistol);
  ok(a2 < a1, `Fire button shoots manually (${a1} -> ${a2})`);
  // A mugging on a phone: the Give up button appears and hands over the cash.
  await ev(() => { const { R, game, street, cb } = window.__rm; for (const p of R.peds.list.filter((q) => q.hostile || q.pin)) R.peds.despawn(p); const c = cb.ensureCombat(game.state); c.drawn = false; game.state.finances.cash = 5000; street.refreshHeld(true); street.startMugging(); const m = R.peds.list.filter((q) => q.hostile).pop(); const pl = R.player.pos; m.x = pl.x + 2; m.z = pl.z + 1; });
  let seen = false; for (let i = 0; i < 20 && !seen; i++) { await sleep(300); seen = await page.isVisible('#tbtns [data-act="surrender"]'); }
  ok(seen, 'Give up button appears when mugged');
  if (seen) { await tapBtn('#tbtns [data-act="surrender"]'); await sleep(800); }
  const cash = await ev(() => window.__rm.game.state.finances.cash);
  ok(cash < 5000, `handing it over costs cash (${cash})`);
  ok(!errors.length, 'no errors ' + errors.slice(0, 3).join(' | '));
  console.log(process.exitCode ? 'MOBILE COMBAT FAIL' : 'MOBILE COMBAT DONE');
  await b.close();
})();
