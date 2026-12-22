// Plays each job for real on its weekly schedule: restaurant + retail minigames (answers read from the screen),
// delivery in the world with the company van, including returning it late and not returning it at all.
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto('http://localhost:8765/index.html?nointro'); await page.waitForSelector('#title:not(.hidden)'); await sleep(400);
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await sleep(300);
  await page.click('[data-slot="4"][data-do="new"]'); await page.fill('#f_artistName', 'Worker Bee'); await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(500);
  await ev(() => __rm.exitInterior()); await sleep(400);
  const goDoor = (job) => ev((job) => { const d = __rm.R.city.interactables.find((i) => i.target === 'work' && i.job === job); __rm.R.player.place(d.x, 0.15, d.z, d.ry + Math.PI); }, job);
  const openDoor = async (job) => { await goDoor(job); await sleep(250); await page.keyboard.press('KeyE'); await sleep(350); };
  const cash = () => ev(() => __rm.game.state.finances.cash);
  const at = (day, h, m = 0) => ev(([day, h, m]) => { const s = __rm.game.state; s.calendar.minutes = Math.max(s.calendar.minutes, s.calendar.minutes); const target = day * 1440 + h * 60 + m; if (target > s.calendar.minutes) __rm.cal.advance(target - s.calendar.minutes); s.needs.energy = 100; s.needs.hunger = 100; }, [day, h, m]);
  const panel = () => page.textContent('#panelCard').catch(() => '');
  const banner = () => ev(() => { const e = document.getElementById('shiftBanner'); return e.classList.contains('hidden') ? '' : e.textContent; });
  const close = () => ev(() => { const c = document.querySelector('#panelCard [data-action="close"]'); if (c) c.click(); });
  async function playMini(kind) {
    const t0 = Date.now();
    while (Date.now() - t0 < 66000 && !(await page.isVisible('#mDone'))) {
      if (kind === 'restaurant') { const order = (await page.textContent('#mini .ticket b').catch(() => '')).split(' + ').map((x) => x.trim()).filter(Boolean); for (const it of order) await page.click(`#mini [data-item="${it}"]`).catch(() => {}); await page.click('#mServe').catch(() => {}); await sleep(250); }
      else { const n = await page.$$eval('#mini [data-i]', (bs) => bs.length).catch(() => 0); for (let i = 0; i < n; i++) await page.click(`#mini [data-i="${i}"]`).catch(() => {});
        const right = await ev(() => { const t = document.querySelector('#mini .ticket'); if (!t) return -1; const m = t.textContent.match(/Total \$([\d.]+).*pays \$([\d.]+)/); if (!m) return -1; const ch = Math.round((parseFloat(m[2]) - parseFloat(m[1])) * 100) / 100; return [...document.querySelectorAll('#mini [data-o]')].findIndex((x) => Math.abs(parseFloat(x.textContent.replace('$', '')) - ch) < 0.001); });
        if (right >= 0) await page.click(`#mini [data-o="${right}"]`).catch(() => {}); await sleep(150); }
    }
    await page.waitForSelector('#mDone', { timeout: 10000 }); await page.click('#mDone'); await sleep(400);
  }

  // ---- restaurant: Tue–Sat 11 AM – 4 PM. Day 0 is a Monday. ----
  await openDoor('restaurant'); await page.click('[data-action="apply"]'); await sleep(250);
  ok(/first shift is/.test(await panel()) && await ev(() => !__rm.jobs.canStart().ok && /just got hired/.test(__rm.jobs.shiftStatus().why)), 'hired today: first shift is the next workday');
  await ev(() => { __rm.game.state.job.hiredDay -= 1; });
  ok(/Mon–Fri, 11:00 AM – 4:00 PM/.test(await panel()), 'restaurant shows its schedule');
  await close();
  // Work app: this week's schedule, weekends off
  await ev(() => __rm.life.openPhone('work')); await sleep(300);
  const wk = await ev(() => [...document.querySelectorAll('#panelCard .wday')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  ok(wk.length === 7 && /Off/.test(wk[5]) && /Off/.test(wk[6]) && wk.slice(0, 5).every((x) => /11:00 AM/.test(x)), 'Work app: Mon–Fri shifts, Sat/Sun off ' + JSON.stringify(wk));
  await page.screenshot({ path: OUT + '/job-workapp.png' });
  await ev(() => __rm.closePanel()); await sleep(150);
  await at(1, 10, 30); await openDoor('restaurant');
  ok(/starts at 11:00 AM/.test(await panel()) && !!(await page.$('#panelCard [data-action="wait"]')), 'Tuesday 10:30: too early, can wait');
  await page.click('[data-action="wait"]'); await sleep(300);
  ok(await ev(() => __rm.cal.formatTime()) === '11:00 AM', 'waiting skips to 11:00 AM');
  await page.click('[data-action="start"]'); await sleep(300);
  ok(/How to work: Restaurant worker/.test(await panel()), 'first shift: quick how-to');
  await page.screenshot({ path: OUT + '/job-howto.png' });
  await page.click('[data-action="go"]'); await sleep(300); await page.click('[data-action="start"]'); await sleep(300);
  ok(/SHIFT STARTED/.test(await banner()), 'SHIFT STARTED banner');
  await page.screenshot({ path: OUT + '/job-banner.png' });
  const c0 = await cash(); await sleep(1400); await playMini('restaurant');
  ok(await cash() > c0, `restaurant paid ${(await cash()) - c0}`);
  console.log('   after restaurant:', await ev(() => __rm.cal.formatDate() + ' ' + __rm.cal.formatTime()));
  ok(await ev(() => { const m = __rm.cal.totalMinutes(); return m >= 1440 + 16 * 60 && m < 1440 + 16 * 60 + 5; }), 'shift ends at 4:00 PM on the same day ' + await ev(() => __rm.cal.formatTime()));
  ok(/SHIFT OVER/.test(await banner()), 'SHIFT OVER banner');
  await openDoor('restaurant'); ok(/already worked today/.test(await panel()), 'second shift the same day blocked'); await close();
  // missing Wednesday's shift
  await at(3, 8, 0); await sleep(400);
  ok(await ev(() => __rm.game.state.job.missStreak) === 1, 'skipping Wednesday counts as a missed shift');
  // ---- retail: Mon–Fri 9 AM – 3 PM; arrive 20 minutes late on Thursday ----
  await openDoor('restaurant'); await page.click('[data-action="quit"]'); await sleep(200); await close();
  await openDoor('retail'); await page.click('[data-action="apply"]'); await ev(() => { __rm.game.state.job.hiredDay -= 1; }); await sleep(250); await close(); await openDoor('retail');
  ok(/starts at 9:00 AM/.test(await panel()), 'retail at 8 AM: not yet'); await close();
  await at(3, 9, 20); await openDoor('retail');
  console.log('   retail panel:', (await panel()).slice(-220));
  ok(/\d+ minutes late/.test(await panel()), 'late arrival is called out');
  const c2 = await cash(); await page.click('[data-action="start"]'); await sleep(300); await page.click('[data-action="go"]'); await sleep(300); await page.click('[data-action="start"]'); await sleep(1500); await playMini('retail');
  ok(await cash() > c2 && await ev(() => { const m = __rm.cal.totalMinutes(); return m >= 3 * 1440 + 15 * 60 && m < 3 * 1440 + 15 * 60 + 5; }), 'retail paid and ended at 3:00 PM ' + await ev(() => __rm.cal.formatTime()));
  // ---- delivery: Mon–Fri 10 AM – 2 PM, with the company van ----
  await openDoor('retail'); await page.click('[data-action="quit"]'); await sleep(200); await close();
  await at(4, 9, 58); await openDoor('delivery'); await page.click('[data-action="apply"]'); await ev(() => { __rm.game.state.job.hiredDay -= 1; }); await sleep(200); await close();
  await at(4, 10, 0); await openDoor('delivery');
  const c4 = await cash(); await page.click('[data-action="start"]'); await sleep(300); await page.click('[data-action="go"]'); await sleep(300); await page.click('[data-action="start"]'); await sleep(800);
  ok(await ev(() => !!__rm.game.state.job.van && !!__rm.drive.vanPos()), 'a company van is waiting out front');
  await ev(() => { const v = __rm.game.state.job.van; __rm.R.player.place(v.pos.x + 1.2, 0.15, v.pos.z, 0); }); await sleep(300);
  ok(/work van/.test(await page.textContent('#prompt')), 'prompt: Get in the work van');
  await page.keyboard.press('KeyE'); await sleep(400);
  ok(await ev(() => __rm.drive.driving() && __rm.drive.vehicle().car.company), 'driving the van');
  await page.screenshot({ path: OUT + '/job-van.png' });
  await page.keyboard.press('KeyE'); await sleep(400);   // get out
  // the van is parked a few blocks away while you deliver
  await ev(() => { const v = __rm.game.state.job.van, sp = __rm.drive.curbSpot(v.pos.x + 120, v.pos.z + 60); v.pos = { x: sp.x, z: sp.z, ry: sp.ry }; __rm.drive.refreshVan(); });
  for (let k = 0; k < 2; k++) { await ev(() => { const t = __rm.game.state.job.task; t.carry = t.pkg; __rm.R.player.place(t.x, 0.15, t.z, 0); }); await sleep(300); await page.keyboard.press('KeyE'); await sleep(300); }
  ok(await ev(() => __rm.game.state.job.task.drops) === 2, 'two drops delivered');
  // save + reload mid-shift: task and van survive
  await ev(() => __rm.saveNow('t')); await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await sleep(400); await page.click('[data-slot="4"][data-do="continue"]'); await sleep(900);
  ok(await ev(() => !!__rm.game.state.job.task && !!__rm.drive.vanPos()), 'shift and van survive a reload');
  // shift time runs out → bring the van back
  console.log('   before 2PM:', await ev(() => JSON.stringify({ t: __rm.game.state.job.task, v: __rm.drive.vanPos(), time: __rm.cal.formatTime() })));
  await at(4, 14, 1); await sleep(600);
  console.log('   at 2PM:', await ev(() => JSON.stringify({ t: __rm.game.state.job && __rm.game.state.job.task, v: __rm.drive.vanPos(), job: !!__rm.game.state.job })));
  ok(await ev(() => __rm.game.state.job.task.phase) === 'return' && /SHIFT OVER/.test(await banner()), 'at 2 PM: SHIFT OVER, return the van');
  ok(/Bring the van back/.test(await page.textContent('#task')), 'top bar says to bring the van back');
  await page.screenshot({ path: OUT + '/job-return.png' });
  await ev(() => { window.__toasts = []; __rm.game.state.__x = 1; });
  for (const mm of [10, 20, 31, 40]) { await at(4, 14, mm); await sleep(300); console.log('   14:' + mm, await ev(() => JSON.stringify({ task: !!__rm.game.state.job.task, toasts: [...document.querySelectorAll('#toasts > *')].map((e) => e.textContent).slice(-3), cash: __rm.game.state.finances.cash }))); }
  ok(await ev(() => !!__rm.game.state.job.task.called) && /MANAGER/.test(await banner()), '30+ minutes late: the manager calls');
  await page.screenshot({ path: OUT + '/job-call.png' });
  await ev(() => { const v = __rm.game.state.job.van, d = __rm.R.city.interactables.find((i) => i.target === 'work' && i.job === 'delivery'); const sp = __rm.drive.curbSpot(d.x, d.z); v.pos = { x: sp.x, z: sp.z, ry: sp.ry }; __rm.drive.refreshVan(); }); await sleep(800);
  ok(await ev(() => !__rm.game.state.job.task && !__rm.game.state.job.van) && await cash() > c4, 'returning the van clocks you out and pays');
  ok(/CLOCKED OUT/.test(await banner()), 'CLOCKED OUT banner');
  // ---- next workday: keep the van → police after 24 hours, 2 days in prison ----
  await at(5, 10, 0); await openDoor('delivery'); ok(/off today/.test(await panel()), 'Saturday: off'); await close();
  await at(7, 10, 0); await openDoor('delivery'); await page.click('[data-action="start"]'); await sleep(600);
  await ev(() => { const v = __rm.game.state.job.van, sp = __rm.drive.curbSpot(v.pos.x - 150, v.pos.z + 90); v.pos = { x: sp.x, z: sp.z, ry: sp.ry }; __rm.drive.refreshVan(); });
  await at(7, 14, 31); await sleep(500); await at(7, 14, 40); await sleep(500);
  ok(await ev(() => !!__rm.game.state.job.task.called), 'kept the van: manager called');
  await at(8, 14, 45); await sleep(800);
  const pr = await ev(() => ({ job: __rm.game.state.job, prison: __rm.game.state.crime && __rm.game.state.crime.prison, inside: __rm.R.interiorKind }));
  ok(!pr.job && pr.prison && pr.prison.days === 2 && pr.inside === 'prison', `24 hours later: arrested, fired, 2 days in prison ${JSON.stringify({ days: pr.prison && pr.prison.days, inside: pr.inside })}`);
  ok(!(await ev(() => __rm.drive.vanPos())), 'the van is gone');
  ok(!errors.length, 'no errors ' + errors.join(' | '));
  await b.close(); console.log(fails ? `JOBS FAIL (${fails})` : 'JOBS DONE');
})();
