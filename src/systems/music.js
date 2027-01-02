// The player's music career: songs (written or imported), recording sessions, releases,
// and the day-by-day stream simulation that turns releases into streams, fans, money.
// Nothing is guaranteed: each release gets a hidden trajectory (flop, normal, slow burn, hit,
// viral, resurgence) whose odds depend on quality, fanbase, promotion and genre popularity.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex, advance, dateOf, totalMinutes } from './calendar.js';
import { transact, spend, money } from './economy.js';
import { restore } from './needs.js';
import { barStats, MIN_WORDS } from '../music/lyrics.js';
import { streamFactor, recordPlayerStreams, ensureGenres } from './genres.js';
import { GENRES } from '../data/options.js';
import * as lvl from './level.js';
import * as agents from './agents.js';
import * as deals from './deals.js';
import * as ind from '../industry/industry.js';
import { homeStudioLevel } from './property.js';
import { hasPerk } from './business.js';
import { buzzMult } from './socialmedia.js';

export const RELEASE_TYPES = {
  single:  { name: 'Single',  min: 1, max: 1 },
  ep:      { name: 'EP',      min: 3, max: 12 },
  mixtape: { name: 'Mixtape', min: 5, max: 20 },
  album:   { name: 'Album',   min: 8, max: 50 },
  deluxe:  { name: 'Deluxe edition', min: 1, max: 30, extra: true },   // min/max count the NEW songs added to an album
};
export const RECORD_PER_DAY = 5;    // recording sessions a day
export const DROP_PER_DAY = 10;     // singles you can drop in one day (more than that: make it a project)
export const FATIGUE_AFTER = 100;   // songs a year before fans start to tire of you
export const FIRST_SONG = { streams: 500, likes: 10 };   // everyone's first drop gets noticed by a few people
const yearOf = (d = dayIndex()) => dateOf(d * 1440).getUTCFullYear();
// New songs you've put out this calendar year (resets every January).
export function songsThisYear() { const m = ensureMusic(), y = yearOf(); return m.songs.filter((x) => x.stats && yearOf(x.stats.day) === y).length; }
// 1 until you pass 100 songs in a year, then a little lower with every extra song (floor 35%).
export function fatigue(n = songsThisYear()) { return n < FATIGUE_AFTER ? 1 : Math.max(0.35, Math.pow(0.985, n - FATIGUE_AFTER + 1)); }
export const SINGLES_WEEK = 30;    // singles in 7 days before fans want a project instead
export const ALBUMS_YEAR = 6;      // albums in a year before fans tire of them
export const singlesThisWeek = () => ensureMusic().releases.filter((r) => r.type === 'single' && r.day > dayIndex() - 7).length;
export const albumsThisYear = () => { const y = yearOf(); return ensureMusic().releases.filter((r) => (r.type === 'album' || r.type === 'deluxe') && yearOf(r.day) === y).length; };
// Extra tiredness for one kind of release: too many singles in a week, or too many albums in a year.
export function kindFatigue(type) {
  if (type === 'single') { const n = singlesThisWeek(); return n < SINGLES_WEEK ? 1 : Math.max(0.5, Math.pow(0.96, n - SINGLES_WEEK + 1)); }
  if (type === 'album' || type === 'deluxe') { const n = albumsThisYear(); return n < ALBUMS_YEAR ? 1 : Math.max(0.4, Math.pow(0.85, n - ALBUMS_YEAR + 1)); }
  return 1;
}
export const recordedToday = () => ensureMusic().songs.filter((x) => x.recorded && x.recorded.day === dayIndex()).length;
export const singlesToday = () => ensureMusic().releases.filter((r) => r.type === 'single' && r.day === dayIndex()).length;
export const STUDIOS = {
  home:  { name: 'Home setup',       fee: 0,   mix: 0.46, hours: 3 },
  block: { name: 'Block studio',     fee: 60,  mix: 0.63, hours: 3 },
  pro:   { name: 'Pro studio',       fee: 320, mix: 0.82, hours: 3 },
};
export const PROMO = [0, 50, 250, 1000, 5000, 25000];
export const GEAR_PRICE = 450;
export const PER_STREAM = 0.0032;        // independent artist payout per stream, after distribution fees
export const CERTS = [[10_000_000, 'Diamond'], [2_000_000, 'Multi-Platinum'], [1_000_000, 'Platinum'], [500_000, 'Gold']]; // units; 150 streams = 1 unit
const PLAYLISTS = {
  any: ['Fresh Finds Rap', 'Block Heat', 'Hype Mode', 'New Wave Weekly', 'Underground Gems'],
  trap: ['Trap Season'], drill: ['Drill Zone'], mumble: ['Rockstar Energy'], melodic: ['Melody Waves'], emo: ['Sad Hours'], oldschool: ['Golden Era Revival'],
  lyricist: ['Lyrical Heads'], southern: ['Southern Comfort'], slab: ['Chopped & Slowed'], pop: ['Rap Pop Hits'], twerk: ['Shake Room'], meme: ['Meme Machine'], christian: ['Sunday Praise Rap'], psychedelic: ['Astral Waves'], michigan: ['Mitten State Heat'],
};

export function ensureMusic(s = game.state) {
  if (!s.music) s.music = { songs: [], releases: [], beats: [], nextId: 1, producerRel: {}, haggle: {}, customCount: 0 };
  if (!s.career) s.career = { fans: 0, followers: 0, monthlyListeners: 0, popularity: 0, totalStreams: 0, revenue: 0, last28: [], history: [], skill: 0.3, sessions: 0, peakListeners: 0, lastReleaseDay: null };
  if (s.home && s.home.gear == null) s.home.gear = false;
  ensureGenres(s);
  return s.music;
}
const nid = (p) => { const m = ensureMusic(); return p + (m.nextId++); };
export const song = (id) => ensureMusic().songs.find((x) => x.id === id);
export const release = (id) => ensureMusic().releases.find((x) => x.id === id);
export const genreName = (g) => (GENRES.find((x) => x[0] === g) || [g, g])[1];
export function hasGear(s = game.state) { return !!(s.home.gear || (s.home.type === 'studioapt')); }

// ---------- songs ----------
export function newSong(title, genre) {
  const s = game.state;
  const x = { id: nid('s'), title: title || 'Untitled', genre: genre || s.player.genre, mood: 'dark', beatId: null, imported: null,
    sections: [{ type: 'verse', bars: Array(16).fill('') }], status: 'draft', createdDay: dayIndex(), lyrics: null, recorded: null, quality: null, releaseId: null, stats: null };
  ensureMusic().songs.push(x); return x;
}
export function deleteSong(id) { const m = ensureMusic(); const x = song(id); if (!x || x.releaseId) return false; m.songs = m.songs.filter((q) => q.id !== id); return true; }
// Lyric check for the editor and for recording: bars and words only. Imported songs don't need lyrics.
export function lyricState(x) {
  const st = barStats(x.sections);
  return { words: st.words, ready: !!x.imported || st.ready, stats: st };
}
// How the public receives a song is a hidden roll fixed per song (or per imported file),
// so rewriting lyrics can't re-roll it. The game never grades the words themselves.
function reception(x) { return new Rng(x.imported ? 'import:' + x.imported.key : `${game.state.worldSeed}:song:${x.id}`).float(0.32, 0.9); }
export function beatOf(x) { return x.beatId ? ensureMusic().beats.find((b) => b.id === x.beatId) : null; }

// ---------- recording ----------
// Signed to a major or mid-size label: they pay for pro-studio sessions.
export function sessionFee(studioId) { const d = game.state.deal; if (studioId !== 'home' && hasPerk('studio')) return 0; return d && d.size !== 'indie' && studioId === 'pro' ? 0 : STUDIOS[studioId].fee; }
// Home recordings sound as good as the gear in the room (vocal booth = block studio, pro studio room = pro).
export function studioMix(studioId) { if (studioId !== 'home') return STUDIOS[studioId].mix; const l = homeStudioLevel(); return l === 'pro' ? STUDIOS.pro.mix : l === 'block' ? STUDIOS.block.mix : STUDIOS.home.mix; }
export function canRecord(x, studioId) {
  const s = game.state, st = STUDIOS[studioId];
  if (!st) return 'Unknown studio.';
  if (x.releaseId) return 'This song is already released.';
  if (!x.imported && !beatOf(x)) return 'Pick a beat for this song first.';
  if (!lyricState(x).ready) return `Write at least ${MIN_WORDS} words first.`;
  if (studioId === 'home' && !hasGear(s)) return 'You need recording gear at home.';
  if (s.finances.cash < sessionFee(studioId)) return `A session costs ${money(sessionFee(studioId))}.`;
  if (s.needs.energy < 15) return 'You\'re too tired to record. Rest first.';
  if (recordedToday() >= RECORD_PER_DAY) return `You've recorded ${RECORD_PER_DAY} songs today. That's the limit — come back tomorrow.`;
  return '';
}
// A recording session. live=true when you're there in person; simmed sessions come out a little worse.
export function record(x, studioId, { live = true } = {}) {
  const s = game.state, c = s.career, st = STUDIOS[studioId];
  const err = canRecord(x, studioId); if (err) return { ok: false, msg: err };
  const fee = sessionFee(studioId); if (fee) transact(-fee, `${st.name} session — ${x.title}`);
  advance(st.hours * 60); restore('energy', -15);
  const r = new Rng(`${s.worldSeed}:rec:${x.id}:${c.sessions}`);
  const mix = Math.max(0.1, Math.min(0.98, studioMix(studioId) + (c.skill - 0.3) * 0.25 + r.float(-0.06, 0.06) - (live ? 0 : 0.05)));
  c.sessions++; c.skill = Math.min(1, c.skill + 0.012);
  const ls = lyricState(x), bs = ls.stats;
  x.lyrics = { words: bs.words, bars: bs.filledBars, hasHook: bs.hasHook, fullVerse: bs.fullVerse };
  const beat = beatOf(x);
  const complete = (bs.hasHook ? 0.5 : 0) + (bs.fullVerse ? 0.5 : 0);
  let quality;
  if (x.imported) quality = reception(x) * 0.7 + mix * 0.2 + complete * 0.1;
  else {
    const production = beat.quality * 0.6 + mix * 0.4 - (beat.producerId === 'free' ? 0.05 : 0);
    quality = reception(x) * 0.55 + production * 0.35 + complete * 0.1;
  }
  x.recorded = { day: dayIndex(), studio: studioId, mix: Math.round(mix * 100) / 100, live };
  x.quality = Math.round(Math.max(0.05, Math.min(0.99, quality)) * 100) / 100;
  x.status = 'recorded';
  return { ok: true, msg: `Recorded "${x.title}" at ${st.name}. Mix ${Math.round(mix * 100)}/100 · song quality ${Math.round(x.quality * 100)}/100.` };
}

// ---------- releases ----------
export function canRelease(type, songIds, promo, baseId) {
  const T = RELEASE_TYPES[type]; if (!T) return 'Pick a release type.';
  if (type === 'deluxe') {
    const base = release(baseId); if (!base || base.type !== 'album') return 'Pick the album this is a deluxe edition of.';
    if (!songIds.length) return 'Add at least one new song to the deluxe edition.';
    if (songIds.some((id) => base.songIds.includes(id))) return 'Those songs are already on the album. Pick new ones to add.';
    if (songIds.length > T.max) return `A deluxe edition can add up to ${T.max} songs.`;
  } else if (songIds.length < T.min || songIds.length > T.max) return `${T.name}s have ${T.min === T.max ? T.min : `${T.min}–${T.max}`} song${T.max > 1 ? 's' : ''}.`;
  if (type === 'single' && singlesToday() >= DROP_PER_DAY) return `You've dropped ${DROP_PER_DAY} songs today. To put out more at once, make an EP or an album.`;
  for (const id of songIds) { const x = song(id); if (!x || !x.recorded) return 'Every song has to be recorded first.'; if (x.releaseId && type === 'single') return `"${x.title}" is already out.`; }
  if (type !== 'single' && songIds.every((id) => song(id).releaseId)) return 'At least one song has to be new.';
  if (promo > 0 && game.state.finances.cash < promo) return `You don't have ${money(promo)} for promotion.`;
  return '';
}
export function releaseMusic({ type, title, songIds, promo = 0, baseId }) {
  const s = game.state, m = ensureMusic(), c = s.career;
  const err = canRelease(type, songIds, promo, baseId); if (err) return { ok: false, msg: err };
  if (promo) transact(-promo, `Promotion — ${title}`);
  const base = type === 'deluxe' ? release(baseId) : null;
  if (base) { songIds = [...base.songIds, ...songIds]; title = title || `${base.title} (Deluxe)`; }
  const first = !m.songs.some((q) => q.stats), kf = kindFatigue(type);
  const rel = { id: nid('r'), type, title: title || song(songIds[0]).title, songIds: songIds.slice(), day: dayIndex(), promo, fansAtRelease: Math.round(c.fans), stats: { streams: 0, day1: 0, week1: 0, revenue: 0, likes: 0 }, ...(base ? { baseId: base.id } : {}) };
  m.releases.push(rel);
  const projectBoost = { single: 1, ep: 1.1, mixtape: 1.05, album: 1.25, deluxe: 1.1 }[type];
  songIds.forEach((id, i) => {
    const x = song(id);
    if (x.releaseId) return;               // a single re-used on a project keeps its own run
    x.releaseId = rel.id; x.status = 'released';
    if (s.deal) x.deal = { labelId: s.deal.labelId, signedWeek: s.deal.signedWeek, royalty: s.deal.royalty, masters: s.deal.masters };
    const focus = type === 'single' ? 1 : (i === 0 ? 0.9 : 0.55) * projectBoost;
    x.stats = startRun(x, rel, focus * fatigue(songsThisYear()) * kf, promo / Math.max(1, songIds.length) * (type === 'single' ? 1 : 1.5));
    x.stats.dropMin = totalMinutes();
    if (first && i === 0) x.stats.bonus = { ...FIRST_SONG };
    lvl.addXp(lvl.SONG_XP_NOW, `Released "${x.title}"`);
  });
  c.lastReleaseDay = dayIndex();
  if (s.deal) rel.label = s.deal.label;
  deals.onRelease(rel);
  bus.emit('released', { rel });
  if (kf < 1) bus.emit('toast', type === 'single' ? 'Fans are tired of singles. They want an album.' : 'Fans are worn out on albums this year.');
  const kindMsg = kf < 1 ? (type === 'single' ? ` Fans are tired of singles — that's ${singlesThisWeek()} this week. They want to see you put together an EP or an album.` : ` That's ${albumsThisYear()} albums this year. Fans are worn out on albums, so this one won't hit as hard.`) : '';
  const tired = fatigue() < 1 ? ` You've dropped ${songsThisYear()} songs this year, so fans are getting tired of so much new music.` : '';
  return { ok: true, msg: `${RELEASE_TYPES[type].name} "${rel.title}" is out.${first ? ' Your first song! A few hundred people will check it out to see what you\'re about.' : ''}${kindMsg}${tired}`, rel };
}
// Decide the song's hidden trajectory and starting reach.
function startRun(x, rel, focus, promo) {
  const s = game.state, c = s.career, q = x.quality;
  const r = new Rng(`${s.worldSeed}:run:${x.id}:${rel.id}`);
  // Reach = your own fans (they mostly re-listen) + people who don't know you yet (outreach).
  const fanReach0 = c.fans * 0.07 + c.followers * 0.005, outReach0 = 45 + Math.sqrt(c.fans + c.followers) * 0.9;
  // A label multiplies promotion (and spends its own budget); a feature brings the other artist's listeners.
  const labelPromo = s.deal ? s.deal.promo : 1;
  const promoMult = (1 + Math.log10(1 + promo / 20) * 0.8) * labelPromo;
  const featMult = x.feat ? 1 + Math.min(3, Math.log10(1 + x.feat.ml / (c.monthlyListeners + 200))) * 0.5 : 1;
  const qm = 0.12 + 1.75 * q * q;
  // Promotion mostly reaches new people; your fans hear about it anyway.
  const fanReach = fanReach0 * (1 + (promoMult - 1) * 0.25), outReach = outReach0 * promoMult, reach = fanReach + outReach;
  const base = reach * qm * featMult * focus * streamFactor(x.genre, s.cityId) * lvl.levelReach(s);
  if (x.feat) ind.addBoost(x.feat.id, 0.2, 6);
  const pFlop = Math.max(0.04, 0.55 - q * 0.65), pViral = 0.008 + 0.09 * q ** 3 + Math.min(0.03, promo / 200000), pHit = q > 0.68 ? 0.04 + (q - 0.68) * 0.8 : 0.008, pSlow = 0.14, pRes = 0.04;
  const roll = r.next(); let traj = 'normal', acc = 0;
  for (const [t, p] of [['flop', pFlop], ['viral', pViral], ['hit', pHit], ['slowburn', pSlow], ['resurgence', pRes]]) { acc += p; if (roll < acc) { traj = t; break; } }
  const critic = Math.round(Math.max(5, Math.min(98, q * 88 + r.float(-12, 12))));
  const fanRec = Math.round(Math.max(5, Math.min(99, q * 82 + (streamFactor(x.genre, s.cityId) - 1) * 40 + r.float(-12, 12))));
  return { day: rel.day, traj, base: Math.max(3, base), fanShare: fanReach / reach, viralDay: r.int(3, 45), viralMag: r.float(8, 60), resDay: r.int(120, 520), resMag: r.float(3, 9),
    day1: 0, week1: 0, month1: 0, total: 0, likes: 0, daily: [], peakDaily: 0, revenue: 0, playlists: [], cert: null, criticRec: critic, fanRec, fansGained: 0 };
}
// The song's everyday shape (without spikes).
function curve(st, d) {
  const normal = (0.2 + 0.8 * Math.exp(-d / 7)) * Math.exp(-d / 180);
  switch (st.traj) {
    case 'flop': return 0.6 * Math.exp(-d / 3) + 0.02 * Math.exp(-d / 60);
    case 'slowburn': return (0.3 + 0.7 * Math.min(1, d / 45)) * (d < 45 ? 1 : Math.exp(-(d - 45) / 150)) * 1.5;
    case 'hit': return (0.4 + 0.6 * Math.exp(-d / 14)) * Math.exp(-d / 365) * 1.8;
    default: return normal;
  }
}
// Viral moments and rediscoveries: new people only, so they scale with your outreach, not your fanbase.
function spike(st, d) {
  if (st.traj === 'viral') return d >= st.viralDay ? st.viralMag * Math.exp(-(d - st.viralDay) / 10) : 0;
  if (st.traj === 'resurgence') return st.resMag * Math.exp(-Math.abs(d - st.resDay) / 20);
  return 0;
}
function priorMonthAvg(x) {
  const prev = game.state.music.songs.filter((q) => q !== x && q.stats && q.stats.xpDone);
  return prev.length ? prev.reduce((a, q) => a + q.stats.month1, 0) / prev.length : 0;
}
// What one song does on one day. Pure: the same song, day and situation always give the same answer.
function dayRun(x, day) {
  const s = game.state, c = s.career, st = x.stats, d = day - st.day, nOut = s.music.songs.filter((q) => q.stats).length;
  const r = new Rng(`${s.worldSeed}:day:${x.id}:${day}`);
  // Playlists add up (not multiply) and reach new listeners, not your existing fans.
  const pl = Math.min(4, 1 + st.playlists.filter((p) => p.until >= day).reduce((a, p) => a + (p.boost - 1), 0));
  // Existing fans keep listening a little (catalogue), so a fanbase lifts every song.
  const catalogue = c.fans * 0.03 * x.quality / Math.max(10, nOut);   // your fans' plays are shared across your catalogue
  const fs = st.fanShare ?? 0.5, mult = r.float(0.82, 1.18) * buzzMult() * (0.85 + 0.3 * streamFactor(x.genre, s.cityId) / 1.35);
  const cv = st.base * curve(st, d), core = cv * (fs + (1 - fs) * pl), spk = st.base * (1 - fs) * spike(st, d) * pl;
  let n = Math.max(0, Math.round((core + spk + catalogue) * mult));
  // First song: 500 extra plays over its first three days and 10 likes from people curious about a new artist.
  let bonusN = 0; if (st.bonus && d < 3) { bonusN = d < 2 ? Math.round(st.bonus.streams / 3) : st.bonus.streams - 2 * Math.round(st.bonus.streams / 3); n += bonusN; }
  const likes = Math.round(n * (0.006 + 0.03 * x.quality * x.quality) * r.float(0.7, 1.3)) + (st.bonus && d === 0 ? st.bonus.likes : 0);
  return { n, likes, pl, fs, mult, cv, spk, bonusN };
}
// Release day, live: how many plays and likes are in so far. They build through the day and are counted for good at midnight.
export function liveRun(x) {
  const st = x.stats; if (!st) return { plays: 0, likes: 0 };
  if (st.day !== dayIndex()) return { plays: st.total, likes: st.likes || 0 };
  const p = dayRun(x, st.day), from = st.dropMin ?? totalMinutes(), end = (st.day + 1) * 1440;
  const f = Math.min(1, 0.15 + 0.85 * Math.pow(Math.max(0, totalMinutes() - from) / Math.max(30, end - from), 0.6));
  st.live = Math.max(st.live || 0, Math.round(p.n * f)); st.liveLikes = Math.max(st.liveLikes || 0, Math.round(p.likes * f));
  return { plays: st.live, likes: st.liveLikes };
}
export function liveRelease(rel) { return rel.songIds.map(song).filter((x) => x && x.releaseId === rel.id).map(liveRun).reduce((a, b) => ({ plays: a.plays + b.plays, likes: a.likes + b.likes }), { plays: 0, likes: 0 }); }
// One game day for every released song.
export function simulateDay(day = dayIndex()) {
  const s = game.state; if (!s) return null; const c = s.career; ensureMusic(s);
  let streamsToday = 0, fansToday = 0, money = 0; const news = [];
  for (const x of s.music.songs) {
    const st = x.stats; if (!st) continue;
    const d = day - st.day; if (d < 0) continue;
    const run = dayRun(x, day), { pl, fs, mult, cv, spk, bonusN } = run;
    const n = Math.max(run.n, d === 0 ? st.live || 0 : 0), likes = Math.max(run.likes, d === 0 ? st.liveLikes || 0 : 0);   // never fewer than you already saw today
    st.likes = (st.likes || 0) + likes;
    if (st.traj === 'viral' && d === st.viralDay) news.push(`"${x.title}" is blowing up on social media!`);
    if (st.traj === 'resurgence' && d === st.resDay - 10) news.push(`"${x.title}" is getting a second life — people are rediscovering it.`);
    st.total += n; if (d === 0) st.day1 = n; if (d < 7) st.week1 += n; if (d < 30) st.month1 += n;
    if (d === 29 && !st.xpDone) { st.xpDone = true; lvl.addXp(lvl.songPerformanceXp(x, priorMonthAvg(x)), `"${x.title}" first month`); }
    st.daily.push(n); if (st.daily.length > 35) st.daily.shift(); st.peakDaily = Math.max(st.peakDaily, n);
    let rev = n * deals.songRate(x);
    if (x.deal && s.deal && s.deal.signedWeek === x.deal.signedWeek && s.deal.labelId === x.deal.labelId) rev = deals.recoup(rev);
    st.revenue += rev; money += rev;
    const conv = (0.008 + 0.016 * x.quality) * Math.max(0.03, 1 - c.fans / 3e8);   // the world only has so many listeners
    // Only listeners who weren't fans already can become fans (plus a little word of mouth); catalogue
    // plays are existing fans. Viral spikes and playlists reach new people, so they convert in full.
    const fresh = (cv * ((1 - fs) * pl + fs * 0.04) + spk) * mult + bonusN;
    const f = fresh * conv; st.fansGained += f; fansToday += f;
    const rel = release(x.releaseId); if (rel) { rel.stats.likes = (rel.stats.likes || 0) + likes; rel.stats.streams += n; if (d === 0) rel.stats.day1 += n; if (d < 7) rel.stats.week1 += n; rel.stats.revenue += rev; }
    recordPlayerStreams(x.genre, n);
    const units = st.total / 150; const cert = CERTS.find(([u]) => units >= u);
    if (cert && st.cert !== cert[1]) { st.cert = cert[1]; bus.emit('certified', { title: x.title, cert: cert[1] }); news.push(`"${x.title}" is certified ${cert[1]}!`); lvl.addXp(/Diamond/.test(cert[1]) ? 3 : /Multi|\d×/.test(cert[1]) ? 1.5 : /Platinum/.test(cert[1]) ? 1 : 0.5, `"${x.title}" ${cert[1]}`); }
    streamsToday += n;
  }
  // Fans drift away slowly if you go quiet for two months.
  const quiet = c.lastReleaseDay == null ? 0 : day - c.lastReleaseDay;
  if (quiet > 60) c.fans *= 0.9993;
  c.fans += fansToday; c.totalStreams += streamsToday; c.revenue += money;
  c.followers = c.followers * 0.9995 + fansToday * 0.65 + c.fans * 0.0004;   // kept fractional; shown rounded
  c.last28.push(streamsToday); if (c.last28.length > 28) c.last28.shift();
  c.monthlyListeners = Math.round(c.last28.reduce((a, b) => a + b, 0) / 2.8);
  c.peakListeners = Math.max(c.peakListeners, c.monthlyListeners);
  if (c.monthlyListeners >= 2_000) c.everUnderground = true;   // Underground is a floor: never back to Unknown
  c.popularity = Math.max(0, Math.min(100, Math.round(100 * Math.log10(1 + c.monthlyListeners) / 8 * 10) / 10));
  money = agents.takeCut(money);
  if (money >= 0.01) transact(Math.round(money * 100) / 100, 'Streaming royalties');
  for (const n of news) bus.emit('toast', n);
  return { streams: streamsToday, fans: fansToday, money, news };
}
// Playlist placements are decided weekly.
function weeklyPlaylists({ week }) {
  const s = game.state; if (!s || !s.music) return; const day = dayIndex();
  for (const x of s.music.songs) {
    const st = x.stats; if (!st || day - st.day > 150) continue;
    const r = new Rng(`${s.worldSeed}:pl:${x.id}:${week}`);
    const weekly = st.daily.slice(-7).reduce((a, b) => a + b, 0);
    const p = 0.015 + 0.22 * x.quality ** 3 + Math.min(0.1, Math.log10(1 + weekly) / 70);
    if (r.chance(p)) {
      const pool = [...PLAYLISTS.any, ...(PLAYLISTS[x.genre] || [])]; const name = r.pick(pool);
      if (st.playlists.some((q) => q.name === name && q.until >= day)) continue;
      st.playlists.push({ name, from: day, until: day + r.int(14, 42), boost: Math.round(r.float(1.2, 2.4) * 100) / 100 });
      bus.emit('toast', `"${x.title}" was added to the ${name} playlist`);
    }
  }
  const c = s.career; c.history.push({ day, fans: Math.round(c.fans), listeners: c.monthlyListeners, streams: c.totalStreams, followers: c.followers }); if (c.history.length > 520) c.history.shift();
}
// At midnight, count the day that just ended (so release day = day 1 of the run).
bus.on('newDay', ({ day }) => { if (game.state) { ensureMusic(); lastDayReport = simulateDay(day - 1); } });
export let lastDayReport = null;
bus.on('newWeek', weeklyPlaylists);

// ---------- beats ----------
export function ownBeat(beat) { const m = ensureMusic(); if (!m.beats.some((b) => b.id === beat.id)) m.beats.push({ ...beat, boughtDay: dayIndex() }); }
export function buyBeat(beat) {
  const m = ensureMusic();
  if (m.beats.some((b) => b.id === beat.id)) return { ok: false, msg: 'You already own this beat.' };
  if (beat.price && !spend(beat.price, `Beat "${beat.name}" from ${beat.producer}`)) return { ok: false, msg: `You need ${money(beat.price)}.` };
  ownBeat(beat); if (beat.producerId !== 'free') m.producerRel[beat.producerId] = (m.producerRel[beat.producerId] || 0) + 1;
  return { ok: true, msg: beat.price ? `Bought "${beat.name}" for ${money(beat.price)}.` : `Downloaded free beat "${beat.name}".` };
}
export function relDiscount(producerId) { return Math.min(0.2, (ensureMusic().producerRel[producerId] || 0) * 0.04); }

export function buyGear() {
  const s = game.state; if (hasGear(s)) return { ok: false, msg: 'You already have recording gear.' };
  if (!spend(GEAR_PRICE, 'Home recording gear (mic, interface, laptop)')) return { ok: false, msg: `Gear costs ${money(GEAR_PRICE)}.` };
  s.home.gear = true; return { ok: true, msg: 'Recording gear set up at home. You can record there now.' };
}
export function careerTier() { return ind.playerTierName(); }   // from the worldwide population (industry.js)
