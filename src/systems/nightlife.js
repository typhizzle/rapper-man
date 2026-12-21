// Nightlife and parties: clubs (with VIP), bars, a strip club, restaurants, Friday/Saturday house
// parties and invite-only celebrity parties. Venues have opening hours, cover charges and age
// limits. Inside: drinks, dancing, requesting your song from the DJ, VIP bottle service, making it
// rain, eating out, and the people there: regulars you can befriend or date, and sometimes artists.
// Artists are hard to approach when they're much bigger than you; some are friendlier than others.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex, weekIndex, hour, dateOf, playerAge, advance } from './calendar.js';
import { spend, money, transact } from './economy.js';
import { restore } from './needs.js';
import { citizen, PER_DISTRICT, DISTRICT_ORDER } from '../npc/citizens.js';
import * as rel from './relations.js';
import * as ind from '../industry/industry.js';
import * as P from '../industry/population.js';
import * as lvl from './level.js';
import * as deals from './deals.js';
import { defaultAppearance } from '../core/state.js';
import { u01 } from '../industry/hash.js';

export const VENUES = {
  club:       { name: 'Club Velvet',      district: 'entertainment', open: 21, close: 3,  cover: 25, minAge: 21, crowd: [14, 20], celeb: 0.35, vip: true,  music: 'twerk', blurb: 'The biggest club in the city. VIP upstairs.' },
  bar:        { name: 'Night Owl Bar',    district: 'entertainment', open: 16, close: 2,  cover: 0,  minAge: 21, crowd: [6, 10],  celeb: 0.06, music: 'oldschool', blurb: 'Neighborhood bar. Cheap drinks, good conversation.' },
  stripclub:  { name: 'Diamond Cabaret',  district: 'entertainment', open: 20, close: 4,  cover: 20, minAge: 18, crowd: [8, 12],  celeb: 0.25, music: 'twerk', blurb: 'Where rappers go to be seen spending money.' },
  restaurant: { name: 'Skyline Grill',    district: 'downtown',      open: 11, close: 23, cover: 0,  minAge: 0,  crowd: [6, 10],  celeb: 0.08, music: 'pop', blurb: 'Upscale dining. Good for dates and business dinners.' },
  houseparty: { name: 'House party',      district: 'hood',          open: 21, close: 2,  cover: 0,  minAge: 0,  crowd: [12, 18], celeb: 0.04, days: [5, 6], music: 'trap', blurb: 'Fridays and Saturdays on the block.' },
  celebparty: { name: 'Celebrity party',  district: 'luxury',        open: 21, close: 3,  cover: 0,  minAge: 0,  crowd: [8, 12],  celeb: 1, inviteOnly: true, music: 'melodic', blurb: 'Invite only. Industry people everywhere.' },
};
export const DRINKS = [{ id: 'soda', name: 'Soda', cost: 4, buzz: 0 }, { id: 'beer', name: 'Beer', cost: 8, buzz: 1 }, { id: 'cocktail', name: 'Cocktail', cost: 16, buzz: 2 }, { id: 'shots', name: 'Round of shots for your table', cost: 90, buzz: 3, social: 6 }];

export function ensureNight(s = game.state) { s.night ||= { vibe: 0, venue: null, invites: [], buzz: 0, metCelebs: [], lastVipDay: -1, rainTotal: 0 }; s.night.invites ||= []; return s.night; }
const wd = () => dateOf().getUTCDay();
function inHours(V, h = hour()) { return V.open < V.close ? h >= V.open && h < V.close : h >= V.open || h < V.close; }
// The night a party "belongs to": before 6 AM counts as the previous evening.
const nightDay = () => (hour() < 6 ? dayIndex() - 1 : dayIndex());
const nightWeekday = () => (hour() < 6 ? (wd() + 6) % 7 : wd());
export function venueName(kind, theme) { return (theme && theme.venues && theme.venues[kind]) || VENUES[kind].name; }

export function invitedTonight() { const n = ensureNight(); return n.invites.find((i) => i.day === nightDay() && !i.used) || null; }
export function isOpen(kind) {
  const V = VENUES[kind]; if (!V) return false;
  if (!inHours(V)) return false;
  if (V.days && !V.days.includes(nightWeekday())) return false;
  if (V.inviteOnly && !invitedTonight()) return false;
  return true;
}
export function whyClosed(kind) {
  const V = VENUES[kind];
  if (V.inviteOnly && !invitedTonight()) return 'Private party. You need an invite.';
  if (V.days && !V.days.includes(nightWeekday())) return 'House parties happen Friday and Saturday nights.';
  return `Open ${fmtH(V.open)} to ${fmtH(V.close)}.`;
}
const fmtH = (h) => (h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`);
// Try to get in. Returns { ok, msg }.
export function enter(kind) {
  const V = VENUES[kind], s = game.state, n = ensureNight(s);
  if (!isOpen(kind)) return { ok: false, msg: whyClosed(kind) };
  const tier = ind.playerTierIdx(), age = playerAge();
  if (V.minAge && age < V.minAge && tier < 3) return { ok: false, msg: `The bouncer checks your ID: ${V.minAge}+ only.` };
  const free = tier >= 4 || (kind === 'club' && tier >= 3);
  if (V.cover && !free && !spend(V.cover, `Cover charge — ${V.name}`)) return { ok: false, msg: `Cover is ${money(V.cover)}.` };
  n.venue = kind; n.vibe = 0; n.enteredDay = nightDay();
  if (kind === 'celebparty') invitedTonight().used = true;
  return { ok: true, msg: free && V.cover ? 'The bouncer recognizes you. No cover tonight.' : '' };
}

// Who's there tonight (stable for the night): regulars from the city plus maybe some artists.
export function crowd(kind, cityId) {
  const V = VENUES[kind], d = nightDay(), r = new Rng(`${game.state.worldSeed}:crowd:${cityId}:${kind}:${d}`);
  const n = r.int(V.crowd[0], V.crowd[1]), out = [], used = new Set();
  const pools = kind === 'restaurant' ? ['downtown', 'luxury', 'suburbs'] : kind === 'houseparty' ? ['hood', 'hood', 'industrial'] : kind === 'celebparty' ? ['luxury', 'downtown'] : ['entertainment', 'downtown', 'hood'];
  for (let tries = 0; out.length < n && tries < n * 6; tries++) {
    const dist = r.pick(pools), di = DISTRICT_ORDER.indexOf(dist), id = di * PER_DISTRICT + r.int(0, PER_DISTRICT - 1);
    if (used.has(id)) continue; used.add(id);
    const c = citizen(cityId, id); if (c.age < Math.max(18, V.minAge)) continue;
    out.push(c);
  }
  const celebs = [];
  const nCeleb = kind === 'celebparty' ? r.int(3, 5) : r.chance(V.celeb * (1 + Math.min(1, ind.playerTierIdx() / 6))) ? 1 : 0;
  if (nCeleb) for (const id of pickCelebs(r, nCeleb, kind)) celebs.push(celebCitizen(id));
  return { people: out, celebs };
}
export function pickCelebs(r, n, kind) {
  const lb = ind.leaderboard('rappers'); const ids = [];
  const pt = ind.playerTierIdx();
  const pool = lb ? lb.ids : P.NAMED_IDS().filter((id) => P.isRapper(id));
  // Mostly artists somewhere around your level (bigger names at bigger parties), a few big stars.
  const myRank = (ind.playerRanks().rapper || pool.length);
  for (let k = 0; ids.length < n && k < n * 20; k++) {
    let pos;
    if (kind === 'celebparty' || r.chance(0.25)) pos = r.int(0, Math.min(pool.length - 1, 2000));
    else pos = Math.max(0, Math.min(pool.length - 1, Math.round(myRank * r.float(0.05, 1.2)) - 1));
    if (pt <= 1 && kind !== 'celebparty') pos = Math.max(pos, r.int(1500, Math.min(pool.length - 1, 20000)));
    const id = pool[pos]; if (id == null || ids.includes(id) || ind.isDeadNow(id)) continue;
    ids.push(id);
  }
  return ids;
}
// A physical stand-in for an artist: deterministic look from their id.
export function celebCitizen(id) {
  const pr = ind.profile(id), g = pr.gender === 'female' ? 'female' : 'male', a = defaultAppearance();
  const u = (k) => u01(7, id, k);
  const pick = (arr, k) => arr[Math.floor(u(k) * arr.length)];
  Object.assign(a, {
    gender: g, skin: pick(['#f1d3b8', '#d9a47c', '#b07a52', '#8a5a3a', '#6f4125', '#4a2b1a', '#3a2214'], 1), height: g === 'male' ? 168 + Math.round(u(2) * 22) : 158 + Math.round(u(2) * 18),
    hair: pick(g === 'male' ? ['dreads', 'twists', 'fade', 'braids', 'buzz', 'afro'] : ['long', 'braids', 'ponytail', 'bun', 'afro'], 3), hairColor: pick(['#1a1410', '#2b1d14', '#6a4a2a', '#d8c070', '#c8102e', '#8a2be2'], 4),
    top: pick(['jacket', 'hoodie', 'tee', 'jersey'], 5), topColor: pick(['#111111', '#c8102e', '#ffd23f', '#ffffff', '#6a2bd8', '#1d8a5a'], 6), bottom: g === 'male' ? 'cargo' : pick(['jeans', 'skirt'], 7), bottomColor: '#1a1a1a',
    shoes: 'hightops', shoeColor: pick(['#ffffff', '#c8102e', '#111111'], 8), chain: pick(['cuban', 'pendant', 'cuban'], 9), glasses: u(10) < 0.4 ? 'shades' : 'none', hat: u(11) < 0.3 ? pick(['beanie', 'durag', 'backwards'], 12) : 'none',
  });
  const appr = ind.approachability(id);
  return { artistId: id, id: 'a' + id, name: pr.name, firstName: pr.name, gender: g, age: pr.age, job: 'artist', district: 'entertainment', personality: appr > 1.1 ? 'hype' : appr > 0.8 ? 'friendly' : appr > 0.55 ? 'skeptical' : 'grumpy', appearance: a, tier: pr.tier, tierIdx: pr.tierIdx };
}

// ---------- things to do inside ----------
export function drink(id) {
  const D = DRINKS.find((x) => x.id === id), n = ensureNight(); if (!D) return { ok: false, msg: '?' };
  if (D.buzz && playerAge() < 21) return { ok: false, msg: 'The bartender won\'t serve you. Soda?' };
  if (!spend(D.cost, `${D.name} at ${VENUES[n.venue]?.name || 'the bar'}`)) return { ok: false, msg: `That's ${money(D.cost)}.` };
  n.buzz = Math.min(10, n.buzz + D.buzz); n.vibe += 2 + (D.social || 0); restore('energy', D.id === 'soda' ? 2 : -1);
  return { ok: true, msg: D.buzz >= 3 ? 'The whole table is turnt now.' : n.buzz > 6 ? 'You\'re feeling it. Maybe slow down.' : `You grab a ${D.name.toLowerCase()}.` };
}
export function danceTick(seconds) { const n = ensureNight(); n.vibe = Math.min(100, n.vibe + seconds * 0.6); restore('energy', -seconds * 0.05); }
// Ask the DJ to play one of your released songs: the crowd hears it.
export function requestSong(songId) {
  const s = game.state, n = ensureNight(), x = s.music.songs.find((q) => q.id === songId && q.releaseId);
  if (!x) return { ok: false, msg: 'Pick one of your released songs.' };
  const k = `${nightDay()}:${n.venue}`; if (n.djAsked === k) return { ok: false, msg: 'The DJ already played your song tonight.' };
  n.djAsked = k;
  const V = VENUES[n.venue], crowdSize = { club: 300, bar: 40, stripclub: 120, restaurant: 30, houseparty: 60, celebparty: 80 }[n.venue] || 50;
  const q = x.quality || 0.5, r = new Rng(`${s.worldSeed}:dj:${k}`);
  const reaction = q * 0.7 + r.float(0, 0.3) + n.vibe / 400;
  const fans = Math.round(crowdSize * (reaction > 0.75 ? 0.15 : reaction > 0.5 ? 0.06 : 0.01) * (1 + ind.playerTierIdx() * 0.3));
  s.career.fans += fans; s.career.followers += fans * 1.3; x.stats.total += crowdSize * 2;
  lvl.addXp(reaction > 0.75 ? 0.15 : 0.05, `DJ played "${x.title}" at ${V.name}`);
  return { ok: true, msg: reaction > 0.75 ? `The DJ ran "${x.title}" back twice. The room went crazy. +${fans} fans.` : reaction > 0.5 ? `"${x.title}" got heads nodding. +${fans} fans.` : `"${x.title}" played. Nobody really reacted.` };
}
export function vipAccess() {
  const t = ind.playerTierIdx(), s = game.state, n = ensureNight(s);
  if (t >= 3) return { ok: true, free: true };
  if (n.lastVipDay === nightDay()) return { ok: true };
  return { ok: false, cost: 1500, why: t >= 1 ? 'VIP table with bottle service: $1,500.' : 'VIP is for people with a name. Table with bottle service: $1,500.' };
}
export function buyVip() {
  const n = ensureNight(); if (vipAccess().ok) return { ok: true, msg: 'You\'re already in VIP.' };
  if (!spend(1500, 'VIP table & bottle service')) return { ok: false, msg: 'VIP table is $1,500.' };
  n.lastVipDay = nightDay(); n.vibe += 10; game.state.career.followers += 40;
  return { ok: true, msg: 'Bottles with sparklers. People are taking pictures of your table.' };
}
export function makeItRain(amount) {
  const s = game.state, n = ensureNight(s);
  if (!spend(amount, 'Made it rain at the club')) return { ok: false, msg: `You don't have ${money(amount)} in cash.` };
  n.rainTotal += amount; n.vibe += Math.min(30, amount / 200);
  const clout = Math.round(Math.sqrt(amount) * (2 + ind.playerTierIdx()));
  s.career.followers += clout; s.career.fans += Math.round(clout * 0.2);
  return { ok: true, msg: `Money everywhere. Videos of it are already online: +${clout.toLocaleString()} followers.` };
}
export function eatOut(fancy) {
  const cost = fancy ? 85 : 35;
  if (!spend(cost, fancy ? 'Tasting menu — Skyline Grill' : 'Dinner — Skyline Grill')) return { ok: false, msg: `That's ${money(cost)}.` };
  restore('hunger', fancy ? 70 : 50); restore('energy', 6); advance(60);
  return { ok: true, msg: fancy ? 'Seven courses. You feel like a star.' : 'Good meal.' };
}

// ---------- artists ----------
export function celebGreeting(c) {
  const k = rel.contact('a' + c.artistId);
  if (k && k.friendship >= 30) return `${c.name}: "Yo! ${game.state.player.artistName}! Come sit with us."`;
  if (k && k.friendship <= -10) return `${c.name} sees you and turns away.`;
  return `${c.name} (${c.tier}) is here, surrounded by their crew.`;
}
export function celebOptions(c) {
  const k = rel.contact('a' + c.artistId), o = [];
  if (!k) o.push({ id: 'approach', text: 'Walk up and introduce yourself' });
  else { o.push({ id: 'chat', text: 'Talk music' }); if (k.friendship >= 20) o.push({ id: 'collab', text: 'Bring up working together' }); if (k.friendship >= 15) o.push({ id: 'number', text: 'Trade numbers' }); }
  o.push({ id: 'compliment', text: 'Tell them you love their music' });
  o.push({ id: 'bye', text: 'Leave them be' });
  return o;
}
export function celebRespond(c, opt) {
  const s = game.state, id = c.artistId, r = new Rng(`${s.worldSeed}:celeb:${id}:${opt}:${dayIndex()}`);
  const gap = c.tierIdx - ind.playerTierIdx(), appr = ind.approachability(id), vip = vipAccess().ok && ensureNight().venue === 'club';
  const beefed = (s.beef?.beefs || []).some((b) => b.targetId === id && b.status !== 'over');
  const name = c.name;
  if (opt === 'bye') return { text: 'You give them space.', end: true };
  if (opt === 'approach' || opt === 'compliment') {
    if (beefed) { const k = rel.meet(c); rel.bump(k, { friendship: -5 }); return { text: `${name}: "You got a lot of nerve after that diss." Their crew steps in between you.`, end: true }; }
    let p = (gap <= -1 ? 0.95 : gap === 0 ? 0.85 : gap === 1 ? 0.6 : gap === 2 ? 0.3 : gap === 3 ? 0.1 : 0.03) * appr + (vip ? 0.12 : 0) + ensureNight().vibe / 500;
    if (s.contacts['a' + id]) p += 0.2;
    if (!r.chance(Math.min(0.97, p))) return { text: gap >= 3 ? `Security stops you before you get close. ${name} doesn't even look over.` : `${name} gives you a nod and goes back to their conversation.`, end: opt === 'approach' };
    const k = rel.meet(c); k.lastTalkDay = dayIndex(); rel.bump(k, { friendship: opt === 'approach' ? 6 : 3, trust: 1 }); rel.remember(k, `met you at ${VENUES[ensureNight().venue]?.name || 'a party'}`);
    k.knowsYouRap = true; if (!ensureNight().metCelebs.includes(id)) ensureNight().metCelebs.push(id);
    lvl.addXp(0.1, `Met ${name}`);
    return { text: opt === 'approach' ? `${name}: "${game.state.player.artistName}? I think I've heard of you." You talk for a while.` : `${name}: "Appreciate that for real."` };
  }
  const k = rel.contact('a' + id); if (!k) return { text: 'They don\'t know you.' };
  k.lastTalkDay = dayIndex();
  if (opt === 'chat') { const ok = r.chance(0.5 + appr * 0.3); rel.bump(k, { friendship: ok ? 4 : 1, trust: 1 }); return { text: ok ? `You and ${name} trade studio stories. They're cool.` : `${name} is distracted tonight.` }; }
  if (opt === 'number') { k.hasNumber = true; return { text: `${name} put their number in your phone.` }; }
  if (opt === 'collab') {
    const q = deals.featureQuote(id); if (!q.can) return { text: q.why };
    return { text: `${name}: "Send me something. ${q.p > 0.6 ? 'For real, I\'d hop on it.' : 'No promises though.'}" (Ask for the feature from their Industry profile; your friendship helps.)` };
  }
  return { text: '...' };
}

// ---------- invites ----------
function weekly(w) {
  const s = game.state; if (!s) return; const n = ensureNight(s);
  n.invites = n.invites.filter((i) => i.day >= dayIndex() - 1);
  const t = ind.playerTierIdx(), celebFriends = Object.values(s.contacts || {}).filter((k) => k.artistId != null && k.friendship >= 30).length;
  const r = new Rng(`${s.worldSeed}:invites:${w}`);
  if ((t >= 3 || celebFriends) && r.chance(Math.min(0.8, 0.15 + t * 0.08 + celebFriends * 0.12))) {
    const day = dayIndex() + r.int(1, 6), host = celebFriends ? r.pick(Object.values(s.contacts).filter((k) => k.artistId != null && k.friendship >= 30)).name : 'a label exec';
    n.invites.push({ day, host, used: false });
    bus.emit('toast', `You're invited to a private party hosted by ${host} (${new Date(dateOf().getTime() + (day - dayIndex()) * 86400000).toUTCString().slice(0, 11)}). It's at the mansion in the Luxury District.`);
  }
}
bus.on('newWeek', ({ week }) => weekly(week));
bus.on('newDay', () => { const s = game.state; if (s && s.night) { s.night.buzz = 0; } });
