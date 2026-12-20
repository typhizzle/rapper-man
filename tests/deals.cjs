// Deals, agents, features and Rapper Level (node).
(async () => {
  const { game, newGameState, defaultAppearance } = await import('../src/core/state.js');
  const cal = await import('../src/systems/calendar.js');
  const music = await import('../src/systems/music.js');
  const ind = await import('../src/industry/industry.js');
  const deals = await import('../src/systems/deals.js');
  const agents = await import('../src/systems/agents.js');
  const lvl = await import('../src/systems/level.js');
  const P = await import('../src/industry/population.js');
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
  // Level curve matches the owner's guide.
  const curve = [[15, 40], [45, 65], [85, 80], [145, 85], [215, 90], [315, 95], [345, 96]];
  for (const [xp, L] of curve) ok(lvl.levelFromXp(xp) === L, `${xp} XP -> level ${lvl.levelFromXp(xp)} (want ${L})`);
  ok(lvl.levelFromXp(1e6) === 100 && lvl.levelFromXp(0) === 1, 'level range 1..100');
  game.state = newGameState({ artistName: 'Test Rapper', age: 18, personality: 'hustler', genre: 'trap', appearance: defaultAppearance(), cityId: 'houston', homeType: 'apartment', cash: 600 });
  game.state.worldSeed = 777; music.ensureMusic(); ind.ensureIndustry(); deals.ensureDeals(); lvl.ensureLevel();
  ind.scanNow(0);
  ok(lvl.level() === 1, 'player starts at level 1');
  // NPC levels follow tier rules.
  let bad = 0, goatMin = 99, ugMax = 0;
  for (const id of P.NAMED_IDS()) { const p = ind.profile(id); if (p.level >= 100) bad++; if (p.tier === 'GOAT') goatMin = Math.min(goatMin, p.level); else if (p.level >= 96) bad++; if (p.tier === 'Underground') ugMax = Math.max(ugMax, p.level); }
  const lb = ind.leaderboard('rappers'); for (const id of lb.ids.slice(0, 3000)) { const p = ind.profile(id); if (p.level >= 100 || (p.tier !== 'GOAT' && p.level >= 96)) bad++; }
  ok(bad === 0 && goatMin >= 96 && ugMax <= 65, `NPC levels: GOAT min ${goatMin}, Underground max ${ugMax}, violations ${bad}`);
  console.log('sample levels:', ['Jontay Best', 'Tractor Scoot', 'King Chiefer', 'Ice Slice', 'Late Night Lemur', 'Pork the 3rd', 'T. Swizz'].map((n) => { const p = ind.profile(P.namedIdOf(n)); return `${n} ${p.tier} L${p.level} [${[p.genre, ...p.secondary].join('/')}]`; }).join(' | '));
  // Make and release 15 average songs, sim, check level ~40.
  const songs = [];
  for (let i = 0; i < 15; i++) { const x = music.newSong('Song ' + i, 'trap'); x.sections[0].bars = Array(16).fill('we really out here grinding every single day no lie'); x.recorded = { studio: 'home' }; x.quality = 0.45 + (i % 5) * 0.05; x.status = 'recorded'; songs.push(x); }
  for (const x of songs) { const r = music.releaseMusic({ type: 'single', title: x.title, songIds: [x.id], promo: 0 }); if (!r.ok) { console.log('release failed', r.msg); break; } game.simming = true; cal.advance(7 * 1440); game.simming = false; }
  game.simming = true; cal.advance(40 * 1440); game.simming = false;
  console.log('after 15 singles: level', lvl.level(), 'xp', game.state.career.xp.toFixed(1), 'ML', game.state.career.monthlyListeners);
  ok(lvl.level() >= 30 && lvl.level() <= 50, 'about level 40 after 15 average songs');
  // Agents.
  ok(agents.hire('cousin').ok, 'hire cousin as agent');
  ok(!agents.hire('apex').ok, 'top agency refuses an unknown');
  ok(Math.abs(agents.takeCut(100) - 95) < 1e-9, 'agent takes 5%');
  // Offers / counter / sign.
  game.state.career.monthlyListeners = 60000;
  const L = (await import('../src/data/labels.js')).LABELS.find((l) => l.size === 'mid');
  const { Rng } = await import('../src/core/rng.js');
  const o = deals.makeOffer(L, new Rng('t')); game.state.offers.push(o);
  const c = deals.counter(o.id, { advance: o.advance * 1.1, royalty: o.royalty, masters: o.masters }); console.log('counter:', c.msg);
  if (game.state.offers.length) { const cash = game.state.finances.cash, r = deals.sign(game.state.offers[0].id); ok(r.ok && game.state.finances.cash > cash, 'signed: ' + r.msg); }
  // Feature quote on someone big vs small.
  const big = deals.featureQuote(P.namedIdOf('Jake')), small = deals.featureQuote(P.namedIdOf('Pork the 3rd'));
  ok(big.can && small.can && big.p < small.p, `feature odds Jake ${big.p.toFixed(3)} < Pork ${small.p.toFixed(3)}; fee Jake $${big.fee}`);
  const dead = deals.featureQuote(P.namedIdOf('Multi-Pack')); ok(!dead.can, 'deceased artist cannot feature');
})();
