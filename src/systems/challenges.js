// Daily challenges: three small ones a day, picked from things you can actually do that day.
// They start on day 3, once you know the basics. Finish all three for a bonus.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex } from './calendar.js';
import { transact, money } from './economy.js';
import * as jobs from './jobs.js';
import * as lvl from './level.js';
import * as ind from '../industry/industry.js';

export const FROM_DAY = 2;
const songs = (s) => (s.music ? s.music.songs : []);
const postsToday = (s) => ((s.social && s.social.posts) || []).filter((p) => p.day === dayIndex());
const shiftAhead = (s) => s.job && jobs.isWorkDay(s.job.id) && !s.job.task && s.job.lastShiftDay !== dayIndex();
const nice = (n) => { const m = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1)); return Math.max(5, Math.round(n / m) * m); };
const C = [
  { id: 'record', when: () => true, n: () => 1, text: () => 'Record a song', val: (s) => s.career.sessions || 0 },
  { id: 'drop', when: (s) => songs(s).some((x) => x.recorded && !x.releaseId), n: () => 1, text: () => 'Drop a song', val: (s) => songs(s).filter((x) => x.releaseId).length },
  { id: 'likes', when: (s) => songs(s).some((x) => x.releaseId), n: (s) => nice((Math.max(30, s.career.followers) * 0.12 + 40) * 0.3), text: (n) => `Get ${n.toLocaleString('en-US')} likes on Clout today`, val: (s) => postsToday(s).reduce((a, p) => a + p.likes, 0), today: true },
  { id: 'post', when: () => true, n: () => 2, text: () => 'Post on Clout twice', val: (s) => postsToday(s).length, today: true },
  { id: 'walk', when: () => true, n: () => 1000, text: () => 'Walk or run 1,000 meters', val: (s) => (s.stats && s.stats.metersWalked) || 0 },
  { id: 'people', when: () => true, n: () => 2, text: () => 'Meet 2 new people', val: (s) => Object.keys(s.contacts || {}).length },
  { id: 'deliver', job: true, when: (s) => shiftAhead(s) && s.job.id === 'delivery', n: () => 4, text: () => 'Deliver 4 packages', val: (s) => (s.stats && s.stats.drops) || 0 },
  { id: 'shift', job: true, when: (s) => shiftAhead(s) && s.job.id !== 'delivery', n: () => 1, text: () => 'Have a good shift at work', val: (s) => (s.job ? s.job.goodShifts || 0 : 0) },
  { id: 'battle', when: (s) => songs(s).some((x) => x.releaseId) && s.finances.cash >= 50 && !(s.battles && s.battles.lastDay === dayIndex()), n: () => 1, text: () => 'Win a rap battle', val: (s) => (s.battles && s.battles.wins) || 0 },
  { id: 'place', when: (s) => (((s.visited || {})[s.cityId]) || []).length < 20, n: () => 1, text: () => 'Go inside somewhere new', val: (s) => (((s.visited || {})[s.cityId]) || []).length },
];
const def = (id) => C.find((c) => c.id === id);
function cashFor(s) { const t = ind.playerTierIdx(); return [30, 90, 300, 900, 2500, 8000, 20000, 50000, 100000][t] || 30; }
export function today(s = game.state) {
  const d = dayIndex(); if (!s || !s.fun || d < FROM_DAY) return null;
  let T = s.fun.daily; if (T && T.day === d && T.city === s.cityId) return T;
  const r = new Rng(`${s.worldSeed}:daily:${d}`), prev = (T && T.list.map((x) => x.id)) || [], pool = C.filter((c) => c.when(s)), picks = [];
  const j = pool.find((c) => c.job); if (j && r.chance(0.6)) picks.push(j);           // your job shows up on some work days, not all of them
  const rest = pool.filter((c) => !c.job).sort((a, b) => (prev.includes(a.id) - prev.includes(b.id)) * 0.6 + r.float(-0.5, 0.5));
  while (picks.length < 3 && rest.length) picks.push(rest.shift());
  T = s.fun.daily = { day: d, city: s.cityId, bonus: false, list: picks.map((c, i) => { const n = c.n(s), fans = i === 1; return { id: c.id, n, base: c.today ? 0 : c.val(s), text: c.text(n), done: false, cash: fans ? 0 : cashFor(s), fans: fans ? Math.max(3, Math.round(s.career.fans * 0.004)) : 0 }; }) };
  T.fresh = true; return T;
}
export const progress = (c, s = game.state) => (c.done ? c.n : Math.max(0, Math.min(c.n, Math.floor(def(c.id).val(s) - c.base))));
export const reward = (c) => (c.cash ? money(c.cash) : `${c.fans.toLocaleString('en-US')} fans`);
export const bonus = (s = game.state) => cashFor(s) * 2;
export function checkChallenges(s = game.state) {
  const T = today(s); if (!T) return;
  for (const c of T.list) {
    if (c.done || progress(c, s) < c.n) continue;
    c.done = true; if (c.cash) transact(c.cash, `Challenge: ${c.text}`); if (c.fans) { s.career.fans += c.fans; s.career.followers += c.fans; }
    const left = T.list.filter((x) => !x.done).length;
    bus.emit('toast', `✔ Challenge done: ${c.text}. +${reward(c)}${left ? ` (${left} left today)` : ''}`);
  }
  if (!T.bonus && T.list.every((c) => c.done)) { T.bonus = true; transact(bonus(s), 'All challenges done'); lvl.addXp(0.08, 'All daily challenges'); bus.emit('allChallenges', { cash: bonus(s) }); }
}
