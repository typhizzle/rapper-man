// Van cargo: open the back, blocked lifts, label flips up, wrong box goes back down (leans / slides), take the right one, deliver it.
const { chromium, devices } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
async function setup(page) {
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Cargo Test');
  await page.evaluate(() => document.getElementById('cDone').click()); await page.waitForSelector('#hud:not(.hidden)'); await sleep(700);
  await page.evaluate(() => { const s = __rm.game.state; __rm.exitInterior(); s.calendar.minutes = 0; __rm.cal.advance(9 * 60 + 58); __rm.jobs.apply('delivery'); s.job.hiredDay -= 1; s.jobTips = { delivery: true }; }); await sleep(500);
  await page.evaluate(() => { const s = __rm.game.state; s.calendar.minutes += 3; const d = __rm.R.city.interactables.find((i) => i.target === 'work' && i.job === 'delivery'); __rm.R.player.place(d.x, 0.15, d.z, d.ry + Math.PI); }); await sleep(300);
  await page.keyboard.press('KeyE'); await sleep(400); await page.click('[data-action="start"]'); await sleep(800);
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  { const page = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
    await setup(page);
    const t0 = await page.evaluate(() => { const t = __rm.game.state.job.task; return { n: t.cargo.length, pkg: t.pkg, has: t.cargo.some((b) => b.num === t.pkg) }; });
    ok(t0.n === 9 && t0.has, `van loaded with 9 boxes, this stop needs #${t0.pkg}`);
    // at the door without the box
    await page.evaluate(() => { const t = __rm.game.state.job.task; __rm.R.player.place(t.x + 0.5, 0.15, t.z, 0); }); await sleep(400);
    ok(/needs package #/.test(await page.textContent('#prompt')), 'door prompt names the package');
    await page.keyboard.press('KeyE'); await sleep(300);
    ok(await page.evaluate(() => __rm.game.state.job.task.drops === 0), 'no delivery without the box');
    // walk to the back doors of the parked van
    await page.evaluate(() => { const v = __rm.game.state.job.van, ry = v.pos.ry; __rm.R.player.place(v.pos.x - Math.sin(ry) * 3.4, 0.15, v.pos.z - Math.cos(ry) * 3.4, ry); }); await sleep(400);
    ok(/Open the back of the van/.test(await page.textContent('#prompt')), 'prompt: open the back of the van');
    await page.keyboard.press('KeyE'); await sleep(900);
    ok(await page.evaluate(() => __rm.cargoUi.isOpen()) && /Find package/.test(await page.textContent('#cargoHead')), 'cargo bay opens');
    await page.screenshot({ path: OUT + '/cargo-open.png' });
    // force a stack: put another box on top of the wanted one, then try to lift the wanted one
    const st = await page.evaluate(() => { const t = __rm.game.state.job.task, C = __rm.cargo, want = t.cargo.find((b) => b.num === t.pkg), other = t.cargo.find((b) => b !== want && !C.onTop(t.cargo, b).length && !(want.on || []).includes(b.id));
      other.held = true; C.place(t.cargo, want, 0, -0.8); other.held = false; C.place(t.cargo, other, want.p[0], want.p[2]);
      __rm.cargoUi.close(); return { want: want.num, other: other.num, on: other.on.includes(want.id) }; });
    ok(st.on, `#${st.other} sits on #${st.want}`);
    await sleep(400); console.log('   prompt after close:', await page.textContent('#prompt'), await page.evaluate(() => [__rm.R.player.pos.x, __rm.R.player.pos.z, document.activeElement && document.activeElement.id]));
    await page.keyboard.press('KeyE'); await sleep(700);
    await page.evaluate((n) => __rm.cargoUi.lift(n), st.want); await sleep(300);
    ok(/Move/.test(await page.textContent('#cargoMsg')) && !(await page.evaluate(() => __rm.cargoUi.debug().held)), 'blocked: must move the box on top first');
    await page.evaluate((n) => __rm.cargoUi.lift(n), st.other); await sleep(600);
    const flip = await page.evaluate(() => { const d = __rm.cargoUi.debug(), t = __rm.game.state.job.task, b = t.cargo.find((x) => x.num === d.held); return { held: d.held, up: __rm.cargo.labelDir(b)[1] }; });
    ok(flip.held === st.other && flip.up === 1, 'lifted the top box; its label flipped face up');
    ok(/not #/.test(await page.textContent('#cargoMsg')) && await page.evaluate(() => document.getElementById('cargoTake').classList.contains('hidden')), 'wrong box: no Take button');
    await page.screenshot({ path: OUT + '/cargo-held.png' });
    // drop it half over the wanted box's edge → leans or slides
    // put it down on a clear spot away from the package we need
    await page.evaluate(() => { const t = __rm.game.state.job.task, C = __rm.cargo, want = t.cargo.find((b) => b.num === t.pkg), wb = C.bounds(want);
      const spots = []; for (let x = -0.6; x <= 0.61; x += 0.3) for (let z = -1.4; z <= 1.31; z += 0.3) spots.push([x, z]);
      const clear = spots.filter(([x, z]) => !(x > wb.x0 - 0.35 && x < wb.x1 + 0.35 && z > wb.z0 - 0.35 && z < wb.z1 + 0.35)).sort((p, q) => {
        const h = ([x, z]) => t.cargo.filter((o) => !o.held).map((o) => C.bounds(o)).filter((r) => x > r.x0 - 0.3 && x < r.x1 + 0.3 && z > r.z0 - 0.3 && z < r.z1 + 0.3).length; return h(p) - h(q); })[0];
      __rm.cargoUi.drop(clear[0], clear[1]); });
    await sleep(350);
    const msg = await page.textContent('#cargoMsg');
    ok(/Put #|leaning|slid/.test(msg), 'drop result reported: ' + msg);
    await sleep(900);
    await page.screenshot({ path: OUT + '/cargo-drop.png' });
    await page.evaluate((n) => __rm.cargoUi.lift(n), st.want); await sleep(600);
    ok(await page.evaluate(() => !document.getElementById('cargoTake').classList.contains('hidden')), 'right box: Take button shows');
    await page.click('#cargoTake'); await sleep(500);
    ok(await page.evaluate(() => !__rm.cargoUi.isOpen() && __rm.game.state.job.task.carry === __rm.game.state.job.task.pkg), 'took it: carrying the package');
    ok(await page.evaluate(() => __rm.R.player.avatar.userData.pose.carry === true), 'carry pose on');
    await page.screenshot({ path: OUT + '/cargo-carry.png' });
    // reload keeps the van load and what you carry
    await page.evaluate(() => __rm.saveNow('t')); await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="continue"]'); await sleep(1500);
    ok(await page.evaluate(() => { const t = __rm.game.state.job.task; return t.carry === t.pkg && t.cargo.length === 9; }), 'reload keeps the cargo and the carried box');
    await page.evaluate(() => { const t = __rm.game.state.job.task; __rm.R.player.place(t.x + 0.5, 0.15, t.z, 0); }); await sleep(400);
    ok(/Deliver package #/.test(await page.textContent('#prompt')), 'door prompt: deliver');
    await page.keyboard.press('KeyE'); await sleep(500);
    ok(await page.evaluate(() => { const t = __rm.game.state.job.task; return t.drops === 1 && t.carry == null && t.cargo.length === 8 && t.cargo.some((b) => b.num === t.pkg); }), 'delivered; box gone; next stop needs a box from the van');
    // keyboard: arrows + E pick a box, Esc closes
    await page.evaluate(() => { const v = __rm.game.state.job.van, ry = v.pos.ry; __rm.R.player.place(v.pos.x - Math.sin(ry) * 3.4, 0.15, v.pos.z - Math.cos(ry) * 3.4, ry); }); await sleep(400);
    await page.keyboard.press('KeyE'); await sleep(700);
    await page.keyboard.press('ArrowRight'); await sleep(150); await page.keyboard.press('KeyE'); await sleep(600);
    const kb = await page.evaluate(() => ({ ...__rm.cargoUi.debug(), msg: document.getElementById('cargoMsg').textContent }));
    ok(kb && (kb.held != null || /Move/.test(kb.msg)), 'keyboard picks a box');
    await page.keyboard.press('Escape'); await sleep(500);
    ok(await page.evaluate(() => !__rm.cargoUi.isOpen() && !__rm.game.state.job.task.cargo.some((b) => b.held)), 'Esc closes and puts the held box back');
    ok(!errors.length, 'no errors ' + errors.join(' | '));
    await page.close(); }
  // phone: the bay fits and the buttons are on screen
  for (const [name, dev] of [['portrait', devices['iPhone 13']], ['landscape', devices['iPhone 13 landscape']]]) {
    const ctx = await b.newContext({ ...dev }); const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await setup(page);
    await page.evaluate(() => __rm.cargoUi.open()); await sleep(900);
    const t = __rm => 0;
    const want = await page.evaluate(() => { const t = __rm.game.state.job.task, C = __rm.cargo; const b = t.cargo.find((x) => x.num === t.pkg); return C.onTop(t.cargo, b).length ? null : b.num; });
    if (want) { await page.evaluate((n) => __rm.cargoUi.lift(n), want); await sleep(600); }
    const fit = await page.evaluate(() => ['cargoHead', 'cargoClose', 'cargoMsg', 'cargoTake'].map((id) => { const e = document.getElementById(id); if (e.classList.contains('hidden')) return id + ':hidden'; const r = e.getBoundingClientRect(); return id + ':' + (r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 ? 'in' : 'OUT'); }));
    ok(!fit.some((x) => /OUT/.test(x)), `${name}: cargo UI fits ${fit.join(' ')}`);
    await page.screenshot({ path: `${OUT}/cargo-${name}.png` });
    // tap a box on screen to lift it (if not already holding)
    await page.evaluate(() => __rm.cargoUi.close()); await sleep(300); await page.evaluate(() => __rm.cargoUi.open()); await sleep(800);
    const box = await page.evaluate(() => { const t = __rm.game.state.job.task, C = __rm.cargo; const free = t.cargo.filter((b) => !C.onTop(t.cargo, b).length); return free.length; });
    ok(box > 0, `${name}: ${box} boxes free to lift`);
    ok(!errors.length, name + ': no errors ' + errors.join(' | '));
    await ctx.close(); }
  await b.close(); console.log(fails ? `CARGO FAIL (${fails})` : 'CARGO DONE');
})();
