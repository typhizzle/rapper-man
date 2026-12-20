// Concerts and tours. Venues unlock with your tier; you book a date, sell tickets, then perform it
// live (the rhythm game) or sim it. Ticket sales come from your fans in that city, buzz and your
// agent. A show you miss costs reputation. Tours book a run of shows across cities.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex, minuteOfDay, formatDate } from './calendar.js';
import { transact, money } from './economy.js';
import { CITIES } from '../data/cities.js';
import * as ind from '../industry/industry.js';
import * as agents from './agents.js';
import * as lvl from './level.js';
import { buzzMult } from './socialmedia.js';
import { recordShow } from './awards.js';
import * as P from '../industry/population.js';
const gradeValue = (g) => ({ Perfect: 1, Great: 0.85, Good: 0.7, Average: 0.55, Poor: 0.35, Terrible: 0.15 }[g] ?? 0.5);

export const VENUES = [
  { id: 'openmic',     name: 'Open mic night',        cap: 60,     ticket: 0,   tier: 0, fee: 25,     cost: 0,       blurb: 'Five minutes on a small stage. Everyone starts here.' },
  { id: 'local',       name: 'Local venue',           cap: 180,    ticket: 12,  tier: 0, fans: 150,   cost: 80,      blurb: 'A neighborhood bar stage.' },
  { id: 'block',       name: 'Neighborhood block party', cap: 600, ticket: 0,   tier: 1, fee: 400,    cost: 0,       blurb: 'Free for the crowd, a set fee for you. Great for new fans.' },
  { id: 'underground', name: 'Underground club',      cap: 400,    ticket: 18,  tier: 1, fans: 2000,  cost: 400,     blurb: 'Warehouse show in the industrial district.' },
  { id: 'regional',    name: 'Regional venue',        cap: 1800,   ticket: 30,  tier: 2, fans: 25000, cost: 3500,    blurb: 'A real concert room with a real sound system.' },
  { id: 'festival',    name: 'Festival slot',         cap: 15000,  ticket: 0,   tier: 3, fee: 25000,  cost: 2000,    blurb: 'Afternoon slot at a big festival: fixed fee, huge exposure.' },
  { id: 'hall',        name: 'Concert hall',          cap: 5000,   ticket: 55,  tier: 4, fans: 300000, cost: 30000,  blurb: 'Seated theatre. Your name on the marquee.' },
  { id: 'arena',       name: 'Arena',                 cap: 18000,  ticket: 85,  tier: 5, fans: 2_000_000, cost: 220000, blurb: 'Pyro, screens, 18,000 people.' },
  { id: 'stadium',     name: 'Stadium',               cap: 60000,  ticket: 120, tier: 7, fans: 15_000_000, cost: 1_100_000, blurb: 'Only the biggest artists in the world.' },
];
export const venue = (id) => VENUES.find((v) => v.id === id);
export const SHOW_HOUR = 21;

export function ensureShows(s = game.state) {
  s.shows ||= { booked: [], history: [], next: 1, cityHeat: {}, tours: [] };
  s.shows.tours ||= []; s.shows.cityHeat ||= {};
  return s.shows;
}
export function canPlay(v, s = game.state) {
  const t = ind.playerTierIdx();
  if (t < v.tier) return `Unlocks when you're ${P.tierName(v.tier)}.`;
  if (v.fans && s.career.fans < v.fans * 0.35) return `Promoters want around ${Math.round(v.fans * 0.35).toLocaleString('en-US')} fans first.`;
  return '';
}
// How many of your fans live in a city: more at home and where you've played well.
export function cityShare(cityId, s = game.state) { const home = (s.home.cityId || s.cityId) === cityId ? 0.3 : 0.12; return home + Math.min(0.25, (ensureShows(s).cityHeat[cityId] || 0) / 100); }
export function expectedSales(v, cityId, ticket = v.ticket, s = game.state) {
  if (!v.ticket) return v.cap;
  const fans = s.career.fans * cityShare(cityId, s), interest = 0.06 * buzzMult() * (agents.perk('shows') || 1) * (1 + (s.career.reputation || 0) / 300);
  const price = Math.pow(v.ticket / Math.max(1, ticket), 1.3);
  return Math.max(5, Math.min(v.cap, Math.round((fans * interest + 20) * price)));
}

// Offers for the next two weeks: a few dates per available venue, in this city.
export function offers(cityId = game.state.cityId) {
  const s = game.state, d0 = dayIndex(), r = new Rng(`${s.worldSeed}:gigs:${cityId}:${Math.floor(d0 / 7)}`), out = [];
  for (const v of VENUES) {
    const why = canPlay(v); const n = v.id === 'openmic' ? 3 : 2;
    for (let k = 0; k < n; k++) { const day = d0 + 1 + r.int(0, 13); if (out.some((o) => o.v.id === v.id && o.day === day)) continue; out.push({ v, day, cityId, why }); }
  }
  return out.sort((a, b) => a.v.tier - b.v.tier || a.day - b.day);
}
export function book(vid, cityId, day, ticket, setlist, tourId = null) {
  const s = game.state, sh = ensureShows(s), v = venue(vid);
  const why = canPlay(v); if (why) return { ok: false, msg: why };
  if (sh.booked.some((b) => b.day === day)) return { ok: false, msg: 'You already have a show that night.' };
  if (!setlist.length) return { ok: false, msg: 'Pick at least one released song for the setlist.' };
  if (v.cost && s.finances.cash < v.cost * 0.25) return { ok: false, msg: `Booking needs a ${money(Math.round(v.cost * 0.25))} deposit for production.` };
  if (v.cost) transact(-Math.round(v.cost * 0.25), `Deposit — ${v.name} (${CITIES[cityId].name})`);
  const b = { id: 'g' + sh.next++, venue: vid, cityId, day, ticket: ticket ?? v.ticket, setlist: setlist.slice(0, 6), status: 'booked', tourId, sold: expectedSales(v, cityId, ticket ?? v.ticket) };
  sh.booked.push(b);
  return { ok: true, msg: `Booked: ${v.name} in ${CITIES[cityId].name}, ${formatDate(day * 1440)} at 9 PM. ${b.sold.toLocaleString('en-US')} tickets expected.`, b };
}
export function cancel(id) {
  const sh = ensureShows(), b = sh.booked.find((x) => x.id === id); if (!b) return { ok: false, msg: '?' };
  sh.booked = sh.booked.filter((x) => x !== b); game.state.career.reputation = Math.max(-100, (game.state.career.reputation || 0) - 2);
  return { ok: true, msg: 'Show cancelled. The promoter is annoyed (−reputation). Your deposit is gone.' };
}
export const tonight = (s = game.state) => ensureShows(s).booked.find((b) => b.day === dayIndex() && b.status === 'booked') || null;
export const upcoming = (s = game.state) => ensureShows(s).booked.filter((b) => b.status === 'booked').sort((a, b) => a.day - b.day);
export const isShowTime = (b) => b && b.day === dayIndex() && minuteOfDay() >= (SHOW_HOUR - 1) * 60;

// Settle a show. perf: 0..1 (from the rhythm grade, or a simmed roll). Returns the summary.
export function settle(b, perf, { live, grade } = {}) {
  const s = game.state, sh = ensureShows(s), v = venue(b.vid || b.venue), c = s.career;
  const r = new Rng(`${s.worldSeed}:show:${b.id}`);
  const sold = Math.min(v.cap, Math.round((b.sold || expectedSales(v, b.cityId, b.ticket)) * r.float(0.85, 1.1)));
  const gross = v.ticket ? sold * b.ticket : v.fee || 0;
  const venueCut = v.ticket ? gross * 0.3 : 0, prod = v.cost ? v.cost * 0.75 : 0;   // rest of production on the night
  let net = gross - venueCut - prod;
  if (net > 0) net = agents.takeCut(net);
  const merch = Math.round(sold * (0.6 + perf) * 4 * Math.min(1, c.fans / 50000 + 0.2));
  transact(Math.round(net), `${v.name} — ${CITIES[b.cityId].name} (${sold.toLocaleString('en-US')} ${v.ticket ? 'tickets' : 'people'})`);
  if (merch > 0) transact(merch, `Merch at ${v.name}`);
  const newFans = Math.round(sold * (0.04 + perf * 0.22) * (v.ticket ? 1 : 1.6));
  c.fans += newFans; c.followers += Math.round(newFans * 1.4);
  c.reputation = Math.max(-100, Math.min(100, (c.reputation || 0) + (perf - 0.5) * 6));
  sh.cityHeat[b.cityId] = Math.max(0, Math.min(100, (sh.cityHeat[b.cityId] || 0) + (perf - 0.4) * 10 + Math.log10(1 + sold)));
  for (const id of b.setlist) { const x = s.music.songs.find((q) => q.id === id); if (x && x.stats) x.stats.base *= 1 + Math.min(0.08, sold / 200000) * perf; }
  lvl.addXp((0.15 + perf * 0.5) * Math.max(1, Math.log10(1 + sold) / 2), `Show at ${v.name}`);
  ind.addAch('player', v.id === 'stadium' ? 0.3 : v.id === 'arena' ? 0.12 : 0.01);
  recordShow(perf);
  b.status = 'done'; b.result = { sold, gross: Math.round(gross), net: Math.round(net), merch, newFans, perf: Math.round(perf * 100), live: !!live, grade: grade || null };
  sh.booked = sh.booked.filter((x) => x !== b); sh.history.push(b); if (sh.history.length > 60) sh.history.shift();
  if (sold > 10000 && perf > 0.7) ind.news(`${s.player.artistName} rocked ${sold.toLocaleString('en-US')} people at ${v.name} in ${CITIES[b.cityId].name}.`, [], 'tour');
  return b.result;
}
// A simmed show: your level and skill decide how well it goes, with some luck; a bit below a great live set.
export function simShow(b) {
  const s = game.state, r = new Rng(`${s.worldSeed}:simshow:${b.id}`);
  const base = 0.4 + Math.min(0.36, (s.career.level || 1) / 250) + (s.career.skill || 0.3) * 0.25;
  const perf = Math.max(0.1, Math.min(0.88, base + r.float(-0.15, 0.12)));
  const grade = perf > 0.82 ? 'Great' : perf > 0.68 ? 'Good' : perf > 0.5 ? 'Average' : perf > 0.3 ? 'Poor' : 'Terrible';
  return { ...settle(b, perf, { live: false, grade }), grade };
}
export const liveResult = (b, grade) => settle(b, Math.min(1, gradeValue(grade) * 1.02), { live: true, grade });

// Tours: a run of shows at one venue size across cities, every other night.
export function planTour(vid, cityIds, perCity, ticket, setlist, startDay) {
  const s = game.state, sh = ensureShows(s), v = venue(vid);
  const why = canPlay(v); if (why) return { ok: false, msg: why };
  const dates = []; let d = startDay;
  for (const c of cityIds) for (let k = 0; k < perCity; k++) { while (sh.booked.some((b) => b.day === d)) d++; dates.push({ c, d }); d += 2; }
  const travel = (cityIds.length - 1) * 2 * 350 + dates.length * 180, deposit = Math.round((v.cost || 0) * 0.25 * dates.length);
  if (s.finances.cash < travel + deposit) return { ok: false, msg: `The tour needs ${money(travel + deposit)} up front (travel, crew, deposits).` };
  transact(-travel, `Tour travel & crew (${dates.length} shows)`);
  const tid = 't' + sh.next++;
  for (const x of dates) { const r = book(vid, x.c, x.d, ticket, setlist, tid); if (!r.ok) return r; }
  sh.tours.push({ id: tid, venue: vid, cities: cityIds, shows: dates.length, start: startDay, end: dates[dates.length - 1].d });
  return { ok: true, msg: `Tour booked: ${dates.length} shows in ${cityIds.map((c) => CITIES[c].name).join(', ')}, starting ${formatDate(startDay * 1440)}.` };
}
// Tour shows are played wherever you are on the road: no need to walk to a door.
export const onTourTonight = () => { const b = tonight(); return b && b.tourId ? b : null; };

// Midnight: a booked show from a past day that never happened is a no-show.
bus.on('newDay', () => {
  const s = game.state; if (!s || !s.shows) return; const d = dayIndex();
  for (const b of s.shows.booked.slice()) {
    if (b.day >= d) continue;
    if (game.simming) { const res = simShow(b); bus.emit('toast', `Show at ${venue(b.venue).name} (${CITIES[b.cityId].name}): ${res.grade}, ${res.sold} people, ${money(res.net + res.merch)}.`); continue; }
    b.status = 'missed'; s.shows.booked = s.shows.booked.filter((x) => x !== b); s.shows.history.push(b);
    s.career.reputation = Math.max(-100, (s.career.reputation || 0) - 8); s.career.fans = Math.max(0, s.career.fans * 0.99);
    bus.emit('toast', `You missed your show at ${venue(b.venue).name}. Fans are angry and promoters noticed (−reputation).`);
  }
});
