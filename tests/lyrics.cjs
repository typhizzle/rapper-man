// Lyrics scoring sanity: crafted bars should beat filler and word-count padding.
const zlib = require('zlib'), fs = require('fs');
(async () => {
  (await import('../src/music/phonetics.js')).loadDictFromText(zlib.gunzipSync(fs.readFileSync(__dirname + '/../assets/cmu.bin')).toString());
  const { evaluate } = await import('../src/music/lyrics.js');
  const good = [
    { type: 'verse', bars: [
      'Mama worked the night shift, I was raised by the streetlights',
      'Counting every dollar like it might not reach twice',
      'Back in ninety-nine we had a mattress on the floor',
      'Now I write my life down and they knocking on my door',
      'Teacher said I talk too much, I turned it into rhyme',
      'Every detention was a session, I was serving time',
      'Brother caught a case, so I promised I would change',
      'Took the pain and the rain and put it all in a frame',
      'Third Ward summers, sweating through a borrowed tee',
      'Every cypher at the corner was a college degree',
      'I remember when the lights cut, we still had a show',
      'Candles on the table, little cousins in a row',
      'Now the city know my name and the radio play it',
      'Everything I used to pray for, now I finally say it',
      'If you never had a dream, then you never had a reason',
      'I been planting through the winter, now it\'s finally my season'] },
    { type: 'hook', bars: ['From the bottom of the block to the top of the sky', 'Never let them tell you that you can\'t fly', 'From the bottom of the block, yeah we doing it right', 'Turn the whole city up tonight'] },
  ];
  const filler = [{ type: 'verse', bars: Array.from({ length: 16 }, () => 'yeah yeah money money money cash bands bands bands bands') }];
  const padded = [{ type: 'verse', bars: Array.from({ length: 16 }, (_, i) => `the cat sat on a table with a ${['lamp','car','dog','phone','book','chair','plate','shoe'][i%8]} and some other things here today`) }];
  for (const [name, s] of [['crafted', good], ['filler', filler], ['padded (long, no rhymes)', padded]]) { const r = evaluate(s, 'lyricist'); console.log(name.padEnd(26), 'total', r.total, '| words', r.words, '| rhyme', r.rhyming, 'flow', r.flow, 'orig', r.originality, 'play', r.wordplay, 'story', r.storytelling, 'struct', r.structure, 'fit', r.genreFit, 'replay', r.replay); }
  const orange = evaluate([{ type: 'verse', bars: ['I got a bag of orange', 'Squeaking like a door hinge', 'Every night I pour it', 'Champion, I score it', 'Stubborn like a Taurus', 'Fresh like the Mandalorian', 'Feeding all my four hens', 'Coming with a pour binge'] }], 'meme');
  console.log('orange bars:', orange.barRhymes.map((r, i) => r ? `${i + 1}:${r.type}${r.syl > 1 ? '×' + r.syl : ''}->${r.with + 1}` : `${i + 1}:none`).join('  '), '| rhyming', orange.rhyming);
  const c = evaluate([{ type: 'verse', bars: ['I praise the Lord every morning I rise', 'Jesus gave me grace when I opened my eyes'] }], 'christian');
  const cp = evaluate([{ type: 'verse', bars: ['I praise the Lord every morning I rise', 'shit fuck damn when I opened my eyes'] }], 'christian');
  console.log('christian clean fit', c.genreFit, '| with profanity', cp.genreFit);
})();
