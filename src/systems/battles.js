// Rap battles at the underground battle venue: three rounds, you write your bars live against the
// clock, then the crowd decides. Bars are judged on what's countable and fair (no rhyme tracking):
// enough bars, real length, word variety, calling out your opponent by name, and how confidently
// you deliver (your skill and level). The opponent's level sets how hard they hit back.
import { game } from '../core/state.js';
import { Rng } from '../core/rng.js';
import { dayIndex, advance } from './calendar.js';
import { transact, money } from './economy.js';
import { bus } from '../core/events.js';
import { words } from '../music/lyrics.js';
import * as ind from '../industry/industry.js';
import * as P from '../industry/population.js';
import * as lvl from './level.js';

export const ROUNDS = 3, BARS = 4, ROUND_SECONDS = 75;
export const ENTRY = [{ id: 'open', name: 'Open battle night', fee: 20, pot: 300, tierGap: 0 }, { id: 'ranked', name: 'Ranked battle', fee: 150, pot: 2500, tierGap: 1 }, { id: 'title', name: 'Title match', fee: 1000, pot: 20000, tierGap: 2 }];

// Battles on the street are one round for a cash bet, set by whoever challenged you.
export const entry = (kind) => (kind === 'street' ? { id: 'street', name: 'Street battle', fee: streetBet, pot: streetBet * 2, tierGap: 0, rounds: 1 } : ENTRY.find((e) => e.id === kind));
let streetBet = 50;
export const setStreetBet = (n) => { streetBet = n; };
export const roundsOf = (kind) => entry(kind).rounds || ROUNDS;
export function ensureBattles(s = game.state) { s.battles ||= { history: [], wins: 0, losses: 0, lastDay: -1 }; return s.battles; }
// Opponents: real NPC rappers around (or a bit above) your level.
export function opponents(kind) {
  const s = game.state, E = ENTRY.find((e) => e.id === kind), r = new Rng(`${s.worldSeed}:battle:${dayIndex()}:${kind}`);
  const lb = ind.leaderboard('rappers'), pool = lb ? lb.ids : P.NAMED_IDS().filter((id) => P.isRapper(id));
  const pt = ind.playerTierIdx(), out = [];
  if (kind === 'open' && s.rival && s.rival.met && !ind.isDeadNow(s.rival.id)) out.push(s.rival.id);   // your rival shows up too
  for (let k = 0; out.length < 3 && k < 400; k++) {
    const id = pool[r.int(Math.floor(pool.length * 0.05), pool.length - 1)];
    if (id == null || out.includes(id) || ind.isDeadNow(id)) continue;
    const t = ind.tierIdxOf(id); if (t < pt + E.tierGap - 1 || t > pt + E.tierGap + 1) continue;
    out.push(id);
  }
  return out;
}
// Score one round of bars (0..100).
export function scoreBars(bars, oppName) {
  const lines = bars.map((b) => String(b || '').trim()).filter(Boolean);
  const all = lines.flatMap((l) => words(l)), uniq = new Set(all);
  const perLine = lines.map((l) => words(l).length);
  const fill = Math.min(1, lines.length / BARS);
  const len = perLine.length ? perLine.reduce((a, n) => a + Math.min(1, n / 9) - (n > 22 ? 0.3 : 0), 0) / BARS : 0;
  const variety = all.length ? Math.min(1, uniq.size / all.length / 0.8) : 0;
  const first = String(oppName).toLowerCase().split(/\s+/)[0];
  const named = lines.some((l) => l.toLowerCase().includes(first)) ? 1 : 0;
  const repeats = lines.length - new Set(lines.map((l) => l.toLowerCase())).size;
  return Math.max(0, Math.round((fill * 30 + len * 30 + variety * 25 + named * 15) - repeats * 12));
}
export function battle(oppId, kind, rounds, { live = true } = {}) {
  const s = game.state, b = ensureBattles(s), E = entry(kind), r = new Rng(`${s.worldSeed}:bt:${oppId}:${dayIndex()}`);
  if (b.lastDay === dayIndex()) return { ok: false, msg: 'One battle a night. Come back tomorrow.' };
  if (s.finances.cash < E.fee) return { ok: false, msg: `Entry is ${money(E.fee)}.` };
  transact(-E.fee, `${E.name} entry`); b.lastDay = dayIndex();
  const name = P.nameOf(oppId), oppLvl = ind.levelOf(oppId), myLvl = s.career.level || 1;
  const delivery = (s.career.skill || 0.3) * 18 + myLvl / 8;
  const rows = rounds.map((bars, i) => {
    const writing = live ? scoreBars(bars, name) : Math.round(r.float(35, 70) + myLvl / 6);
    const me = Math.round(writing * 0.75 + delivery + r.float(-8, 8));
    const them = Math.round(35 + oppLvl * 0.45 + r.float(-12, 12));
    return { round: i + 1, writing, me, them };
  });
  const my = rows.reduce((a, x) => a + x.me, 0), th = rows.reduce((a, x) => a + x.them, 0), won = my > th;
  const c = s.career, crowd = 80 + E.pot / 10;
  if (won) {
    transact(E.pot, `${E.name} — won vs ${name}`); b.wins++;
    const fans = Math.round(crowd * r.float(0.3, 0.8) * (1 + Math.max(0, ind.tierIdxOf(oppId) - ind.playerTierIdx())));
    c.fans += fans; c.followers += fans * 2; c.reputation = Math.min(100, (c.reputation || 0) + 3);
    lvl.addXp(0.4 + E.tierGap * 0.3, `Won a battle vs ${name}`); ind.addBoost(oppId, -0.1, 4);
    if (!['open', 'street'].includes(E.id)) ind.news(`${s.player.artistName} beat ${name} in a ${E.name.toLowerCase()}.`, [oppId], 'battle');
  } else {
    b.losses++; c.reputation = Math.max(-100, (c.reputation || 0) - 1); lvl.addXp(0.1, `Battled ${name}`); ind.addBoost(oppId, 0.15, 4);
  }
  advance(E.rounds === 1 ? 20 : 2 * 60); bus.emit('battle', { oppId, won });
  b.history.push({ day: dayIndex(), opp: oppId, name, kind, won, my, th }); if (b.history.length > 40) b.history.shift();
  return { ok: true, won, rows, my, th, name, msg: won ? `You won ${my}–${th}! The crowd is chanting your name. +${money(E.pot)}` : `${name} took it ${th}–${my}. You'll get them next time.` };
}
