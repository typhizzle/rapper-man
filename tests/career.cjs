// Career loop without a browser: write -> beat -> record -> release -> sim. Checks numbers stay believable.
const zlib = require('zlib'), fs = require('fs');
(async () => {
  const { game, newGameState, defaultAppearance } = await import('../src/core/state.js');
  const music = await import('../src/systems/music.js'); const sim = await import('../src/systems/sim.js');
  const prod = await import('../src/music/producers.js'); await import('../src/systems/economy.js');
  const verse = ['Mama worked the night shift, I was raised by the streetlights', 'Counting every dollar like it might not reach twice', 'Back in ninety-nine we had a mattress on the floor', 'Now I write my life down and they knocking on my door', 'Teacher said I talk too much, I turned it into rhyme', 'Every detention was a session, I was serving time', 'Brother caught a case, so I promised I would change', 'Took the pain and the rain and put it all in a frame', 'Third Ward summers, sweating through a borrowed tee', 'Every cypher at the corner was a college degree', 'I remember when the lights cut, we still had a show', 'Candles on the table, little cousins in a row', 'Now the city know my name and the radio play it', 'Everything I used to pray for, now I finally say it', 'If you never had a dream, then you never had a reason', "I been planting through the winter, now it's finally my season"];
  const hook = ['From the bottom of the block to the top of the sky', "Never let them tell you that you can't fly", 'From the bottom of the block, yeah we doing it right', 'Turn the whole city up tonight'];
  for (const [label, bars, beatTier] of [['good song, local beat', verse, 'local'], ['lazy song, free beat', Array.from({ length: 16 }, (_, i) => `yeah money cash bands ${i} ok go`), 'free']]) {
    game.state = newGameState({ artistName: 'Test', age: 18, personality: 'hustler', genre: 'lyricist', appearance: defaultAppearance(), cityId: 'houston', homeType: 'apartment', cash: 2000 });
    music.ensureMusic();
    const x = music.newSong('Test Song', 'lyricist'); x.sections = [{ type: 'verse', bars }, { type: 'hook', bars: label.startsWith('good') ? hook : [] }];
    const beat = beatTier === 'free' ? prod.freeBeats(0, 'lyricist')[0] : prod.weeklyBeats(prod.producerRoster('houston')[0], 0)[0];
    console.log(label, '| beat', beat.name, 'q', beat.quality, music.buyBeat(beat).msg); x.beatId = beat.id;
    console.log('  record:', music.record(x, 'block').msg);
    console.log('  release:', music.releaseMusic({ type: 'single', title: x.title, songIds: [x.id], promo: 50 }).msg);
    const res = sim.simDays(90, 'rest');
    const c = game.state.career, st = x.stats;
    console.log(`  after 90 days: traj=${st.traj} day1=${st.day1} week1=${st.week1} month1=${st.month1} total=${st.total} | fans=${Math.round(c.fans)} followers=${c.followers} listeners=${c.monthlyListeners} pop=${c.popularity} | royalties=$${c.revenue.toFixed(2)} cash change=$${res.cash.toFixed(0)} | tier=${music.careerTier()}`);
    console.log('  critic', st.criticRec, 'fans', st.fanRec, 'playlists', st.playlists.map((p) => p.name).join(', ') || 'none', '| sim log:', res.log.slice(0, 3).join(' / '));
  }
  // Trajectory spread over many releases of the same quality (shouldn't always succeed)
  const tally = {}; for (let i = 0; i < 400; i++) { game.state = newGameState({ artistName: 'T' + i, age: 18, personality: 'hustler', genre: 'trap', appearance: defaultAppearance(), cityId: 'houston', homeType: 'apartment', cash: 9999 }); game.state.worldSeed = 'seed' + i; music.ensureMusic(); const x = music.newSong('S', 'trap'); x.recorded = { day: 0 }; x.quality = 0.6; x.lyrics = { words: 120 }; const r = music.releaseMusic({ type: 'single', title: 'S', songIds: [x.id], promo: 0 }); tally[x.stats.traj] = (tally[x.stats.traj] || 0) + 1; }
  console.log('trajectories for 400 quality-60 singles:', JSON.stringify(tally));
})();
