// Set list before a live show: the agent recommends how many songs (by venue) and which; you can
// change it, up to 4; the 3D stage opens behind the rhythm game and closes after the show.
const { chromium } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  const ok = (c, l, x = '') => { console.log(c ? 'ok  ' : 'FAIL', l, x); if (!c) process.exitCode = 1; };
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Set Lister'); await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)');
  await page.waitForFunction(() => window.__rm && window.__rm.ind.scanResult(), null, { timeout: 120000 });
  const ids = await page.evaluate(async () => {
    const { game, music, R, exitInterior } = window.__rm; const prod = await import('/src/music/producers.js');
    game.state.finances.cash = 50000; if (R.interior) exitInterior();
    const bars = Array.from({ length: 16 }, (_, i) => `bar ${i} we in the building and the lights are on`);
    for (const [i, t] of ['One', 'Two', 'Three', 'Four', 'Five'].entries()) {
      const x = music.newSong(t, 'trap'); x.sections = [{ type: 'verse', bars }];
      const beat = prod.weeklyBeats(prod.producerRoster('houston')[0], 0)[0]; beat.id += t; music.buyBeat(beat); x.beatId = beat.id;
      game.state.needs.energy = 100; music.record(x, 'block'); music.releaseMusic({ type: 'single', title: t, songIds: [x.id], promo: 0 });
      x.stats.total = [500, 90000, 3000, 70000, 100][i];   // "Two" and "Four" are the hits
    }
    game.state.agent = { id: 'cousin', since: 0 };
    const shows = await import('/src/systems/shows.js'), st = await import('/src/ui/stageui.js');
    return { open: st.recommendSet({ venue: 'openmic' }), local: st.recommendSet({ venue: 'local' }), arena: st.recommendSet({ venue: 'arena' }), names: Object.fromEntries(game.state.music.songs.map((x) => [x.id, x.title])) };
  });
  const nm = (r) => r.ids.map((i) => ids.names[i]);
  ok(ids.open.n === 1 && nm(ids.open)[0] === 'Two', 'agent: open mic is 1 song, the biggest hit', nm(ids.open).join(','));
  ok(ids.local.n === 2 && nm(ids.local).join() === 'Two,Four', 'agent: local venue is 2 songs, the hits', nm(ids.local).join(','));
  ok(ids.arena.n === 4, 'agent: arena is 4 songs', nm(ids.arena).join(','));
  // book a show tonight at the local venue and open the set list
  await page.evaluate(async () => { const shows = await import('/src/systems/shows.js'), st = await import('/src/ui/stageui.js'), { cal, game } = window.__rm; game.state.career.fans = 5000; const r = shows.book('local', game.state.cityId, cal.dayIndex(), 12, [game.state.music.songs[0].id]); st.performShow(r.b || shows.tonight()); });
  await page.waitForSelector('[data-action="go"]');
  const txt = await page.textContent('#panel'); ok(/do 2 songs/.test(txt) && /Two/.test(txt), 'set list shows the agent tip', txt.match(/".*?"/)?.[0]);
  ok((await page.textContent('[data-action="go"]')).includes('2 songs'), 'agent set is pre-selected (2 songs)');
  // add three more: capped at 4
  for (const t of ['One', 'Three', 'Five']) { await page.evaluate((t) => { const it = [...document.querySelectorAll('#panel .item')].find((e) => e.textContent.includes(t)); it.querySelector('[data-action="tog"]').click(); }, t); await sleep(150); }
  ok((await page.textContent('[data-action="go"]')).includes('4 songs'), 'set is capped at 4 songs', await page.textContent('[data-action="go"]'));
  await page.click('[data-action="go"]'); await page.waitForSelector('#stage:not(.hidden)'); await sleep(1500);
  const info = await page.evaluate(() => window.__rm.concert());
  ok(info && info.kind === 'club' && info.crowd, '3D club stage with a crowd is on behind the highway', JSON.stringify(info));
  ok(await page.evaluate(() => document.body.classList.contains('onstage') && getComputedStyle(document.getElementById('hud')).visibility === 'hidden'), 'game HUD is hidden on stage');
  await page.screenshot({ path: '/tmp/claude-0/s/276319733315/scratchpad/stages/setlist-live.png' });
  for (let k = 0; k < 4; k++) { await page.click('#stQuit'); await page.waitForSelector('#stDone'); await page.click('#stDone'); await sleep(400); if (!(await page.evaluate(() => window.__stage && !window.__stage.A.done))) break; }
  await sleep(500);
  ok(!(await page.evaluate(() => window.__rm.concert())), 'stage closes after the show');
  ok(await page.evaluate(() => !document.body.classList.contains('onstage')), 'HUD is back after the show');
  const last = await page.evaluate(() => window.__rm.game.state.shows.history.slice(-1)[0]);
  ok(last && last.result && last.result.live, 'show settled as live', last && last.result && last.result.grade);
  ok(!errors.length, 'no errors', errors.join(' | '));
  console.log(process.exitCode ? 'SETLIST FAIL' : 'SETLIST DONE');
  await b.close();
})();
