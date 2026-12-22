// Simming: let days pass automatically with a focus, then get a summary.
// Every system keeps running (streams, rent, genres) exactly as if you'd played the days.
// Simmed results are a bit worse than playing live, and random things can happen.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { advance, totalMinutes, dayIndex, minuteOfDay } from './calendar.js';
import { transact, money } from './economy.js';
import * as jobs from './jobs.js';
import * as music from './music.js';

export const FOCUS = {
  record:  { name: 'Record', blurb: 'Record your finished songs at home (needs gear) or at the block studio. You still write the lyrics yourself.' },
  promote: { name: 'Promote', blurb: 'Push your released music online every day. Costs money, grows streams and followers.' },
  work:    { name: 'Work your job', blurb: 'Work a shift every weekday. Pay is a bit below a well-played shift.' },
  rest:    { name: 'Rest', blurb: 'Take it easy. Cheapest, but nothing new happens for your career.' },
};
const FOOD_PER_DAY = 14;

// Random things that can happen on a simmed day (rare, small, both good and bad).
const EVENTS = [
  { p: 0.03, need: (s) => s.music.releases.length, run: (s, r) => { const x = r.pick(s.music.songs.filter((q) => q.stats)); x.stats.base *= 1.4; return `A local blog wrote about "${x.title}". It's picking up listeners.`; } },
  { p: 0.02, need: () => true, run: (s, r) => { const n = r.int(40, 160); transact(-n, 'Phone screen repair'); return `You cracked your phone screen. Repair: ${money(n)}.`; } },
  { p: 0.02, need: (s) => s.career.fans > 50, run: (s, r) => { const n = r.int(5, 40); s.career.fans += n; s.career.followers += n * 2; return `A clip of you freestyling got passed around. +${n} fans.`; } },
  { p: 0.015, need: () => true, run: (s, r) => { const n = r.int(20, 80); transact(n, 'Paid to help on a friend\'s track'); return `A friend paid you ${money(n)} to help write a hook.`; } },
  { p: 0.015, need: (s) => s.music.releases.length, run: (s, r) => { s.career.followers = Math.max(0, s.career.followers - r.int(3, 30)); return 'Someone started an argument in your comments. You lost a few followers.'; } },
];

export function simDays(days, focus, { promoPerDay = 0, fromNow = false } = {}) {
  const s = game.state; music.ensureMusic(s);
  const r = new Rng(`${s.worldSeed}:sim:${dayIndex()}:${focus}`);
  const start = { cash: s.finances.cash, fans: s.career.fans, followers: s.career.followers, streams: s.career.totalStreams, day: dayIndex() };
  const log = []; const toasts = []; const off = bus.on('toast', (t) => toasts.push(t)); game.simming = true;   // the HUD stays quiet; news goes in the summary
  // Start from tomorrow morning so each simmed day is a full day.
  if (!fromNow) { const toMorning = (24 * 60 - minuteOfDay()) + 8 * 60; advance(toMorning); }
  let recorded = 0, shifts = 0, earned = 0, promoSpent = 0;
  try {
  for (let d = 0; d < days; d++) {
    const dow = (dayIndex() % 7);                      // 0 = Monday
    if (focus === 'work' && s.job && jobs.isWorkDay(s.job.id) && !s.job.task) {
      s.needs.energy = 100; s.job.lastShiftDay = -1;
      const res = jobs.finishShift({ performance: r.float(0.5, 0.72), tips: 0, drops: s.job.id === 'delivery' ? r.int(5, 9) : 0, hoursPassed: 0 });
      shifts++; earned += res.pay; if (!s.job) log.push('You got fired while simming.');
    }
    if (focus === 'record') {
      const studio = music.hasGear(s) ? 'home' : 'block';
      const next = s.music.songs.find((x) => !x.recorded && !x.releaseId && music.lyricState(x).ready && (x.imported || music.beatOf(x)));
      if (next) { s.needs.energy = 100; const res = music.record(next, studio, { live: false }); if (res.ok) { recorded++; log.push(res.msg); } }
    }
    if (focus === 'promote' && promoPerDay > 0 && s.finances.cash >= promoPerDay) {
      transact(-promoPerDay, 'Daily promotion'); promoSpent += promoPerDay;
      for (const x of s.music.songs) if (x.stats && dayIndex() - x.stats.day < 120) x.stats.base *= 1 + Math.min(0.03, promoPerDay / 4000);
      s.career.followers += Math.round(promoPerDay / 8 * r.float(0.5, 1.5));
    }
    for (const e of EVENTS) if (e.need(s) && r.chance(e.p)) log.push(e.run(s, r));
    transact(-FOOD_PER_DAY, 'Food');
    advance(24 * 60 - (minuteOfDay() - 8 * 60));       // to 8 AM next day (records/shifts may have used hours)
    s.needs.energy = 85; s.needs.hunger = 80;
  }
  } finally { off(); game.simming = false; }
  off(); game.simming = false;
  const c = s.career;
  return {
    days, focus, from: start.day, to: dayIndex(),
    cash: s.finances.cash - start.cash, fans: c.fans - start.fans, followers: c.followers - start.followers, streams: c.totalStreams - start.streams,
    recorded, shifts, earned, promoSpent, log: [...log, ...toasts].slice(-14),
  };
}

// Sim day by day until something needs you: a show tonight, a party invite, a baby on the way,
// an awards ceremony this week, or a deal offer in your inbox. Stops at 8 AM that day (max 60 days).
export function simToNextEvent(focus = 'rest', opts = {}, check) {
  const tot = { days: 0, cash: 0, fans: 0, followers: 0, streams: 0, recorded: 0, shifts: 0, earned: 0, promoSpent: 0, log: [] };
  let why = check && check();
  if (!why && minuteOfDay() !== 8 * 60) { simDays(0, focus, opts); why = check && check(); }   // jump to tomorrow 8 AM, then check each morning
  while (!why && tot.days < 60) {
    const r = simDays(1, focus, { ...opts, fromNow: true });
    for (const k of ['days', 'cash', 'fans', 'followers', 'streams', 'recorded', 'shifts', 'earned', 'promoSpent']) tot[k] += r[k];
    tot.log.push(...r.log); tot.to = r.to; tot.focus = focus;
    why = check && check();
  }
  tot.log = tot.log.slice(-14); tot.stopReason = why || 'Nothing came up for 60 days.';
  return tot;
}
