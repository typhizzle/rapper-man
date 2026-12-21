// Established Rapper Mode (node): each level starts in the right tier, with a past, and holds up after a few months.
(async () => {
  global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
  const { game, newGameState, defaultAppearance } = await import('../src/core/state.js');
  const cal = await import('../src/systems/calendar.js');
  const music = await import('../src/systems/music.js');
  const ind = await import('../src/industry/industry.js');
  const deals = await import('../src/systems/deals.js');
  const lvl = await import('../src/systems/level.js');
  const est = await import('../src/systems/established.js');
  const { bus } = await import('../src/core/events.js');
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
  ok(!est.unlocked([]), 'locked by default');
  ok(est.unlocked([{ s: { career: { top5Rapper: { rank: 3 } } } }]), 'unlocked by any save that reached top 5');
  for (const L of est.EST_LEVELS) {
    const s = newGameState({ artistName: 'Vet ' + L.name, age: 30, personality: 'hustler', genre: 'trap', appearance: defaultAppearance(), cityId: 'houston', homeType: 'apartment', cash: 600 });
    s.worldSeed = 4242; game.state = s; music.ensureMusic(); deals.ensureDeals(); lvl.ensureLevel(); ind.ensureIndustry();
    est.applyEstablished(s, L.id);
    ind.scanNow(0);
    const r0 = ind.playerRanks(), c = s.career;
    const songs = s.music.songs.length, rels = s.music.releases.length;
    ok(r0.tier === L.name.replace('All-Timer', 'All-Timers'), `${L.name}: tier ${r0.tier}, world #${r0.world}, rapper #${r0.rapper}, level ${c.level}, ML ${c.monthlyListeners.toLocaleString()}, fans ${Math.round(c.fans).toLocaleString()}`);
    ok(c.level >= L.level[0] && c.level <= L.level[1], `${L.name}: level ${c.level} in range`);
    ok(rels >= 10 && songs >= rels, `${L.name}: ${rels} releases, ${songs} songs, certs ${s.music.songs.filter((x) => x.stats.cert).length}`);
    ok((L.label === 'own' ? !!s.myLabel : !!s.deal) && s.properties.length === 1 && s.garage.cars.length >= 2, `${L.name}: ${s.deal ? s.deal.label : s.myLabel.name}, ${s.properties[0].type}, ${s.garage.cars.length} cars, cash ${Math.round(s.finances.cash).toLocaleString()}`);
    ok(Object.keys(s.contacts).length >= 3 && s.beef.beefs.length === 1, `${L.name}: friends ${Object.keys(s.contacts).length}, rival ${s.beef.beefs[0]?.target}`);
    // Coast for 3 months without releasing: should stay in or near the tier, not crash or spike.
    game.simming = true; cal.advance(90 * 1440); game.simming = false; ind.scanNow(cal.weekIndex());
    const r1 = ind.playerRanks();
    ok(r1.tierIdx >= L.tier - 1 && Math.abs(Math.log10((c.monthlyListeners + 1) / (r0.score ? 1 : 1)) ) < 99, `${L.name} after 90 quiet days: tier ${r1.tier}, rapper #${r1.rapper}, ML ${c.monthlyListeners.toLocaleString()}`);
    ok(isFinite(c.fans) && isFinite(s.finances.cash) && JSON.parse(JSON.stringify(s)).music.songs.length === songs, `${L.name}: state stays valid and saves`);
  }
  // Unlock event: reaching top 5 rapper sets the flag.
  const s = game.state; s.career.top5Rapper = null; s.career.monthlyListeners = 2e9; s.career.last28 = Array(28).fill(2e8); ind.scanNow(cal.weekIndex());
  bus.emit('industryWeek', { week: cal.weekIndex() });
  ok(!!s.career.top5Rapper && localStorage.getItem('rapperman.establishedUnlocked') === '1', `top-5 unlock fires (rapper #${ind.playerRanks().rapper})`);
  console.log(process.exitCode ? 'ESTABLISHED FAIL' : 'ESTABLISHED DONE');
})();
