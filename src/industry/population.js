// The worldwide music industry: 12,560,000 artists (the player included).
//
// How it stays fast: no artist object is stored for the population. Every artist is an integer id.
//  - Identity (name, gender, hometown, type, genre-locked names) comes from the FIXED world layout,
//    so the same artists exist in every save on every device.
//  - Each save reshuffles who starts where (tier/position) and gives neutral names their genre.
//  - Career = a closed-form function score(id, week): starting level + career trend (rise / stall /
//    decline / retirement) + smooth seeded ups and downs + a possible breakout and a possible slump
//    + death. It can be evaluated for any week in O(1), so every artist's career keeps moving in the
//    background without storing anything, and nobody is frozen.
//  - Sparse per-save state (industry.js) adds what actually happened to relevant artists: boosts from
//    collaborations/beef/label pushes, awards and #1 hits, peaks, the Underground floor.
//  - A weekly background scan evaluates all 12.56M artists (in small chunks between frames) to build
//    the top-300,000 leaderboard, exact rapper rankings, and score histograms so ANY artist's worldwide
//    rank (including the player's) is counted against the whole population.
import { h32, u01, gauss, strSeed, coprimeMul } from './hash.js';
import { buildLayout, nameIn } from './namegen.js';
import { ROSTER_LISTS, HOTTEST_NOW, TIERS, REAL_BASED, WORLD_POPULATION_SEED } from '../data/roster.js';
import { GENRES, OTHER_GENRES } from '../data/options.js';

export const TOTAL_ARTISTS = 12_560_000;               // including the player
export const NPC_COUNT = TOTAL_ARTISTS - 1;
export const RAP_COUNT = TIERS.reduce((a, t) => a + t.start, 0);   // 143,012 NPC rappers
export const NONRAP_COUNT = NPC_COUNT - RAP_COUNT;
export const VISIBLE = 300_000;                       // size of the main worldwide leaderboard
const WORLD = strSeed(WORLD_POPULATION_SEED);

// ---------- score scale ----------
// score 0..100. Monthly listeners = 10^(1 + 0.075*score): 0 -> 10, 27 -> ~1k, 44 -> ~20k, 56 -> ~160k,
// 65.5 -> ~800k, 76 -> ~5M, 84 -> ~20M, 88 -> ~40M, 91.5 -> ~73M, 100 -> ~316M.
// Career tiers use "legacy" (what you've built), current popularity uses "score" (right now).
export const BANDS = [0, 27, 44, 56, 65.5, 76, 84, 88, 91.5];   // lower bound of each tier (TIERS order)
// Rapper Level ranges by career tier (owner: only GOATs are 96+, Underground is 65 and below,
// nobody but the player reaches 100). Where an artist sits inside the range follows their career
// standing, with a little per-save randomness so ratings differ between saves.
export const TIER_LEVELS = [[8, 42], [40, 65], [58, 70], [64, 76], [70, 82], [77, 88], [83, 92], [88, 95], [96, 99]];
export function npcLevel(W, id, legacy) {
  const t = tierIndexOf(legacy), [lo, hi] = TIER_LEVELS[t], top = t < 8 ? BANDS[t + 1] : 100;
  const f = Math.max(0, Math.min(1, (legacy - BANDS[t]) / (top - BANDS[t])));
  const v = Math.round(lo + f * (hi - lo) + (u01(W.seed, id, 77) - 0.5) * 5);
  return Math.max(lo, Math.min(hi, v));
}
export const tierIndexOf = (v) => { let t = 0; for (let i = 1; i < BANDS.length; i++) if (v >= BANDS[i]) t = i; return t; };
export const tierName = (i) => TIERS[i].name;
export const mlOfScore = (s) => Math.pow(10, 1 + 0.075 * s);
export const scoreOfMl = (ml) => Math.max(0, (Math.log10(Math.max(1, ml)) - 1) / 0.075);
const BAND_HI = [...BANDS.slice(1), 99.5];

// ---------- genres ----------
export const RAP_KEYS = GENRES.map(([k]) => k);
export const NONRAP_KEYS = ['pop_music', 'rnb', 'country', 'rock', 'electronic', 'gospel'];
export const GENRE_NAMES = Object.fromEntries([...GENRES, ...OTHER_GENRES]);
const RAP_NEUTRAL_W = { trap: 20, melodic: 16, mumble: 14, pop: 10, drill: 6, twerk: 3, southern: 9, oldschool: 7, lyricist: 8, christian: 1, emo: 3, meme: 1, slab: 2, psychedelic: 2, michigan: 1 };   // michigan takes the very end of the range so no other artist's genre shifts
const NONRAP_NEUTRAL_W = { pop_music: 38, rnb: 20, rock: 15, country: 10, electronic: 10, gospel: 7 };
const cumul = (w) => { const keys = Object.keys(w), tot = keys.reduce((a, k) => a + w[k], 0); let acc = 0; return keys.map((k) => { acc += w[k] / tot; return [acc, k]; }); };
const RAP_CUM = cumul(RAP_NEUTRAL_W), NONRAP_CUM = cumul(NONRAP_NEUTRAL_W);
const pickCum = (cum, u) => { for (const [c, k] of cum) if (u < c) return k; return cum[cum.length - 1][1]; };
export const isRapGenre = (g) => RAP_KEYS.includes(g);
// Which genre chart a genre counts toward.
export const CHART_GENRE = (g) => (isRapGenre(g) || g === 'hiphop') ? 'rap' : g === 'kpop' ? 'pop_music' : g;

// ---------- named (owner-supplied) artists ----------
// ids 0..61: owner's rappers (in list order). ids 62..67: owner's non-rap hottest artists.
const NAMED = [];
for (const list of ROSTER_LISTS) for (const a of list.artists) if (!NAMED.some((n) => n.name === a.name)) NAMED.push({ ...a, list: list.id, rap: true });
for (const a of HOTTEST_NOW.artists) if (!NAMED.some((n) => n.name === a.name)) NAMED.push({ ...a, list: 'hottest', rap: false });
export const NAMED_COUNT = NAMED.length;
export const NAMED_RAP = NAMED.filter((n) => n.rap).length;
const NAMED_BY_NAME = new Map(NAMED.map((n, i) => [n.name.toLowerCase(), i]));
export const namedIdOf = (name) => NAMED_BY_NAME.get(String(name).toLowerCase());
export const namedInfo = (id) => NAMED[id] || null;

// Id layout: [named rap][named non-rap][generated rap][generated non-rap]
export const GEN_RAP0_ID = NAMED_COUNT;
const GEN_RAP0 = NAMED_COUNT, GEN_RAP = RAP_COUNT - NAMED_RAP;
const GEN_NR0 = GEN_RAP0 + GEN_RAP, GEN_NR = NONRAP_COUNT - (NAMED_COUNT - NAMED_RAP);
export const isRapper = (id) => id < NAMED_RAP || (id >= GEN_RAP0 && id < GEN_NR0);
const LAYOUT = buildLayout(GEN_RAP, GEN_NR);
const RAP_BLOCKS = LAYOUT.filter((b) => b.sp.kind === 'rap'), NR_BLOCKS = LAYOUT.filter((b) => b.sp.kind !== 'rap');
// Re-base non-rap blocks so their starts count from 0 within the generated non-rap range.
{ let st = 0; for (const b of RAP_BLOCKS) { b.start = st; st += b.count; } st = 0; for (const b of NR_BLOCKS) { b.start = st; st += b.count; } }
function blockOf(blocks, k) { let lo = 0, hi = blocks.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (blocks[m].start <= k) lo = m; else hi = m - 1; } return blocks[lo]; }
const RESERVED = new Set(NAMED.map((n) => n.name.toLowerCase()));

// ---------- static identity (same in every save) ----------
const HOMETOWNS = [
  // [city, country, weight for rappers, weight for others, isUS]
  ['Houston', 'USA', 9, 2, 1], ['Atlanta', 'USA', 12, 2, 1], ['New York', 'USA', 12, 3, 1], ['Los Angeles', 'USA', 10, 4, 1], ['Chicago', 'USA', 8, 2, 1], ['Memphis', 'USA', 5, 1, 1],
  ['Detroit', 'USA', 5, 1, 1], ['Miami', 'USA', 5, 2, 1], ['New Orleans', 'USA', 4, 1, 1], ['Philadelphia', 'USA', 4, 1, 1], ['Oakland', 'USA', 3, 1, 1], ['Dallas', 'USA', 4, 1, 1],
  ['St. Louis', 'USA', 3, 1, 1], ['Baltimore', 'USA', 3, 1, 1], ['Charlotte', 'USA', 2, 1, 1], ['Nashville', 'USA', 1, 5, 1], ['Austin', 'USA', 1, 2, 1], ['Seattle', 'USA', 1, 2, 1],
  ['Phoenix', 'USA', 2, 1, 1], ['Las Vegas', 'USA', 1, 1, 1], ['Denver', 'USA', 1, 1, 1], ['Minneapolis', 'USA', 1, 1, 1], ['Boston', 'USA', 1, 2, 1], ['Tulsa', 'USA', 0.5, 2, 1],
  ['London', 'UK', 5, 6, 0], ['Manchester', 'UK', 1, 2, 0], ['Birmingham', 'UK', 1, 1, 0], ['Toronto', 'Canada', 4, 3, 0], ['Montreal', 'Canada', 1, 2, 0], ['Vancouver', 'Canada', 0.5, 1, 0],
  ['Paris', 'France', 3, 4, 0], ['Marseille', 'France', 1, 1, 0], ['Berlin', 'Germany', 2, 5, 0], ['Hamburg', 'Germany', 1, 2, 0], ['Amsterdam', 'Netherlands', 1, 3, 0], ['Stockholm', 'Sweden', 1, 3, 0],
  ['Oslo', 'Norway', 0.5, 1, 0], ['Copenhagen', 'Denmark', 0.5, 1, 0], ['Dublin', 'Ireland', 0.5, 2, 0], ['Madrid', 'Spain', 1, 3, 0], ['Barcelona', 'Spain', 0.5, 2, 0], ['Milan', 'Italy', 1, 2, 0],
  ['Rome', 'Italy', 0.5, 2, 0], ['Lisbon', 'Portugal', 0.5, 1, 0], ['Warsaw', 'Poland', 0.5, 2, 0], ['Prague', 'Czechia', 0.3, 1, 0], ['Moscow', 'Russia', 0.5, 2, 0], ['Kyiv', 'Ukraine', 0.3, 1, 0],
  ['Istanbul', 'Turkey', 0.5, 2, 0], ['Lagos', 'Nigeria', 2, 4, 0], ['Accra', 'Ghana', 1, 2, 0], ['Nairobi', 'Kenya', 0.5, 2, 0], ['Johannesburg', 'South Africa', 1, 3, 0], ['Cape Town', 'South Africa', 0.5, 1, 0],
  ['Kingston', 'Jamaica', 1, 2, 0], ['Sao Paulo', 'Brazil', 1, 5, 0], ['Rio de Janeiro', 'Brazil', 0.5, 3, 0], ['Mexico City', 'Mexico', 1, 4, 0], ['Bogota', 'Colombia', 0.5, 2, 0], ['Buenos Aires', 'Argentina', 0.5, 3, 0],
  ['Santiago', 'Chile', 0.3, 1, 0], ['Lima', 'Peru', 0.3, 1, 0], ['Seoul', 'South Korea', 1, 5, 0], ['Busan', 'South Korea', 0.3, 1, 0], ['Tokyo', 'Japan', 1, 6, 0], ['Osaka', 'Japan', 0.3, 2, 0],
  ['Manila', 'Philippines', 0.5, 3, 0], ['Jakarta', 'Indonesia', 0.5, 3, 0], ['Bangkok', 'Thailand', 0.3, 2, 0], ['Mumbai', 'India', 0.5, 5, 0], ['Delhi', 'India', 0.5, 4, 0], ['Sydney', 'Australia', 1, 3, 0],
  ['Melbourne', 'Australia', 0.5, 2, 0], ['Auckland', 'New Zealand', 0.3, 1, 0], ['Dubai', 'UAE', 0.3, 1, 0], ['Cairo', 'Egypt', 0.3, 2, 0],
];
const HT_RAP = cumul(Object.fromEntries(HOMETOWNS.map((h, i) => [i, h[2]]))), HT_NR = cumul(Object.fromEntries(HOMETOWNS.map((h, i) => [i, h[3]])));
export const hometownOf = (id) => { const n = namedInfo(id); if (n && n.hometown) return n.hometown; const h = HOMETOWNS[+pickCum(isRapper(id) ? HT_RAP : HT_NR, u01(WORLD, id, 11))]; return { city: h[0], country: h[1], us: !!h[4] }; };

// Name and static facts. Cheap: used for every leaderboard row.
export function nameOf(id) {
  if (id < 0) return null;
  if (id < NAMED_COUNT) return NAMED[id].name;
  let nm;
  if (id < GEN_NR0) { const k = id - GEN_RAP0; nm = nameIn(blockOf(RAP_BLOCKS, k), k - blockOf(RAP_BLOCKS, k).start); }
  else { const k = id - GEN_NR0; const b = blockOf(NR_BLOCKS, k); nm = nameIn(b, k - b.start); }
  return RESERVED.has(nm.toLowerCase()) ? nm + ' II' : nm;
}
function blockFor(id) { if (id < NAMED_COUNT) return null; return id < GEN_NR0 ? blockOf(RAP_BLOCKS, id - GEN_RAP0) : blockOf(NR_BLOCKS, id - GEN_NR0); }
export function typeOf(id) { const n = namedInfo(id); if (n) return n.type || 'solo'; const b = blockFor(id); return b.sp.kind === 'group' ? (b.sp.lock === 'gospel' ? 'group' : (u01(WORLD, id, 12) < 0.75 ? 'band' : 'group')) : 'solo'; }
export function genderOf(id) {
  const n = namedInfo(id); if (n) return n.gender || (n.type === 'group' ? 'group' : 'male');
  if (typeOf(id) !== 'solo') return 'group';
  const u = u01(WORLD, id, 13), b = blockFor(id);
  if (b.sp.id === 'r_twerk') return u < 0.9 ? 'female' : 'male';
  return isRapper(id) ? (u < 0.18 ? 'female' : u < 0.985 ? 'male' : 'nonbinary') : (u < 0.5 ? 'female' : u < 0.97 ? 'male' : 'nonbinary');
}
export const isRealBased = (id) => id < NAMED_COUNT && REAL_BASED.has(NAMED[id].name);

// ---------- per-save world ----------
// Everything below depends on the save seed: who starts where, neutral genres, career paths.
export function createWorld(saveSeed) {
  const S = saveSeed >>> 0;
  const W = { seed: S };
  // Shuffled owner lists (same rule as roster.shuffledRoster: membership fixed, order per save).
  const listOrder = {};
  for (const list of [...ROSTER_LISTS, HOTTEST_NOW]) {
    const arr = list.artists.map((a) => a.name);
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(u01(S, strSeed(list.id), i) * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    listOrder[list.id] = arr;
  }
  W.listOrder = listOrder;
  // Rapper tier slots: count per tier and how many named artists sit at the top of each.
  const tiers = TIERS.map((t, i) => ({ i, count: t.start, named: 0 }));
  for (const list of ROSTER_LISTS) { const ti = TIERS.findIndex((t) => t.name === list.tier); tiers[ti].named += list.artists.length; }
  // Generated rappers fill the remaining slots, top tier first.
  const gens = tiers.slice().reverse().map((t) => ({ ...t, gen: t.count - t.named }));
  let acc = 0; for (const g of gens) { g.g0 = acc; acc += g.gen; }
  W.genTiers = gens;
  W.rapMul = coprimeMul(GEN_RAP, h32(S, 1) % GEN_RAP + 1); W.rapAdd = h32(S, 2) % GEN_RAP;
  W.nrMul = coprimeMul(GEN_NR, h32(S, 3) % GEN_NR + 1); W.nrAdd = h32(S, 4) % GEN_NR;
  W.namedStart = {};
  for (const list of ROSTER_LISTS) {
    const ti = TIERS.findIndex((t) => t.name === list.tier);
    listOrder[list.id].forEach((name, pos) => { W.namedStart[name] = { tier: ti, pos, of: tiers[ti].count }; });
  }
  listOrder.hottest.forEach((name, pos) => { (W.namedStart[name] ||= {}).hot = pos; });
  return W;
}

// Non-rap starting curve: rank (1 = top generated non-rap artist) -> legacy score.
const NR_CURVE = [[0, 93], [1, 91.5], [1.7, 88], [2.3, 84], [3.04, 76], [3.85, 65.5], [4.57, 56], [5.37, 44], [6.24, 27], [7.094, 0.5]];
function nrScore(rank) {
  const x = Math.log10(rank);
  for (let i = 1; i < NR_CURVE.length; i++) if (x <= NR_CURVE[i][0]) { const [x0, y0] = NR_CURVE[i - 1], [x1, y1] = NR_CURVE[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return 0.5;
}
const mulmod = (a, b, n) => { const p = a * b; return p < 9e15 ? p % n : Number((BigInt(a) * BigInt(b)) % BigInt(n)); };

// Starting position: { legacy0, current0, startTier }
export function start(W, id) {
  if (id < NAMED_COUNT) {
    const n = NAMED[id], st = W.namedStart[n.name] || {};
    let legacy0, current0;
    if (st.tier != null) { const lo = BANDS[st.tier], hi = BAND_HI[st.tier]; legacy0 = hi - (st.pos + 0.5) / st.of * (hi - lo); }
    if (st.hot != null) current0 = 99.6 - st.hot * 0.45;
    if (legacy0 == null) legacy0 = current0 - 6;          // non-rap superstars: legacy just under their heat
    if (current0 == null) {
      if (n.deceased) current0 = legacy0 - 22;
      else if (st.tier >= 6) current0 = legacy0 - 3 - 8 * u01(W.seed, id, 21);
      else current0 = Math.min(BAND_HI[st.tier] - 0.01, Math.max(BANDS[st.tier], legacy0 + (u01(W.seed, id, 22) - 0.5)));
    }
    return { legacy0, current0 };
  }
  if (id < GEN_NR0) {
    const k = id - GEN_RAP0, q = (mulmod(k, W.rapMul, GEN_RAP) + W.rapAdd) % GEN_RAP;
    let g = W.genTiers[0]; for (const t of W.genTiers) if (q >= t.g0) g = t;
    const pos = g.named + (q - g.g0), lo = BANDS[g.i], hi = BAND_HI[g.i];
    const legacy0 = hi - (pos + 0.5) / g.count * (hi - lo);
    const current0 = g.i >= 5 ? legacy0 - 6 * u01(W.seed, id, 23) : legacy0;
    return { legacy0, current0 };
  }
  const k = id - GEN_NR0, r = (mulmod(k, W.nrMul, GEN_NR) + W.nrAdd) % GEN_NR + 1;
  const legacy0 = nrScore(r) + 0.6 * (u01(W.seed, id, 24) - 0.5) * (r < 50 ? 0 : 1);
  const current0 = legacy0 >= 76 ? legacy0 - 5 * u01(W.seed, id, 25) : legacy0;
  return { legacy0, current0 };
}

// Genre (per save for neutral names; fixed for genre-flavored names and the owner's artists).
export function genreOf(W, id) {
  const n = namedInfo(id); if (n) return n.genres[0];
  const b = blockFor(id); if (b.sp.lock) return b.sp.lock;
  return pickCum(isRapper(id) ? RAP_CUM : NONRAP_CUM, u01(W.seed, id, 31));
}
// The genre an artist has in every save (owner's artists, genre-flavored names), or null if it varies.
export function fixedGenreOf(id) { const n = namedInfo(id); if (n) return n.genres[0]; return blockFor(id).sp.lock || null; }
export function secondaryGenres(W, id) {
  const n = namedInfo(id); if (n) return n.genres.slice(1);
  const g = genreOf(W, id), out = [], rap = isRapper(id);
  const pool = rap ? RAP_KEYS : NONRAP_KEYS;
  const k = u01(W.seed, id, 32) < 0.45 ? 0 : u01(W.seed, id, 33) < 0.75 ? 1 : 2;
  for (let i = 0; i < k; i++) { let x = pool[Math.floor(u01(W.seed, id, 34 + i) * pool.length)]; if (u01(W.seed, id, 40 + i) < 0.12) x = rap ? 'rnb' : 'hiphop'; if (x !== g && !out.includes(x)) out.push(x); }
  if (!rap && ['pop_music', 'rock', 'electronic'].includes(g) && u01(W.seed, id, 39) < 0.08 && !out.includes('psychedelic')) out.push('psychedelic');
  return out;
}

// Age at the start of the save (week 0).
export function age0(W, id) {
  const st = start(W, id), t = tierIndexOf(st.legacy0);
  const ranges = [[17, 30], [18, 33], [19, 32], [20, 33], [21, 38], [23, 45], [27, 55], [29, 55], [33, 62]];
  const [a, b] = ranges[t];
  return Math.floor(a + (b - a) * u01(WORLD, id, 14));   // world seed: an artist's age is part of who they are
}

// ---------- careers ----------
const DECLINE = [0.2, 0.8, 2.4, 2.8, 1.5, 1.1, 0.8, 0.6, 0.5];        // current-score drift per year without a rise (by starting tier)
export const LEGACY_DECAY = [0.3, 0.5, 2.2, 2.6, 0.7, 0.35, 0.18, 0.08, 0.04];
const KEY = 13;                                                         // weeks between noise keyframes
const smooth = (t) => t * t * (3 - 2 * t);
function noiseAt(S, id, w) { const k = Math.floor(w / KEY), f = smooth((w - k * KEY) / KEY); const a = gauss(S, id, 101, k), b = gauss(S, id, 101, k + 1); return a + (b - a) * f; }

// Career plan: when a rise happens, how long, how big; breakout; slump; retirement; death. All O(1).
// Per-save deaths caused in the open world (set by industry.js and the scan worker).
export const KILLED = new Map();
export function plan(W, id) {
  const S = W.seed, st = start(W, id), t0 = tierIndexOf(st.legacy0), a0 = age0(W, id);
  const riseStart = -Math.log(1 - u01(S, id, 51) * 0.999) / 0.045 * 52;    // ~4.5%/yr chance a rise begins
  // The bigger you already are, the slower you can grow (the top is crowded and hard to climb).
  const room = Math.max(0.12, 1 - st.current0 / 100) * 1.6;
  const riseLen = (1 + 4 * u01(S, id, 52)) * 52, riseRate = (2.5 + 5 * u01(S, id, 53) ** 2) * Math.min(1.2, room);
  const bLam = t0 >= 6 ? 0.008 : t0 >= 4 ? 0.02 : 0.03;                   // breakout / viral moment
  const breakW = -Math.log(1 - u01(S, id, 54) * 0.999) / bLam * 52, breakMag = (6 + 16 * u01(S, id, 55) ** 2) * Math.min(1.2, room);
  const slumpW = -Math.log(1 - u01(S, id, 56) * 0.999) / 0.02 * 52, slumpMag = 3 + 8 * u01(S, id, 57);
  const retireAge = t0 >= 7 ? 99 : 38 + 27 * u01(S, id, 58);
  const comebackW = u01(S, id, 59) < 0.18 ? (retireAge - a0) * 52 + (1 + 5 * u01(S, id, 60)) * 52 : Infinity;
  // Death: natural causes by age for everyone; other causes (1 in 10,000 a year) only for non-real-based artists.
  const n = namedInfo(id);
  let deathW = Infinity, cause = null;
  if (n && n.deceased) { deathW = -1; cause = 'before the game began'; }
  else {
    const natAge = Math.max(52, Math.min(101, 77 + 10 * gauss(WORLD, id, 61)));
    const natW = (natAge - a0) * 52;
    const otherW = isRealBased(id) ? Infinity : -Math.log(1 - u01(S, id, 62) * 0.999999) / 0.0001 * 52;
    if (natW < otherW) { deathW = natW; cause = natAge > 70 ? 'old age' : 'natural causes'; } else { deathW = otherW; cause = ['an overdose', 'a shooting', 'a car crash', 'a helicopter crash', 'a motorcycle crash', 'a sudden illness'][Math.floor(u01(S, id, 63) * 6)]; }
  }
  const kd = KILLED.get(id); if (kd && kd.w < deathW) { deathW = kd.w; cause = kd.cause; }
  return { st, t0, a0, riseStart, riseLen, riseRate, breakW, breakMag, slumpW, slumpMag, retireW: (retireAge - a0) * 52, comebackW, deathW, cause, amp: 2.2 + 2 * u01(S, id, 64) };
}

// Current score at week w (before sparse per-save boosts, which industry.js adds).
export function baseScore(W, id, w, P = plan(W, id)) {
  if (w > P.deathW && P.deathW >= 0) return Math.max(0, baseScore(W, id, P.deathW, { ...P, deathW: Infinity }) - 2 * (w - P.deathW) / 52);
  const yrs = w / 52;
  let s = P.st.current0;
  if (P.deathW < 0) return Math.max(0, s - 1.2 * yrs);                      // passed away before the game
  // Drift: decline by tier, faster after 36, a rise period overrides it while it lasts.
  const ageNow = P.a0 + yrs;
  const decl = DECLINE[P.t0] + Math.max(0, ageNow - 36) * 0.12;
  const rs = Math.max(0, Math.min(w, P.riseStart)) / 52, re = Math.max(0, Math.min(w, P.riseStart + P.riseLen)) / 52;
  const riseYrs = re - rs;
  s += -decl * (yrs - riseYrs) + P.riseRate * riseYrs;
  // Retirement: popularity fades fast after retiring (unless a comeback).
  if (w > P.retireW) s -= 5 * Math.min(w - P.retireW, (P.comebackW > w ? w : P.comebackW) - P.retireW) / 52;
  if (w > P.comebackW) s += 6 * Math.exp(-(w - P.comebackW) / 40);
  if (w >= P.breakW) s += P.breakMag * (0.5 + 0.5 * Math.exp(-(w - P.breakW) / 26));
  if (w >= P.slumpW) s -= P.slumpMag * (0.5 + 0.5 * Math.exp(-(w - P.slumpW) / 20));
  s += P.amp * (noiseAt(W.seed, id, w) - noiseAt(W.seed, id, 0));
  // Soft ceiling: above 90 every extra point is harder to get, so the very top stays rare.
  if (s > 90) s = 90 + 9.9 * (1 - Math.exp(-(s - 90) / 9.9));
  return Math.max(0, Math.min(99.9, s));
}
export const isDead = (P, w) => P.deathW < 0 || w > P.deathW;
// ---------- relative popularity ----------
// Raw career scores drift (stars age, newcomers rise). What players see is RELATIVE popularity: each
// scan measures where artists stand and maps raw scores so the overall shape of the industry stays like
// the starting one (there's always a #1 superstar, always ~1,000 Well-Known-level names...), while who
// holds each spot keeps changing. The map is a monotone curve through the raw scores at fixed ranks.
export const IDENTITY = (x) => x;
export const MAP_RANKS = [1, 2, 3, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 300000, 600000, 1000000, 2000000, 4000000, 8000000, 12000000];
export function makeMap(rawQ, dispQ) {
  if (!rawQ || !dispQ || rawQ.length < 2) return IDENTITY;
  // rawQ/dispQ are descending (rank 1 first). Interpolate; extrapolate with slope 1 past the ends.
  const n = rawQ.length;
  return (x) => {
    if (x >= rawQ[0]) return Math.min(99.9, dispQ[0] + (x - rawQ[0]) * 0.3);
    if (x <= rawQ[n - 1]) return Math.max(0, dispQ[n - 1] + (x - rawQ[n - 1]));
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rawQ[m] >= x) lo = m; else hi = m; }
    const r0 = rawQ[lo], r1 = rawQ[hi]; const f = r0 === r1 ? 0 : (x - r1) / (r0 - r1);
    return dispQ[hi] + (dispQ[lo] - dispQ[hi]) * f;
  };
}
// ach = achievement points (awards, #1 hits, certifications) from industry.js for this artist.
export const AT_ACH = 2.5, GOAT_ACH = 6;
export function legacyBase(W, id, w, score, P, ach = 0, map = IDENTITY) {
  // Legacy (career tier) follows popularity, but slowly: at most 6 points a year upward, so a hot
  // Well-Known artist doesn't become a GOAT overnight. It remembers peaks (end of a rise, a breakout)
  // and only fades from them gradually, faster for mid tiers (owner's stall rules: stalled Breakout ->
  // Up-and-Coming, stalled Up-and-Coming -> Underground).
  const dead = isDead(P, w), wEnd = dead ? Math.max(0, P.deathW) : w;
  const L0 = P.st.legacy0, cap = (c) => L0 + 6 * c / 52;
  let L = L0 - LEGACY_DECAY[P.t0] * wEnd / 52, peak = L0;
  const at = (c, sc) => { const v = Math.min(sc - 2, cap(c)); if (v > peak) peak = v; return v - LEGACY_DECAY[tierIndexOf(v)] * (wEnd - c) / 52; };
  L = Math.max(L, at(wEnd, dead ? map(baseScore(W, id, wEnd, P)) : score));
  const re = P.riseStart + P.riseLen;
  if (re < wEnd) L = Math.max(L, at(re, map(baseScore(W, id, re, P))));
  const bp = P.breakW + 4; if (bp < wEnd) L = Math.max(L, at(bp, map(baseScore(W, id, bp, P))));
  L += ach * 0.5;
  if (isRapper(id) && peak + ach * 0.5 >= BANDS[1]) L = Math.max(L, BANDS[1]);   // Underground is a floor once reached
  // GOAT and All-Timers are never reached by popularity alone: an artist needs real achievements
  // (awards, #1 hits, certifications) tracked by industry.js. The owner's lists start there.
  if (L0 < BANDS[8] && ach < GOAT_ACH) L = Math.min(L, BANDS[8] - 0.05);
  if (L0 < BANDS[7] && ach < AT_ACH) L = Math.min(L, BANDS[7] - 0.05);
  return L;
}
// Trajectory label for profiles.
export function trajectory(W, id, w, P = plan(W, id)) {
  if (isDead(P, w)) return 'Deceased';
  if (w > P.retireW && w < P.comebackW) return 'Retired';
  if (w >= P.comebackW && w - P.comebackW < 52) return 'Comeback';
  const d = baseScore(W, id, w, P) - baseScore(W, id, Math.max(0, w - 8), P);
  return d > 2.5 ? 'Rising fast' : d > 0.6 ? 'Rising' : d < -2 ? 'Falling' : d < -0.6 ? 'Cooling off' : 'Steady';
}

// ---------- derived stats ----------
const jitter = (id, k) => 0.82 + 0.36 * u01(WORLD, id, k);
export const mlJitter = (id) => jitter(id, 71);
export function statsOf(W, id, w, score, legacy, P) {
  const ml = Math.round(mlOfScore(score) * jitter(id, 71) * (score < 1 ? score : 1));
  const rap = isRapper(id);
  const followers = Math.round(ml * (rap ? 1.6 : 1.1) * jitter(id, 72) + mlOfScore(legacy) * 0.4);
  let fans = Math.round(mlOfScore(Math.max(score, legacy - 4)) * 1.5 * jitter(id, 73));
  const n = namedInfo(id); if (n && n.name === 'T. Swizz') fans = Math.round(500_000_000 * mlOfScore(score) / mlOfScore(P.st.current0));
  const age = P.a0 + w / 52, careerYrs = Math.max(0.5, Math.min(age - 16, (age - 16) * (0.4 + 0.6 * u01(WORLD, id, 74))));
  const totalStreams = Math.round(mlOfScore(Math.max(score, legacy)) * 9 * careerYrs * jitter(id, 75));
  const netWorth = Math.round(totalStreams * 0.0035 + mlOfScore(legacy) * 0.25 * careerYrs * jitter(id, 76) - 2000 + 30000 * u01(WORLD, id, 77));
  return { ml, followers, fans, totalStreams, netWorth: Math.max(0, netWorth), careerYrs };
}

// ---------- inverse lookups (who starts at a given position) ----------
function modInverse(a, n) { let [t, nt, r, nr] = [0n, 1n, BigInt(n), BigInt(a)]; while (nr) { const q = r / nr; [t, nt] = [nt, t - q * nt]; [r, nr] = [nr, r - q * nr]; } if (t < 0n) t += BigInt(n); return Number(t); }
// Rapper at starting slot pos (0 = the very top of the GOAT tier).
export function rapperAtSlot(W, pos) {
  let start = 0;
  for (let t = TIERS.length - 1; t >= 0; t--) {
    const c = TIERS[t].start;
    if (pos < start + c) {
      const o = pos - start, g = W.genTiers.find((x) => x.i === t);
      if (o < g.named) { const list = ROSTER_LISTS.find((l) => l.tier === TIERS[t].name); return namedIdOf(W.listOrder[list.id][o]); }
      const q = g.g0 + (o - g.named);
      W.rapInv ??= modInverse(W.rapMul, GEN_RAP);
      const k = mulmod(((q - W.rapAdd) % GEN_RAP + GEN_RAP) % GEN_RAP, W.rapInv, GEN_RAP);
      return GEN_RAP0 + k;
    }
    start += c;
  }
  return -1;
}
// Generated non-rap artist with starting rank r (1 = top).
export function nonRapAtRank(W, r) {
  W.nrInv ??= modInverse(W.nrMul, GEN_NR);
  const q = r - 1, k = mulmod(((q - W.nrAdd) % GEN_NR + GEN_NR) % GEN_NR, W.nrInv, GEN_NR);
  return GEN_NR0 + k;
}
export const NAMED_IDS = () => NAMED.map((_, i) => i);
