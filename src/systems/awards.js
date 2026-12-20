// Yearly music awards. Every week the charts feed a running tally for the year (streams on the
// Global Top 100 by song, artist, album and genre). In the second week of February the ceremony
// names five nominees per category and a winner, from real performance plus a little critics' taste.
// The player competes on the same numbers as everyone else.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { u01 } from '../industry/hash.js';
import { dateOf } from './calendar.js';
import * as ind from '../industry/industry.js';
import * as P from '../industry/population.js';
import * as lvl from './level.js';

export const CATEGORIES = [
  ['aoty', 'Artist of the Year'], ['roty', 'Rapper of the Year'], ['album', 'Album of the Year'], ['song', 'Song of the Year'],
  ['new', 'Best New Artist'], ['live', 'Best Live Performer'], ['collab', 'Best Collaboration'], ['producer', 'Best Producer'],
  ['pop', 'Best Pop Artist'], ['country', 'Best Country Artist'], ['rnb', 'Best R&B Artist'],
];
const PRODUCERS = ['Metro Moonlight', 'Southside Sam', 'Wheezy Waves', 'Pi\'erre Bourbon', 'Tay Keith Richards', 'Zaytoven Grand', 'Mike Will Power', 'London on Da Drum', 'Murda Beatz Inc', 'Boi-1da Lite', '40 Watts', 'Hit-Boy Wonder'];

export function ensureAwards(s = game.state) {
  s.awards ||= { year: null, acc: null, history: [], mine: [], live: { shows: 0, score: 0 } };
  s.awards.live ||= { shows: 0, score: 0 };
  return s.awards;
}
const yearOfWeek = (w) => dateOf(w * 7 * 1440).getFullYear();
function freshAcc(year) { return { year, songs: {}, artists: {}, albums: {}, genre: {}, collabs: {}, debut: {} }; }

// Weekly tally from the Global chart (NPCs + player alike).
function tally({ week: w }) {
  const s = game.state; if (!s || !s.industry) return;
  const a = ensureAwards(s), y = yearOfWeek(w);
  if (!a.acc || a.acc.year !== y) { const prev = a.acc; a.acc = freshAcc(y); if (prev && prev.year < y && !a.history.some((h) => h.year === prev.year)) a.pending = prev; }
  const acc = a.acc;
  for (const e of ind.chartView('global')) {
    if (!e.weekly) continue;
    const who = e.player ? 'p' : e.artistId;
    acc.songs[e.k] ||= { title: e.title, artist: e.artist, id: e.player ? -1 : e.artistId, feat: e.featId ?? null, featName: e.feat, streams: 0, best: 101 };
    acc.songs[e.k].streams += e.weekly; acc.songs[e.k].best = Math.min(acc.songs[e.k].best, e.pos);
    acc.artists[who] = (acc.artists[who] || 0) + e.weekly;
    const g = e.player ? 'rap' : P.CHART_GENRE(e.genre);
    (acc.genre[g] ||= {})[who] = (acc.genre[g][who] || 0) + e.weekly;
    if (e.featId != null) acc.collabs[e.k] = (acc.collabs[e.k] || 0) + e.weekly;
    // Albums: a release key is the part before the track number.
    if (!e.player) { const rk = e.k.split(':')[0], rel = ind.releasesBetween(e.artistId, e.releaseWeek - 1, e.releaseWeek + 1).find((r) => String(r.key) === rk); if (rel && rel.type === 'album') { acc.albums[rk] ||= { title: rel.title, id: e.artistId, artist: e.artist, streams: 0 }; acc.albums[rk].streams += e.weekly; } }
    else { const rel = s.music.releases.find((r) => r.songIds && r.songIds.includes(e.k.slice(2))); if (rel && rel.type === 'album') { acc.albums['p' + rel.id] ||= { title: rel.title, id: -1, artist: s.player.artistName, streams: 0 }; acc.albums['p' + rel.id].streams += e.weekly; } }
  }
  // Ceremony: second week of February.
  const d = dateOf(w * 7 * 1440);
  if (a.pending && d.getMonth() === 1 && d.getDate() >= 8) { ceremony(a.pending, w); a.pending = null; }
}

const critic = (seed, key) => 0.85 + 0.3 * u01(seed, key, 501);
function rank(obj, seed, n = 5, filter = () => true) {
  return Object.entries(obj).filter(([k]) => filter(k)).map(([k, v]) => [k, (typeof v === 'number' ? v : v.streams) * critic(seed, String(k).length * 7919 + Number(String(k).replace(/\D/g, '').slice(-6) || 0))]).sort((x, y) => y[1] - x[1]).slice(0, n);
}
const isPlayerKey = (k) => k === 'p' || String(k).startsWith('p:') || String(k).startsWith('pp');
function nameOfKey(k) { return k === 'p' ? game.state.player.artistName : P.nameOf(Number(k)); }

function ceremony(acc, w) {
  const s = game.state, a = ensureAwards(s), seed = ind.world().seed + acc.year;
  const out = { year: acc.year, week: w, cats: [] };
  const artistNom = (map) => rank(map, seed).map(([k]) => ({ id: k === 'p' ? -1 : Number(k), name: nameOfKey(k), player: k === 'p' }));
  const rapperMap = {}; for (const [k, v] of Object.entries(acc.genre.rap || {})) rapperMap[k] = v;
  const newMap = {}; for (const [k, v] of Object.entries(acc.artists)) { if (k === 'p') { if (s.music.releases.length && w * 7 - s.music.releases[0].day <= 2.2 * 365) newMap[k] = v; continue; } const p = ind.profile(Number(k)); if (p.careerYrs <= 2.5) newMap[k] = v; else if (p.careerYrs <= 4) newMap['~' + k] = v * 0.5; }
  for (const k of Object.keys(newMap)) if (k[0] === '~') { const id = k.slice(1); if (Object.keys(newMap).filter((x) => x[0] !== '~').length < 5) newMap[id] ??= newMap[k]; delete newMap[k]; }
  const liveMap = {}; for (const [k, v] of Object.entries(acc.artists)) if (k !== 'p') { const tr = ind.ensureIndustry().tours?.filter((t) => t.id === Number(k) && yearOfWeek(t.w0) === acc.year).length || 0; if (tr) liveMap[k] = v * (1 + tr); }
  if (a.live.shows >= 5) liveMap.p = (acc.artists.p || 0) * (a.live.score / a.live.shows) * 2 + a.live.shows * 20000;
  const songNom = (map) => rank(map, seed).map(([k]) => { const x = acc.songs[k]; return { id: x.id, name: `"${x.title}" — ${x.artist}${x.featName ? ` feat. ${x.featName}` : ''}`, player: x.id === -1, k }; });
  const cats = {
    aoty: artistNom(acc.artists), roty: artistNom(rapperMap),
    album: rank(acc.albums, seed).map(([k]) => { const x = acc.albums[k]; return { id: x.id, name: `${x.title} — ${x.artist}`, player: x.id === -1 }; }),
    song: songNom(acc.songs), new: artistNom(newMap), live: artistNom(liveMap),
    collab: rank(Object.fromEntries(Object.entries(acc.collabs).map(([k, v]) => [k, v])), seed).map(([k]) => { const x = acc.songs[k]; return { id: x.id, name: `"${x.title}" — ${x.artist} feat. ${x.featName}`, player: x.id === -1, k }; }),
    producer: PRODUCERS.map((n, i) => [n, u01(seed, i, 502)]).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([n]) => ({ id: null, name: n })),
    pop: artistNom(acc.genre.pop_music || {}), country: artistNom(acc.genre.country || {}), rnb: artistNom(acc.genre.rnb || {}),
  };
  for (const [cid, cname] of CATEGORIES) {
    const noms = cats[cid] || []; if (!noms.length) continue;
    const win = noms[0];
    out.cats.push({ id: cid, name: cname, nominees: noms, winner: win });
    if (win.player) { a.mine.push({ year: acc.year, cat: cname }); ind.addAch('player', cid === 'aoty' || cid === 'album' || cid === 'song' ? 2 : 1); lvl.addXp(3, `Won ${cname}`); s.career.fans += Math.round(s.career.fans * 0.04); s.career.followers += Math.round(s.career.followers * 0.05); }
    else if (win.id != null && win.id >= 0) { ind.addAch(win.id, cid === 'aoty' || cid === 'album' || cid === 'song' ? 2 : 1); ind.addBoost(win.id, 0.6, 8); }
    if (noms.some((n) => n.player) && !win.player) { lvl.addXp(0.8, `Nominated: ${cname}`); ind.addAch('player', 0.2); }
  }
  a.history.push(out); if (a.history.length > 40) a.history.shift();
  const top = out.cats.find((c) => c.id === 'aoty');
  if (top) ind.news(`${acc.year} Awards: ${top.winner.name} won Artist of the Year. ${out.cats.find((c) => c.id === 'song')?.winner.name || ''} took Song of the Year.`, top.winner.id >= 0 ? [top.winner.id] : [], 'award');
  const mine = out.cats.filter((c) => c.winner.player).map((c) => c.name), noms = out.cats.filter((c) => c.nominees.some((n) => n.player) && !c.winner.player).map((c) => c.name);
  if (mine.length) bus.emit('toast', `🏆 You won ${mine.join(', ')} at the ${acc.year} Awards!`);
  else if (noms.length) bus.emit('toast', `You were nominated for ${noms.join(', ')} at the ${acc.year} Awards.`);
  a.lastCeremony = { year: acc.year, week: w, seen: false };
  bus.emit('awards', out);
}
export function recordShow(grade) { const a = ensureAwards(); a.live.shows++; a.live.score += grade; }
export function winsOf(id) {
  const a = game.state?.awards; if (!a) return [];
  const out = []; for (const h of a.history) for (const c of h.cats) if (c.winner.id === id && !c.winner.player) out.push({ year: h.year, cat: c.name });
  return out;
}
export const history = () => ensureAwards().history;
export const myAwards = () => ensureAwards().mine;
bus.on('industryWeek', tally);
