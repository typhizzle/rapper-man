// Record deals, features and the player's own label.
//  - Labels notice you once your monthly listeners pass their threshold and send offers.
//  - You can sign, counter (advance / royalty / masters) or walk away. Labels can walk away too.
//  - Signed: bigger promotion and free pro-studio time, but your royalty share pays back the advance
//    before you see streaming money, and you owe the label projects before the term ends.
//  - Features: ask any artist. Bigger artists are harder to get (and pricier); 3+ tiers above you
//    basically never answers. Artists near your level also ask YOU for verses.
//  - Your own label: sign smaller artists, push them with promotion, earn a share of their streams.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { weekIndex, dayIndex, advance } from './calendar.js';
import { transact, spend, money } from './economy.js';
import { restore } from './needs.js';
import { LABELS, label as labelById, MASTERS } from '../data/labels.js';
import * as ind from '../industry/industry.js';
import * as P from '../industry/population.js';
import * as agents from './agents.js';
import * as lvl from './level.js';

export { MASTERS };
export function ensureDeals(s = game.state) {
  if (s.deal === undefined) s.deal = null;
  s.offers ||= []; s.inbox ||= []; s.pastDeals ||= [];
  if (s.myLabel === undefined) s.myLabel = null;
  s.dealsNext ||= 1;
  return s;
}
const nid = (p) => p + (game.state.dealsNext++);
const ml = () => game.state.career.monthlyListeners;

// ---------- label offers ----------
function fits(L, genre) { return !L.genres.length || L.genres.includes(genre); }
export function makeOffer(L, r) {
  const m = ml(), s = game.state;
  const scale = { major: 1.4, mid: 0.7, indie: 0.22 }[L.size];
  const advanceAmt = Math.round((m * scale + { major: 60000, mid: 8000, indie: 800 }[L.size]) * r.float(0.8, 1.25) / 100) * 100;
  const royalty = Math.round(r.float(L.royalty[0], L.royalty[1]) * 100) / 100;
  return { id: nid('o'), labelId: L.id, label: L.name, size: L.size, advance: advanceAmt, royalty, masters: L.masters, projects: { major: 3, mid: 2, indie: 1 }[L.size], termWeeks: { major: 156, mid: 104, indie: 78 }[L.size], promo: L.promo, week: weekIndex(), expires: weekIndex() + 4, counters: 0, mood: 1 };
}
function weeklyOffers(w) {
  const s = game.state; ensureDeals(s);
  s.offers = s.offers.filter((o) => o.expires >= w);
  if (s.deal || s.offers.length >= 3) return;
  const r = new Rng(`${s.worldSeed}:offers:${w}`), m = ml();
  const interested = LABELS.filter((L) => m >= L.minListeners * 0.8 && fits(L, s.player.genre) && !s.offers.some((o) => o.labelId === L.id));
  if (!interested.length) return;
  const recentHype = (s.career.history.slice(-4).reduce((a, h) => a + (h.listeners || 0), 0) / 4) < m ? 1.5 : 1;
  if (!r.chance((0.07 * recentHype + Math.min(0.15, m / 2e6)) * agents.perk('offers'))) return;
  const L = r.pick(interested), o = makeOffer(L, r);
  s.offers.push(o); inbox('offer', `${L.name} wants to sign you: ${money(o.advance)} advance, ${Math.round(o.royalty * 100)}% royalty, ${o.projects} project${o.projects > 1 ? 's' : ''}.`, { offer: o.id });
  bus.emit('toast', `Record deal offer from ${L.name}! Check your Industry inbox.`);
}
export function inbox(kind, text, data = {}) { const s = game.state; ensureDeals(s); s.inbox.push({ id: nid('m'), kind, text, data, week: weekIndex(), day: dayIndex(), read: false }); if (s.inbox.length > 80) s.inbox.shift(); }

// Counter-offer. Returns { ok, msg, offer? }. The label weighs your leverage against what you ask for.
export function counter(offerId, ask) {
  const s = game.state, o = s.offers.find((x) => x.id === offerId); if (!o) return { ok: false, msg: 'That offer is gone.' };
  const L = labelById(o.labelId), r = new Rng(`${s.worldSeed}:counter:${o.id}:${o.counters}`);
  const leverage = Math.min(3, ml() / L.minListeners);
  const advUp = ask.advance / o.advance - 1, royUp = ask.royalty - o.royalty;
  const mastersUp = ({ label: 0, shared: 1, artist: 2 }[ask.masters] - { label: 0, shared: 1, artist: 2 }[o.masters]);
  const demand = Math.max(0, advUp) * 1.2 + Math.max(0, royUp) * 9 + Math.max(0, mastersUp) * 0.45;
  const pAccept = Math.max(0.03, Math.min(0.95, 0.75 + (leverage - 1) * 0.25 - demand + agents.perk('negotiate')));
  o.counters++;
  if (r.chance(pAccept)) { Object.assign(o, { advance: Math.round(ask.advance), royalty: ask.royalty, masters: ask.masters }); return { ok: true, msg: `${o.label} agreed to your terms.`, offer: o }; }
  const walk = r.chance(Math.min(0.8, 0.12 * o.counters + demand * 0.35));
  if (walk || o.counters >= 4) { s.offers = s.offers.filter((x) => x !== o); return { ok: false, msg: `${o.label} walked away from the table.` }; }
  // Meet in the middle.
  o.advance = Math.round((o.advance + (ask.advance - o.advance) * r.float(0.2, 0.5)) / 100) * 100;
  if (royUp > 0) o.royalty = Math.round((o.royalty + royUp * r.float(0.2, 0.5)) * 100) / 100;
  return { ok: false, msg: `${o.label} said no, but came back with ${money(o.advance)} at ${Math.round(o.royalty * 100)}%.`, offer: o };
}
export function decline(offerId) { const s = game.state; s.offers = s.offers.filter((o) => o.id !== offerId); }
export function sign(offerId) {
  const s = game.state, o = s.offers.find((x) => x.id === offerId); if (!o) return { ok: false, msg: 'That offer is gone.' };
  if (s.deal) return { ok: false, msg: 'You\'re already signed.' };
  const w = weekIndex();
  s.deal = { labelId: o.labelId, label: o.label, size: o.size, signedWeek: w, endWeek: w + o.termWeeks, advance: o.advance, royalty: o.royalty, masters: o.masters, projectsDue: o.projects, delivered: 0, unrecouped: o.advance, promo: o.promo, paidOut: 0 };
  s.offers = [];
  transact(Math.round(agents.takeCut(o.advance)), `Advance — ${o.label}${agents.current() ? ' (after agent cut)' : ''}`);
  ind.news(`${s.player.artistName} signed with ${o.label}.`, [], 'label');
  return { ok: true, msg: `You signed with ${o.label}. ${money(o.advance)} advance is in your account. You owe them ${o.projects} project${o.projects > 1 ? 's' : ''} by week ${s.deal.endWeek}.` };
}
// Early exit: free once every project is delivered; otherwise a buyout.
export function buyoutCost(d = game.state.deal) { if (!d) return 0; return d.delivered >= d.projectsDue ? 0 : Math.round(d.unrecouped * 1.2 + d.advance * 0.25); }
export function leaveDeal() {
  const s = game.state, d = s.deal; if (!d) return { ok: false, msg: 'You\'re not signed.' };
  const cost = buyoutCost(d);
  if (cost && !spend(cost, `Contract buyout — ${d.label}`)) return { ok: false, msg: `The buyout is ${money(cost)}.` };
  s.pastDeals.push({ ...d, endedWeek: weekIndex(), how: cost ? 'bought out' : 'completed' }); s.deal = null;
  return { ok: true, msg: cost ? `You bought your way out for ${money(cost)}. You're independent again.` : `Contract complete. You're a free agent.` };
}
// Streaming money for a song, by the deal it was released under (and who owns the masters).
export const GROSS_PER_STREAM = 0.004, INDIE_PER_STREAM = 0.0032;
export function songRate(x) {
  const d = x.deal; if (!d) return INDIE_PER_STREAM;
  const s = game.state, active = s.deal && s.deal.signedWeek === d.signedWeek && s.deal.labelId === d.labelId;
  if (active || d.masters === 'label') return GROSS_PER_STREAM * d.royalty;
  return d.masters === 'shared' ? GROSS_PER_STREAM * 0.5 : INDIE_PER_STREAM;
}
// Called by the music system with the artist's share from songs under the current deal: pays the advance back first.
export function recoup(amount) { const d = game.state.deal; if (!d || d.unrecouped <= 0) return amount; const take = Math.min(d.unrecouped, amount); d.unrecouped = Math.round((d.unrecouped - take) * 100) / 100; d.paidOut += amount - take; return amount - take; }
export function onRelease(rel) {
  const s = game.state, d = s.deal; if (!d) return;
  if (rel.type !== 'single') { d.delivered++; bus.emit('toast', `${d.label}: project ${Math.min(d.delivered, d.projectsDue)}/${d.projectsDue} delivered.`); }
}
function weeklyDeal(w) {
  const s = game.state, d = s.deal; if (!d) return;
  if (w === d.endWeek - 8 && d.delivered < d.projectsDue) inbox('deadline', `${d.label}: you owe ${d.projectsDue - d.delivered} more project${d.projectsDue - d.delivered > 1 ? 's' : ''} within 8 weeks.`);
  if (w >= d.endWeek) {
    if (d.delivered >= d.projectsDue) { s.pastDeals.push({ ...d, endedWeek: w, how: 'completed' }); s.deal = null; inbox('deal', `Your contract with ${d.label} is complete. You're a free agent.`); }
    else {
      // Missed obligations: dropped, label keeps the masters it had, fans hear about it.
      s.career.followers *= 0.95; s.pastDeals.push({ ...d, endedWeek: w, how: 'dropped' }); s.deal = null;
      inbox('deal', `${d.label} dropped you for missing your project deadline. They keep what they own.`); ind.news(`${s.player.artistName} was dropped by ${d.label}.`, [], 'label');
    }
  }
}

// ---------- features (you ask them) ----------
export function featureQuote(id) {
  const s = game.state, w = weekIndex();
  if (ind.isDeadNow(id, w)) return { can: false, why: `${P.nameOf(id)} has passed away.` };
  const pr = ind.profile(id, w), gap = pr.tierIdx - ind.playerTierIdx();
  if (pr.retired) return { can: false, why: `${pr.name} is retired.` };
  const friend = Math.max(0, (s.contacts && s.contacts[`a${id}`]?.friendship) || 0);
  let p = gap <= -1 ? 0.9 : gap === 0 ? 0.75 : gap === 1 ? 0.45 : gap === 2 ? 0.14 : 0.015;
  p = Math.min(0.97, p * pr.approach + friend / 200 + (gap <= 2 ? agents.perk('features') : agents.perk('features') * 0.15));
  const cross = P.isRapGenre(pr.genre) !== P.isRapGenre(s.player.genre);
  if (cross) p *= 0.85;
  // Fee grows with their audience but flattens out at the top (a superstar verse is ~ $0.5-1M, not $4M).
  const fee = Math.max(150, Math.round(Math.min(pr.ml * (gap >= 1 ? 0.05 : 0.025), 400 * pr.ml ** 0.42) / 50) * 50);
  return { can: true, p, fee, gap, cross, name: pr.name, ml: pr.ml };
}
export function requestFeature(id, songId) {
  const s = game.state, x = s.music.songs.find((q) => q.id === songId);
  if (!x || x.releaseId) return { ok: false, msg: 'Pick one of your unreleased songs.' };
  if (x.feat) return { ok: false, msg: `"${x.title}" already has a feature.` };
  const q = featureQuote(id); if (!q.can) return { ok: false, msg: q.why };
  s.featAsks ||= {}; const key = `${id}:${weekIndex()}`;
  if (s.featAsks[key]) return { ok: false, msg: `You already asked ${q.name} this week.` };
  s.featAsks[key] = 1;
  const r = new Rng(`${s.worldSeed}:feat:${id}:${weekIndex()}`);
  if (!r.chance(q.p)) return { ok: false, msg: q.gap >= 3 ? `${q.name}'s team never replied.` : `${q.name} passed on it${q.gap >= 1 ? ' — maybe when you\'re bigger' : ''}.` };
  if (!spend(q.fee, `Feature fee — ${q.name}`)) return { ok: false, msg: `${q.name} is in, but wants ${money(q.fee)} and you don't have it.` };
  x.feat = { id, name: q.name, fee: q.fee, ml: q.ml, week: weekIndex() };
  ind.addBoost(id, 0.3, 8);
  return { ok: true, msg: `${q.name} sent a verse for "${x.title}" (${money(q.fee)}). It'll pull their listeners in when it drops.` };
}
// ---------- features (they ask you) ----------
function weeklyFeatureRequests(w) {
  const s = game.state, t = ind.playerTierIdx(); if (t < 1 || !ind.scanResult()) return;
  const r = new Rng(`${s.worldSeed}:featreq:${w}`); if (!r.chance(0.12 + t * 0.04)) return;
  const lb = ind.leaderboard('rappers'); if (!lb) return;
  const k = Math.max(0, Math.min(lb.ids.length - 1, (ind.playerRanks().rapper || 1000) - 1 + r.int(-400, 400)));
  const id = lb.ids[k]; if (ind.isDeadNow(id, w)) return;
  const pr = ind.profile(id, w), fee = Math.max(100, Math.round(ml() * r.float(0.01, 0.03) / 10) * 10);
  inbox('featreq', `${pr.name} (${pr.tier}) wants a verse from you. They'll pay ${money(fee)}.`, { id, fee, expires: w + 2 });
}
export function acceptFeatureRequest(msgId) {
  const s = game.state, m = s.inbox.find((x) => x.id === msgId); if (!m || m.done) return { ok: false, msg: 'Already handled.' };
  if (m.data.expires < weekIndex()) { m.done = 'expired'; return { ok: false, msg: 'That request expired.' }; }
  if (s.needs.energy < 20) return { ok: false, msg: 'Too tired to record a verse. Rest first.' };
  advance(3 * 60); restore('energy', -18); m.done = 'accepted';
  const theirMl = ind.mlOf(m.data.id), gain = Math.round(Math.min(theirMl * 0.002, 5000) * new Rng(`${s.worldSeed}:fr:${m.id}`).float(0.5, 1.4));
  s.career.fans += gain; s.career.followers += gain * 1.5; transact(Math.round(agents.takeCut(m.data.fee)), `Feature verse for ${P.nameOf(m.data.id)}`); lvl.addXp(0.4, `Feature for ${P.nameOf(m.data.id)}`);
  s.career.skill = Math.min(1, s.career.skill + 0.01); ind.addBoost(m.data.id, 0.2, 6);
  s.featuresDone ||= []; s.featuresDone.push({ id: m.data.id, week: weekIndex() });
  ind.news(`${P.nameOf(m.data.id)} dropped a song featuring ${s.player.artistName}.`, [m.data.id], 'collab');
  return { ok: true, msg: `You recorded a verse for ${P.nameOf(m.data.id)}: +${money(m.data.fee)}, about ${gain.toLocaleString()} new fans from their audience.` };
}

// ---------- your own label ----------
export const LABEL_SETUP = 25000, LABEL_WEEKLY = 1200;
export function startLabel(name) {
  const s = game.state; if (s.myLabel) return { ok: false, msg: 'You already run a label.' };
  if (ind.playerTierIdx() < 2) return { ok: false, msg: 'Nobody will sign to you yet. Reach Up-and-Coming first.' };
  if (!spend(LABEL_SETUP, `Founded ${name}`)) return { ok: false, msg: `Starting a label costs ${money(LABEL_SETUP)}.` };
  s.myLabel = { name: name || `${s.player.artistName} Records`, foundedWeek: weekIndex(), roster: [], revenue: 0, spent: LABEL_SETUP };
  ind.news(`${s.player.artistName} launched their own label, ${s.myLabel.name}.`, [], 'label');
  return { ok: true, msg: `${s.myLabel.name} is open for business.` };
}
export function signQuote(id) {
  const s = game.state, L = s.myLabel; if (!L) return { can: false, why: 'Start a label first.' };
  if (L.roster.some((a) => a.id === id)) return { can: false, why: 'Already on your label.' };
  if (ind.isDeadNow(id)) return { can: false, why: 'They passed away.' };
  const pr = ind.profile(id); if (pr.tierIdx > ind.playerTierIdx()) return { can: false, why: `${pr.name} is bigger than you. They won't sign to your label.` };
  if (pr.tierIdx >= 4) return { can: false, why: `${pr.name} is too established to sign to an independent label.` };
  if (/Monolith|Paragon|Northstar/.test(pr.label)) return { can: false, why: `${pr.name} is locked into a major-label deal.` };
  const advanceAmt = Math.max(500, Math.round(pr.ml * 0.6 / 100) * 100);
  const p = Math.min(0.92, 0.5 + (ind.playerTierIdx() - pr.tierIdx) * 0.15) * pr.approach;
  return { can: true, p, advance: advanceAmt, name: pr.name };
}
export function signArtist(id) {
  const s = game.state, q = signQuote(id); if (!q.can) return { ok: false, msg: q.why };
  const r = new Rng(`${s.worldSeed}:labelsign:${id}:${weekIndex()}`);
  if (!r.chance(q.p)) return { ok: false, msg: `${q.name} decided not to sign right now.` };
  if (!spend(q.advance, `Advance to ${q.name}`)) return { ok: false, msg: `You need ${money(q.advance)} for their advance.` };
  s.myLabel.roster.push({ id, signedWeek: weekIndex(), promoWeekly: 0, earned: 0, advance: q.advance });
  s.myLabel.spent += q.advance; ind.news(`${q.name} signed to ${s.myLabel.name}.`, [id], 'label');
  return { ok: true, msg: `${q.name} signed to ${s.myLabel.name}.` };
}
export function setPromo(id, amt) { const a = game.state.myLabel?.roster.find((x) => x.id === id); if (a) a.promoWeekly = Math.max(0, Math.round(amt)); }
export function dropArtist(id) { const L = game.state.myLabel; if (L) L.roster = L.roster.filter((a) => a.id !== id); }
function weeklyLabel(w) {
  const s = game.state, L = s.myLabel; if (!L) return;
  transact(-LABEL_WEEKLY, `${L.name} — staff and office`); L.spent += LABEL_WEEKLY;
  let total = 0;
  for (const a of L.roster) {
    if (a.promoWeekly > 0 && s.finances.cash >= a.promoWeekly) { transact(-a.promoWeekly, `Promotion — ${P.nameOf(a.id)}`); L.spent += a.promoWeekly; ind.addBoost(a.id, Math.min(1.5, Math.log10(1 + a.promoWeekly / 200) * 0.5), 5); }
    const weeklyStreams = ind.mlOf(a.id, w) * 1.1, rev = weeklyStreams * GROSS_PER_STREAM * 0.5;
    a.earned += rev; total += rev;
  }
  if (total > 0.5) { transact(Math.round(total * 100) / 100, `${L.name} — label share of streams`); L.revenue += total; }
}

bus.on('newWeek', ({ week }) => { const s = game.state; if (!s) return; ensureDeals(s); weeklyOffers(week); weeklyDeal(week); weeklyFeatureRequests(week); weeklyLabel(week); });
