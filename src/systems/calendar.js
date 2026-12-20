// Persistent calendar. 1 real second = 1.6 game minutes while playing (a full day = 15 real minutes).
import { game } from '../core/state.js';
import { bus } from '../core/events.js';

export const START_DATE = Date.UTC(2027, 0, 4); // Monday 4 Jan 2027 = day 0
const DAY = 1440;
export const MINUTES_PER_REAL_SECOND = 1.6;

export function totalMinutes() { return game.state.calendar.minutes; }
export function dayIndex(m = totalMinutes()) { return Math.floor(m / DAY); }
export function weekIndex(m = totalMinutes()) { return Math.floor(dayIndex(m) / 7); }
export function minuteOfDay(m = totalMinutes()) { return ((m % DAY) + DAY) % DAY; }
export function hour(m) { return minuteOfDay(m) / 60; }
export function dateOf(m = totalMinutes()) { return new Date(START_DATE + dayIndex(m) * 86400000); }

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Month and year of a game week (negative weeks are before the game started).
export function weekLabel(w) { const d = new Date(START_DATE + w * 7 * 86400000); return `${MO[d.getUTCMonth()]} ${d.getUTCFullYear()}`; }
export function formatDate(m = totalMinutes()) { const d = dateOf(m); return `${WD[d.getUTCDay()]} ${MO[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; }
export function formatTime(m = totalMinutes()) {
  const mm = Math.floor(minuteOfDay(m)); let h = Math.floor(mm / 60); const mi = mm % 60; const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return `${h}:${String(mi).padStart(2, '0')} ${ap}`;
}

// The player ages one year per in-game year from the start date.
export function playerAge() { return game.state.player.age + Math.floor(dayIndex() / 365); }

let carry = 0;
export function advance(minutes) {
  const s = game.state; const before = s.calendar.minutes;
  s.calendar.minutes += minutes;
  const d0 = dayIndex(before), d1 = dayIndex(s.calendar.minutes);
  for (let d = d0 + 1; d <= d1; d++) {
    bus.emit('newDay', { day: d });
    if (d % 7 === 0) bus.emit('newWeek', { week: d / 7 });
    if (d % 365 === 0) bus.emit('birthday', { age: playerAge() });
  }
  bus.emit('minutes', { minutes, from: before });
}
export function tick(dtReal) {
  carry += dtReal * MINUTES_PER_REAL_SECOND;
  if (carry >= 1) { const w = Math.floor(carry); carry -= w; advance(w); }
}
// Skip forward to a given hour (used by sleeping).
export function skipTo(targetHour) {
  const mod = minuteOfDay();
  let delta = targetHour * 60 - mod; if (delta <= 0) delta += DAY;
  advance(delta); return delta;
}
// 0 at midnight, 1 at noon: drives lighting.
export function daylight(m = totalMinutes()) {
  const h = hour(m);
  if (h < 5 || h > 21) return 0;
  if (h < 7) return (h - 5) / 2;
  if (h > 19) return (21 - h) / 2;
  return 1;
}
