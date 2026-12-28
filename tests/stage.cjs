// Phase 5 in the browser: book a show, perform it live in the rhythm game (auto-played by the test
// at exact timings, then a sloppy run), sim a show, tour booking, music video, rap battles, sim to
// next event, and the yearly awards after a simmed year. Save/reload keeps all of it.
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1])); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('dialog', (d) => d.accept());
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Stage Tester');
  await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)');
  const ev = (f, a) => page.evaluate(f, a);
  const ok = (label, cond, extra = '') => console.log(cond ? 'ok  ' : 'FAIL', label, extra);
  await page.waitForFunction(() => window.__rm && window.__rm.ind.scanResult(), null, { timeout: 120000 });
  // Make and release three songs.
  await ev(async () => {
    const { game, music, R, exitInterior } = window.__rm; const prod = await import('/src/music/producers.js');
    game.state.finances.cash = 50000; if (R.interior) exitInterior();
    const bars = Array.from({ length: 16 }, (_, i) => `line ${i} we on the road tonight and the crowd is loud and bright`);
    for (const t of ['Road Song', 'City Lights', 'Last Call']) {
      const x = music.newSong(t, 'trap'); x.sections = [{ type: 'verse', bars }, { type: 'hook', bars: ['up up we go', 'up up we go', 'never slow', 'never slow'] }];
      const beat = prod.weeklyBeats(prod.producerRoster('houston')[0], 0)[0]; beat.id += t; music.buyBeat(beat); x.beatId = beat.id;
      game.state.needs.energy = 100; music.record(x, 'block'); music.releaseMusic({ type: 'single', title: t, songIds: [x.id], promo: 0 });
    }
  });
  ok('released 3 songs', await ev(() => window.__rm.game.state.music.releases.length) === 3);
  // Book an open mic via the phone.
  await page.keyboard.press('KeyP'); await sleep(200); await page.click('[data-app="shows"]'); await sleep(300);
  await page.screenshot({ path: OUT + '/80-shows.png' });
  const booked = await ev(() => { const b = document.querySelector('[data-action="book"]'); b && b.click(); return window.__rm.game.state.shows.booked[0]; });
  ok('booked a show', !!booked, booked && `${booked.venue} day ${booked.day}`);
  await page.keyboard.press('Escape');
  // Jump to 8:30 PM on show day, walk to the stage door.
  await ev((d) => { const { cal } = window.__rm; cal.advance((d - cal.dayIndex()) * 1440 + (20.5 * 60 - cal.minuteOfDay())); }, booked.day);
  await ev(() => { const { R } = window.__rm; const d = R.city.interactables.find((i) => i.target === 'stage'); R.player.place(d.x, 0, d.z, d.ry); });
  await sleep(400); console.log('prompt at stage:', await ev(() => document.getElementById('prompt')?.textContent));
  await page.keyboard.press('KeyE'); await page.waitForSelector('[data-action="go"]', { timeout: 5000 }); await page.click('[data-action="go"]'); await page.waitForSelector('#stage:not(.hidden)', { timeout: 5000 });
  // Auto-play: press the right key at each note's time.
  await ev(() => {
    const keys = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
    const loop = () => { const st = window.__stage; if (!st || st.A.done) return; const t = st.now();
      for (const n of st.A.notes) { if (n.hit !== null || n._sent) continue; if (n.t - t > 0.02) break; if (n.t - t > -0.11) { n._sent = 1; dispatchEvent(new KeyboardEvent('keydown', { code: keys[n.lane], bubbles: true })); } }
      requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  await sleep(6000); await page.screenshot({ path: OUT + '/81-rhythm.png' });
  const notes = await ev(() => window.__stage.A.notes.length);
  ok('chart has notes', notes > 40, String(notes));
  // Wait for all songs of the set (3 × 45s); press Continue after each.
  for (let k = 0; k < 3; k++) {
    await page.waitForSelector('#stDone', { timeout: 120000 });
    console.log('  song', k + 1, 'result:', (await page.textContent('#stMsg')).replace(/\s+/g, ' ').slice(0, 80));
    await page.click('#stDone'); await sleep(400);
    if (k < 2) await ev(() => { const keys = ['KeyD', 'KeyF', 'KeyJ', 'KeyK']; const loop = () => { const st = window.__stage; if (!st || st.A.done) return; const t = st.now(); for (const n of st.A.notes) { if (n.hit !== null || n._sent) continue; if (n.t - t > 0.02) break; if (n.t - t > -0.11) { n._sent = 1; dispatchEvent(new KeyboardEvent('keydown', { code: keys[n.lane], bubbles: true })); } } requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
  }
  await sleep(300);
  const hist = await ev(() => window.__rm.game.state.shows.history.slice(-1)[0]);
  ok('live show settled', hist && hist.result && hist.result.live, JSON.stringify(hist && hist.result));
  await page.screenshot({ path: OUT + '/82-showresult.png' });
  await page.keyboard.press('Escape');
  // Sloppy run: book another, mash one key, should grade low.
  const b2 = await ev(() => { const { game } = window.__rm; const sh = window.__rm.R && game.state.shows; return null; });
  const booked2 = await ev(async () => { const shows = await import('/src/systems/shows.js'); const { cal, game } = window.__rm; const r = shows.book('openmic', game.state.cityId, cal.dayIndex(), 0, [game.state.music.songs[0].id]); return r; });
  ok('book same-day show', booked2.ok, booked2.msg);
  await ev(async () => { const st = await import('/src/ui/stageui.js'); const shows = await import('/src/systems/shows.js'); st.performShow(shows.tonight()); });
  await page.waitForSelector('[data-action="go"]'); await page.click('[data-action="go"]');
  await page.waitForSelector('#stage:not(.hidden)'); await sleep(2500);
  for (let i = 0; i < 120; i++) { await page.keyboard.press('KeyD'); await sleep(90); }
  await page.click('#stQuit'); await page.waitForSelector('#stDone'); console.log('  mash result:', (await page.textContent('#stMsg')).replace(/\s+/g, ' ').slice(0, 80)); await page.click('#stDone'); await sleep(300);
  const h2 = await ev(() => window.__rm.game.state.shows.history.slice(-1)[0].result);
  ok('mashing grades low', ['Terrible', 'Poor'].includes(h2.grade), h2.grade);
  await page.keyboard.press('Escape');
  // Sim a show
  const simr = await ev(async () => { const shows = await import('/src/systems/shows.js'); const { cal, game } = window.__rm; const r = shows.book('openmic', game.state.cityId, cal.dayIndex() + 2, 0, [game.state.music.songs[0].id]); return shows.simShow(r.b); });
  ok('simmed show', !!simr.grade, JSON.stringify(simr));
  // Missed show penalty
  const rep0 = await ev(() => window.__rm.game.state.career.reputation);
  await ev(async () => { const shows = await import('/src/systems/shows.js'); const { cal, game } = window.__rm; shows.book('openmic', game.state.cityId, cal.dayIndex() + 1, 0, [game.state.music.songs[0].id]); cal.advance(2 * 1440); });
  ok('missed show costs reputation', (await ev(() => window.__rm.game.state.career.reputation)) < rep0, `${rep0} -> ${await ev(() => window.__rm.game.state.career.reputation)}`);
  // Video
  await page.keyboard.press('KeyP'); await sleep(200); await page.click('[data-action=\"moreapps\"]'); await page.click('[data-app=\"videos\"]'); await sleep(300);
  await page.selectOption('#vDir', 'local'); await page.selectOption('#vLoc', 'block'); await page.selectOption('#vSty', 'performance'); await page.selectOption('#vPro', '2000');
  await ev(() => { window.__rm.game.state.needs.energy = 100; }); await page.click('[data-action="shoot"]'); await sleep(400);
  ok('video shot', await ev(() => window.__rm.game.state.videos.length) === 1, JSON.stringify(await ev(() => window.__rm.game.state.videos[0] && { q: window.__rm.game.state.videos[0].quality, cost: window.__rm.game.state.videos[0].cost })));
  await page.screenshot({ path: OUT + '/83-video.png' });
  await page.keyboard.press('Escape');
  // Battles: live (typed bars) + simmed
  await ev(() => { const { cal } = window.__rm; cal.advance(((21 * 60 - cal.minuteOfDay()) + 1440) % 1440); });
  await ev(() => { const { R } = window.__rm; const d = R.city.interactables.find((i) => i.target === 'battle'); R.player.place(d.x, 0, d.z, d.ry); }); await sleep(300);
  await page.keyboard.press('KeyE'); await sleep(400);
  await page.screenshot({ path: OUT + '/84-battles.png' });
  const opp = await ev(() => document.querySelector('[data-action="fight"]')?.dataset.id);
  ok('battle opponents listed', !!opp);
  if (opp) {
    await page.click('[data-action="fight"] >> nth=0'); await sleep(300); await page.screenshot({ path: OUT + '/84b-round.png' }); console.log('  after fight click:', (await page.textContent('#panelCard')).replace(/\s+/g, ' ').slice(0, 120));
    const oppName = await ev(() => document.querySelector('#panelCard h2').textContent.replace(/^Round \d+ vs /, ''));
    for (let r = 0; r < 3; r++) {
      await page.waitForSelector('.bbar');
      const ins = await page.$$('.bbar');
      for (let i = 0; i < ins.length; i++) await ins[i].fill(`${oppName.split(' ')[0]} you a rookie round ${r} line ${i} I been running this city since day one`);
      await page.click('[data-action="go"]'); await sleep(200);
    }
    console.log('  battle:', (await page.textContent('#panelCard')).replace(/\s+/g, ' ').slice(0, 160));
    await page.keyboard.press('Escape');
  }
  // Tour
  await ev(() => { window.__rm.game.state.career.fans = 5000; window.__rm.game.state.finances.cash = 80000; });
  await page.keyboard.press('KeyP'); await sleep(200); await page.click('[data-app="shows"]'); await sleep(200); await page.click('[data-v="tour"]'); await sleep(300);
  if (await page.$('[data-action="tour"]')) { await page.click('[data-action="tour"]'); await sleep(300); }
  ok('tour booked', await ev(() => window.__rm.game.state.shows.tours.length) === 1, String(await ev(() => window.__rm.game.state.shows.booked.length)) + ' shows booked');
  await page.keyboard.press('Escape');
  // Sim to next event stops on the first tour date
  const st = await ev(async () => { const sim = await import('/src/systems/sim.js'); const ag = await import('/src/systems/agenda.js'); const r = sim.simToNextEvent('rest', {}, ag.stopReason); return { days: r.days, why: r.stopReason }; });
  ok('sim to next event', /show tonight/.test(st.why), JSON.stringify(st));
  // Sim a year to the awards
  const t0 = Date.now();
  const aw = await ev(async () => { const { game, cal } = window.__rm; game.simming = true; for (let i = 0; i < 60; i++) cal.advance(7 * 1440); game.simming = false; return game.state.awards.history.map((h) => ({ year: h.year, cats: h.cats.map((c) => `${c.name}: ${c.winner.name} [${c.nominees.length}]`) })); });
  ok('awards ceremony happened', aw.length >= 1, `(${Math.round((Date.now() - t0) / 1000)}s)`); for (const h of aw) console.log('  ', h.year, h.cats.join(' | '));
  const tourDone = await ev(() => window.__rm.game.state.shows.history.filter((b) => b.tourId).map((b) => b.status + ':' + (b.result ? b.result.grade : '')).join(','));
  console.log('  tour shows (simmed while away):', tourDone);
  const life = await ev(() => { const i = window.__rm.game.state.industry; return { couples: (i.couples || []).length, tours: (i.tours || []).length, certs: Object.keys(i.certs || {}).length, news: i.news.filter((n) => ['life', 'tour', 'cert', 'award'].includes(n.kind)).slice(-6).map((n) => n.text) }; });
  ok('NPC life', life.couples > 0 && life.tours > 0, JSON.stringify(life));
  await page.keyboard.press('KeyP'); await sleep(200); await page.click('[data-action=\"moreapps\"]'); await page.click('[data-app=\"awards\"]'); await sleep(300); await page.screenshot({ path: OUT + '/85-awards.png' }); await page.keyboard.press('Escape');
  // Persist
  const before = await ev(() => { const s = window.__rm.game.state; return JSON.stringify({ sh: s.shows.history.length, v: s.videos.length, b: s.battles.history.length, a: s.awards.history.length }); });
  await ev(() => window.__rm.saveNow('test')); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="continue"]'); await page.waitForSelector('#hud:not(.hidden)'); await sleep(500);
  const after = await ev(() => { const s = window.__rm.game.state; return JSON.stringify({ sh: s.shows.history.length, v: s.videos.length, b: s.battles.history.length, a: s.awards.history.length }); });
  ok('persist', before === after, before + ' / ' + after);
  console.log('errors', errors.slice(0, 10));
  await browser.close();
})();
