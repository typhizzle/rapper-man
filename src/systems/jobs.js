// Day jobs: steady money until the music pays. One job at a time, on a fixed weekly schedule:
// a shift starts at its set hour (not before), you can be up to an hour late, and missed shifts count against you.
// Restaurant and retail shifts are played as minigames; delivery shifts are played in the open world.
import { game } from '../core/state.js';
import { dayIndex, hour, totalMinutes, advance, formatTime, dateOf } from './calendar.js';
import { transact, money } from './economy.js';
import { restore } from './needs.js';

export const JOBS = {
  restaurant: { title: 'Restaurant worker', wage: 13, hours: 5, start: 11, days: [0, 1, 2, 3, 4], blurb: 'Take orders and build them right. Pay is hourly plus tips for good, fast service.' },
  retail:     { title: 'Retail worker',     wage: 14, hours: 6, start: 9, days: [0, 1, 2, 3, 4], blurb: 'Ring up customers and give the right change. Hourly pay, accuracy matters.' },
  delivery:   { title: 'Delivery driver',   wage: 0,  hours: 4, start: 10, days: [0, 1, 2, 3, 4], perDrop: 9, blurb: 'Drive the company van to addresses around the city and drop packages before the timer runs out. Paid per drop plus tips. Bring the van back to the depot when the shift ends.' },
};
export const RAISE_EVERY = 8;      // good shifts per raise
export const RAISE = 1;            // +$1/hour (delivery: +$1 per drop)
export const LATE_GRACE = 10;      // minutes late before it counts as late
export const START_WINDOW = 60;    // you can clock in up to an hour after the start
export const MISSES_TO_FIRE = 3;   // missed shifts in a row
const WDN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];   // day 0 of the game is a Monday
const dow = (d) => ((d % 7) + 7) % 7;
export const isWorkDay = (id, d = dayIndex()) => JOBS[id].days.includes(dow(d));
// This job's shift on day d: { day, start, end } in absolute game minutes, or null if off that day.
export function shiftOn(id, d = dayIndex()) { const J = JOBS[id]; if (!isWorkDay(id, d)) return null; const start = d * 1440 + J.start * 60; return { day: d, start, end: start + J.hours * 60 }; }
// The next shift you still have to work (today's if it hasn't been worked and can still be started), else the next workday's.
export function nextShift(j = job()) {
  if (!j) return null; const now = totalMinutes(), d0 = dayIndex();
  for (let d = d0; d < d0 + 8; d++) { const sh = shiftOn(j.id, d); if (!sh) continue; if (d <= j.hiredDay) continue;   // your first shift is the next workday after you're hired
    if (d === d0 && (j.lastShiftDay === d0 || j.shiftDay === d0 || now > sh.start + START_WINDOW)) continue; return sh; }
  return null;
}
export const WEEKDAYS = WDN;
export const scheduleText = (id) => { const J = JOBS[id], days = J.days.length === 5 && J.days[0] === 0 ? 'Mon–Fri' : `${WDN[J.days[0]]}–${WDN[J.days[J.days.length - 1]]}`; const st = J.start * 60, en = st + J.hours * 60; return `${days}, ${formatTime(st)} – ${formatTime(en)}`; };
export function shiftLabel(sh) { if (!sh) return ''; const d = sh.day - dayIndex(); const when = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : WDN[dow(sh.day)]; return `${when} ${formatTime(sh.start)} – ${formatTime(sh.end)}`; }

export function job() { return game.state.job; }
export function wageOf(j = job()) { if (!j) return 0; const J = JOBS[j.id]; return (J.wage || J.perDrop) + j.level * RAISE; }

export function apply(id) {
  const s = game.state;
  if (s.job) return { ok: false, msg: `You already work as a ${JOBS[s.job.id].title.toLowerCase()}. Quit that job first.` };
  s.job = { id, hiredDay: dayIndex(), shifts: 0, goodShifts: 0, rating: 60, level: 0, lastShiftDay: -1, earned: 0, missed: 0, missStreak: 0, checkedDay: dayIndex() };
  const nx = nextShift();
  return { ok: true, msg: `You're hired as a ${JOBS[id].title.toLowerCase()} at ${money(wageOf())}${id === 'delivery' ? ' per drop' : '/hour'}. Your schedule: ${scheduleText(id)}, weekends off. First shift: ${shiftLabel(nx)}. Your schedule is in the Work app on your phone.` };
}
export function quit() { const s = game.state; const j = s.job; if (!j) return ''; s.job = null; return `You quit after ${j.shifts} shifts.`; }

// Can a shift start right now? Returns { ok, why, wait, late, shift }.
//  wait: minutes until the shift starts when you're early (up to 2 hours early you can wait here).
export function shiftStatus() {
  const s = game.state, j = s.job; if (!j) return { ok: false, why: 'You don\'t work here.' };
  const now = totalMinutes(), d = dayIndex(), today = shiftOn(j.id, d);
  if (j.lastShiftDay === d || j.shiftDay === d) return { ok: false, why: `You already worked today. Next shift: ${shiftLabel(nextShift())}.` };
  if (d === j.hiredDay) return { ok: false, why: `You just got hired. Your first shift is ${shiftLabel(nextShift())}.` };
  if (!today) return { ok: false, why: `You're off today. Next shift: ${shiftLabel(nextShift())}.` };
  if (now > today.start + START_WINDOW) return { ok: false, why: `You missed today's ${formatTime(today.start)} shift. Next shift: ${shiftLabel(nextShift())}.` };
  if (s.needs.energy < 20) return { ok: false, why: 'You\'re too tired to work. Sleep first.', shift: today };
  if (now < today.start) { const wait = Math.ceil(today.start - now); return { ok: false, early: true, wait, why: `Your shift starts at ${formatTime(today.start)} (in ${wait >= 60 ? `${Math.floor(wait / 60)}h ${wait % 60}m` : `${wait} min`}).`, shift: today }; }
  return { ok: true, late: now - today.start > LATE_GRACE ? Math.round(now - today.start) : 0, shift: today };
}
function logDay(j, day, status) { j.log ||= []; j.log = j.log.filter((e) => e.day !== day); j.log.push({ day, status }); if (j.log.length > 21) j.log.shift(); }
export const dayStatus = (j, day) => ((j && j.log) || []).find((e) => e.day === day)?.status || '';
// How each job is played, shown before your first shift there.
export const HOWTO = {
  restaurant: ['Orders come in on tickets, like "Burger + Fries + Soda".', 'Tap each item on the ticket (or press its number key), then hit Serve (Enter).', 'Exact orders earn pay and tips; wrong ones are mistakes. Fast service tips best.', 'The shift is a 60-second rush that stands in for the whole 5 hours.'],
  retail: ['Ring up the customer\'s items, then pick the right change from the choices.', 'Tap each item (or press its number key) to scan it, then choose the change they\'re owed.', 'Accuracy matters more than speed: wrong change counts against you.', 'The shift is a 60-second rush that stands in for the whole 6 hours.'],
  delivery: ['A white company van is parked out front. Walk up and press Use to get in.', 'Drive to the orange beam and park. Each stop needs one package number: go to the back of the van, press Use to open it, and find that box.', 'Tap a box to lift it (its label flips up so you can read it). If another box is sitting on it, move that one first. Put a wrong box down anywhere: tap the floor or another box, and it may lean or slide if it lands half over an edge.', 'Carry the right box to the door and press Use to deliver it before the timer runs out. Drops on time earn tips.', 'Keep going until the shift ends at 2 PM, then follow the blue beam back to the depot and park the van there to clock out.', 'Keep the van and your manager calls after 30 minutes. 24 hours later they call the police.'],
};
export function canStart() { const st = shiftStatus(); return st.ok ? '' : st.why; }
// Missed shifts: checked once per new day for the days since the last check. Simmed days off don't count.
export function checkMissed(excused = false) {
  const s = game.state, j = s.job; if (!j) return []; const out = []; const d = dayIndex();
  j.checkedDay ??= d - 1; j.missed ??= 0; j.missStreak ??= 0;
  for (let k = j.checkedDay; k < d; k++) {
    if (k <= j.hiredDay || !isWorkDay(j.id, k) || j.lastShiftDay === k || ['good', 'worked'].includes(dayStatus(j, k))) continue;
    if (excused) continue;
    j.missed++; j.missStreak++; j.rating = Math.max(0, j.rating - 12); logDay(j, k, 'missed');
    out.push(`You missed your ${WDN[dow(k)]} shift at ${formatTime(JOBS[j.id].start * 60)}. Your manager wrote you up (${j.missStreak}/${MISSES_TO_FIRE}).`);
    if (j.missStreak >= MISSES_TO_FIRE) { s.job = null; out.push(`You missed ${MISSES_TO_FIRE} shifts in a row and got fired.`); return out; }
  }
  j.checkedDay = d;
  return out;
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
  logDay(j, j.shiftDay ?? dayIndex(), performance >= 0.6 ? 'good' : 'worked');
  j.shifts++; j.lastShiftDay = j.shiftDay ?? dayIndex(); j.shiftDay = null; j.missStreak = 0; j.earned += pay;
  j.rating = Math.max(0, Math.min(100, Math.round(j.rating * 0.7 + performance * 100 * 0.3)));
  const lines = [`Shift done: earned ${money(pay)}${tips ? ` (incl. ${money(tips)} tips)` : ''}.`];
  if (performance >= 0.6) { j.goodShifts++; if (j.goodShifts % RAISE_EVERY === 0) { j.level++; lines.push(`Raise! Now ${money(wageOf())}${j.id === 'delivery' ? ' per drop' : '/hour'}.`); } }
  if (j.rating < 25 && j.shifts >= 3) { s.job = null; lines.push('Your manager let you go after too many bad shifts.'); }
  else if (performance < 0.35) lines.push('Your manager wasn\'t happy with that one.');
  return { pay, msg: lines.join(' ') };
}
