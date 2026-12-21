// Music videos: pick a director, location, visual style, extras and production level for a song.
// Quality comes from the crew and budget (plus how well the style fits the genre and some luck).
// A video brings views every day for a while and lifts the song's streams.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex, advance } from './calendar.js';
import { transact, money } from './economy.js';
import { restore } from './needs.js';
import * as ind from '../industry/industry.js';
import * as lvl from './level.js';

export const DIRECTORS = [
  { id: 'friend',  name: 'Your friend with a phone', fee: 0,      q: 0.18, tier: 0 },
  { id: 'local',   name: 'Dre Vision (local)',       fee: 600,    q: 0.4,  tier: 0 },
  { id: 'indie',   name: 'Lumen Kids',               fee: 6000,   q: 0.58, tier: 1 },
  { id: 'pro',     name: 'Kali Frames',              fee: 45000,  q: 0.75, tier: 3 },
  { id: 'elite',   name: 'Coleman Hughes Studio',    fee: 250000, q: 0.88, tier: 5 },
  { id: 'legend',  name: 'Hype Willy Films',         fee: 900000, q: 0.96, tier: 6 },
];
export const LOCATIONS = [
  { id: 'block',    name: 'Your block',          cost: 0,     fit: ['drill', 'trap', 'oldschool', 'southern', 'slab', 'michigan'] },
  { id: 'studio',   name: 'In the studio',       cost: 200,   fit: ['lyricist', 'oldschool', 'emo'] },
  { id: 'club',     name: 'Nightclub',           cost: 3000,  fit: ['twerk', 'pop', 'trap', 'mumble'] },
  { id: 'rooftop',  name: 'Downtown rooftop',    cost: 5000,  fit: ['melodic', 'pop', 'lyricist', 'psychedelic'] },
  { id: 'cars',     name: 'Car meet / slab parade', cost: 4000, fit: ['slab', 'southern', 'trap'] },
  { id: 'church',   name: 'Church',              cost: 1500,  fit: ['christian', 'oldschool'] },
  { id: 'mansion',  name: 'Rented mansion',      cost: 25000, fit: ['trap', 'mumble', 'pop', 'twerk'] },
  { id: 'desert',   name: 'Desert / out of town', cost: 40000, fit: ['psychedelic', 'emo', 'melodic'] },
];
export const STYLES = [
  { id: 'performance', name: 'Performance',  mult: 1,    fit: ['drill', 'trap', 'oldschool', 'lyricist', 'michigan'] },
  { id: 'story',       name: 'Story / short film', mult: 1.35, fit: ['lyricist', 'emo', 'christian'] },
  { id: 'party',       name: 'Party',        mult: 1.1,  fit: ['twerk', 'pop', 'mumble', 'meme'] },
  { id: 'luxury',      name: 'Luxury flex',  mult: 1.25, fit: ['trap', 'mumble', 'southern', 'slab'] },
  { id: 'trippy',      name: 'Trippy visuals', mult: 1.3, fit: ['psychedelic', 'melodic', 'emo'] },
  { id: 'animated',    name: 'Animated',     mult: 1.2,  fit: ['meme', 'pop', 'psychedelic'] },
  { id: 'onetake',     name: 'One take',     mult: 0.8,  fit: ['lyricist', 'oldschool', 'drill'] },
];
export const EXTRAS = [[0, 'None'], [20, '20 extras'], [100, '100 extras'], [500, '500 extras']];
export const PRODUCTION = [[0, 'Bare bones'], [2000, 'Decent gear & editing'], [15000, 'Pro crew, color grade'], [80000, 'Cinema cameras, VFX'], [400000, 'Blockbuster']];

export function ensureVideos(s = game.state) { s.videos ||= []; return s.videos; }
export function quote({ director, location, style, extras = 0, production = 0 }) {
  const D = DIRECTORS.find((d) => d.id === director), L = LOCATIONS.find((l) => l.id === location), S = STYLES.find((x) => x.id === style);
  if (!D || !L || !S) return null;
  const cost = Math.round(D.fee + L.cost * S.mult + extras * 60 + production);
  return { D, L, S, cost };
}
export function canShoot(songId, opts) {
  const s = game.state, x = s.music.songs.find((q) => q.id === songId), Q = quote(opts);
  if (!x || !x.recorded) return 'Pick a recorded song.';
  if (ensureVideos(s).some((v) => v.songId === songId)) return 'This song already has a video.';
  if (!Q) return 'Choose a director, location and style.';
  if (ind.playerTierIdx() < Q.D.tier) return `${Q.D.name} only works with bigger artists.`;
  if (s.finances.cash < Q.cost) return `This shoot costs ${money(Q.cost)}.`;
  if (s.needs.energy < 25) return 'You need energy for a long shoot day. Rest first.';
  return '';
}
export function shoot(songId, opts) {
  const s = game.state, err = canShoot(songId, opts); if (err) return { ok: false, msg: err };
  const x = s.music.songs.find((q) => q.id === songId), Q = quote(opts), r = new Rng(`${s.worldSeed}:video:${songId}`);
  transact(-Q.cost, `Music video — "${x.title}"`);
  advance(10 * 60); restore('energy', -35);
  const fit = (Q.L.fit.includes(x.genre) ? 0.07 : 0) + (Q.S.fit.includes(x.genre) ? 0.08 : 0);
  const budget = Math.min(0.22, Math.log10(1 + (opts.production || 0) + (opts.extras || 0) * 60) / 25);
  const quality = Math.max(0.05, Math.min(0.99, Q.D.q * 0.62 + budget + fit + (x.quality || 0.4) * 0.12 + r.float(-0.08, 0.08)));
  const v = { id: 'v' + (s.videos.length + 1), songId, title: x.title, day: dayIndex(), cost: Q.cost, director: Q.D.name, location: Q.L.name, style: Q.S.name, extras: opts.extras || 0, quality: Math.round(quality * 100) / 100, views: 0, daily: [], base: 0 };
  // First-week views come from your followers, the video's quality and a chance of going viral.
  const viral = r.chance(0.03 + quality * 0.06);
  v.base = Math.max(50, (s.career.followers * 0.25 + 300) * (0.3 + quality * 1.4) * (viral ? r.float(6, 20) : 1));
  v.viral = viral;
  s.videos.push(v);
  if (x.stats) x.stats.base *= 1 + quality * 0.35 + (viral ? 0.5 : 0); else x.videoBoost = 1 + quality * 0.35;
  lvl.addXp(0.3 + quality * 0.8, `Music video for "${x.title}"`);
  if (viral) ind.news(`${s.player.artistName}'s video for "${x.title}" is going viral.`, [], 'video');
  const grade = quality > 0.85 ? 'stunning' : quality > 0.7 ? 'great' : quality > 0.5 ? 'solid' : quality > 0.3 ? 'rough' : 'cheap-looking';
  return { ok: true, msg: `Shot the video for "${x.title}". It came out ${grade} (quality ${Math.round(quality * 100)}).${viral ? ' It\'s going viral!' : ''}`, v };
}
// Views every day: a launch spike that fades into a long tail.
bus.on('newDay', () => {
  const s = game.state; if (!s || !s.videos) return; const d = dayIndex();
  for (const v of s.videos) {
    const age = d - v.day; if (age < 0) continue;
    const n = Math.round(v.base * (age < 7 ? 1 - age * 0.08 : 0.4 * Math.exp(-(age - 7) / 45) + 0.02));
    v.views += n; v.daily.push(n); if (v.daily.length > 60) v.daily.shift();
    v.owed = (v.owed || 0) + n * 0.002;
    s.career.followers += Math.round(n * 0.003);
  }
  if (d % 7 === 0) { const owed = s.videos.reduce((a, v) => a + (v.owed || 0), 0); if (owed >= 1) transact(Math.round(owed), 'Video ad revenue (week)'); for (const v of s.videos) v.owed = 0; }
});
