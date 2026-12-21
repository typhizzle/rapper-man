// Established Rapper Mode: start a new career as an artist who has already made it.
// Unlocked once any save reaches the top 5 rappers in the world. Standard mode stays available.
//
// Each level sets up a believable past: years in the game, a released catalogue with stream
// history, fans and listeners that match the tier, a record deal, money, a home, cars, a couple of
// friends in the industry and an old rival. The world's other artists are not changed.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import * as P from '../industry/population.js';
import * as ind from '../industry/industry.js';
import * as music from './music.js';
import * as lvl from './level.js';
import { LABELS } from '../data/labels.js';
import { PROPS } from './property.js';
import { model as carModel } from '../data/vehicles.js';
import { weekIndex } from './calendar.js';

const UNLOCK_KEY = 'rapperman.establishedUnlocked';

// Tier index in TIERS: 4 Well-Known, 5 Famous, 6 Great, 7 All-Timers. GOAT has to be earned.
export const EST_LEVELS = [
  { id: 'wellknown', tier: 4, name: 'Well-Known', score: 70,  level: [70, 76], years: 4,  releases: [9, 3, 2],  cash: 420_000,   label: 'mid',   home: 'house',     cars: ['viper', 'trailhawk'],   ach: 0.6, blurb: 'A few hits, a solid fanbase, a mid-size label deal.' },
  { id: 'famous',    tier: 5, name: 'Famous',     score: 79,  level: [78, 84], years: 6,  releases: [12, 4, 3], cash: 2_600_000, label: 'major', home: 'penthouse', cars: ['regent', 'gwagon'],     ach: 1.4, blurb: 'Platinum records and arena-sized fame on a major label.' },
  { id: 'great',     tier: 6, name: 'Great',      score: 85.5, level: [85, 90], years: 9, releases: [15, 5, 5], cash: 11_000_000, label: 'major', home: 'mansion',  cars: ['cabrio', 'gwagon', 'zenith'], ach: 2.2, blurb: 'One of the best of your generation, with the catalogue to prove it.' },
  { id: 'alltimers', tier: 7, name: 'All-Timer',  score: 89.5, level: [91, 95], years: 13, releases: [18, 6, 7], cash: 38_000_000, label: 'own',  home: 'estate',   cars: ['monarch', 'tempest', 'gwagon'], ach: 3.4, blurb: 'A legend with your own label. The GOAT list is the only thing left.' },
];
export const levelInfo = (id) => EST_LEVELS.find((l) => l.id === id) || null;

// ---------- unlock ----------
export function unlocked(saves = []) {
  try { if (localStorage.getItem(UNLOCK_KEY) === '1') return true; } catch {}
  return saves.some((b) => b && b.s && b.s.career && b.s.career.top5Rapper);
}
function markUnlocked() { try { localStorage.setItem(UNLOCK_KEY, '1'); } catch {} }
// Weekly: did this save just reach the top 5 rappers in the world?
bus.on('industryWeek', () => {
  const s = game.state; if (!s || !s.career || s.career.top5Rapper) return;
  const r = ind.playerRanks(); if (!r || !r.rapper || r.rapper > 5) return;
  s.career.top5Rapper = { day: Math.floor(s.calendar.minutes / 1440), rank: r.rapper };
  markUnlocked();
  bus.emit('toast', `You're a top 5 rapper in the world (#${r.rapper}). Established Rapper Mode is now unlocked for new careers.`);
});

// ---------- building the past ----------
const TITLE_A = ['Midnight', 'Gold', 'Concrete', 'Velvet', 'No', 'Heavy', 'Southside', 'Diamond', 'Paper', 'Ghost', 'Neon', 'Last', 'Cold', 'Holy', 'Red', 'Silent', 'Fast', 'Lonely', 'Big', 'Glass'];
const TITLE_B = ['Dreams', 'Money', 'Sermon', 'Summer', 'Ceiling', 'Tears', 'Season', 'Lights', 'Promises', 'Hours', 'Ride', 'Crown', 'Static', 'Smoke', 'Letters', 'Weather', 'Heart', 'Motion', 'Faith', 'Talk'];
const title = (r) => `${r.pick(TITLE_A)} ${r.pick(TITLE_B)}`;

export function applyEstablished(s, levelId) {
  const L = levelInfo(levelId); if (!L) return s;
  game.state = s;
  const r = new Rng(`${s.worldSeed}:established:${levelId}`);
  music.ensureMusic(s); lvl.ensureLevel(s); ind.ensureIndustry(s);
  const c = s.career, m = s.music;
  // Popularity: a monthly-listener count that lands inside the tier, and fans that keep it there.
  const score = L.score + r.float(-0.8, 0.8), ml = Math.round(P.mlOfScore(score));
  const daily = ml / 10;                                 // monthly listeners = last 28 days of streams / 2.8
  c.fans = Math.round(ml * r.float(3.6, 4.4)); c.followers = Math.round(c.fans * r.float(0.55, 0.8));
  c.monthlyListeners = ml; c.peakListeners = Math.round(ml * r.float(1.1, 1.5)); c.popularity = Math.max(0, Math.min(100, Math.round(100 * Math.log10(1 + ml) / 8 * 10) / 10));
  c.last28 = Array.from({ length: 28 }, () => Math.round(daily * r.float(0.9, 1.1)));
  c.legacy = score - 1.5; c.ach = L.ach; c.everUnderground = true;
  c.skill = Math.min(0.95, 0.55 + L.tier * 0.05); c.sessions = 40 + L.years * 25;
  const lv = r.int(L.level[0], L.level[1]); c.xp = lvl.xpForLevel(lv) + 0.5; c.level = lv;
  c.xpLog = [{ day: 0, xp: c.xp, text: `${L.years} years in the game before today` }];
  c.established = { level: L.id, years: L.years };
  // The catalogue: singles, then projects, spread over the past years. Older songs have run their course.
  const startDay = -L.years * 365; let total = 0, day = startDay + 30;
  const [singles, eps, albums] = L.releases, plan = [];
  for (let i = 0; i < singles; i++) plan.push('single');
  for (let i = 0; i < eps; i++) plan.push(r.chance(0.5) ? 'ep' : 'mixtape');
  for (let i = 0; i < albums; i++) plan.push('album');
  for (let i = plan.length - 1; i > 0; i--) { const j = r.int(0, i); [plan[i], plan[j]] = [plan[j], plan[i]]; }
  const gap = Math.floor((L.years * 365 - 60) / plan.length);
  for (const type of plan) {
    const n = type === 'single' ? 1 : type === 'album' ? r.int(12, 18) : r.int(5, 8);
    const rel = { id: 'r' + m.nextId++, type, title: title(r), songIds: [], day, promo: 0, fansAtRelease: 0, stats: { streams: 0, day1: 0, week1: 0, revenue: 0 }, past: true };
    for (let k = 0; k < n; k++) {
      const q = Math.min(0.97, Math.max(0.35, 0.5 + L.tier * 0.06 + r.float(-0.15, 0.12)));
      const hit = r.chance(0.08 + L.tier * 0.015) || (k === 0 && r.chance(0.35));
      const lead = type === 'single' || k === 0;
      const streams = Math.round(ml * (hit ? r.float(4, 20) : lead ? r.float(0.6, 3) : r.float(0.05, 0.9)));
      const x = music.newSong(type === 'single' || k === 0 ? rel.title : title(r), s.player.genre);
      x.status = 'released'; x.recorded = { studio: 'pro', day }; x.quality = Math.round(q * 100) / 100; x.lyrics = null; x.legacyCatalogue = true; x.releaseId = rel.id; x.createdDay = day - 20;
      const st = { day, traj: hit ? 'hit' : 'normal', base: 1, fanShare: 0.6, viralDay: 999, viralMag: 0, resDay: 99999, resMag: 0, day1: Math.round(streams * 0.03), week1: Math.round(streams * 0.12), month1: Math.round(streams * 0.3), total: streams, daily: [], peakDaily: Math.round(streams * 0.04), revenue: streams * 0.0035, playlists: [], cert: null, criticRec: Math.round(Math.min(98, q * 88 + r.float(-8, 8))), fanRec: Math.round(Math.min(99, q * 84 + r.float(-8, 8))), fansGained: 0, xpDone: true };
      const units = streams / 150, ct = music.CERTS.find(([u]) => units >= u); if (ct) st.cert = ct[1];
      x.stats = st; rel.songIds.push(x.id); rel.stats.streams += streams; rel.stats.day1 += st.day1; rel.stats.week1 += st.week1; rel.stats.revenue += st.revenue; total += streams;
    }
    m.releases.push(rel); day += gap + r.int(-20, 20);
  }
  c.totalStreams = total; c.revenue = Math.round(total * 0.0035);
  c.lastReleaseDay = m.releases[m.releases.length - 1].day;
  // Weekly history so the career graph has a past.
  c.history = [];
  for (let w = Math.max(-520, Math.floor(startDay / 7)); w < 0; w += 4) { const f = Math.max(0.02, (w - startDay / 7) / (-startDay / 7)); c.history.push({ day: w * 7, fans: Math.round(c.fans * f), listeners: Math.round(ml * f), streams: Math.round(total * f), followers: Math.round(c.followers * f) }); }
  // Record deal, or your own label at the top.
  if (L.label === 'own') {
    s.myLabel = { name: `${s.player.artistName.split(' ')[0]} Music Group`, foundedWeek: Math.floor((startDay + 365 * 6) / 7), roster: [], revenue: 0, spent: 0 };
    s.deal = null;
  } else {
    const pool = LABELS.filter((x) => x.size === L.label && (!x.genres.length || x.genres.includes(s.player.genre)));
    const lb = r.pick(pool.length ? pool : LABELS.filter((x) => x.size === L.label));
    const royalty = Math.round(r.float(lb.royalty[0], lb.royalty[1]) * 100) / 100 + 0.04;
    s.deal = { labelId: lb.id, label: lb.name, size: lb.size, signedWeek: -52, endWeek: 104, advance: Math.round(ml * 0.8 / 1000) * 1000, royalty, masters: lb.masters, projectsDue: 2, delivered: 0, unrecouped: 0, promo: lb.promo, paidOut: 0 };
  }
  // Money, home, cars.
  s.finances.cash = Math.round(L.cash * r.float(0.85, 1.2));
  s.finances.ledger = [{ day: 0, label: `Savings from ${L.years} years in music`, amount: s.finances.cash }];
  s.properties ||= []; s.propNext ||= 1;
  const homeType = PROPS[L.home] ? L.home : 'bighouse';
  const p = { id: 'p' + s.propNext++, type: homeType, cityId: s.cityId, boughtDay: startDay + 365 * 2, paid: PROPS[homeType].price, furniture: ['couch', 'bigtv', 'platinum', 'booth', ...(L.tier >= 5 ? ['prostudio', 'art'] : []), ...(PROPS[homeType].size === 'xl' ? ['jacuzzi', 'chandelier'] : [])], rentedOut: false, mortgage: null };
  s.properties.push(p); s.home = { type: homeType, propId: p.id, cityId: s.cityId, gear: true };
  s.garage = { cars: [], active: null, nextId: 1 };
  for (const id of L.cars) {
    const M = carModel(id); if (!M) continue;
    const car = { id: 'c' + s.garage.nextId++, model: M.id, color: r.pick(['#111111', '#f2f2f2', '#7a0f1c', '#1d3557', '#c9a227']), mods: L.tier >= 6 ? { tint: true, rims: '#d9d9d9' } : {}, fuel: M.tank, condition: r.int(88, 100), miles: r.int(2000, 30000), used: false, boughtDay: startDay + r.int(400, L.years * 300), paid: M.price, pos: null, cityId: s.cityId };
    s.garage.cars.push(car); s.garage.active ||= car.id;
  }
  // Industry relationships: a couple of peers you came up with, and one old rival.
  s.contacts ||= {};
  const peers = [];
  for (let t = 0; t < 400 && peers.length < 4; t++) { const id = r.int(0, P.NAMED_RAP + 2000); if (!P.isRapper(id) || peers.includes(id)) continue; peers.push(id); }
  peers.slice(0, 3).forEach((id, i) => {
    s.contacts['a' + id] = { name: P.nameOf(id), artistId: id, personality: r.pick(['charismatic', 'hype', 'calm', 'chatty']), gender: P.genderOf(id), cityId: s.cityId, talks: 12 + i * 4, friendship: r.int(55, 80), trust: r.int(50, 75), loyalty: r.int(45, 70), romance: 0, status: 'none', firstMetDay: startDay + 200 * (i + 1), lastTalkDay: -14, lastBondDay: -30, knowsYouRap: true, notes: ['You came up in the game together.'], last: {} };
  });
  if (peers[3] != null) {
    s.beef ||= { beefs: [], pending: [], npcTracks: [], nextId: 1 };
    s.beef.beefs.push({ id: 'f' + s.beef.nextId++, target: P.nameOf(peers[3]), targetId: peers[3], startedDay: -300, heat: 35, events: [{ day: -300, who: 'them', kind: 'callout', text: `${P.nameOf(peers[3])} said you fell off. The beef has been simmering since.` }], status: 'active', playerTracks: 1, theirTracks: 1 });
  }
  s.player.location = 'interior:home';
  ind.news(`${s.player.artistName} is back in ${s.cityId[0].toUpperCase() + s.cityId.slice(1)}: ${L.years} years, ${m.releases.length} releases, and still ${/^[AEIOU]/.test(L.name) ? 'an' : 'a'} ${L.name.toLowerCase()} name in rap.`, [], 'label');
  return s;
}
