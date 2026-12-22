// The agenda: everything coming up that has a date, and what should stop "sim to next event".
import { game } from '../core/state.js';
import { dayIndex, dateOf } from './calendar.js';
import * as shows from './shows.js';
import * as jobs from './jobs.js';
import * as night from './nightlife.js';
import { ensureAwards } from './awards.js';
import { CITIES } from '../data/cities.js';

// Next February ceremony (second week of February).
function ceremonyDay() {
  const d = dayIndex(), now = dateOf(d * 1440), y = now.getMonth() > 1 || (now.getMonth() === 1 && now.getDate() > 14) ? now.getFullYear() + 1 : now.getFullYear();
  for (let k = 0; k < 400; k++) { const t = dateOf((d + k) * 1440); if (t.getFullYear() === y && t.getMonth() === 1 && t.getDate() >= 8 && t.getDay() === 0) return d + k; }
  return null;
}
export function items() {
  const s = game.state, out = [], d = dayIndex();
  for (const b of shows.upcoming()) out.push({ day: b.day, kind: 'show', text: `${shows.venue(b.venue).name} in ${CITIES[b.cityId].name}, 9 PM${b.tourId ? ' (tour)' : ''}` });
  for (const i of night.ensureNight(s).invites) if (!i.used && i.day >= d) out.push({ day: i.day, kind: 'party', text: `Celebrity party hosted by ${i.host || 'someone big'} (luxury district)` });
  if (s.family?.pregnancy) out.push({ day: s.family.pregnancy.dueDay, kind: 'baby', text: 'Baby due' });
  if (s.family?.plannedWedding) out.push({ day: s.family.plannedWedding.day, kind: 'wedding', text: 'Your wedding' });
  if (s.job) { const J = jobs.JOBS[s.job.id]; for (let k = d; k < d + 7; k++) { const sh = jobs.shiftOn(s.job.id, k); if (sh && !(k === d && s.job.lastShiftDay === d)) out.push({ day: k, kind: 'job', text: `${J.title} shift, ${jobs.shiftLabel(sh).replace(/^\S+ /, '')}` }); } }
  const c = ceremonyDay(); if (c != null) out.push({ day: c, kind: 'awards', text: 'Awards ceremony (results)' });
  return out.sort((a, b) => a.day - b.day);
}
// Why the sim should stop today (or '' to keep going).
export function stopReason() {
  const s = game.state, d = dayIndex();
  const sh = shows.tonight(); if (sh) return `You have a show tonight: ${shows.venue(sh.venue).name} in ${CITIES[sh.cityId].name}.`;
  const inv = night.invitedTonight(); if (inv) return `You're invited to a celebrity party tonight.`;
  if (s.family?.bornToday && s.family.bornToday.day === d && !s.family.bornToday.seen) { s.family.bornToday.seen = true; return `Your baby ${s.family.bornToday.name} was born today!`; }
  if (s.family?.plannedWedding && s.family.plannedWedding.day === d) return 'Today is your wedding day. Open the Family app to go.';
  const a = ensureAwards(s); if (a.lastCeremony && !a.lastCeremony.seen) { a.lastCeremony.seen = true; return `The ${a.lastCeremony.year} Awards just happened. Check the results.`; }
  return '';
}
