// Rap genre popularity (owner's 2026 starting rankings). Every genre has a worldwide score
// (0-100) plus regional scores per city. Scores move every game week: momentum, slow drift,
// surprise surges/declines, and the success of songs in that genre (the player's included).
// Phase 3 adds NPC artists driving trends, regional scenes spreading and new subgenres emerging.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { GENRES } from '../data/options.js';

// Starting worldwide popularity: Very High ~85-92, High ~68-74, Moderate ~50-56, Low ~30-36.
export const START_POPULARITY = {
  trap: 92, melodic: 90, mumble: 88, pop: 86,
  twerk: 74, drill: 71, southern: 68,
  oldschool: 56, lyricist: 53, christian: 50, psychedelic: 48,
  emo: 36, meme: 33, slab: 30,
};
export const LEVELS = [[80, 'Very High'], [62, 'High'], [45, 'Moderate'], [0, 'Low']];
export const levelOf = (v) => LEVELS.find(([min]) => v >= min)[1];
// Regional leanings: how much more/less a genre is liked in each city than worldwide.
const REGIONAL = {
  houston: { slab: 28, southern: 16, trap: 4, twerk: 4 },
  atlanta: { trap: 8, twerk: 10, southern: 10, melodic: 4 },
  newyork: { drill: 14, oldschool: 14, lyricist: 12, pop: -4 },
  losangeles: { melodic: 6, pop: 6, oldschool: 8, emo: 6, christian: -4 },
};

export function ensureGenres(s = game.state) {
  if (!s.genres) s.genres = { world: { ...START_POPULARITY }, momentum: {}, history: [], playerPush: {}, events: [] };
  s.genres.subgenres ||= []; s.genres.npcPush ||= {};
  for (const [k] of GENRES) { if (s.genres.world[k] == null) s.genres.world[k] = START_POPULARITY[k] ?? 40; if (s.genres.momentum[k] == null) s.genres.momentum[k] = 0; }
  return s.genres;
}
export function worldPopularity(genre) { const g = ensureGenres(); return g.world[genre] ?? 40; }
export function regionalPopularity(genre, cityId) { const v = worldPopularity(genre) + ((REGIONAL[cityId] || {})[genre] || 0); return Math.max(0, Math.min(100, v)); }
export function ranking(cityId) {
  const g = ensureGenres();
  return GENRES.map(([k, name]) => ({ id: k, name, world: g.world[k], region: cityId ? regionalPopularity(k, cityId) : null, momentum: g.momentum[k] || 0 }))
    .sort((a, b) => b.world - a.world).map((x, i) => ({ ...x, rank: i + 1, level: levelOf(x.world) }));
}
// How much a genre's popularity helps a release reach listeners (about 0.75 .. 1.35).
export function streamFactor(genre, cityId) { const v = 0.6 * worldPopularity(genre) + 0.4 * regionalPopularity(genre, cityId); return 0.6 + v / 100 * 0.75; }

// NPC rappers' chart streams by genre (from industry.js each week): genres that are actually
// getting played rise, genres nobody is winning with fade.
bus.on('npcGenreStreams', ({ byGenre }) => { const s = game.state; if (!s) return; ensureGenres(s).npcPush = byGenre; });
// Hybrid sounds: named from their two parent genres.
const PREFIX = { trap: 'Trap', drill: 'Drill', mumble: 'Rage', melodic: 'Melodic', emo: 'Emo', oldschool: 'Boom Bap', lyricist: 'Conscious', southern: 'Dirty South', pop: 'Pop', twerk: 'Twerk', meme: 'Meme', slab: 'Slab', christian: 'Gospel', psychedelic: 'Psych' };
const SUFFIX = ['Wave', 'Core', 'Bounce', 'Soul', 'Gaze', 'Funk'];
function hybridName(a, b, r) { return r.chance(0.35) ? `${PREFIX[a]} ${r.pick(SUFFIX)}` : `${PREFIX[a]}-${PREFIX[b]}`; }
export function subgenres() { return ensureGenres().subgenres; }
// The player's streams push their genre. Called by the music system each day.
export function recordPlayerStreams(genre, streams) { const g = ensureGenres(); g.playerPush[genre] = (g.playerPush[genre] || 0) + streams; }

function weekly({ week }) {
  const s = game.state; if (!s) return;
  const g = ensureGenres(s), r = new Rng(s.worldSeed + ':genres:' + week);
  const prevRank = ranking().map((x) => x.id);
  const npcTotal = Object.values(g.npcPush || {}).reduce((a, b) => a + b, 0);
  for (const [k, name] of GENRES) {
    let v = g.world[k], m = g.momentum[k] || 0;
    m = m * 0.8 + r.float(-0.6, 0.6);                              // trends carry on, then fade
    if (r.chance(0.006)) { const amt = r.float(4, 10); m += amt; g.events.push({ week, genre: k, text: `${name} is surging: a new sound is spreading fast.` }); }
    if (r.chance(0.006)) { const amt = r.float(3, 8); m -= amt; g.events.push({ week, genre: k, text: `${name} is cooling off as listeners move on.` }); }
    // The player's weekly streams: a song in the millions moves a genre a little; a run of huge hits moves it a lot.
    const push = g.playerPush[k] || 0; if (push > 0) m += Math.min(3, Math.log10(1 + push / 50_000) * 0.9);
    // Compared with each genre's own usual share, so it's a change in what's getting played that moves it, not size.
    if (npcTotal > 0) { const share = (g.npcPush[k] || 0) / npcTotal; g.npcBase ||= {}; const base = g.npcBase[k] ?? share; m += Math.max(-1, Math.min(1, (share / Math.max(0.004, base) - 1) * 0.6)); g.npcBase[k] = base * 0.9 + share * 0.1; }
    v += m * 0.5;
    v += (50 - v) * 0.002;                                          // very slow pull to the middle so nothing is locked forever
    if (v > 90) m -= (v - 90) * 0.06; if (v < 15) m += (15 - v) * 0.05;   // saturation: the very top is hard to hold
    g.world[k] = Math.max(5, Math.min(99, Math.round(v * 10) / 10)); g.momentum[k] = m;
  }
  // The player's sound catching on: other artists start copying it.
  const pg = s.player.genre, pPush = g.playerPush[pg] || 0;
  if (pPush > 2_000_000 && r.chance(0.08)) bus.emit('industryNews', { text: `More and more artists are copying ${s.player.artistName}'s ${GENRES.find(([k]) => k === pg)[1]} sound.`, kind: 'trend' });
  // New subgenres: only when two sounds are both surging (or the player's blend is a hit), and rarely.
  const last = g.subgenres[g.subgenres.length - 1];
  if (!last || week - last.week > 52) {
    const hot = GENRES.map(([k]) => k).filter((k) => (g.momentum[k] || 0) > 1.2).sort((a, b) => g.momentum[b] - g.momentum[a]);
    let pair = null, pioneer = null;
    const g2 = s.player.genre2;
    if (g2 && pPush > 3_000_000 && r.chance(0.12)) { pair = [pg, g2]; pioneer = s.player.artistName; }
    else if (hot.length >= 2 && r.chance(0.06)) pair = [hot[0], hot[1]];
    if (pair && !g.subgenres.some((x) => x.parents.includes(pair[0]) && x.parents.includes(pair[1]))) {
      const name = hybridName(pair[0], pair[1], r);
      if (!g.subgenres.some((x) => x.name === name)) {
        g.subgenres.push({ id: 'sub' + g.subgenres.length, name, parents: pair, week, pioneer, pop: 30 });
        const text = pioneer ? `A new sound has a name: ${name}, pioneered by ${pioneer}.` : `A new subgenre is taking shape: ${name}, blending ${GENRES.find(([k]) => k === pair[0])[1]} and ${GENRES.find(([k]) => k === pair[1])[1]}.`;
        g.events.push({ week, genre: pair[0], text }); bus.emit('industryNews', { text, kind: 'trend' }); bus.emit('toast', text);
      }
    }
  }
  for (const sg of g.subgenres) sg.pop = Math.max(5, Math.min(95, Math.round((sg.pop + ((g.momentum[sg.parents[0]] || 0) + (g.momentum[sg.parents[1]] || 0)) * 0.3 + r.float(-1, 1.2)) * 10) / 10));
  g.playerPush = {};
  if (g.events.length > 60) g.events.splice(0, g.events.length - 60);
  const now = ranking();
  if (week % 4 === 0) { g.history.push({ week, order: now.map((x) => x.id), scores: Object.fromEntries(now.map((x) => [x.id, x.world])) }); if (g.history.length > 260) g.history.shift(); }
  const top = now[0]; if (prevRank[0] !== top.id) bus.emit('toast', `${top.name} is now the most popular rap genre in the world`);
}
bus.on('newWeek', weekly);
