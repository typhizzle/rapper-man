// Ties the fun layer together: goals, rival, daily challenges, street moments and big celebrations.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { dayIndex } from './calendar.js';
import * as ind from '../industry/industry.js';
import * as P from '../industry/population.js';
import * as goals from './goals.js';
import * as daily from './challenges.js';
import * as rv from './rival.js';
import * as enc from './encounters.js';
import * as music from './music.js';
import * as shows from './shows.js';
import { levelReach } from './level.js';
import { ensureJournal, log } from './journal.js';
import { big, banner, updateCelebrate, clearCelebrations } from '../ui/celebrate.js';

let ctx = null, tick = 0, liveAt = 0;
const fmt = (n) => Math.round(n).toLocaleString('en-US');
export function initFun(c) { ctx = c; enc.initEncounters(c); }
// on = false only in automated tests that need a quiet world.
export function startFun(s, on = true) {
  clearCelebrations(); enc.reset(); ensureJournal(s); if (!on) return;
  s.fun ||= { earn: [] }; s.fun.tier ??= ind.playerTierIdx(); goals.ensureGoals(s);
  if (s.rival || s.music.songs.some((x) => x.releaseId)) rv.ensureRival(s);
}
const on = () => !!(game.state && game.state.fun);
export function updateFun(dt, { busy, free, district }) {
  if (!on()) return;
  updateCelebrate(busy); enc.updateEncounters(dt, free, district);
  tick += dt; if (tick < 1) return; tick = 0; const s = game.state;
  if (!s.rival && s.music.songs.some((x) => x.releaseId)) rv.ensureRival(s);
  const introDone = !s.intro || s.intro.done;
  if (introDone) { goals.checkGoals(s); daily.checkChallenges(s); const T = s.fun.daily; if (T && T.fresh && !busy && T.day === dayIndex()) { T.fresh = false; ctx.toast(`Today's challenges: ${T.list.map((c) => c.text).join(' · ')}`, 6000); } }
  const t = ind.playerTierIdx();
  if (t > s.fun.tier) {
    s.fun.tier = t; const open = shows.VENUES.filter((v) => v.tier === t).map((v) => v.name);
    log('👑', `You became ${P.tierName(t)}.`);
    big({ tag: 'New tier', title: P.tierName(t).toUpperCase(), sub: `${s.player.artistName}, you moved up.`, lines: [...(open.length ? [`New stages: ${open.join(', ')}`] : []), t < 8 ? `Next up: ${P.tierName(t + 1)}` : 'There is nobody above you.'] });
  }
  if (!busy) live(s);
}
// Milestones through release day for your newest song.
const MARKS = [50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1e6, 2.5e6, 5e6, 1e7, 2.5e7, 5e7];
function live(s) {
  if (performance.now() < liveAt) return;
  const r = s.music.releases[s.music.releases.length - 1]; if (!r || r.day !== dayIndex()) return;
  const n = music.liveRelease(r).plays, m = MARKS.filter((q) => q <= n).pop() || 0;
  if (r.mark == null) { r.mark = m; return; }
  if (m > r.mark) { r.mark = m; liveAt = performance.now() + 40000; ctx.toast(`🔥 "${r.title}" just passed ${fmt(m)} plays today.`, 4000); }
}
bus.on('released', () => { if (on()) rv.ensureRival(game.state); });
bus.on('levelUp', ({ from, to }) => {
  const five = Math.floor(to / 5) * 5;
  if (on() && five > from) big({ tag: 'Level up', title: `LEVEL ${to}`, sub: 'Your name carries more weight.', lines: [`Your songs now reach ${Math.round((levelReach() - 1) * 100)}% more people`], ms: 4500 });
  else bus.emit('toast', `Rapper Level up! You're now level ${to}.`);
});
bus.on('goalDone', ({ goal, reward, next }) => {
  if (goal.id === 'quit') return big({ tag: 'Goal complete', title: 'MUSIC PAYS THE BILLS', sub: 'You make more from rapping than from your job.', lines: [`+ ${reward}`], then: () => ctx.offerQuit() });
  banner({ title: 'GOAL COMPLETE', sub: `${goal.title}  ·  + ${reward}${next ? `  ·  Next: ${next.title}` : ''}` });
});
bus.on('allChallenges', ({ cash }) => banner({ title: 'ALL CHALLENGES DONE', sub: `+ $${fmt(cash)} bonus. New ones tomorrow.` }));
bus.on('chartMoment', ({ title, pos, chart }) => {
  const f = on() && game.state.fun;
  if (f && (pos === 1 || !f.charted)) { const first = !f.charted; f.charted = true; big({ tag: pos === 1 ? 'Number one' : 'First chart hit', title: `#${pos}`, sub: `"${title}" on the ${chart}`, lines: [first ? 'Your first time on the charts.' : 'The whole game is watching.'] }); }
  else bus.emit('toast', `"${title}" ${pos === 1 ? 'is #1 on' : `entered`} the ${chart}${pos === 1 ? '!' : ` at #${pos}`}`);
});
bus.on('certified', ({ title, cert }) => { const f = on() && game.state.fun; if (f && !f.cert) { f.cert = true; big({ tag: 'Certified', title: String(cert).toUpperCase(), sub: `"${title}"`, lines: ['Your first plaque.'] }); } });
bus.on('rivalPassed', ({ you, first, r }) => {
  if (!on()) return;
  if (you && first) big({ tag: 'Rivalry', title: 'YOU PASSED THEM', sub: `More monthly listeners than ${r.name}.`, lines: ['They won\'t take it lying down.'] });
  else bus.emit('toast', you ? `You're back ahead of ${r.name}.` : `Your rival ${r.name} just passed you.`);
});
