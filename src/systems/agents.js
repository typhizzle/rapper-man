// Agents / managers you can hire. An agent takes a cut of what you earn (streams, advances,
// feature fees, shows) and in return: labels notice you more, negotiations go better, bigger
// artists answer your feature requests more often, and shows pay more (Phase 5).
// Better agents only take you on once you're big enough.
import { game } from '../core/state.js';
import { spend, money } from './economy.js';
import { weekIndex } from './calendar.js';
import * as ind from '../industry/industry.js';

export const AGENTS = [
  { id: 'cousin',   name: 'Dre (your cousin)',            blurb: 'Means well, knows a few promoters.',              cut: 0.05, signFee: 0,      minTier: 0, offers: 1.2, negotiate: 0.03, features: 0.03, shows: 1.05 },
  { id: 'block',    name: 'Marcus Lyle — Block Management', blurb: 'Hustler with real local connections.',          cut: 0.10, signFee: 500,    minTier: 1, offers: 1.5, negotiate: 0.08, features: 0.06, shows: 1.15 },
  { id: 'keystone', name: 'Keystone Talent Agency',        blurb: 'Professional booking and management team.',        cut: 0.15, signFee: 5000,   minTier: 3, offers: 2.0, negotiate: 0.15, features: 0.12, shows: 1.35 },
  { id: 'apex',     name: 'Apex Artist Group',             blurb: 'Represents stars. Opens doors nobody else can.',   cut: 0.20, signFee: 50000,  minTier: 5, offers: 2.6, negotiate: 0.25, features: 0.20, shows: 1.7 },
];
const NONE = { cut: 0, offers: 1, negotiate: 0, features: 0, shows: 1 };
export const agentById = (id) => AGENTS.find((a) => a.id === id) || null;
export function current(s = game.state) { return s.agent ? agentById(s.agent.id) : null; }
export const perk = (k) => (current() || NONE)[k];

export function canHire(a) {
  const s = game.state;
  if (s.agent && s.agent.id === a.id) return 'Already your agent.';
  if (ind.playerTierIdx() < a.minTier) return `Only takes on artists who are at least ${tierLabel(a.minTier)}.`;
  if (a.signFee > 0 && s.finances.cash < a.signFee) return `Signing fee is ${money(a.signFee)}.`;
  return null;
}
const tierLabel = (t) => ['Unknown', 'Underground', 'Up-and-Coming', 'Breakout', 'Well-Known', 'Famous', 'Great', 'All-Timers', 'GOAT'][t];
export function hire(id) {
  const a = agentById(id); if (!a) return { ok: false, msg: 'Unknown agent.' };
  const why = canHire(a); if (why) return { ok: false, msg: why };
  if (a.signFee && !spend(a.signFee, `Signing fee — ${a.name}`)) return { ok: false, msg: 'Not enough cash.' };
  game.state.agent = { id: a.id, since: weekIndex(), earned: 0 };
  return { ok: true, msg: `${a.name} is now your agent. They take ${Math.round(a.cut * 100)}% of what you earn.` };
}
export function fire() { const a = current(); if (!a) return { ok: false, msg: 'You have no agent.' }; game.state.agent = null; return { ok: true, msg: `You parted ways with ${a.name}.` }; }
// Takes the agent's cut out of income. Returns what you keep.
export function takeCut(amount) {
  const a = current(); if (!a || !(amount > 0)) return amount;
  const c = amount * a.cut; game.state.agent.earned = (game.state.agent.earned || 0) + c;
  return amount - c;
}
