// The living music industry for one save, built on population.js.
//  - Keeps the sparse per-save state (boosts, achievements, charts, news, NPC beefs and collabs).
//  - Runs the weekly background scan of all 12.56M artists (Web Worker when possible).
//  - Every week the most relevant ~9,000 artists get a detailed simulation: releases, features,
//    label moves, beef, deaths, retirements, comebacks, breakouts, chart runs and achievements.
//    Everyone else keeps moving through the closed-form career model, so nobody is frozen.
//  - Answers ranks for anyone (the player included) against the whole population.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { weekIndex, dayIndex } from '../systems/calendar.js';
import * as P from './population.js';
import { h32, u01, gauss } from './hash.js';
import { scanSteps, scanAll, transferList, HIST_BINS, GENRE_BINS, NR_GENRES } from './scan.js';
import { LABELS } from '../data/labels.js';

export const CHARTS = [
  ['global', 'Global Top 100'], ['us', 'Billboard Hot 100'], ['rap', 'Top 100 Rap'], ['pop_music', 'Top 100 Pop'], ['country', 'Top 100 Country'],
  ['rnb', 'Top 100 R&B'], ['rock', 'Top 100 Rock'], ['electronic', 'Top 100 Electronic/Dance'], ['gospel', 'Top 100 Gospel'],
];
const MAX_NEWS = 220;

// ---------- state ----------
export function ensureIndustry(s = game.state) {
  if (!s.industry) s.industry = { v: 1, rawQ: null, dispQ: null, lastWeek: null, boosts: {}, ach: {}, news: [], charts: {}, chartStats: {}, collabs: {}, beefs: [], announced: {}, hall: [], halla: [], me: [], scanMeta: null, followed: [] };
  const I = s.industry;
  for (const k of ['boosts', 'ach', 'charts', 'chartStats', 'collabs', 'announced', 'killed']) I[k] ||= {};
  P.KILLED.clear(); for (const [id, v] of Object.entries(I.killed)) P.KILLED.set(+id, { w: v[0], cause: v[1] });
  for (const k of ['news', 'beefs', 'hall', 'halla', 'me', 'followed']) I[k] ||= [];
  const c = s.career; if (c) { if (c.legacy == null) c.legacy = 0; if (c.ach == null) c.ach = 0; }
  return I;
}
const C = { seed: null, W: null, plans: new Map(), scan: null, scanning: null, detailed: [], detailedSet: new Set(), aux: null, worker: null, workerOk: true, job: 0, progress: 0, lb: new Map() };
function reset() { const s = game.state; C.seed = s.worldSeed; C.W = P.createWorld(s.worldSeed); C.plans.clear(); C.scan = null; C.aux = null; C.lb.clear(); C.detailed = []; C.detailedSet = new Set(); C.job++; C.scanning = null; }
export function world() { const s = game.state; if (C.seed !== s.worldSeed || !C.W) reset(); return C.W; }
export const week = () => weekIndex();
function I() { return ensureIndustry(); }
let mapCache = { r: null, d: null, f: P.IDENTITY };
export function popMap() { const i = I(); if (mapCache.r !== i.rawQ || mapCache.d !== i.dispQ) mapCache = { r: i.rawQ, d: i.dispQ, f: P.makeMap(i.rawQ, i.dispQ) }; return mapCache.f; }
export function planOf(id) { world(); let p = C.plans.get(id); if (!p) { if (C.plans.size > 40000) C.plans.clear(); p = P.plan(C.W, id); C.plans.set(id, p); } return p; }
export function boostOf(id, w = week()) { const b = I().boosts[id]; if (!b) return 0; return b[0] * Math.exp(-Math.max(0, w - b[1]) / b[2]); }
export function addBoost(id, amt, tau = 10) { if (id == null || id < 0) return; const rv = game.state.rival; if (rv && rv.id === id) return bus.emit('rivalBoost', { amt }); const i = I(), w = week(); const cur = boostOf(id, w); i.boosts[id] = [Math.max(-20, Math.min(20, cur + amt)), w, tau]; }
export const achOf = (id) => I().ach[id] || 0;
export function addAch(id, pts) { if (id === 'player') { game.state.career.ach = (game.state.career.ach || 0) + pts; return; } const i = I(); i.ach[id] = Math.round(((i.ach[id] || 0) + pts) * 100) / 100; }
export function scoreOf(id, w = week()) { const W = world(), pl = planOf(id); return Math.max(0, Math.min(99.9, popMap()(P.baseScore(W, id, w, pl)) + boostOf(id, w))); }
export function legacyOf(id, w = week(), score = scoreOf(id, w)) { const rv = game.state.rival; return Math.max(rv && rv.id === id ? Math.min(rv.leg || 0, P.BANDS[7] - 0.05) : 0, P.legacyBase(world(), id, w, score, planOf(id), achOf(id), popMap())); }
export const tierIdxOf = (id, w = week()) => P.tierIndexOf(legacyOf(id, w));
export const isDeadNow = (id, w = week()) => P.isDead(planOf(id), w);
export const levelOf = (id, w = week()) => P.npcLevel(world(), id, legacyOf(id, w));

// ---------- player ----------
export function playerScore(s = game.state) { return P.scoreOfMl(s.career.monthlyListeners); }
export function playerLegacy(s = game.state) {
  const c = s.career; let L = (c.legacy || 0) + (c.ach || 0) * 0.5;
  if (c.everUnderground) L = Math.max(L, P.BANDS[1]);
  if ((c.ach || 0) < P.GOAT_ACH) L = Math.min(L, P.BANDS[8] - 0.05);
  if ((c.ach || 0) < P.AT_ACH) L = Math.min(L, P.BANDS[7] - 0.05);
  return L;
}
export const playerTierIdx = () => P.tierIndexOf(playerLegacy());
export const playerTierName = () => P.tierName(playerTierIdx());
function updatePlayerLegacy() {
  const c = game.state.career, sc = playerScore(); let L = c.legacy || 0;
  // Climbs at least 6 points a year, faster when your popularity is far above your tier (catch-up).
  const gap = sc - 2 - L;
  L = Math.max(L - P.LEGACY_DECAY[P.tierIndexOf(L)] / 52, Math.min(sc - 2, L + Math.max(6, gap * 0.7) / 52));
  c.legacy = Math.max(0, L);
  if (playerLegacy() >= P.BANDS[1]) c.everUnderground = true;
}

// ---------- scanning ----------
export const scanResult = () => (C.seed === game.state?.worldSeed ? C.scan : null);
export const scanProgress = () => C.progress;
export const scanBusy = () => !!C.scanning;
function scanParams(w) {
  const i = I();
  const boosts = Object.entries(i.boosts).map(([id, b]) => [+id, b[0] * Math.exp(-Math.max(0, w - b[1]) / b[2])]).filter(([, v]) => Math.abs(v) > 0.05);
  return { seed: game.state.worldSeed, week: w, boosts, ach: Object.entries(i.ach).map(([id, v]) => [+id, v]), playerScore: playerScore(), killed: Object.entries(i.killed || {}).map(([id, v]) => [+id, v[0], v[1]]), cutoffGuess: C.scan ? C.scan.cutoff - 3 : 38, rawQ: i.rawQ, dispQ: i.dispQ };
}
function accept(r) {
  if (!game.state || r.seed !== game.state.worldSeed) return;
  const i = I();
  C.scan = r; C.lb.clear(); C.progress = 1;
  // Fast lookups.
  const topIndex = new Map(); for (let k = 0; k < r.top.length; k++) topIndex.set(r.top[k], k);
  const rapIndex = new Map(); for (let k = 0; k < r.rapSorted.length; k++) rapIndex.set(r.rapSorted[k], k);
  // Suffix counts of the score histogram: how many artists are above a bin.
  const above = new Float64Array(HIST_BINS + 1); for (let b = HIST_BINS - 1; b >= 0; b--) above[b] = above[b + 1] + r.hist[b];
  const gAbove = r.gHist.map((h) => { const a = new Float64Array(GENRE_BINS + 1); for (let b = GENRE_BINS - 1; b >= 0; b--) a[b] = a[b + 1] + h[b]; return a; });
  // Rap genre ladders.
  const W = world(); const rapByGenre = {};
  for (let k = 0; k < r.rapSorted.length; k++) { const id = r.rapSorted[k], g = P.genreOf(W, id); (rapByGenre[g] ||= []).push(k); }
  const rapGenreIndex = new Map(); for (const g in rapByGenre) rapByGenre[g].forEach((k, j) => rapGenreIndex.set(r.rapSorted[k], j));
  C.aux = { topIndex, rapIndex, above, gAbove, rapByGenre, rapGenreIndex };
  if (!i.dispQ) i.dispQ = r.dispAtRanks;             // the shape of the industry at the first count is kept from then on
  i.rawQ = r.rawAtRanks;
  i.scanMeta = { week: r.week, cutoff: r.cutoff, playerScore: r.playerScore, playerAbove: r.playerAbove, rapTiers: [...r.rapTiers], allTiers: [...r.allTiers], dead: r.dead };
  rebuildDetailed();
  bus.emit('industryScan', { week: r.week });
}
export function requestScan(w = week()) {
  if (C.scanning) return C.scanning;
  world(); const job = ++C.job, params = scanParams(w); C.progress = 0;
  C.scanning = new Promise((resolve) => {
    const done = (r) => { if (job === C.job) { C.scanning = null; if (r) accept(r); } resolve(r); };
    const fallback = () => runChunked(params, job, done);
    if (C.workerOk && typeof Worker !== 'undefined') {
      try {
        const wk = C.worker || (C.worker = new Worker(new URL('./scanworker.js', import.meta.url), { type: 'module' }));
        let settled = false;
        const onMsg = (e) => {
          if (e.data.job !== job) return;
          if (e.data.progress != null) { C.progress = e.data.progress; return; }
          settled = true; wk.removeEventListener('message', onMsg);
          if (e.data.error) { console.warn('scan worker failed, using main thread', e.data.error); C.workerOk = false; fallback(); } else done(e.data.result);
        };
        wk.addEventListener('message', onMsg);
        wk.addEventListener('error', (ev) => { if (!settled) { settled = true; console.warn('scan worker unavailable', ev.message); C.workerOk = false; C.worker = null; fallback(); } }, { once: true });
        wk.postMessage({ job, params });
        return;
      } catch (e) { C.workerOk = false; }
    }
    fallback();
  });
  return C.scanning;
}
// Main-thread fallback: a few milliseconds of work per frame.
function runChunked(params, job, done) {
  let p = params, it = scanSteps(p, 20_000);
  const step = () => {
    if (job !== C.job) return done(null);
    const t0 = performance.now();
    while (performance.now() - t0 < 8) {
      const r = it.next();
      if (!r.done) { C.progress = r.value; continue; }
      if (r.value.retry) { p = { ...p, cutoffGuess: r.value.cutoffGuess }; it = scanSteps(p, 20_000); continue; }
      return done(r.value);
    }
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}
// Tests: count everything right now on this thread.
export function scanNow(w = week()) { world(); const r = scanAll(scanParams(w)); accept(r); return r; }

// ---------- ranks ----------
function countAbove(score) {
  const r = scanResult(); if (!r) return null;
  if (score >= r.cutoff) { let lo = 0, hi = r.topScores.length; while (lo < hi) { const m = (lo + hi) >> 1; if (r.topScores[m] > score) lo = m + 1; else hi = m; } return { n: lo, exact: true }; }
  const bin = Math.min(HIST_BINS - 1, Math.max(0, Math.round(score * 1000)));
  return { n: Math.round(C.aux.above[bin + 1] + r.hist[bin] * 0.5), exact: false };
}
export function playerRanks() {
  const s = game.state, sc = playerScore(), r = scanResult(), meta = I().scanMeta;
  const out = { score: sc, tier: playerTierName(), tierIdx: playerTierIdx(), world: null, worldExact: false, rapper: null, genre: null, counting: !r, asOfWeek: r ? r.week : meta?.week };
  if (r) {
    if (Math.abs(sc - r.playerScore) < 1e-6) { out.world = r.playerAbove + 1; out.worldExact = true; }
    else { const c = countAbove(sc); out.world = c.n + 1; out.worldExact = c.exact; }
    out.rapper = rankIn(r.rapSortedScores, sc) + 1;
    const g = s.player.genre, lad = C.aux.rapByGenre[g] || [];
    let lo = 0, hi = lad.length; while (lo < hi) { const m = (lo + hi) >> 1; if (r.rapSortedScores[lad[m]] > sc) lo = m + 1; else hi = m; } out.genre = lo + 1; out.genreTotal = lad.length + 1;
  } else if (meta) { out.world = meta.playerAbove + 1; out.stale = true; }
  out.outside = out.world ? Math.max(0, out.world - P.VISIBLE) : null;
  return out;
}
function rankIn(desc, v) { let lo = 0, hi = desc.length; while (lo < hi) { const m = (lo + hi) >> 1; if (desc[m] > v) lo = m + 1; else hi = m; } return lo; }
// Ranks for any NPC (as of the last count).
export function ranksOf(id) {
  const r = scanResult(); if (!r) return null;
  const W = world(), out = {};
  const ti = C.aux.topIndex.get(id);
  if (ti != null) { out.world = ti + 1; out.worldExact = true; }
  else { const sc = scoreOf(id, r.week); const c = countAbove(sc); out.world = c.n + 1; out.worldExact = c.exact; }
  if (P.isRapper(id)) { const k = C.aux.rapIndex.get(id); out.rapper = k + 1; out.genre = C.aux.rapGenreIndex.get(id) + 1; }
  else {
    const g = P.genreOf(W, id), gi = NR_GENRES.indexOf(g);
    if (ti != null) { let n = 0; for (let k = 0; k < ti; k++) if (!P.isRapper(r.top[k]) && P.genreOf(W, r.top[k]) === g) n++; out.genre = n + 1; out.genreExact = true; }
    else if (gi >= 0) { const sc = scoreOf(id, r.week), b = Math.min(GENRE_BINS - 1, Math.round(sc * 100)); out.genre = Math.round(C.aux.gAbove[gi][b + 1] + r.gHist[gi][b] * 0.5) + 1; }
  }
  return out;
}

// ---------- detailed set ----------
function rebuildDetailed() {
  const W = world(), ids = new Set(P.NAMED_IDS());
  const r = scanResult();
  if (r) {
    for (let k = 0; k < 6000; k++) ids.add(r.top[k]);
    for (let k = 0; k < 2500 && k < r.rapSorted.length; k++) ids.add(r.rapSorted[k]);
    const per = {}; for (let k = 0; k < r.top.length; k++) { const id = r.top[k]; if (P.isRapper(id)) continue; const g = P.genreOf(W, id); per[g] = (per[g] || 0) + 1; if (per[g] <= 300) ids.add(id); }
  } else {
    for (let pos = 0; pos < 2500; pos++) ids.add(P.rapperAtSlot(W, pos));
    for (let k = 1; k <= 6000; k++) ids.add(P.nonRapAtRank(W, k));
  }
  for (const id of I().followed) ids.add(id);
  C.detailed = [...ids].filter((x) => x >= 0); C.detailedSet = new Set(C.detailed);
}
export function detailedIds() { world(); if (!C.detailed.length) rebuildDetailed(); return C.detailed; }

// ---------- discography (deterministic per save) ----------
// Song-title words: a shared pool plus words that only fit certain genres (a country singer
// shouldn't drop "Memes & Glass").
const T_WORDS = 'Midnight|Receipts|Gold|Pressure|Heaven|Motion|Ghost|Diamonds|Lessons|Static|Neon|Summer|Winter|Fever|Echo|Velvet|Paper|Crown|Rain|Thunder|Waves|Ashes|Roses|Promises|Secrets|Mirrors|Shadows|Highway|Hometown|Freedom|Legacy|Gravity|Blessings|Problems|Patience|Loyalty|Karma|Signals|Satellites|Wildfire|Daydream|Overtime|Afterparty|Sunrise|Sundown|Skyline|Avenue|Mansion|Basement|Rooftop|Gasoline|Champagne|Lemonade|Honey|Sugar|Smoke|Fire|Ice|Glass|Stone|Silver|Chrome|Cherry|Violet|Scarlet|Ocean|Desert|Canyon|Galaxy|Orbit|Rocket|Comet|Zero|Forever|Tonight|Yesterday|Tomorrow|Monday|Friday|Sunday|Tears|Lonely|Broken|Heartbeat|Letters|Photographs|Stranger|Lovers|Runaway|Gravity'.split('|');
const T_GENRE = {
  rap: 'Opps|Trenches|Bando|Drip|Racks|Bands|Plug|Hustle|Trap|Corner|Block|Ice|Pressure|Money|Cash|Smoke|Grind|Rich|Bag'.split('|'),
  drill: 'Opps|Glock|Spin|Block|Pressure|Trenches|Slide|Smoke'.split('|'), twerk: 'Twerk|Shake|Bounce|Booty|Club|Whine|Throw It|Bass'.split('|'),
  slab: 'Screwed|Slab|Syrup|Candy|Swangin|Pokin|Elbows|Third Coast|Codeine|Chopped'.split('|'), southern: 'Dirty South|Porch|Candy|Swangin|Bounce|Syrup'.split('|'),
  meme: 'Memes|Goofy|Clown|Chicken|Nuggets|Bruh|Sus|Rizz|Skibidi|Ratio'.split('|'), emo: 'Numb|Tears|Lonely|Broken|Pills|Rain|Ghost|Wounds'.split('|'),
  christian: 'Faith|Grace|Glory|Praise|Revival|Testimony|Kingdom|Blessed|Saved|Psalms'.split('|'), gospel: 'Faith|Grace|Glory|Praise|Revival|Hallelujah|Wilderness|Jordan|Mercy|Hosanna'.split('|'),
  michigan: 'Eastside|Flint|Piano Keys|Motor|Fast Lane|Scam|Up North|Mitten|Eight Mile|Blue Collar'.split('|'),
  psychedelic: 'Astral|Lucid|Kaleidoscope|Mirage|Cosmic|Orbit|Haze|Lava Lamp|Dreamstate|Prism'.split('|'), country: 'Cowboy|Whiskey|Tailgate|Porch|Backroads|Dirt Road|Pickup|Honky Tonk|Rodeo|Hometown'.split('|'),
  electronic: 'Bassline|Strobe|Rave|Pulse|Voltage|Circuit|Drop|Afterhours|Laser|Frequency'.split('|'), rock: 'Riot|Amplifier|Static|Rebel|Wreckage|Thunder|Noise|Garage'.split('|'),
  rnb: 'Slow Wine|Silk|Body|Late Night|Pillow Talk|Candlelight|Velvet|Butterflies'.split('|'), pop_music: 'Glitter|Daydream|Bubblegum|Fireworks|Starlight|Crush|Disco|Neon'.split('|'),
  kpop: 'Starlight|Fireworks|Dynamite|Butterfly|Neon|Galaxy|Crush'.split('|'),
};
const RAP_SET = new Set(['trap', 'mumble', 'melodic', 'oldschool', 'lyricist', 'pop']);
const T_PRE = 'No|Big|Lost|Last|First|Sweet|Cold|Hot|Dark|Bright|Wild|Holy|Real|Fake|Pretty|Dirty|Golden|Broken|Endless|Silent|Loud|Faded|Brand New|Old|Young|Rich|Poor|Better|Bad|Good'.split('|');
function titleOf(S, id, j, t = 0) {
  const g = P.genreOf(world(), id), gw = T_GENRE[g] || (RAP_SET.has(g) ? T_GENRE.rap : null);
  const r = (k) => u01(S, id, 900 + k, j * 32 + t), word = (k) => (gw && r(k + 10) < 0.4 ? gw[Math.floor(r(k + 20) * gw.length)] : T_WORDS[Math.floor(r(k) * T_WORDS.length)]);
  const a = word(1), b = word(2), p = T_PRE[Math.floor(r(3) * T_PRE.length)];
  const f = r(4);
  return f < 0.3 ? a : f < 0.55 ? `${p} ${a}` : f < 0.7 ? `${a} & ${b}` : f < 0.8 ? `${a} ${b}` : f < 0.88 ? `${a} Season` : f < 0.94 ? `Back to ${a}` : `${a} (Interlude)`;
}
export const REL_TYPES = { single: 'Single', ep: 'EP', mixtape: 'Mixtape', album: 'Album' };
function relAt(id, j) {
  const W = world(), S = W.seed, pl = planOf(id);
  const I0 = Math.round(9 + 30 * u01(S, id, 81)), ph = Math.floor(u01(S, id, 82) * I0);
  const rw = ph + j * I0 + Math.floor((u01(S, id, 83, j) - 0.5) * I0 * 0.5);
  if (P.isDead(pl, rw) || (rw > pl.retireW && rw < pl.comebackW)) return null;
  if (rw < (pl.a0 - 17 - 4 * u01(S, id, 84)) * -52) return null;        // before their career started
  const u = u01(S, id, 85, j), rap = P.isRapper(id);
  const type = u < 0.2 ? 'album' : u < 0.3 ? 'ep' : (rap && u < 0.4) ? 'mixtape' : 'single';
  const tracks = type === 'album' ? 10 + Math.floor(u01(S, id, 86, j) * 9) : type === 'ep' ? 4 + Math.floor(u01(S, id, 86, j) * 3) : type === 'mixtape' ? 8 + Math.floor(u01(S, id, 86, j) * 9) : 1;
  const hit = Math.exp(0.75 * gauss(S, id, 87, j)) * (type === 'album' ? 1.25 : 1);
  const tu = u01(S, id, 88, j), traj = tu < 0.12 ? 'flop' : tu < 0.24 ? 'slowburn' : tu < 0.29 ? 'viral' : tu < 0.38 ? 'evergreen' : 'normal';
  return { key: id * 1024 + ((j % 1024) + 1024) % 1024, id, j, w: rw, type, tracks, hit, traj, vw: 3 + Math.floor(u01(S, id, 89, j) * 12), title: titleOf(S, id, j), video: u01(S, id, 90, j) < 0.35 };
}
export function releasesBetween(id, w0, w1) {
  const W = world(), S = W.seed, I0 = Math.round(9 + 30 * u01(S, id, 81)), ph = Math.floor(u01(S, id, 82) * I0);
  const j0 = Math.floor((w0 - ph) / I0) - 1, j1 = Math.ceil((w1 - ph) / I0) + 1, out = [];
  for (let j = j0; j <= j1; j++) { const r = relAt(id, j); if (r && r.w > w0 && r.w <= w1) out.push(r); }
  return out;
}
export const trackTitle = (rel, t) => (t === 0 ? rel.title : titleOf(world().seed, rel.id, rel.j, t));
function shape(rel, a) {
  if (a < 0) return 0;
  switch (rel.traj) {
    case 'flop': return 0.5 * Math.exp(-a / 2) + 0.03 * Math.exp(-a / 20);
    case 'slowburn': return (0.25 + 0.75 * Math.min(1, a / 8)) * Math.exp(-Math.max(0, a - 8) / 22);
    case 'viral': return (0.4 + 0.6 * Math.exp(-a / 6)) * Math.exp(-a / 30) + (a >= rel.vw ? 2.5 * Math.exp(-(a - rel.vw) / 5) : 0);
    case 'evergreen': return (0.5 + 0.5 * Math.exp(-a / 8)) * Math.exp(-a / 90);
    default: return (0.3 + 0.7 * Math.exp(-a / 5)) * Math.exp(-a / 30);
  }
}
export function trackWeekly(rel, t, w, ml) { return ml * 0.12 * rel.hit * (t === 0 ? 1 : 0.42 / t) * shape(rel, w - rel.w) * (rel.video ? 1.12 : 1) * (I().collabs[rel.key] != null ? 1.25 : 1); }
export function trackTotal(rel, t, w, ml) { let s = 0; for (let a = 0; a <= Math.min(260, w - rel.w); a++) s += trackWeekly(rel, t, rel.w + a, ml); return Math.round(s); }
export const mlOf = (id, w = week()) => { const sc = scoreOf(id, w); return Math.round(P.mlOfScore(sc) * P.mlJitter(id) * (sc < 1 ? sc : 1)); };

// ---------- labels for NPCs ----------
export function labelOf(id, w = week()) {
  const n = P.namedInfo(id); if (n && n.label) return n.label;
  const W = world(), S = W.seed, E = 104 + Math.floor(104 * u01(S, id, 120)), off = Math.floor(u01(S, id, 121) * E), k = Math.floor((w + off) / E);
  const t = P.tierIndexOf(legacyOf(id, Math.max(0, k * E - off))), u = u01(S, id, 122, k), g = P.genreOf(W, id);
  const pick = (size) => { const pool = LABELS.filter((l) => l.size === size && (!l.genres.length || l.genres.includes(g))); return pool.length ? pool[Math.floor(u01(S, id, 123, k) * pool.length)].name : 'Independent'; };
  if (t >= 5 && u < 0.18) return `${P.nameOf(id)} Music Group (own label)`;
  if (t >= 4) return u < 0.7 ? pick('major') : u < 0.9 ? pick('mid') : 'Independent';
  if (t === 3) return u < 0.35 ? pick('major') : u < 0.7 ? pick('mid') : 'Independent';
  if (t === 2) return u < 0.3 ? pick('mid') : u < 0.55 ? pick('indie') : 'Independent';
  if (t === 1) return u < 0.25 ? pick('indie') : 'Independent';
  return 'Independent';
}

// ---------- news ----------
export function news(text, ids = [], kind = 'news') { const i = I(); i.news.push({ w: week(), d: dayIndex(), text, ids, kind }); if (i.news.length > MAX_NEWS) i.news.splice(0, i.news.length - MAX_NEWS); }

// ---------- weekly simulation ----------
function weekly({ week: w }) {
  const s = game.state; if (!s) return; ensureIndustry(s);
  const i = I(); if (i.lastWeek != null && w <= i.lastWeek) return;
  const prevW = i.lastWeek == null ? w - 1 : i.lastWeek; i.lastWeek = w;
  updatePlayerLegacy();
  const ids = detailedIds(), W = world(), S = W.seed;
  const scNow = new Map(ids.map((id) => [id, scoreOf(id, w)]));
  const byScore = ids.filter((id) => !P.isDead(planOf(id), w)).sort((a, b) => scNow.get(b) - scNow.get(a));
  const thresholds = scanResult() ? { t1000: scanResult().topScores[999], t100: scanResult().topScores[99] } : { t1000: 80, t100: 89 };
  for (const id of ids) {
    const pl = planOf(id), nm = P.nameOf(id);
    // Deaths (real-based characters only ever die of natural causes / old age: population.plan enforces it).
    if (pl.deathW >= 0 && pl.deathW > prevW && pl.deathW <= w && !i.announced['d' + id]) {
      i.announced['d' + id] = 1; const age = Math.floor(pl.a0 + pl.deathW / 52);
      news(`${nm} has died at ${age} (${pl.cause}). Fans and artists are paying tribute.`, [id], 'death');
      bus.emit('artistDied', { id, name: nm });
      continue;
    }
    if (P.isDead(pl, w)) continue;
    if (pl.retireW > prevW && pl.retireW <= w && scoreOf(id, w) > thresholds.t1000 - 10) news(`${nm} announced they're retiring from music.`, [id], 'retire');
    if (pl.comebackW > prevW && pl.comebackW <= w) news(`${nm} is coming out of retirement!`, [id], 'comeback');
    // Breakout into the top 1,000.
    const sc = scNow.get(id), scPrev = scoreOf(id, prevW);
    if (sc >= thresholds.t1000 && scPrev < thresholds.t1000 - 1.5 && !i.announced['b' + id + ':' + Math.floor(w / 52)]) { i.announced['b' + id + ':' + Math.floor(w / 52)] = 1; news(`${nm} is blowing up: they just broke into the world's top 1,000 artists.`, [id], 'breakout'); }
    // Label moves for well-known names.
    if (sc >= thresholds.t1000 - 6) { const a = labelOf(id, prevW), b = labelOf(id, w); if (a !== b) news(b === 'Independent' ? `${nm} left ${a} and is going independent.` : b.includes('own label') ? `${nm} launched their own label.` : `${nm} signed with ${b}${a !== 'Independent' ? ` (leaving ${a})` : ''}.`, [id], 'label'); }
    // Releases this week.
    for (const rel of releasesBetween(id, prevW, w)) {
      // Features: some releases bring in another artist near their level (any genre).
      if (u01(S, id, 130, rel.j) < 0.28 && i.collabs[rel.key] == null) {
        // Partners near their level: binary-search the score-sorted list for the window [sc-7, sc+7].
        let lo = 0, hi = byScore.length; while (lo < hi) { const m = (lo + hi) >> 1; if (scNow.get(byScore[m]) > sc + 7) lo = m + 1; else hi = m; }
        let end = lo; while (end < byScore.length && scNow.get(byScore[end]) >= sc - 7) end++;
        if (end - lo > 1) { let pick = byScore[lo + Math.floor(u01(S, id, 131, rel.j) * (end - lo))]; if (pick === id) pick = byScore[lo === end - 1 ? lo : (lo + 1)]; if (pick !== id) { i.collabs[rel.key] = pick; addBoost(pick, 0.6, 8); } }
      }
      if (sc >= thresholds.t100 - 4 || (sc >= thresholds.t1000 && rel.type === 'album')) {
        const f = i.collabs[rel.key]; news(`${nm} released the ${REL_TYPES[rel.type].toLowerCase()} "${rel.title}"${f != null ? ` featuring ${P.nameOf(f)}` : ''}${rel.video ? ' with a music video' : ''}.`, [id], 'release');
      }
    }
  }
  const keys = Object.keys(i.collabs); if (keys.length > 700) for (const k of keys.slice(0, keys.length - 700)) delete i.collabs[k];
  npcBeefs(w);
  updateCharts(w);
  for (const [id, b] of Object.entries(i.boosts)) if (Math.abs(b[0] * Math.exp(-(w - b[1]) / b[2])) < 0.03) delete i.boosts[id];
  // Player rank history.
  const pr = playerRanks(); i.me.push({ w, world: pr.world, rapper: pr.rapper, genre: pr.genre, score: Math.round(pr.score * 100) / 100, tier: pr.tierIdx }); if (i.me.length > 800) i.me.shift();
  bus.emit('industryWeek', { week: w });
  if (!game.simming) requestScan(w);
}

// ---------- NPC beef (independent of the player) ----------
const DISS_T = ['Smoke Signals', 'Receipts', 'Paper Crown', 'Fake Plaques', 'Know Your Role', 'Ghostwriter', 'Expiration Date', 'Clown Shoes', 'Second Place', 'Ratio', 'Lesson Plan', 'No Features'];
function npcBeefs(w) {
  const i = I(), W = world(), S = W.seed, r = scanResult();
  const rappers = r ? Array.from(r.rapSorted.subarray(0, 400)) : detailedIds().filter((id) => P.isRapper(id)).slice(0, 400);
  const alive = (id) => !P.isDead(planOf(id), w) && !(w > planOf(id).retireW && w < planOf(id).comebackW);
  const active = i.beefs.filter((b) => b.status === 'active');
  if (active.length < 10 && u01(S, w, 140) < 0.3) {
    const a = rappers[Math.floor(u01(S, w, 141) * rappers.length)];
    const near = rappers.filter((x) => x !== a && alive(x) && Math.abs(scoreOf(x, w) - scoreOf(a, w)) < 6 && !active.some((b) => [b.a, b.b].includes(x) && [b.a, b.b].includes(a)));
    if (alive(a) && near.length) {
      const b = near[Math.floor(u01(S, w, 142) * near.length)], t = DISS_T[Math.floor(u01(S, w, 143) * DISS_T.length)];
      i.beefs.push({ a, b, w0: w, heat: 1, status: 'active', events: [{ w, text: `${P.nameOf(a)} dissed ${P.nameOf(b)} on "${t}".` }] });
      news(`Beef: ${P.nameOf(a)} came at ${P.nameOf(b)} on the new diss track "${t}".`, [a, b], 'beef'); addBoost(a, 1, 6);
    }
  }
  for (const bf of active) {
    const u = u01(S, w, 150, bf.a * 7 + bf.b), last = bf.events.length % 2 === 1 ? bf.b : bf.a, other = last === bf.a ? bf.b : bf.a;
    if (!alive(bf.a) || !alive(bf.b)) { bf.status = 'over'; continue; }
    if (u < 0.35) { const t = DISS_T[Math.floor(u01(S, w, 151, bf.a) * DISS_T.length)]; bf.events.push({ w, text: `${P.nameOf(last)} fired back at ${P.nameOf(other)} with "${t}".` }); bf.heat++; addBoost(last, 0.9, 6); addBoost(other, 0.4, 6); news(`${P.nameOf(last)} fired back at ${P.nameOf(other)} with "${t}". The internet is picking sides.`, [last, other], 'beef'); }
    else if (u < 0.45 || w - bf.w0 > 10) { bf.status = 'over'; const peace = u < 0.45; bf.events.push({ w, text: peace ? 'They squashed it.' : 'It fizzled out.' }); if (peace) news(`${P.nameOf(bf.a)} and ${P.nameOf(bf.b)} squashed their beef.`, [bf.a, bf.b], 'beef'); }
  }
  if (i.beefs.length > 60) i.beefs = i.beefs.filter((b) => b.status === 'active').concat(i.beefs.filter((b) => b.status !== 'active').slice(-40));
}

// ---------- charts ----------
function usShare(id) { const h = P.hometownOf(id), g = P.genreOf(world(), id); return (h.us ? 0.42 : 0.1) * (g === 'country' ? 1.7 : g === 'kpop' ? 0.6 : 1); }
// Every song competing this week: the detailed artists' releases from the last year, plus the player's.
export function chartCandidates(w = week()) {
  const out = [], i = I();
  for (const id of detailedIds()) {
    const pl = planOf(id); if (pl.deathW >= 0 && w - pl.deathW > 52) continue;
    const ml = mlOf(id, w), us = usShare(id), g = P.CHART_GENRE(P.genreOf(world(), id));
    for (const rel of releasesBetween(id, w - 52, w)) {
      for (let t = 0; t < Math.min(3, rel.tracks); t++) {
        const f = i.collabs[rel.key], fml = f != null ? mlOf(f, w) * 0.3 : 0;
        const n = trackWeekly(rel, t, w, ml + fml); if (n < 1000) continue;
        out.push({ k: `${rel.key}:${t}`, rel, t, id, feat: f, g, s: n, us: n * us * (0.8 + 0.4 * u01(world().seed, rel.key, 160, t)), ml: ml + fml });
      }
    }
  }
  const s = game.state, us = /^(houston|atlanta|chicago|detroit|newyork|losangeles)$/.test(s.cityId) ? 0.45 : 0.15;
  for (const x of s.music?.songs || []) {
    if (!x.stats) continue; const age = dayIndex() - x.stats.day; if (age > 365 || age < 0) continue;
    const n = x.stats.daily.slice(-7).reduce((a, b) => a + b, 0); if (n < 1) continue;
    out.push({ k: 'p:' + x.id, player: true, song: x, g: 'rap', s: n, us: n * us, id: -1 });
  }
  return out;
}
function updateCharts(w) {
  const i = I(), cands = chartCandidates(w);
  // What NPC rappers are actually getting played moves rap-genre popularity (genres.js).
  const byGenre = {}, W = world();
  for (const c of cands) if (!c.player && c.g === 'rap') { const g = P.genreOf(W, c.id); byGenre[g] = (byGenre[g] || 0) + c.s; for (const x of P.secondaryGenres(W, c.id)) if (P.isRapGenre(x)) byGenre[x] = (byGenre[x] || 0) + c.s * 0.3; }
  bus.emit('npcGenreStreams', { week: w, byGenre });
  for (const [cid] of CHARTS) {
    const pool = cid === 'global' ? cands : cid === 'us' ? cands : cands.filter((c) => c.g === cid);
    const val = (c) => (cid === 'us' ? c.us : c.s);
    const top = pool.slice().sort((a, b) => val(b) - val(a)).slice(0, 100);
    const st = (i.chartStats[cid] ||= {});
    for (const k in st) st[k][3] = st[k][4]; for (const k in st) st[k][4] = 0;   // prev = pos; pos reset
    top.forEach((c, n) => {
      const pos = n + 1, e = st[c.k] || (st[c.k] = [pos, 0, w, 0, 0, w]);
      e[0] = Math.min(e[0], pos); e[1]++; e[2] = w; e[4] = pos;
      if (pos === 1 && (cid === 'global' || cid === 'us' || cid === 'rap')) {
        const who = c.player ? 'player' : c.id, nm = c.player ? game.state.player.artistName : P.nameOf(c.id), title = c.player ? c.song.title : trackTitle(c.rel, c.t);
        addAch(who, cid === 'global' ? 0.5 : cid === 'us' ? 0.35 : 0.2);
        if (e[1] === 1 || st[c.k][3] !== 1) news(`#1 on the ${CHARTS.find((x) => x[0] === cid)[1]}: "${title}" by ${nm}${c.feat != null ? ` feat. ${P.nameOf(c.feat)}` : ''}.`, c.player ? [] : [c.id], 'chart');
        if (c.player) bus.emit('chartMoment', { title, pos: 1, chart: CHARTS.find((x) => x[0] === cid)[1] });
      }
      if (c.player && st[c.k][1] === 1 && pos > 1) bus.emit('chartMoment', { title: c.song.title, pos, chart: CHARTS.find((x) => x[0] === cid)[1] });
    });
    for (const k in st) if (w - st[k][2] > 10) delete st[k];   // off the chart 10+ weeks: forgotten (a later return is a new entry)
  }
  // Most successful songs of all time (that charted), by total streams.
  const onGlobal = i.chartStats.global || {};
  for (const c of cands.filter((x) => onGlobal[x.k] && onGlobal[x.k][4] > 0)) {
    const total = c.player ? c.song.stats.total : trackTotal(c.rel, c.t, w, c.ml);
    const title = c.player ? c.song.title : trackTitle(c.rel, c.t), artist = c.player ? game.state.player.artistName : P.nameOf(c.id);
    const h = i.hall.find((x) => x.k === c.k);
    if (h) { h.total = Math.max(h.total, total); h.peak = Math.min(h.peak, i.chartStats.global[c.k][0]); } else i.hall.push({ k: c.k, title, artist, id: c.player ? -1 : c.id, total, peak: i.chartStats.global[c.k][0], w: c.player ? Math.floor(c.song.stats.day / 7) : c.rel.w });
    if (!c.player && c.t === 0 && c.rel.type === 'album') {
      const atot = Array.from({ length: Math.min(c.rel.tracks, 18) }, (_, t) => trackTotal(c.rel, t, w, c.ml)).reduce((a, b) => a + b, 0);
      const ha = i.halla.find((x) => x.k === c.rel.key); if (ha) ha.total = Math.max(ha.total, atot); else i.halla.push({ k: c.rel.key, title: c.rel.title, artist: P.nameOf(c.id), id: c.id, total: atot, w: c.rel.w });
    }
  }
  i.hall.sort((a, b) => b.total - a.total); i.hall.length = Math.min(i.hall.length, 100);
  i.halla.sort((a, b) => b.total - a.total); i.halla.length = Math.min(i.halla.length, 100);
}
// The current chart with display details.
export function chartView(cid) {
  const i = I(), st = i.chartStats[cid] || {}, w = week();
  const keys = Object.keys(st).filter((k) => st[k][4] > 0).sort((a, b) => st[a][4] - st[b][4]);
  const cands = new Map(chartCandidates(w).map((c) => [c.k, c]));
  return keys.map((k, n) => {
    const c = cands.get(k), e = st[k] || [n + 1, 1, w, 0, n + 1, w];
    if (!c) return { pos: n + 1, title: '—', artist: '—', k };
    const player = !!c.player;
    return {
      pos: n + 1, prev: e[3] || null, peak: e[0], weeks: e[1], k, player,
      title: player ? c.song.title : trackTitle(c.rel, c.t), artist: player ? game.state.player.artistName : P.nameOf(c.id), artistId: player ? -1 : c.id,
      feat: c.feat != null ? P.nameOf(c.feat) : null, featId: c.feat, genre: player ? c.song.genre : P.genreOf(world(), c.id),
      weekly: Math.round(cid === 'us' ? c.us : c.s), total: player ? c.song.stats.total : trackTotal(c.rel, c.t, w, c.ml), releaseWeek: player ? Math.floor(c.song.stats.day / 7) : c.rel.w,
    };
  });
}

// ---------- profiles ----------
const STYLE = { trap: ['hard-hitting 808s', 'ad-lib heavy'], melodic: ['melodic delivery', 'auto-tuned hooks'], mumble: ['hypnotic flows', 'vibes over bars'], pop: ['radio-ready hooks'], twerk: ['dance-oriented', 'club bangers', 'heavy bass'], drill: ['aggressive delivery', 'sliding 808s'], southern: ['regional bounce', 'southern drawl'], slab: ['chopped & screwed', 'slab & car culture', 'Houston sound'], oldschool: ['boom bap', 'sample-based'], lyricist: ['lyrical storytelling', 'dense wordplay'], christian: ['faith-based lyrics', 'uplifting'], michigan: ['fast, off-beat flows', 'piano-driven beats', 'Detroit & Flint sound'], psychedelic: ['trippy production', 'spacey reverb', 'hazy vocals'], emo: ['emotional lyrics', 'atmospheric production'], meme: ['comedic', 'viral-ready'], pop_music: ['big choruses', 'polished production'], rnb: ['smooth vocals', 'slow jams'], country: ['storytelling', 'twang'], rock: ['live band', 'distorted guitars'], electronic: ['festival drops', 'synth-driven'], gospel: ['choir arrangements', 'praise'], kpop: ['choreography', 'polished visuals'] };
export function profile(id, w = week()) {
  const W = world(), pl = planOf(id), sc = scoreOf(id, w), L = legacyOf(id, w, sc), st = P.statsOf(W, id, w, sc, L, pl);
  const g = P.genreOf(W, id), sec = P.secondaryGenres(W, id), styles = [...(STYLE[g] || [])];
  for (const x of sec) if (STYLE[x]) styles.push(STYLE[x][0]);
  if (g === 'southern' && P.hometownOf(id).city === 'Houston') styles.push('Houston slab influence');
  const dead = P.isDead(pl, w);
  const disc = releasesBetween(id, -52 * 30, w).slice(-24).reverse().map((rel) => ({ ...rel, feat: I().collabs[rel.key], streams: trackTotal(rel, 0, w, st.ml * 0.9) * (rel.tracks > 1 ? 2.2 : 1) }));
  return {
    id, name: P.nameOf(id), named: id < P.NAMED_COUNT, realBased: P.isRealBased(id), type: P.typeOf(id), gender: P.genderOf(id),
    age: Math.floor(pl.a0 + (dead ? Math.max(0, pl.deathW) : w) / 52), hometown: P.hometownOf(id), genre: g, secondary: sec, styles: [...new Set(styles)],
    score: sc, legacy: L, level: P.npcLevel(W, id, L), tierIdx: P.tierIndexOf(L), tier: P.tierName(P.tierIndexOf(L)), ...st, ml: mlOf(id, w), label: labelOf(id, w), trajectory: P.trajectory(W, id, w, pl),
    dead, cause: dead ? pl.cause : null, deathWeek: dead ? pl.deathW : null, retired: w > pl.retireW && w < pl.comebackW, ach: achOf(id),
    ranks: ranksOf(id), discography: disc, collabs: collabsOf(id), beefs: I().beefs.filter((b) => b.a === id || b.b === id).slice(-6),
    news: I().news.filter((n) => n.ids && n.ids.includes(id)).slice(-8).reverse(), approach: approachability(id),
  };
}
export function collabsOf(id) { const i = I(), out = []; for (const [k, p] of Object.entries(i.collabs)) { const a = Math.floor(+k / 1024); if (a === id) out.push(p); else if (p === id) out.push(a); } return [...new Set(out)].slice(-12); }
// How easy an artist is to approach (personality), 0.4 (closed off) .. 1.5 (very open).
export function approachability(id) { const n = P.namedInfo(id); const base = 0.4 + 1.1 * u01(P.TOTAL_ARTISTS, id, 170); return n && P.isRealBased(id) ? Math.min(base, 1.0) : base; }

// ---------- search ----------
let nameIdx = null;   // lowercase names of the top 300k (built on demand)
export function quickSearch(q, limit = 40) {
  q = String(q || '').trim().toLowerCase(); if (q.length < 2) return [];
  const out = [], seen = new Set();
  for (const id of P.NAMED_IDS()) if (P.nameOf(id).toLowerCase().includes(q)) { out.push(id); seen.add(id); }
  const r = scanResult(); if (!r) return out.slice(0, limit);
  if (!nameIdx || nameIdx.week !== r.week || nameIdx.seed !== r.seed) { const arr = new Array(r.top.length); for (let k = 0; k < r.top.length; k++) arr[k] = P.nameOf(r.top[k]).toLowerCase(); nameIdx = { week: r.week, seed: r.seed, arr }; }
  for (let k = 0; k < nameIdx.arr.length && out.length < limit; k++) if (nameIdx.arr[k].includes(q) && !seen.has(r.top[k])) { out.push(r.top[k]); seen.add(r.top[k]); }
  return out.slice(0, limit);
}
// Search all 12.56M names (a few seconds; runs in small chunks).
export function deepSearch(q, { limit = 30, onProgress } = {}) {
  q = String(q || '').trim().toLowerCase(); let cancel = false;
  const p = new Promise((resolve) => {
    if (q.length < 3) return resolve([]);
    const out = []; let id = 0; const N = P.NPC_COUNT;
    const step = () => {
      if (cancel) return resolve(out);
      const t0 = performance.now();
      while (id < N && performance.now() - t0 < 10) { const end = Math.min(N, id + 4000); for (; id < end; id++) if (P.nameOf(id).toLowerCase().includes(q)) { out.push(id); if (out.length >= limit) return resolve(out); } }
      onProgress && onProgress(id / N);
      if (id >= N) return resolve(out);
      setTimeout(step, 0);
    };
    step();
  });
  p.cancel = () => { cancel = true; }; return p;
}

// ---------- leaderboards ----------
// kind: world | rappers | genre:<key> | listeners | streams | wealth | followers | rising | goat | goat_rap
export function leaderboard(kind) {
  const r = scanResult(); if (!r) return null;
  if (C.lb.has(kind)) return C.lb.get(kind);
  const W = world(), w = r.week; let rows;
  const statRow = (id, k) => { const sc = r.topScores[k], pl = planOf(id), L = P.legacyBase(W, id, w, sc, pl, achOf(id), popMap()); return { id, sc, L, ...P.statsOf(W, id, w, sc, L, pl) }; };
  if (kind === 'world') rows = { ids: r.top, scores: r.topScores };
  else if (kind === 'rappers') rows = { ids: r.rapSorted, scores: r.rapSortedScores };
  else if (kind.startsWith('genre:')) {
    const g = kind.slice(6);
    if (P.isRapGenre(g)) { const lad = C.aux.rapByGenre[g] || []; rows = { ids: Int32Array.from(lad, (k) => r.rapSorted[k]), scores: Float32Array.from(lad, (k) => r.rapSortedScores[k]) }; }
    else { const ids = [], sc = []; for (let k = 0; k < r.top.length; k++) { const id = r.top[k]; if (!P.isRapper(id) && P.genreOf(W, id) === g) { ids.push(id); sc.push(r.topScores[k]); } } rows = { ids: Int32Array.from(ids), scores: Float32Array.from(sc) }; }
  } else if (['listeners', 'streams', 'wealth', 'followers', 'rising', 'level'].includes(kind)) {
    const n = Math.min(r.top.length, 20000), arr = [];
    for (let k = 0; k < n; k++) {
      const id = r.top[k];
      if (kind === 'rising') { const pl = planOf(id), before = Math.max(0, popMap()(P.baseScore(W, id, Math.max(0, w - 8), pl))); arr.push([id, r.topScores[k] - before]); continue; }
      const x = statRow(id, k); arr.push([id, kind === 'level' ? P.npcLevel(W, id, x.L) + x.sc / 1000 : kind === 'listeners' ? x.ml : kind === 'streams' ? x.totalStreams : kind === 'wealth' ? x.netWorth : x.followers]);
    }
    arr.sort((a, b) => b[1] - a[1]);
    rows = { ids: Int32Array.from(arr, (x) => x[0]), values: Float64Array.from(arr, (x) => x[1]), note: 'Among the world\'s top 20,000 artists right now.' };
  } else if (kind === 'goat' || kind === 'goat_rap') {
    const arr = [];
    for (let k = 0; k < r.legendIds.length; k++) {
      const id = r.legendIds[k]; if (kind === 'goat_rap' && !P.isRapper(id)) continue;
      const pl = planOf(id), yrs = Math.max(1, pl.a0 - 18 + (P.isDead(pl, w) ? Math.max(0, pl.deathW) : w) / 52);
      arr.push([id, r.legendLegacy[k] + achOf(id) * 1.2 + Math.min(25, yrs) * 0.22]);
    }
    arr.sort((a, b) => b[1] - a[1]);
    rows = { ids: Int32Array.from(arr, (x) => x[0]), values: Float64Array.from(arr, (x) => x[1]), note: 'Greatness: career legacy, achievements (#1s, awards) and longevity. Current streams alone don\'t make a GOAT.' };
  }
  C.lb.set(kind, rows); return rows;
}
// Where the player would sit in a leaderboard.
export function playerPlace(kind) {
  const lb = leaderboard(kind); if (!lb) return null; const s = game.state, c = s.career;
  if (lb.scores) { if (kind.startsWith('genre:') && kind.slice(6) !== s.player.genre) return null; return rankIn(lb.scores, playerScore()) + 1; }
  const v = kind === 'level' ? (c.level || 1) + playerScore() / 1000 : kind === 'listeners' ? c.monthlyListeners : kind === 'streams' ? c.totalStreams : kind === 'wealth' ? s.finances.cash : kind === 'followers' ? c.followers : kind === 'goat' || kind === 'goat_rap' ? playerLegacy() + (c.ach || 0) * 1.2 : null;
  if (v == null) return null; return rankIn(lb.values, v) + 1;
}

// ---------- lifecycle ----------
export const isFollowed = (id) => I().followed.includes(id);
export function toggleFollow(id) { const f = I().followed, k = f.indexOf(id); if (k >= 0) f.splice(k, 1); else { f.push(id); if (f.length > 300) f.shift(); C.detailedSet?.add(id); if (!C.detailed.includes(id)) C.detailed.push(id); } return k < 0; }
bus.on('industryNews', ({ text, ids, kind }) => { if (game.state?.industry) news(text, ids || [], kind || 'trend'); });
export function startIndustry() { ensureIndustry(); world(); rebuildDetailed(); requestScan(); }
bus.on('newWeek', weekly);

// An artist killed in the open world (crime system). Their career ends this week; the weekly
// industry pass announces it like any other death.
export function killArtist(id, cause = 'a shooting') {
  const i = I(), w = week(); if (i.killed[id]) return false;
  i.killed[id] = [w - 0.01, cause]; P.KILLED.set(id, { w: w - 0.01, cause }); C.plans.delete(id);
  const nm = P.nameOf(id); i.announced['d' + id] = 1;
  news(`BREAKING: ${nm} was killed in ${cause} in ${game.state.cityId ? (game.state.cityId[0].toUpperCase() + game.state.cityId.slice(1)) : 'the city'}. Police are asking witnesses to come forward.`, [id], 'death');
  return true;
}
