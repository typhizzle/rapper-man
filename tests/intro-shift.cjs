// The intro card coaches the shift while you're on the clock, then goes back to the intro steps.
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad'; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto('http://localhost:8765/index.html'); await page.waitForSelector('#title:not(.hidden)'); await sleep(300);
  await ev(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await sleep(300);
  await page.click('[data-slot="2"][data-do="new"]'); await page.fill('#f_artistName', 'Intro Worker'); await page.click('#cDone'); await sleep(800);
  await ev(() => { const b = document.querySelector('#panelCard .gold'); if (b) b.click(); }); await sleep(300);   // welcome
  const card = () => ev(() => { const c = document.getElementById('introCard'); return c && !c.classList.contains('hidden') ? c.innerText.replace(/\s+/g, ' ') : ''; });
  const cardHas = async (re, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (re.test(await card())) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
  const at = (h, m = 0) => ev(([h, m]) => { const s = __rm.game.state, t = __rm.cal.dayIndex() * 1440 + h * 60 + m; if (t > s.calendar.minutes) __rm.cal.advance(t - s.calendar.minutes); s.needs.energy = 100; s.needs.hunger = 90; }, [h, m]);
  // skip to the write step: move, outside, map, job (delivery)
  await ev(() => { const s = __rm.game.state; s.stats.metersWalked = 100; s.intro.seen.map = true; __rm.exitInterior(); }); await sleep(600);
  await ev(() => { const s = __rm.game.state; s.calendar.minutes = 0; __rm.cal.advance(8 * 60); __rm.jobs.apply('delivery'); s.job.hiredDay -= 1; s.jobTips = { delivery: true }; }); await sleep(900);
  ok(await cardHas(/Write a song/), 'off the clock: write your first song ' + (await card()).slice(0, 60));
  await at(9, 20); await sleep(800);
  ok(await cardHas(/Head to work/), 'an hour before: head to work ' + (await card()).slice(0, 80));
  await at(10, 2); await sleep(800);
  ok(await cardHas(/Clock in/), 'shift started: clock in');
  ok(!/Write a song/.test(await card()), 'no song step while the shift is on');
  await page.screenshot({ path: OUT + '/is-clockin.png' });
  await ev(() => { const d = __rm.R.city.interactables.find((i) => i.target === 'work' && i.job === 'delivery'); __rm.R.player.place(d.x, 0.15, d.z, d.ry + Math.PI); }); await sleep(300);
  await page.keyboard.press('KeyE'); await sleep(400); await page.click('[data-action="start"]'); await sleep(900);
  ok(await cardHas(/Get in the work van/), 'clocked in: get in the van');
  await ev(() => { const v = __rm.game.state.job.van; __rm.R.player.place(v.pos.x + 1.2, 0.15, v.pos.z, 0); }); await sleep(300); await page.keyboard.press('KeyE'); await sleep(900);
  ok(await cardHas(/Make your deliveries/), 'in the van: make your deliveries');
  await page.screenshot({ path: OUT + '/is-drive.png' });
  await page.keyboard.press('KeyE'); await sleep(400);
  await ev(() => { const v = __rm.game.state.job.van, sp = __rm.drive.curbSpot(v.pos.x + 140, v.pos.z + 40); v.pos = { x: sp.x, z: sp.z, ry: sp.ry }; __rm.drive.refreshVan(); const t = __rm.game.state.job.task; __rm.R.player.place(t.x + 3, 0.15, t.z, 0); }); await sleep(900);
  ok(await cardHas(/Find the package/) && /back of the van/.test(await card()), 'near the door without the box: find it in the van');
  await ev(() => { const t = __rm.game.state.job.task; t.carry = t.pkg; }); await sleep(700);
  ok(await cardHas(/Drop the package/), 'carrying the right box: drop the package');
  await at(14, 3); await sleep(900);
  ok(await cardHas(/Get back in the van|Return the van/), 'shift over: back to the van / return it ' + (await card()).slice(0, 50));
  await ev(() => { const v = __rm.game.state.job.van, d = __rm.R.city.interactables.find((i) => i.target === 'work' && i.job === 'delivery'), sp = __rm.drive.curbSpot(d.x, d.z); v.pos = { x: sp.x, z: sp.z, ry: sp.ry }; __rm.drive.refreshVan(); }); await sleep(1200);
  ok(!(await ev(() => __rm.game.state.job.task)) && /Write a song/.test(await card()), 'clocked out: back to writing the first song');
  ok(!errors.length, 'no errors ' + errors.join(' | '));
  await b.close(); console.log(fails ? `INTRO-SHIFT FAIL (${fails})` : 'INTRO-SHIFT DONE');
})();
