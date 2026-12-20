// Population checks (node): unique names, tier counts at start, owner lists on top, careers move, speed.
(async () => {
  const P = await import('../src/industry/population.js');
  const t0 = Date.now();
  const W = P.createWorld(12345);
  // 1) Tier counts at week 0 for rappers, and the owner's lists at the top of their tiers.
  const tierCount = new Array(9).fill(0); const nonrapTier = new Array(9).fill(0);
  const scores = new Float32Array(P.NPC_COUNT);
  for (let id = 0; id < P.NPC_COUNT; id++) {
    const pl = P.plan(W, id); const s = P.baseScore(W, id, 0, pl); const L = P.legacyBase(W, id, 0, s, pl);
    scores[id] = s;
    (P.isRapper(id) ? tierCount : nonrapTier)[P.tierIndexOf(L)]++;
  }
  console.log('scan ms', Date.now() - t0);
  console.log('rapper tiers', tierCount.join(' '), 'sum', tierCount.reduce((a, b) => a + b));
  console.log('non-rap tiers', nonrapTier.join(' '));
  // 2) top 15 current overall
  const idx = Array.from({ length: 300 }, (_, i) => i);
  const top = []; for (let id = 0; id < P.NPC_COUNT; id++) { if (scores[id] > 90) top.push(id); }
  top.sort((a, b) => scores[b] - scores[a]);
  console.log('top current:', top.slice(0, 16).map((id) => `${P.nameOf(id)} ${scores[id].toFixed(1)}`).join(' | '));
  // 3) names unique: hash all names into a typed array and look for duplicates
  const t1 = Date.now(); const hs = new Float64Array(P.NPC_COUNT);
  const fnv = (s) => { let a = 2166136261, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0) * 4294967296 + (b >>> 0); };
  for (let id = 0; id < P.NPC_COUNT; id++) hs[id] = fnv(P.nameOf(id));
  hs.sort(); let dup = 0; for (let i = 1; i < hs.length; i++) if (hs[i] === hs[i - 1]) dup++;
  console.log('names', P.NPC_COUNT, 'duplicates', dup, 'ms', Date.now() - t1);
  const sample = [0, 5, 61, 62, 67, 68, 1000, 50000, 142000, 143100, 200000, 5e6, 12e6].map((id) => `${id}:${P.nameOf(id)} (${P.genreOf(W, id)}, ${P.typeOf(id)}, ${P.genderOf(id)}, ${P.hometownOf(id).city})`);
  console.log(sample.join('\n'));
  // 4) tier movement over 15 years for rappers (sampled every 1 in 7)
  for (const yrs of [1, 3, 5, 10, 15]) {
    const w = yrs * 52, c = new Array(9).fill(0); let dead = 0;
    for (let id = 0; id < P.NPC_COUNT; id++) { if (!P.isRapper(id)) continue; const pl = P.plan(W, id); const s = P.baseScore(W, id, w, pl); c[P.tierIndexOf(P.legacyBase(W, id, w, s, pl))]++; if (P.isDead(pl, w)) dead++; }
    console.log(`year ${yrs}: rapper tiers`, c.join(' '), 'dead', dead);
  }
  // Same world in a new save: names same, order differs
  const W2 = P.createWorld(999);
  console.log('save2 genre of id 70000:', P.genreOf(W, 70000), '->', P.genreOf(W2, 70000), '| name same:', P.nameOf(70000));
})();
