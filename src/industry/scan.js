// One full pass over all 12,559,999 NPC artists for a given week. Runs in a Web Worker when the
// browser allows it (no stutter), otherwise in small chunks between frames. Produces:
//  - the top 300,000 by current popularity (exact, sorted)
//  - every rapper sorted (exact rapper and rap-genre ranks)
//  - a fine histogram of all scores (worldwide rank of anyone outside the top 300k, to within a bin)
//  - per-genre histograms for non-rap genre ranks
//  - an exact count of artists above the player's score at scan time
//  - every artist with a legacy of Well-Known+ (for career-tier counts and the all-time rankings)
import * as P from './population.js';

export const HIST_BINS = 100_001;            // 0.001 score resolution
export const GENRE_BINS = 10_001;            // 0.01 resolution
export const NR_GENRES = ['pop_music', 'rnb', 'country', 'rock', 'electronic', 'gospel', 'kpop'];

export function* scanSteps(params, chunk = 250_000) {
  const { seed, week, boosts = [], ach = [], playerScore = 0, cutoffGuess = 40, rawQ = null, dispQ = null, killed = [] } = params;
  P.KILLED.clear(); for (const [id, w, cause] of killed) P.KILLED.set(+id, { w, cause });
  const map = P.makeMap(rawQ, dispQ);
  const W = P.createWorld(seed);
  const N = P.NPC_COUNT;
  const bIds = boosts.map((b) => b[0]), bMap = new Map(boosts), aMap = new Map(ach);
  const special = [...new Set([...bIds, ...aMap.keys()])].sort((a, b) => a - b);
  const hist = new Uint32Array(HIST_BINS), rawHist = new Uint32Array(HIST_BINS);
  const gHist = NR_GENRES.map(() => new Uint32Array(GENRE_BINS));
  const rapCount = P.RAP_COUNT;
  const rapIds = new Int32Array(rapCount), rapScores = new Float32Array(rapCount), rapLegacy = new Float32Array(rapCount);
  let rapN = 0;
  let candIds = new Int32Array(600_000), candScores = new Float32Array(600_000), candN = 0;
  const legends = [];                        // [id, legacy, score]
  const rapTiers = new Uint32Array(9), allTiers = new Uint32Array(9);
  let above = 0, dead = 0, sp = 0;
  for (let id0 = 0; id0 < N; id0 += chunk) {
    const end = Math.min(N, id0 + chunk);
    for (let id = id0; id < end; id++) {
      const pl = P.plan(W, id);
      const raw = P.baseScore(W, id, week, pl); let s = map(raw), a = 0;
      if (sp < special.length && special[sp] === id) { s = Math.max(0, Math.min(99.9, s + (bMap.get(id) || 0))); a = aMap.get(id) || 0; sp++; }
      const L = P.legacyBase(W, id, week, s, pl, a, map);
      const rb = Math.round(raw * 1000); rawHist[rb < 0 ? 0 : rb >= HIST_BINS ? HIST_BINS - 1 : rb]++;
      const bin = Math.round(s * 1000); hist[bin < 0 ? 0 : bin >= HIST_BINS ? HIST_BINS - 1 : bin]++;
      if (s > playerScore) above++;
      const t = P.tierIndexOf(L); allTiers[t]++;
      if (P.isDead(pl, week)) dead++;
      if (P.isRapper(id)) { rapIds[rapN] = id; rapScores[rapN] = s; rapLegacy[rapN] = L; rapN++; rapTiers[t]++; }
      else { const g = P.genreOf(W, id), gi = NR_GENRES.indexOf(g); if (gi >= 0) gHist[gi][Math.min(GENRE_BINS - 1, Math.round(s * 100))]++; }
      if (s >= cutoffGuess) {
        if (candN === candIds.length) { const ni = new Int32Array(candN * 2), ns = new Float32Array(candN * 2); ni.set(candIds); ns.set(candScores); candIds = ni; candScores = ns; }
        candIds[candN] = id; candScores[candN] = s; candN++;
      }
      if (L >= P.BANDS[4]) legends.push([id, L, s]);
    }
    yield end / N;
  }
  // Too few candidates (the guess was too high): report so the caller rescans with a lower guess.
  if (candN < P.VISIBLE) { return { retry: true, cutoffGuess: Math.max(0, cutoffGuess - 6) }; }
  const order = new Uint32Array(candN); for (let i = 0; i < candN; i++) order[i] = i;
  order.sort((a, b) => candScores[b] - candScores[a] || candIds[a] - candIds[b]);
  const top = new Int32Array(P.VISIBLE), topScores = new Float32Array(P.VISIBLE);
  for (let i = 0; i < P.VISIBLE; i++) { top[i] = candIds[order[i]]; topScores[i] = candScores[order[i]]; }
  const ro = new Uint32Array(rapN); for (let i = 0; i < rapN; i++) ro[i] = i;
  ro.sort((a, b) => rapScores[b] - rapScores[a] || rapIds[a] - rapIds[b]);
  const rapSorted = new Int32Array(rapN), rapSortedScores = new Float32Array(rapN), rapSortedLegacy = new Float32Array(rapN);
  for (let i = 0; i < rapN; i++) { rapSorted[i] = rapIds[ro[i]]; rapSortedScores[i] = rapScores[ro[i]]; rapSortedLegacy[i] = rapLegacy[ro[i]]; }
  // Raw score at each MAP_RANK (from the raw histogram, descending), for the next relative-popularity map.
  const rawAtRanks = []; { let acc = 0, k = 0; for (let b = HIST_BINS - 1; b >= 0 && k < P.MAP_RANKS.length; b--) { acc += rawHist[b]; while (k < P.MAP_RANKS.length && acc >= P.MAP_RANKS[k]) { rawAtRanks.push(b / 1000); k++; } } while (rawAtRanks.length < P.MAP_RANKS.length) rawAtRanks.push(0); }
  const dispAtRanks = []; { let acc = 0, k = 0; for (let b = HIST_BINS - 1; b >= 0 && k < P.MAP_RANKS.length; b--) { acc += hist[b]; while (k < P.MAP_RANKS.length && acc >= P.MAP_RANKS[k]) { dispAtRanks.push(b / 1000); k++; } } while (dispAtRanks.length < P.MAP_RANKS.length) dispAtRanks.push(0); }
  legends.sort((a, b) => b[1] - a[1]);
  const lg = legends.slice(0, 20_000);
  return {
    week, seed, top, topScores, cutoff: topScores[P.VISIBLE - 1], hist, gHist, rapSorted, rapSortedScores, rapSortedLegacy,
    legendIds: Int32Array.from(lg.map((x) => x[0])), legendLegacy: Float32Array.from(lg.map((x) => x[1])), legendScores: Float32Array.from(lg.map((x) => x[2])),
    rapTiers, allTiers, playerScore, playerAbove: above, dead, candCount: candN, rawAtRanks, dispAtRanks,
  };
}
// Run a whole scan synchronously (tests / workers).
export function scanAll(params, onProgress) {
  let p = params;
  for (;;) {
    const it = scanSteps(p); let r;
    while (!(r = it.next()).done) onProgress && onProgress(r.value);
    if (r.value.retry) { p = { ...p, cutoffGuess: r.value.cutoffGuess }; continue; }
    return r.value;
  }
}
export const transferList = (r) => [r.top, r.topScores, r.hist, ...r.gHist, r.rapSorted, r.rapSortedScores, r.rapSortedLegacy, r.legendIds, r.legendLegacy, r.legendScores, r.rapTiers, r.allTiers].map((a) => a.buffer);
