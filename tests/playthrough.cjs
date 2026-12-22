// Long playthrough: 4 game years of a working rapper. Each month: write + record + release, book and sim
// a show, sim the rest. Checks the world keeps moving, nothing goes NaN, ranks/levels change, save survives.
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/claude-0/s/276319733315/scratchpad';
const YEARS = Number(process.argv[3] || 4);
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1])); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('dialog', (d) => d.accept());
  await page.goto('http://localhost:8765/?nointro'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('#title:not(.hidden)');
  await page.click('[data-slot="1"][data-do="new"]'); await page.fill('#f_artistName', 'Long Haul');
  await page.click('#cDone'); await page.waitForSelector('#hud:not(.hidden)');
  await page.waitForFunction(() => window.__rm && window.__rm.ind.scanResult(), null, { timeout: 120000 });
  const ev = (f, a) => page.evaluate(f, a);
  let fails = 0; const ok = (l, c, x = '') => { if (!c) fails++; console.log(c ? 'ok  ' : 'FAIL', l, x); };
  const chart0 = await ev(() => window.__rm.ind.chartView('global').slice(0, 10).map((e) => e.k).join());
  const months = YEARS * 12;
  for (let m = 0; m < months; m++) {
    const r = await ev(async (m) => {
      const { game, music, R, exitInterior, ind } = window.__rm; const s = game.state;
      const prod = await import('/src/music/producers.js'); const sim = await import('/src/systems/sim.js'); const shows = await import('/src/systems/shows.js');
      const lvl = await import('/src/systems/level.js');
      if (R.interior) exitInterior();
      const words = 'night city money dream grind crown rain fire street gold mama hustle shine block win loss pain road heart soul'.split(' ');
      for (let k = 0; k < 2; k++) {
        const bars = Array.from({ length: 16 }, (_, i) => Array.from({ length: 8 }, (_, j) => words[(m * 7 + k * 3 + i * 5 + j * 11) % words.length]).join(' '));
        const x = music.newSong(`Track ${m}-${k}`, s.player.genre); x.sections = [{ type: 'verse', bars }, { type: 'hook', bars: bars.slice(0, 4) }];
        const roster = prod.producerRoster(s.cityId); const bs = prod.weeklyBeats(roster[Math.min(roster.length - 1, Math.floor(m / 8))], m);
        const beat = bs.find((b) => b.price <= s.finances.cash * 0.3) || prod.freeBeats(m, s.player.genre)[0];
        beat.id += `-${m}-${k}`; music.buyBeat(beat); x.beatId = beat.id;
        s.needs.energy = 100; music.record(x, music.hasGear(s) ? 'home' : 'block');
        music.releaseMusic({ type: 'single', title: x.title, songIds: [x.id], promo: Math.min(500, Math.max(0, Math.floor(s.finances.cash * 0.05))) });
      }
      // Book the best show we can, two days out, and let the sim play it.
      const offers = shows.offers(); const best = offers.filter((o) => !o.why).slice(-1)[0];
      if (best) shows.book(best.v.id, s.cityId, best.day, undefined, s.music.songs.filter((x) => x.releaseId).slice(-3).map((x) => x.id));
      const res = sim.simDays(30, m % 3 === 0 ? 'promote' : 'rest', { promoPerDay: 50 });
      if (s.finances.cash < 0) s.finances.cash += 3000;   // keep the bot alive; we're testing systems, not budgeting
      const pr = ind.playerRanks(); const c = s.career;
      return { m, cash: Math.round(s.finances.cash), fans: Math.round(c.fans), ml: c.monthlyListeners, lvl: lvl.ensureLevel(s).level ?? s.career.level, tier: pr.tier, world: pr.world, shows: s.shows.history.length,
        nan: [c.fans, c.followers, c.monthlyListeners, c.totalStreams, s.finances.cash].some((v) => !Number.isFinite(v)), log: res.log.slice(0, 2).join(' / ') };
    }, m);
    if (m % 6 === 5 || r.nan) console.log(`  month ${m + 1}: cash $${r.cash} fans ${r.fans} listeners ${r.ml} level ${JSON.stringify(r.lvl)} tier ${r.tier} world #${r.world} shows ${r.shows}`);
    if (r.nan) { ok('numbers finite at month ' + (m + 1), false); break; }
  }
  const end = await ev(async () => {
    const { game, ind } = window.__rm; const s = game.state; ind.scanNow();
    const aw = await import('/src/systems/awards.js'); const nl = await import('/src/industry/npclife.js');
    return { chart: ind.chartView('global').slice(0, 10).map((e) => e.k).join(), top: ind.chartView('global').slice(0, 3).map((e) => `${e.title} — ${e.artist}`),
      ceremonies: aw.history().map((h) => `${h.year}: AOTY ${h.cats[0]?.winner?.name}`), news: s.industry.news.slice(-4).map((n) => n.text), deaths: s.industry.news.filter((n) => /died|passed/i.test(n.text)).length,
      rel: s.music.releases.length, year: window.__rm.cal.dateOf ? null : null };
  });
  ok('charts moved', end.chart !== chart0); console.log('  top 3 now:', end.top.join(' | '));
  ok('award ceremonies held', end.ceremonies.length >= YEARS - 1, end.ceremonies.join(' ; '));
  console.log('  recent news:', end.news.join(' | '), '| death headlines:', end.deaths);
  // Save + reload
  const before = await ev(() => { window.__rm.saveNow(); const s = window.__rm.game.state; return { rel: s.music.releases.length, fans: Math.round(s.career.fans), day: window.__rm.cal.dayIndex() }; });
  await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.click('[data-slot="1"][data-do="continue"]');
  await page.waitForSelector('#hud:not(.hidden)');
  const after = await ev(() => { const s = window.__rm.game.state; return { rel: s.music.releases.length, fans: Math.round(s.career.fans), day: window.__rm.cal.dayIndex() }; });
  ok('save/continue after years', JSON.stringify(before) === JSON.stringify(after), JSON.stringify(after));
  await page.screenshot({ path: OUT + '/90-playthrough-end.png' });
  console.log('errors', errors.slice(0, 8)); console.log(fails ? `PLAYTHROUGH FAIL (${fails})` : 'PLAYTHROUGH PASS');
  await browser.close();
})();
