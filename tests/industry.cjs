// Industry (node): scan, player rank, profiles, a year of weekly sims (releases, charts, news, beef), timing.
(async () => {
  const { game, newGameState, defaultAppearance } = await import('../src/core/state.js');
  const { bus } = await import('../src/core/events.js');
  const cal = await import('../src/systems/calendar.js');
  const music = await import('../src/systems/music.js');
  const ind = await import('../src/industry/industry.js');
  const P = await import('../src/industry/population.js');
  game.state = newGameState({ artistName: 'Test Rapper', age: 18, personality: 'hustler', genre: 'trap', appearance: defaultAppearance(), cityId: 'houston', homeType: 'apartment', cash: 600 });
  game.state.worldSeed = 4242; music.ensureMusic(); ind.ensureIndustry();
  let t = Date.now(); ind.scanNow(0); console.log('scan ms', Date.now() - t);
  console.log('player ranks at start', JSON.stringify(ind.playerRanks()));
  const showP = (name) => { const id = P.namedIdOf(name); const p = ind.profile(id); console.log(`${p.name}: ${p.tier} · ${p.genre} · age ${p.age} · ${p.hometown.city} · ML ${p.ml.toLocaleString()} · fans ${p.fans.toLocaleString()} · net $${p.netWorth.toLocaleString()} · ${p.label} · ${p.trajectory} · world #${p.ranks.world} rapper #${p.ranks.rapper ?? '-'} genre #${p.ranks.genre} · releases ${p.discography.length}`); };
  for (const n of ['T. Swizz', 'Jake', 'Pork the 3rd', 'Late Night Lemur', 'Multi-Pack', 'Ghost Alone', 'Anth']) showP(n);
  // Give the player some listeners and check the rank moves.
  game.state.career.monthlyListeners = 25000; console.log('player at 25k ML:', JSON.stringify(ind.playerRanks()));
  game.state.career.monthlyListeners = 0;
  // Simulate one year week by week (sim mode so no async scans), scanning every 13 weeks.
  t = Date.now(); let wt = 0;
  for (let wk = 1; wk <= 52; wk++) {
    game.simming = true; const t1 = Date.now(); cal.advance(7 * 1440); wt += Date.now() - t1; game.simming = false;
    if (wk % 13 === 0) ind.scanNow(wk);
  }
  console.log('52 weeks ms', Date.now() - t, 'weekly-only ms', wt);
  const I = game.state.industry;
  console.log('news', I.news.length, '| sample:'); for (const n of I.news.slice(-12)) console.log('  ', n.kind, n.text);
  console.log('Global Top 10:'); for (const e of ind.chartView('global').slice(0, 10)) console.log(`  ${e.pos}. ${e.title} — ${e.artist}${e.feat ? ' feat. ' + e.feat : ''} (${e.genre}) wk ${e.weeks} peak ${e.peak} prev ${e.prev} ${e.weekly.toLocaleString()}/wk`);
  console.log('Rap #1-3:', ind.chartView('rap').slice(0, 3).map((e) => `${e.title} — ${e.artist}`).join(' | '));
  console.log('Country #1:', ind.chartView('country')[0]?.title, '—', ind.chartView('country')[0]?.artist, '| Gospel #1:', ind.chartView('gospel')[0]?.artist);
  console.log('beefs', I.beefs.length, I.beefs.slice(-2).map((b) => b.events.map((e) => e.text).join(' / ')));
  console.log('hall', I.hall.slice(0, 3).map((h) => `${h.title} — ${h.artist} ${h.total.toLocaleString()}`));
  for (const k of ['listeners', 'wealth', 'rising', 'goat_rap', 'genre:slab', 'genre:country']) { const lb = ind.leaderboard(k); console.log(k, [...lb.ids.slice(0, 5)].map((id) => P.nameOf(id)).join(', ')); }
  console.log('quick search "late":', ind.quickSearch('late').map((id) => P.nameOf(id)).slice(0, 6));
  console.log('player rank history', I.me.slice(-2));
  console.log('state size KB', (JSON.stringify(game.state).length / 1024).toFixed(1), 'industry KB', (JSON.stringify(I).length / 1024).toFixed(1));
})();
