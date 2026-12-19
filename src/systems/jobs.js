// Day jobs: steady money until the music pays. One job at a time, one shift per day.
// Restaurant and retail shifts are played as minigames; delivery shifts are played in the open world.
import { game } from '../core/state.js';
import { dayIndex, hour, totalMinutes, advance } from './calendar.js';
import { transact, money } from './economy.js';
import { restore } from './needs.js';

export const JOBS = {
  restaurant: { title: 'Restaurant worker', wage: 13, hours: 5, blurb: 'Take orders and build them right. Pay is hourly plus tips for good, fast service.' },
  retail:     { title: 'Retail worker',     wage: 14, hours: 6, blurb: 'Ring up customers and give the right change. Hourly pay, accuracy matters.' },
  delivery:   { title: 'Delivery driver',   wage: 0,  hours: 4, perDrop: 9, blurb: 'Carry packages to addresses around the city before the timer runs out. Paid per drop plus tips. On foot for now; a car will make you faster later.' },
};
export const RAISE_EVERY = 8;      // good shifts per raise
export const RAISE = 1;            // +$1/hour (delivery: +$1 per drop)

export function job() { return game.state.job; }
export function wageOf(j = job()) { if (!j) return 0; const J = JOBS[j.id]; return (J.wage || J.perDrop) + j.level * RAISE; }

export function apply(id) {
  const s = game.state;
  if (s.job) return { ok: false, msg: `You already work as a ${JOBS[s.job.id].title.toLowerCase()}. Quit that job first.` };
  s.job = { id, hiredDay: dayIndex(), shifts: 0, goodShifts: 0, rating: 60, level: 0, lastShiftDay: -1, earned: 0 };
  return { ok: true, msg: `You're hired as a ${JOBS[id].title.toLowerCase()} at ${money(wageOf())}${id === 'delivery' ? ' per drop' : '/hour'}.` };
}
export function quit() { const s = game.state; const j = s.job; if (!j) return ''; s.job = null; return `You quit after ${j.shifts} shifts.`; }

// Can a shift start right now?
export function canStart() {
  const s = game.state, j = s.job;
  if (!j) return 'You don\'t work here.';
  if (j.lastShiftDay === dayIndex()) return 'You already worked a shift today. Come back tomorrow.';
  const h = hour(totalMinutes());
  if (h < 7 || h > 20) return 'Shifts start between 7 AM and 8 PM.';
  if (s.needs.energy < 20) return 'You\'re too tired to work. Sleep first.';
  return '';
}

// Finish a shift. performance 0..1. For minigame jobs the shift's hours pass now;
// delivery shifts already spent their time in the world, so pass hoursPassed = 0.
export function finishShift({ performance, tips = 0, drops = 0, hoursPassed }) {
  const s = game.state, j = s.job, J = JOBS[j.id];
  performance = Math.max(0, Math.min(1, performance));
  if (hoursPassed) advance(hoursPassed * 60);
  let pay;
  if (j.id === 'delivery') pay = drops * wageOf() + tips;
  else pay = Math.round(wageOf() * J.hours * (0.85 + performance * 0.15)) + tips;
  pay = Math.round(pay);
  if (pay > 0) transact(pay, `${J.title} shift`);
  restore('energy', -22);
  j.shifts++; j.lastShiftDay = dayIndex(); j.earned += pay;
  j.rating = Math.max(0, Math.min(100, Math.round(j.rating * 0.7 + performance * 100 * 0.3)));
  const lines = [`Shift done: earned ${money(pay)}${tips ? ` (incl. ${money(tips)} tips)` : ''}.`];
  if (performance >= 0.6) { j.goodShifts++; if (j.goodShifts % RAISE_EVERY === 0) { j.level++; lines.push(`Raise! Now ${money(wageOf())}${j.id === 'delivery' ? ' per drop' : '/hour'}.`); } }
  if (j.rating < 25 && j.shifts >= 3) { s.job = null; lines.push('Your manager let you go after too many bad shifts.'); }
  else if (performance < 0.35) lines.push('Your manager wasn\'t happy with that one.');
  return { pay, msg: lines.join(' ') };
}
