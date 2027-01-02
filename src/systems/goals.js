// Career goals: always one next thing to chase, shown in the gold card once the intro is done.
// Goals can be finished in any order; each pays a small reward the first time.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { transact, money } from './economy.js';
import { dayIndex } from './calendar.js';
import * as ind from '../industry/industry.js';
import { passedRival } from './rival.js';
import * as lvl from './level.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const out = (s) => ((s.music && s.music.songs) || []).filter((x) => x.releaseId);
const tier = () => ind.playerTierIdx();
const charted = (s) => Object.values((s.industry && s.industry.chartStats) || {}).some((c) => Object.keys(c).some((k) => k.startsWith('p:')));
const count = (v, n) => ({ v: Math.min(v, n), n });
// where: a kind of place the gold arrow can lead to. when: only comes up once it makes sense.
export const GOALS = [
  { id: 'songs3', title: 'Drop 3 songs', text: 'More music means more people find you.', p: (s) => count(out(s).length, 3), cash: 100, fans: 5 },
  { id: 'openmic', title: 'Play your first show', text: 'Book <b>Open mic night</b> at the stage, then come back that night after 8 PM.', where: 'stage', when: (s) => out(s).length > 0, p: (s) => count(((s.shows && s.shows.history) || []).filter((b) => b.result).length, 1), cash: 150, fans: 15 },
  { id: 'fans100', title: 'Reach 100 fans', text: 'Keep dropping songs, play shows, and post on Clout.', p: (s) => count(s.career.fans, 100), cash: 200 },
  { id: 'rival', title: 'Pass your rival', text: 'Get more monthly listeners than them. Check the <b>Rival</b> app on your phone.', when: (s) => !!(s.rival && s.rival.met), p: () => count(passedRival() ? 1 : 0, 1), cash: 250, fans: 20 },
  { id: 'battle', title: 'Win a rap battle', text: 'Battle night starts at 7 PM.', where: 'battle', when: (s) => out(s).length >= 2, p: (s) => count((s.battles && s.battles.wins) || 0, 1), cash: 150, fans: 20 },
  { id: 'cash5k', title: 'Stack $5,000', text: 'Songs, shows, battles and your job all add up.', p: (s) => count(Math.max(0, s.finances.cash), 5000), money: true, fans: 25 },
  { id: 'underground', title: 'Make it to the Underground', text: 'Grow your monthly listeners until the next tier opens up.', p: (s) => count(s.career.monthlyListeners, 2000), done: () => tier() >= 1, unit: 'monthly listeners', cash: 500, fans: 50 },
  { id: 'car', title: 'Buy your first car', text: 'Used cars are cheapest.', where: 'dealer', when: (s) => s.finances.cash > 2500, p: (s) => count(((s.garage && s.garage.cars) || []).length, 1), cash: 200 },
  { id: 'quit', title: 'Out-earn your day job', text: 'Make more from music in a week than your job pays. Then you can quit.', when: (s) => !!s.job, p: (s) => count(musicWeek(s), jobWeek(s)), money: true, cash: 300, fans: 50 },
  { id: 'project', title: 'Put out an EP or album', text: 'An EP is 3 to 12 songs, an album is 8 or more.', when: (s) => out(s).length >= 5, p: (s) => count(((s.music && s.music.releases) || []).filter((r) => r.type !== 'single').length, 1), cash: 300, fans: 60 },
  { id: 'fans1k', title: 'Reach 1,000 fans', text: 'Bigger shows open up as you grow.', p: (s) => count(s.career.fans, 1000), cash: 750 },
  { id: 'video', title: 'Shoot a music video', text: 'Phone, <b>More</b>, then <b>Videos</b>.', when: (s) => tier() >= 1, p: (s) => count((s.videos || []).length, 1), cash: 500, fans: 100 },
  { id: 'beef', title: 'Drop your first diss track', text: 'Aim at someone in your tier or one above. They might fire back.', when: (s) => tier() >= 1, p: (s) => count(out(s).filter((x) => x.diss).length, 1), cash: 300, fans: 100 },
  { id: 'chart', title: 'Land a song on a chart', text: 'Any Top 100 counts.', when: () => tier() >= 1, p: (s) => count(charted(s) ? 1 : 0, 1), cash: 5000, fans: 1000 },
  { id: 'home', title: 'Buy your own place', text: 'A realtor can show you around.', where: 'realty', when: (s) => s.finances.cash > 40000, p: (s) => count((s.properties || []).filter((p) => !p.rent).length, 1), cash: 2000 },
  { id: 'fans10k', title: 'Reach 10,000 fans', text: 'Keep the hits coming.', when: () => tier() >= 1, p: (s) => count(s.career.fans, 10000), cash: 4000 },
  { id: 'upcoming', title: 'Become Up-and-Coming', text: 'Your listeners and your record both count.', when: () => tier() >= 1, p: () => count(tier(), 2), cash: 5000, fans: 1000 },
  { id: 'gold', title: 'Get a song certified Gold', text: 'One song needs 75 million streams.', when: () => tier() >= 2, p: (s) => count(Math.max(0, ...out(s).map((x) => x.stats.total)), 75_000_000), unit: 'streams', cash: 25000, fans: 10000 },
  { id: 'breakout', title: 'Become a Breakout artist', text: 'Everybody is starting to know your name.', when: () => tier() >= 2, p: () => count(tier(), 3), cash: 20000, fans: 5000 },
  { id: 'wellknown', title: 'Become Well-Known', text: 'Keep stacking hits.', when: () => tier() >= 3, p: () => count(tier(), 4), cash: 50000, fans: 20000 },
  { id: 'award', title: 'Win an award', text: 'The ceremony is every February.', when: () => tier() >= 3, p: (s) => count(((s.awards && s.awards.mine) || []).length, 1), cash: 50000, fans: 50000 },
  { id: 'famous', title: 'Become Famous', text: 'People stop you on the street now.', when: () => tier() >= 4, p: () => count(tier(), 5), cash: 150000, fans: 100000 },
  { id: 'great', title: 'Become one of the Greats', text: 'Only about 100 rappers ever get here.', when: () => tier() >= 5, p: () => count(tier(), 6), cash: 500000 },
  { id: 'alltimer', title: 'Become an All-Timer', text: 'Your name goes down in history.', when: () => tier() >= 6, p: () => count(tier(), 7), cash: 1_000_000 },
  { id: 'goat', title: 'Become the GOAT', text: 'The top of the mountain.', when: () => tier() >= 7, p: () => count(tier(), 8), cash: 5_000_000 },
];

// What music paid you over the last 7 days, and what your job would pay in a week.
bus.on('money', ({ amount, label }) => {
  const s = game.state; if (!s || !s.fun || !(amount > 0)) return;
  if (!/Streaming royalties|tickets|people\)|Merch|Verse|feature|Video ad/i.test(label || '')) return;
  const d = dayIndex(), e = s.fun.earn ||= []; const last = e[e.length - 1];
  if (last && last[0] === d) last[1] += amount; else e.push([d, amount]); while (e.length && e[0][0] <= d - 7) e.shift();
});
export const musicWeek = (s = game.state) => (((s.fun || {}).earn) || []).filter((x) => x[0] > dayIndex() - 7).reduce((a, x) => a + x[1], 0);
const JOB_WEEK = { restaurant: 325, retail: 420, delivery: 300 };   // about what five shifts pay
export const jobWeek = (s = game.state) => (s.job ? JOB_WEEK[s.job.id] || 300 : 300);

const isDone = (g, s) => { if (g.done) return g.done(s); const p = g.p(s); return p.v >= p.n; };
export function ensureGoals(s = game.state) {
  if (!s.goals) { s.goals = { done: {}, off: false }; for (const g of GOALS) if ((!g.when || g.when(s)) && isDone(g, s)) s.goals.done[g.id] = -1; }   // things you'd already done before goals existed
  return s.goals;
}
export function current(s = game.state) {
  if (!s || !s.goals) return null;
  return GOALS.find((g) => s.goals.done[g.id] == null && (!g.when || g.when(s))) || null;
}
export const upNext = (s = game.state) => { const c = current(s); return GOALS.filter((g) => g !== c && s.goals.done[g.id] == null).slice(0, 3); };
export function progressText(g, s = game.state) { const p = g.p(s); if (p.n <= 1) return ''; const f = g.money ? money : fmt; return `${f(Math.floor(p.v))} / ${f(p.n)}${g.unit ? ` ${g.unit}` : ''}`; }
export const progressPct = (g, s = game.state) => { const p = g.p(s); return Math.max(0, Math.min(100, Math.floor(100 * p.v / p.n))); };
export const rewardText = (g) => [g.cash ? money(g.cash) : '', g.fans ? `${fmt(g.fans)} fans` : ''].filter(Boolean).join(' + ');
// Check every goal; called about once a second.
export function checkGoals(s = game.state) {
  if (!s || !s.goals) return;
  for (const g of GOALS) {
    if (s.goals.done[g.id] != null || (g.when && !g.when(s)) || !isDone(g, s)) continue;
    s.goals.done[g.id] = dayIndex();
    if (g.cash) transact(g.cash, `Goal: ${g.title}`);
    if (g.fans) { s.career.fans += g.fans; s.career.followers += g.fans; }
    lvl.addXp(0.15, `Goal: ${g.title}`);
    bus.emit('goalDone', { goal: g, reward: rewardText(g), next: current(s) });
  }
}
