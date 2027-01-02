// Your rival: a real rapper from the world's population who is starting out at the same time as you.
// They release their own songs, grow at their own pace, and react to you. Their listener count is kept
// here and written into the industry as a boost, so charts, rankings and their profile all agree.
// heat: -100 (close friends) ... 100 (war). It moves with how you treat them.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex, weekIndex } from './calendar.js';
import { u01 } from '../industry/hash.js';
import { CITIES } from '../data/cities.js';
import * as ind from '../industry/industry.js';
import * as P from '../industry/population.js';
import { ensureInbox, addDm } from './inbox.js';
import { ensureSocialMedia } from './socialmedia.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
// Young, unknown, solo, alive for a long career, and releases music often. Prefers your city.
function pick(s) {
  // Already established: somebody ranked right around you.
  const t = ind.playerTierIdx(), lb = t > 0 && ind.leaderboard('rappers');
  if (lb) {
    const at = Math.max(0, (ind.playerRanks().rapper || 1) - 1), near = Array.from(lb.ids, (id, i) => [Math.abs(i - at), id]).sort((a, b) => a[0] - b[0]).slice(0, 400), w = weekIndex();
    const hit = near.find(([, id]) => { const pl = ind.planOf(id); return P.typeOf(id) === 'solo' && ind.tierIdxOf(id) === t && pl.deathW > w + 52 * 8 && pl.retireW > w + 52 * 6; }); if (hit) return hit[1];
  }
  const home = (CITIES[s.cityId] || {}).name; let best = null, bq = -1;
  for (let k = 0; k < 1500; k++) {
    const id = P.GEN_RAP0_ID + Math.floor(u01(s.worldSeed, 9100, k) * 140000);
    if (!P.isRapper(id) || P.typeOf(id) !== 'solo' || ind.tierIdxOf(id) !== 0) continue;
    const pl = ind.planOf(id), w = weekIndex(); if (pl.deathW < w + 52 * 15 || pl.retireW < w + 52 * 12) continue;
    const age = pl.a0 + w / 52; if (age < 18 || age > 27) continue;
    const rels = ind.releasesBetween(id, w, w + 52).length; if (rels < 3) continue;
    const past = ind.releasesBetween(id, w - 156, w).length;
    const q = Math.min(5, rels) - past * 0.5 + (P.hometownOf(id).city === home ? 4 : 0) + (P.genreOf(ind.world(), id) === s.player.genre ? 1 : 0);
    if (q > bq) { bq = q; best = id; }
  }
  return best;
}
export function ensureRival(s = game.state) {
  if (s.rival) return s.rival;
  if (ind.playerTierIdx() > 0 && !ind.leaderboard('rappers')) return null;   // rankings still being counted: try again in a moment
  const id = pick(s); if (id == null) return null;
  const mine = s.career.monthlyListeners || 0;
  s.rival = { id, name: P.nameOf(id), ml: ind.playerTierIdx() > 0 && ind.tierIdxOf(id) > 0 ? ind.mlOf(id) : Math.max(140, Math.round(mine * 1.15)), heat: 15, met: false, week: weekIndex(), ahead: null, log: [], hist: [], lastTeam: -99, passed: false };
  sync(s); return s.rival;
}
// Write the rival's listeners into the industry simulation.
function sync(s) {
  const r = s.rival, W = ind.world(), w = weekIndex(), j = P.mlJitter(r.id), i = ind.ensureIndustry(s);
  const want = r.ml / j, sc = want < 11.9 ? Math.max(0.05, want / 10) : P.scoreOfMl(want);
  r.leg = Math.max(r.leg ?? 0, 0); i.boosts[r.id] = [sc - ind.popMap()(P.baseScore(W, r.id, w, ind.planOf(r.id))), w, 1e9];
}
const alive = (s) => s.rival && !ind.isDeadNow(s.rival.id);
export const rival = () => (game.state && alive(game.state) ? game.state.rival : null);
export const passedRival = () => { const r = game.state && game.state.rival; return !!(r && r.passed); };
export const mood = (r) => (r.heat >= 55 ? 'Beef' : r.heat <= -35 ? 'Friends' : r.heat <= -8 ? 'Cool with you' : 'Rivals');
export function addHeat(n) { const r = rival(); if (r) r.heat = Math.max(-100, Math.min(100, r.heat + n)); }
function note(r, text) { r.log.push({ day: dayIndex(), text }); if (r.log.length > 20) r.log.shift(); }
// Their post on Clout, in your feed.
function say(s, text) {
  const so = ensureInbox(s), r = s.rival; so.mentions ||= [];
  so.mentions.push({ id: 'rv' + dayIndex() + ':' + so.mentions.length + ':' + text.length, artistId: r.id, day: dayIndex(), text, likes: Math.round(r.ml * 0.05 + 12) });
  if (so.mentions.length > 30) so.mentions.shift(); note(r, `Posted: "${text}"`);
}
function dm(s, text) {
  const r = s.rival;
  addDm(s, { from: { name: r.name, handle: '@' + r.name.toLowerCase().replace(/[^a-z0-9]+/g, ''), artistId: r.id, type: 'celeb' }, kind: r.heat > 0 ? 'bad' : 'good', text });
}
const TRASH = ['{you} been real quiet lately 😴', 'Numbers don\'t lie. Check mine, then check {you}\'s.', 'Me and {you} started the same week. Look at us now.', 'Somebody tell {you} rap isn\'t for everybody.', 'I don\'t have competition. I have {you}.'];
const KIND = ['{you} really working. Respect.', 'Go stream {you}, my dawg about to blow.', 'Me and {you} both making it out. Watch.'];
const LOST = ['{you} got lucky this week. Enjoy it.', 'Ok {you}. Now I\'m locked in.', 'Let {you} have that one. I\'m dropping soon.'];
const t = (arr, s, r) => r.pick(arr).replace('{you}', s.player.artistName);

export function meetRival() { const s = game.state, r = s.rival; if (!r || r.met) return null; r.met = true; r.metDay = dayIndex(); note(r, 'You found out about each other.'); return r; }
// One week of their career: own pace, a little luck, a bump from new music, and hunger when you're ahead.
function week(s, w) {
  const r = s.rival; if (!alive(s)) { if (r && !r.gone) { r.gone = true; bus.emit('toast', `${r.name}, your old rival, has passed away.`); } return; }
  if (w <= r.week) return; const rr = new Rng(`${s.worldSeed}:rival:${w}`), me = s.career.monthlyListeners;
  const drops = ind.releasesBetween(r.id, r.week, w); r.week = w;
  let g = 1 + Math.max(0.006, 0.065 - 0.008 * Math.log10(r.ml + 10)) + rr.float(-0.06, 0.06) + (drops.length ? 0.07 : 0);
  const gap = Math.log2((me + 50) / (r.ml + 50));          // > 0: you're ahead
  if (gap > 0.6) g += Math.min(0.2, 0.07 * gap); else if (gap < -0.6) g -= Math.min(0.14, 0.05 * -gap);
  r.ml = Math.max(40, Math.min(60_000_000, r.ml * g)); sync(s);
  const sc = ind.scoreOf(r.id); r.leg += (sc - r.leg) * (sc > r.leg ? 0.05 : 0.01);   // their standing catches up with their numbers over time, like yours
  r.hist.push([Math.round(r.ml), me]); if (r.hist.length > 60) r.hist.shift();
  if (!r.met) return;
  for (const d of drops) { r.lastDrop = { title: d.title, day: dayIndex(), type: d.type }; note(r, `Dropped "${d.title}".`); bus.emit('toast', `Your rival ${r.name} just dropped "${d.title}".`); }
  const wasAhead = r.ahead, ahead = r.ml > me; r.ahead = ahead;
  if (wasAhead === false && ahead) { say(s, t(r.heat <= -8 ? KIND : TRASH, s, rr)); bus.emit('rivalPassed', { you: false, r }); }
  else if (wasAhead !== false && !ahead) { const first = !r.passed; r.passed = true; say(s, t(r.heat <= -8 ? KIND : LOST, s, rr)); bus.emit('rivalPassed', { you: true, first, r }); }
  else if (rr.chance(0.3)) { const txt = t(r.heat <= -8 ? KIND : ahead ? TRASH : LOST, s, rr); if (rr.chance(0.5)) say(s, txt); else dm(s, txt); }
}
// Anything else in the industry that lifts or hurts them moves their listeners, not a separate boost.
bus.on('rivalBoost', ({ amt }) => { const r = rival(); if (r) { r.ml = Math.max(40, r.ml * Math.pow(10, 0.03 * Math.max(-4, Math.min(4, amt)))); sync(game.state); } });
bus.on('newWeek', ({ week: w }) => { const s = game.state; if (s && s.rival) week(s, w); });
bus.on('battle', ({ oppId, won }) => { const r = rival(); if (!r || r.id !== oppId) return; addHeat(won ? 8 : 4); note(r, won ? 'You beat them in a battle.' : 'They beat you in a battle.'); say(game.state, won ? 'That crowd was all your friends. Run it back.' : `Ate ${game.state.player.artistName} up tonight. Light work.`); });
bus.on('released', ({ rel }) => { const r = rival(), s = game.state; if (!r || !r.met) return; if (rel.songIds.some((id) => (s.music.songs.find((x) => x.id === id) || {}).dissId === r.id)) { addHeat(30); note(r, `You dissed them on "${rel.title}".`); } });

// ---------- things you can do ----------
const onceADay = (r, k) => { r.did ||= {}; if (r.did[k] === dayIndex()) return false; r.did[k] = dayIndex(); return true; };
export function respect() {
  const r = rival(), s = game.state; if (!r) return ''; if (!onceADay(r, 'talk')) return 'You already said something about them today.';
  addHeat(-14); note(r, 'You showed them respect.'); ensureSocialMedia(s).buzz = Math.min(3, (s.social.buzz || 0) + 0.1);
  return r.heat <= -35 ? `You and ${r.name} are friends now. You can team up on a song.` : `You showed ${r.name} some respect. They noticed.`;
}
export function trashTalk() {
  const r = rival(), s = game.state; if (!r) return ''; if (!onceADay(r, 'talk')) return 'You already said something about them today.';
  addHeat(14); note(r, 'You talked trash about them.'); ensureSocialMedia(s).buzz = Math.min(3, (s.social.buzz || 0) + 0.3);
  const f = Math.round(3 + Math.sqrt(s.career.followers)); s.career.followers += f; say(s, `${s.player.artistName} talking about me again. I live rent free.`);
  return `People love the drama. +${fmt(f)} followers, and ${r.name} saw it.`;
}
// Friends only: they'll jump on an unreleased song for free, once a month.
export function teamUp(songId) {
  const r = rival(), s = game.state; if (!r) return { ok: false, msg: '' };
  if (r.heat > -35) return { ok: false, msg: `${r.name} isn't on that level with you yet. Show some respect first.` };
  if (dayIndex() - r.lastTeam < 28) return { ok: false, msg: `${r.name} just did one with you. Try again next month.` };
  const x = s.music.songs.find((q) => q.id === songId && q.recorded && !q.releaseId && !q.feat); if (!x) return { ok: false, msg: 'Record a new song first, then ask before you drop it.' };
  x.feat = { id: r.id, name: r.name, fee: 0, ml: Math.round(r.ml), week: weekIndex() }; r.lastTeam = dayIndex(); addHeat(-6); note(r, `Got on "${x.title}" with you.`);
  return { ok: true, msg: `${r.name} recorded a verse for "${x.title}", no charge.` };
}
