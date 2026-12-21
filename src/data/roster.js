// ============================================================================
//  OWNER-SUPPLIED ARTIST ROSTER — edit this file to update the starting leaderboards.
//  Names are kept exactly as supplied. Each list's members always fill that list's
//  top N slots; their ORDER inside the list is shuffled once per new save (owner's rule).
//  Generated artists fill everything below these lists (Phase 3 population system).
//
//  deceased: true = dead in game: stays in rankings/GOAT lists, catalogue keeps streaming,
//  posthumous releases/awards possible; never appears in the city, collaborates, beefs or tours.
//  Fields per artist: name (exact), genres: [primary, ...secondary] using genre keys,
//  gender (optional), type: 'solo' | 'group', style: [descriptors] (optional).
//  Anything not supplied (age, listeners, streams, net worth, label, discography)
//  is filled with sensible fictional defaults for that tier when Phase 3 builds profiles.
// ============================================================================

// Rap genre keys: mumble, oldschool, lyricist, trap, drill, emo, melodic, southern, pop, twerk, meme, slab, christian, psychedelic
// Genres are listed main first, then second, then third (owner's order).
// Other genre keys: pop_music, hiphop, rnb, country, rock, electronic, gospel, kpop
// Owner-supplied genres are used exactly as given; add new keys to OTHER_GENRES in options.js.

// Career tiers, lowest to highest, with the starting rapper population of each (owner's numbers;
// the total doesn't have to be exactly 150,000).
// Movement rules (owner's):
//  - Breakout artists who take too long to reach Well-Known fall back to Up-and-Coming.
//  - Up-and-Comers who never break out fall back to Underground.
//  - Underground is a floor: once you reach it you can never drop back to Unknown,
//    because you keep a minimum fanbase.
export const TIER_FLOOR = 'underground';
// All-Timers is its own tier (owner's rule), between Great and GOAT.
// GOAT starts with exactly the owner's 12. Nobody is handed GOAT: an artist (or the player) only
// joins by reaching GOAT-level career thresholds (fans, sales, hits, awards, longevity) in Phase 3.
export const TIERS = [
  { id: 'unknown',     name: 'Unknown',       start: 100_000 },
  { id: 'underground', name: 'Underground',   start: 35_000 },
  { id: 'upandcoming', name: 'Up-and-Coming', start: 5_000 },
  { id: 'breakout',    name: 'Breakout',      start: 1_500 },
  { id: 'wellknown',   name: 'Well-Known',    start: 1_000 },
  { id: 'famous',      name: 'Famous',        start: 350 },
  { id: 'great',       name: 'Great',         start: 100 },
  { id: 'alltimers',   name: 'All-Timers',    start: 50 },
  { id: 'goat',        name: 'GOAT',          start: 12 },
];

export const ROSTER_LISTS = [
  { id: 'unknown', title: 'Top Unknown Rappers', tier: 'Unknown', shuffle: true, artists: [
    { name: 'Pork the 3rd', genres: ['meme'] },
    { name: 'K-Swish', genres: ['trap'] },
    { name: 'Swampy Cayden', genres: ['lyricist'] },
    { name: 'Solo Kitten', genres: ['melodic'] },
    { name: 'Big Tony', genres: ['lyricist'] },
    { name: 'Big Bertha', genres: ['melodic'], gender: 'female' },
    { name: 'Toy Baby', genres: ['mumble'], gender: 'female' },
    { name: 'Mugshot Mike', genres: ['drill'] },
    { name: 'Stinky P', genres: ['mumble'] },
    { name: 'Musical Marcus', genres: ['oldschool'] },
  ] },
  { id: 'underground', title: 'Top Underground Rappers', tier: 'Underground', shuffle: true, artists: [
    { name: 'Late Night Lemur', genres: ['lyricist'] },
    { name: 'Late Night Jimbo', genres: ['oldschool'] },
    { name: 'Loafy Jay', genres: ['melodic'] },
    { name: 'Flacco', genres: ['trap'] },
    { name: 'Gang $ign Garth', genres: ['drill'] },
    { name: 'Michael “Scott” Cox', genres: ['southern'] },
    { name: 'Big Dawg', genres: ['southern'] },
    { name: 'Dizzy Dalmation', genres: ['mumble'] },
    { name: 'Generous Thugger', genres: ['meme'] },
    { name: 'Lil Dork', genres: ['meme'] },
  ] },
  { id: 'upandcoming', title: 'Top Up-and-Coming Rappers', tier: 'Up-and-Coming', shuffle: true, artists: [
    { name: 'Anth', genres: ['lyricist'] },
    { name: 'Kraig Reeves', genres: ['melodic'] },
    { name: 'Juicy Albert', genres: ['trap'] },
    { name: 'Triple Brocoli', genres: ['trap'] },
    { name: 'Roy Butler', genres: ['oldschool'] },
  ] },
  { id: 'wellknown', title: 'Top Well-Known Rappers', tier: 'Well-Known', shuffle: true, artists: [
    { name: 'P. Diddle', genres: ['oldschool'] },
    { name: 'Ice Slice', genres: ['twerk', 'drill'], gender: 'female' },
    { name: 'Ghost Alone', genres: ['melodic', 'rnb', 'trap'] },
    { name: 'Finna', genres: ['mumble', 'melodic'] },
    { name: 'Neat', genres: ['mumble'] },
    { name: 'Lonnie Oliver', genres: ['melodic', 'psychedelic'] },
    { name: 'Micro SMG Vertical', genres: ['melodic', 'mumble'] },
    { name: 'NFL Old Guy', genres: ['mumble'] },
    { name: 'Party G', genres: ['twerk'], gender: 'female' },
    { name: 'Sexual Blue', genres: ['twerk', 'trap'], gender: 'female' },
    { name: 'Boat Driver', genres: ['trap', 'psychedelic'] },
    { name: 'Sharko & On Tech', genres: ['trap'], type: 'group' },
    { name: 'The Adult', genres: ['trap'] },
    { name: 'Hippie Orange', genres: ['emo', 'melodic'] },
    { name: 'Big Dumpy', genres: ['mumble'] },
  ] },
  { id: 'alltimers', title: 'All-Timers', tier: 'All-Timers', shuffle: true, artists: [
    { name: 'The Past', genres: ['mumble', 'trap'] },
    { name: 'Tractor Scoot', genres: ['psychedelic', 'trap'] },
    { name: 'Juicy Earth', deceased: true, genres: ['emo', 'melodic', 'trap'] },
    { name: 'Clayboy Party', genres: ['mumble', 'psychedelic'] },
    { name: 'K. Cole', genres: ['lyricist'] },
    { name: 'Old Convict', genres: ['mumble'] },
    { name: 'Lid Cutty', genres: ['psychedelic', 'melodic'] },
    { name: 'GG Jahfrey', deceased: true, genres: ['emo'] },
    { name: 'Goofy Rabbit', genres: ['melodic'] },
    { name: 'Big Adult', genres: ['trap', 'mumble'] },
    { name: 'King Chiefer', genres: ['trap', 'drill', 'pop'] },
  ] },
  { id: 'goat', title: 'GOAT List', tier: 'GOAT', shuffle: true, artists: [
    { name: 'Jontay Best', genres: ['oldschool', 'christian'] },
    { name: 'Killa Dwayne', genres: ['lyricist', 'trap'] },
    { name: 'Gem & M’s', genres: ['lyricist', 'oldschool'] },
    { name: 'Snoop Hogg', genres: ['oldschool'] },
    { name: 'Multi-Pack', deceased: true, genres: ['oldschool'] },
    { name: 'Jake', genres: ['melodic', 'trap', 'rnb'] },
    { name: 'Cubicle Glacier', genres: ['oldschool'] },
    { name: 'Big Langston', deceased: true, genres: ['oldschool'] },
    { name: 'Hey G', genres: ['oldschool'] },
    { name: 'Duckworthy Lamarcus', genres: ['lyricist', 'oldschool'] },
    { name: 'Eighty Dolla', genres: ['oldschool'] },
    { name: 'Mickie Spinaj', genres: ['twerk', 'pop', 'trap'], gender: 'female' },
  ] },
];

// Current-popularity list across ALL genres (separate from career tiers / GOAT status).
// Rappers here are the same artists as in the lists above (matched by exact name).
export const HOTTEST_NOW = { id: 'hottest', title: 'Hottest Artists in the World (right now)', shuffle: true, artists: [
  { name: 'T. Swizz', genres: ['pop_music'], gender: 'female' },
  { name: 'Jake', genres: ['melodic', 'trap', 'rnb'] },
  { name: 'Goofy Rabbit', genres: ['melodic'] },
  { name: 'The End', genres: ['pop_music'] },
  { name: 'Ghost Alone', genres: ['melodic', 'rnb', 'trap'] },
  { name: 'Jabrina Ruggenter', genres: ['pop_music'], gender: 'female' },
  { name: 'GTS', genres: ['kpop'], type: 'group' },
  { name: 'Smella Lately', genres: ['country'], gender: 'female' },
  { name: 'Neat', genres: ['mumble'] },
  { name: 'Clayboy Party', genres: ['mumble', 'psychedelic'] },
  { name: 'Dave Corvette', genres: ['pop_music', 'psychedelic'] },
  { name: 'Miss Eyelash', genres: ['pop_music'], gender: 'female' },
  { name: 'Duckworthy Lamarcus', genres: ['lyricist', 'oldschool'] },
] };

// Characters loosely based on real artists (parody names). Owner's rules:
//  - Their personality, sound, style and career arc are loosely inspired by the real artist
//    (no real photos, real private details or real-life events).
//  - In the background simulation they only ever die of natural causes / old age.
//  - In the open world they are ordinary characters: the crime system applies to them like
//    anyone else, with the extra heat a famous victim brings. No special missions target them.
// Everyone else (owner's originals and generated artists) can die of anything, rarely.
export const REAL_BASED = new Set([
  // Well-Known
  'P. Diddle', 'Ice Slice', 'Ghost Alone', 'Finna', 'Neat', 'Lonnie Oliver', 'Micro SMG Vertical',
  'NFL Old Guy', 'Party G', 'Sexual Blue', 'Boat Driver', 'Sharko & On Tech', 'The Adult', 'Hippie Orange', 'Big Dumpy',
  // All-Timers
  'The Past', 'Tractor Scoot', 'Juicy Earth', 'Clayboy Party', 'K. Cole', 'Old Convict', 'Lid Cutty', 'GG Jahfrey', 'Goofy Rabbit', 'Big Adult', 'King Chiefer',
  // GOAT
  'Jontay Best', 'Killa Dwayne', 'Gem & M’s', 'Snoop Hogg', 'Multi-Pack', 'Jake', 'Cubicle Glacier', 'Big Langston',
  'Hey G', 'Duckworthy Lamarcus', 'Eighty Dolla', 'Mickie Spinaj',
  // Hottest (non-rap)
  'T. Swizz', 'The End', 'Jabrina Ruggenter', 'GTS', 'Smella Lately', 'Dave Corvette', 'Miss Eyelash',
]);

// Background death rates (kept deliberately low so deaths stay rare news, not constant).
//  - Natural causes: rises with age; almost zero under 50 (applies to everyone).
//  - Any other cause (overdose, shooting, crash, helicopter crash...): only for non-real-based
//    artists, 1 in 10,000 per year. Across the top 1,000 artists that's roughly one every 10 years.
export const DEATH_RATES = { otherCausesPerYear: 0.0001 };

// Fixed starting numbers (owner's choice). Everything not listed here, for every artist
// including the GOATs, is randomized within that artist's tier when Phase 3 builds profiles.
// T. Swizz starts with 500 million fans: the target for everyone to chase.
export const SCALE_HINTS = {
  'T. Swizz': { fans: 500_000_000 },
};

// The generated artist population uses this FIXED seed, so every save on every device
// has exactly the same artists (names, hometowns, genres, starting careers).
// Only the order inside the owner's lists above is shuffled per save.
export const WORLD_POPULATION_SEED = 'rapperman-world-v1';

// Per-save shuffle of each list's order (membership never changes). Deterministic from the save's seed.
export function shuffledRoster(seed, rngFactory) {
  const out = {};
  for (const list of [...ROSTER_LISTS, HOTTEST_NOW]) {
    const r = rngFactory(seed + ':' + list.id);
    const arr = list.artists.slice();
    if (list.shuffle) for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    out[list.id] = arr.map((a, i) => ({ ...a, rank: i + 1 }));
  }
  return out;
}
