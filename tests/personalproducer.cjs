// Personal producer (node): must know them first, weekly retainer, free custom beats, chemistry, quitting when broke.
(async () => {
  const { game, newGameState, defaultAppearance } = await import('../src/core/state.js');
  const cal = await import('../src/systems/calendar.js');
  const music = await import('../src/systems/music.js');
  const ind = await import('../src/industry/industry.js');
  const deals = await import('../src/systems/deals.js'); const lvl = await import('../src/systems/level.js');
  const crew = await import('../src/systems/personalproducer.js');
  const { producerRoster } = await import('../src/music/producers.js');
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
  game.state = newGameState({ artistName: 'Crew Test', age: 20, personality: 'hustler', genre: 'trap', appearance: defaultAppearance(), cityId: 'houston', homeType: 'apartment', cash: 5000 });
  game.state.worldSeed = 99; music.ensureMusic(); deals.ensureDeals(); lvl.ensureLevel(); ind.ensureIndustry();
  const p = producerRoster('houston').find((q) => q.tier === 'local' && !q.rapper), star = producerRoster('houston').find((q) => q.tier === 'star');
  ok(!crew.canHire(p).ok, 'can\'t hire a producer you\'ve never bought from: ' + crew.canHire(p).msg);
  ok(!crew.canHire(star).ok, 'superstar refuses an unknown: ' + crew.canHire(star).msg);
  const b0 = (await import('../src/music/producers.js')).weeklyBeats(p, 0)[0]; ok(music.buyBeat(b0).ok, 'bought one beat from ' + p.name);
  const cash0 = game.state.finances.cash, fee = crew.retainerOf(p);
  const h = crew.hire(p); ok(h.ok && game.state.finances.cash === cash0 - fee, h.msg);
  const a = crew.makeBeat('trap', 'dark', 140), b = crew.makeBeat('trap', 'hype', 145), c = crew.makeBeat('trap', 'hype', 150);
  ok(a.ok && b.ok && !c.ok, `2 free beats a week (3rd: ${c.msg})`);
  ok(a.beat.quality > p.quality - 0.06 && a.beat.price === 0, `beat quality ${a.beat.quality.toFixed(2)} vs producer ${p.quality.toFixed(2)}, free`);
  // Release a song on their beat -> chemistry
  const x = music.newSong('Crew Song', 'trap'); x.beatId = a.beat.id; x.sections[0].bars = Array(16).fill('we in the booth with the crew every night no stopping'); x.recorded = { studio: 'home' }; x.quality = 0.6;
  music.releaseMusic({ type: 'single', title: 'Crew Song', songIds: [x.id], promo: 0 });
  ok(crew.current().chem === 1, 'chemistry rises after releasing on their beat');
  // Next week: retainer charged, beats refill
  const before = game.state.finances.cash; game.simming = true; cal.advance(7 * 1440); game.simming = false;
  ok(crew.current() && crew.current().left === 2, `beats refill weekly (cash ${Math.round(before)} -> ${Math.round(game.state.finances.cash)})`);
  // Broke: they quit
  game.state.finances.cash = 0; game.simming = true; cal.advance(7 * 1440); game.simming = false;
  ok(!crew.current() && game.state.music.beats.some((q) => q.personal), 'they quit when you can\'t pay, and you keep the beats');
  ok(JSON.parse(JSON.stringify(game.state)).music.beats.length === game.state.music.beats.length, 'saves cleanly');
  console.log(process.exitCode ? 'CREW FAIL' : 'CREW DONE');
})();
