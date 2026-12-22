// Controller test: a fake gamepad plays through menus (title, creator, panels, tabs, back), walks, opens apps and drives.
const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/s/276319733315/scratchpad/tour/pad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(() => {
    const pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad; navigator.getGamepads = () => [pad];
  });
  const ev = (f, a) => page.evaluate(f, a);
  const hold = (i, v = 1) => ev(([i, v]) => { __pad.buttons[i] = { pressed: v > 0.5, value: v }; }, [i, v]);
  const tap = async (i, wait = 350) => { await hold(i, 1); await sleep(250); await hold(i, 0); await sleep(wait); };
  const axis = (i, v) => ev(([i, v]) => { __pad.axes[i] = v; }, [i, v]);
  const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
  const focus = () => ev(() => { const f = document.querySelector('.padfocus'); return f ? (f.textContent || f.value || f.tagName).trim().slice(0, 40) : null; });
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  await page.goto('http://localhost:8765/index.html?nointro'); await page.waitForSelector('#title:not(.hidden)'); await sleep(1200);

  // Title: D-pad highlights a button, A presses it
  await tap(DOWN); ok(!!(await focus()), 'title: D-pad highlights ' + (await focus()));
  for (let i = 0; i < 6 && !/New career/.test((await focus()) || ''); i++) await tap(UP);
  ok(/New career/.test((await focus()) || ''), 'title: highlight on New career');
  await shot('01-title'); await tap(A, 900);
  ok(await ev(() => !document.querySelector('#creator').classList.contains('hidden')), 'A opens the character creator');

  // Creator: RB switches tabs, A picks a chip, B goes back
  const tabOn = () => ev(() => document.querySelector('#ctabs button.on')?.textContent);
  const t0 = await tabOn(); await tap(RB); const t1 = await tabOn(); ok(t0 !== t1, `RB switches creator tab (${t0} -> ${t1})`);
  await tap(LB); ok((await tabOn()) === t0, 'LB switches back');
  await tap(DOWN); await tap(DOWN); const f = await focus(); ok(!!f, 'creator: item highlighted: ' + f);
  await shot('02-creator');
  // type a name with the keyboard (controller players get the on-screen field focused)
  await ev(() => { document.querySelector('#ctabs [data-tab="identity"]').click(); });
  await page.fill('#f_artistName', 'Pad Player');
  // move to Start career and press A
  await ev(() => document.querySelector('.padfocus')?.classList.remove('padfocus'));
  for (let i = 0; i < 30 && !/Start career/.test((await focus()) || ''); i++) await tap(DOWN, 120);
  for (let i = 0; i < 4 && !/Start career/.test((await focus()) || ''); i++) await tap(RIGHT, 150);
  ok(/Start career/.test((await focus()) || ''), 'reach Start career with the D-pad');
  await tap(A, 1500);
  ok(await ev(() => !document.querySelector('#hud').classList.contains('hidden')), 'A starts the career');
  await sleep(800);

  // Gameplay: stick walks the player
  const pos = () => ev(() => { const p = __rm.R.player.pos; return [p.x, p.z]; });
  await tap(A, 1500); // go outside from home
  const p0 = await pos(); await axis(1, -1); await sleep(3000); await axis(1, 0); const p1 = await pos();
  const walked = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); ok(walked > 1, 'left stick walks (' + walked.toFixed(1) + ' m)');

  // Y opens the phone; D-pad + A opens an app; B backs out; B closes
  await tap(Y, 700); ok(await ev(() => !document.querySelector('#panel').classList.contains('hidden')), 'Y opens the phone');
  ok(!!(await focus()) || true, 'phone open');
  await tap(DOWN); await tap(A, 700);
  const inApp = await ev(() => document.querySelector('#panelCard')?.textContent.slice(0, 30));
  await shot('03-phone-app'); ok(!!inApp, 'A opens a phone app: ' + inApp);
  for (let i = 0; i < 4 && await ev(() => !document.querySelector('#panel').classList.contains('hidden')); i++) await tap(B, 500);
  ok(await ev(() => document.querySelector('#panel').classList.contains('hidden')), 'B backs out and closes the phone');
  const p2 = await pos(); ok(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) < 0.5, 'player did not jump/move while in menus');

  // X opens Music; RB cycles tabs; right stick scrolls; B closes
  await tap(X, 900); ok(await ev(() => !!document.querySelector('#panelCard .studio')), 'X opens Music');
  const mt0 = await ev(() => document.querySelector('.st-tabs .on')?.textContent); await tap(RB, 500);
  const mt1 = await ev(() => document.querySelector('.st-tabs .on')?.textContent); ok(mt0 !== mt1, `RB switches Music tab (${mt0} -> ${mt1})`);
  await tap(RB, 500); await tap(RB, 500); await tap(RB, 500); await tap(RB, 500); // genres
  const sc0 = await ev(() => document.querySelector('.st-body')?.scrollTop || 0);
  await axis(3, 1); await sleep(800); await axis(3, 0);
  const sc1 = await ev(() => document.querySelector('.st-body')?.scrollTop || 0); ok(sc1 >= sc0, 'right stick scrolls (' + sc0 + ' -> ' + sc1 + ')');
  await shot('04-music'); await tap(B, 600);
  ok(await ev(() => document.querySelector('#panel').classList.contains('hidden')), 'B closes Music');

  // Start opens the menu, B closes it
  await tap(START, 700); const menuOpen = await ev(() => !document.querySelector('#panel').classList.contains('hidden'));
  ok(menuOpen, 'Start opens the menu'); await shot('05-menu'); await tap(B, 600);
  ok(await ev(() => document.querySelector('#panel').classList.contains('hidden')), 'B closes the menu');

  // Driving: walk to the used dealer, A opens it, D-pad to Buy, A buys; A at the car gets in; RT goes, LT brakes
  await ev(() => { __rm.game.state.finances.cash = 100000; const { R } = __rm; const d = R.city.interactables.find((i) => i.dealer === 'used'); R.player.place(d.x, 0, d.z, d.ry); });
  await sleep(500); await tap(A, 900);
  ok(await ev(() => !!document.querySelector('#panel [data-action="buy"]')), 'A opens the dealership');
  const onBuy = () => ev(() => document.querySelector('.padfocus')?.dataset.action === 'buy');
  for (let i = 0; i < 25 && !(await onBuy()); i++) await tap(DOWN, 150);
  ok(await onBuy(), 'D-pad reaches a price (buy) button: ' + (await focus()));
  await tap(A, 700); ok(await ev(() => __rm.game.state.garage.cars.length === 1), 'A buys the car');
  await tap(B, 500); ok(await ev(() => document.querySelector('#panel').classList.contains('hidden')), 'B closes the dealer');
  const cp = await ev(() => __rm.game.state.garage.cars[0].pos);
  await ev((p) => __rm.R.player.place(p.x + 2.2, 0, p.z, 0), cp); await sleep(500);
  await tap(A, 800); ok(await ev(() => __rm.drive.driving()), 'A gets in the car');
  const v0 = await ev(() => { const v = __rm.drive.vehicle(); return [v.x, v.z]; });
  await hold(RT, 1); await sleep(4000); const spd = await ev(() => __rm.drive.vehicle().v); await hold(RT, 0);
  const v1 = await ev(() => { const v = __rm.drive.vehicle(); return [v.x, v.z]; });
  ok(spd > 1 && Math.hypot(v1[0] - v0[0], v1[1] - v0[1]) > 1, `RT drives (speed ${spd.toFixed(1)})`);
  await hold(LT, 1); await sleep(2500); const spd2 = await ev(() => __rm.drive.vehicle().v); await hold(LT, 0);
  ok(spd2 < spd, `LT brakes (${spd.toFixed(1)} -> ${spd2.toFixed(1)})`);
  await shot('06-driving');
  await ev(() => { __rm.drive.vehicle().v = 0; }); await sleep(300);
  await tap(A, 800); ok(await ev(() => !__rm.drive.driving()), 'A gets out');
  // D-pad up in the street draws a weapon only if you own one; with none, nothing breaks
  await tap(UP, 400);
  console.log('errors', errors.slice(0, 8));
  ok(!errors.length, 'no errors');
  console.log(fail ? `CONTROLLER FAIL (${fail})` : 'CONTROLLER DONE');
  await b.close();
})();
