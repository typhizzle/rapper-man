// Businesses you can buy and run. Each has weekly revenue and real costs (staff, rent, supplies),
// so a badly run business loses money. Fame helps some (a clothing line sells on your followers).
// Hire a manager, spend on marketing, upgrade, or sell (price based on what it earns).
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex, weekIndex } from './calendar.js';
import { transact, spend, money } from './economy.js';

export const BIZ = {
  foodtruck:  { name: 'Food truck',        price: 35_000,    base: 2_100,  costs: 1_500,  fame: 0.15, vol: 0.3,  blurb: 'Low cost, steady crowd at night.' },
  barber:     { name: 'Barbershop',        price: 65_000,    base: 3_300,  costs: 2_300,  fame: 0.2,  vol: 0.18, blurb: 'Neighborhood staple. Steady, small.' },
  carwash:    { name: 'Car wash',          price: 90_000,    base: 4_700,  costs: 3_200,  fame: 0.1,  vol: 0.25, blurb: 'Weather and location matter.' },
  clothing:   { name: 'Clothing line',     price: 25_000,    base: 500,    costs: 1_100,  fame: 1.4,  vol: 0.45, blurb: 'Lives and dies on your followers.' },
  restaurant: { name: 'Restaurant',        price: 350_000,   base: 17_500, costs: 14_000, fame: 0.35, vol: 0.22, blurb: 'High revenue, thin margins.' },
  studio:     { name: 'Recording studio',  price: 450_000,   base: 14_500, costs: 10_000, fame: 0.4,  vol: 0.2,  blurb: 'Other artists pay to record. You record free.', perk: 'studio' },
  nightclub:  { name: 'Nightclub',         price: 1_800_000, base: 76_000, costs: 58_000, fame: 0.7,  vol: 0.3,  blurb: 'Big swings. VIP is always yours.', perk: 'club' },
};
export const MANAGERS = { none: { name: 'You run it', weekly: 0, mult: 0.92, risk: 1.4 }, basic: { name: 'Manager', weekly: 900, mult: 1.08, risk: 1 }, pro: { name: 'Experienced GM', weekly: 2800, mult: 1.22, risk: 0.6 } };

export function ensureBiz(s = game.state) { s.businesses ||= []; s.bizNext ||= 1; return s.businesses; }
const fameMult = (B) => 1 + B.fame * Math.log10(1 + (game.state.career.followers || 0) / 5000) * 0.35;
export function valueOf(b) { const B = BIZ[b.type], avg = b.profits.length ? b.profits.reduce((a, x) => a + x, 0) / b.profits.length : 0; return Math.max(Math.round(B.price * 0.35), Math.round(B.price * (0.55 + 0.2 * b.level) + Math.max(0, avg) * 52 * 1.2)); }
export function buy(type, name) {
  const s = game.state, B = BIZ[type]; ensureBiz(s);
  if (!B) return { ok: false, msg: '?' };
  if (!spend(B.price, `Bought business — ${B.name}`)) return { ok: false, msg: `${B.name} costs ${money(B.price)}.` };
  const b = { id: 'b' + s.bizNext++, type, name: (name || '').trim() || `${s.player.artistName}'s ${B.name}`, cityId: s.cityId, level: 1, manager: 'none', marketing: 0, boughtDay: dayIndex(), profits: [], lastWeek: null, total: 0 };
  s.businesses.push(b);
  return { ok: true, msg: `You own ${b.name}. It earns (or loses) money every week.`, b };
}
export function upgradeCost(b) { return Math.round(BIZ[b.type].price * 0.5 * b.level); }
export function upgrade(id) {
  const b = ensureBiz().find((x) => x.id === id); if (!b) return { ok: false, msg: '?' };
  if (b.level >= 3) return { ok: false, msg: 'Already fully upgraded.' };
  const c = upgradeCost(b); if (!spend(c, `Upgrade — ${b.name}`)) return { ok: false, msg: `Upgrade costs ${money(c)}.` };
  b.level++; return { ok: true, msg: `${b.name} upgraded to level ${b.level}: more customers, higher costs.` };
}
export function setManager(id, m) { const b = ensureBiz().find((x) => x.id === id); if (b && MANAGERS[m]) b.manager = m; }
export function setMarketing(id, amt) { const b = ensureBiz().find((x) => x.id === id); if (b) b.marketing = Math.max(0, Math.round(amt)); }
export function sell(id) {
  const s = game.state, b = ensureBiz(s).find((x) => x.id === id); if (!b) return { ok: false, msg: '?' };
  const v = valueOf(b); transact(v, `Sold business — ${b.name}`); s.businesses = s.businesses.filter((x) => x !== b);
  return { ok: true, msg: `Sold ${b.name} for ${money(v)}.` };
}
export const hasPerk = (perk) => ensureBiz().some((b) => BIZ[b.type].perk === perk && b.cityId === game.state.cityId);
export const bizValue = () => ensureBiz().reduce((a, b) => a + valueOf(b), 0);

function weekly({ week }) {
  const s = game.state; if (!s) return;
  for (const b of ensureBiz(s)) {
    const B = BIZ[b.type], M = MANAGERS[b.manager], r = new Rng(`${s.worldSeed}:biz:${b.id}:${week}`);
    const lv = 1 + (b.level - 1) * 0.35, mk = 1 + Math.log10(1 + b.marketing / 200) * 0.18;
    let rev = B.base * lv * M.mult * mk * fameMult(B) * r.float(1 - B.vol, 1 + B.vol);
    let cost = B.costs * (1 + (b.level - 1) * 0.25) + M.weekly + b.marketing, note = '';
    if (r.chance(0.02 * M.risk)) { cost += B.price * 0.04; note = ' (equipment broke)'; }
    if (r.chance(0.012 * M.risk)) { rev *= 0.3; note = ' (someone robbed the place)'; }
    if (r.chance(0.01)) { rev *= 2.5; note = ' (went viral online)'; }
    const profit = Math.round(rev - cost);
    transact(profit, `${b.name} — weekly ${profit >= 0 ? 'profit' : 'loss'}${note}`);
    b.lastWeek = { rev: Math.round(rev), cost: Math.round(cost), profit, note }; b.total += profit; b.profits.push(profit); if (b.profits.length > 12) b.profits.shift();
  }
}
bus.on('newWeek', weekly);
