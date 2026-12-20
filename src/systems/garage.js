// Cars you own: buying (new or used), selling, fuel, condition, repairs, custom mods, weekly costs,
// where each car is parked. The physical driving lives in world/vehicle.js.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex, weekIndex } from './calendar.js';
import { transact, spend, money } from './economy.js';
import { homeInfo } from './property.js';
import { MODELS, model, DEALERS, MODS, FUEL_PRICE, GARAGE, STORAGE_WEEKLY, PAINTS } from '../data/vehicles.js';

export function ensureGarage(s = game.state) {
  s.garage ||= { cars: [], active: null, nextId: 1 };
  return s.garage;
}
export const cars = () => ensureGarage().cars;
export const car = (id) => cars().find((c) => c.id === id) || null;
export const activeCar = () => car(ensureGarage().active);
export const space = (s = game.state) => GARAGE[homeInfo(s)?.type] ?? 1;

// Effective stats after mods and condition.
export function statsOf(c) {
  const M = model(c.model), m = c.mods || {};
  const cond = c.condition / 100, worn = cond < 0.3 ? 0.75 + cond : 1;
  return {
    top: M.top * (m.engine ? 1.08 : 1) * worn, accel: M.accel * (m.engine ? 1.1 : 1) * worn, brake: M.brake,
    handling: Math.min(0.97, M.handling * (m.tires ? 1.1 : 1) * (m.lowered ? 1.05 : 1) * (m.swangas ? 0.94 : 1)), tank: M.tank, burn: M.burn,
  };
}
// Resale value: depreciates with age, miles and condition; mods add a little.
export function valueOf(c) {
  const M = model(c.model), age = (dayIndex() - c.boughtDay) / 365;
  const dep = Math.max(0.25, (c.used ? 0.8 : 0.85) * Math.pow(0.88, age) - c.miles / 400000);
  const modVal = Object.keys(c.mods || {}).reduce((a, k) => a + (MODS[k] ? MODS[k].cost * 0.3 : 0), 0);
  return Math.round(M.price * dep * (0.5 + 0.5 * c.condition / 100) + modVal);
}
// Dealer stock this week. New cars: the catalogue. Used: a few cars with miles and wear, cheaper.
export function stock(dealer) {
  const D = DEALERS[dealer], s = game.state, w = weekIndex();
  if (!D.used) return MODELS.filter((m) => D.cats.includes(m.cat)).map((m) => ({ key: `new:${m.id}`, model: m.id, price: m.price, condition: 100, miles: 0, used: false }));
  const r = new Rng(`${s.worldSeed}:usedlot:${s.cityId}:${w}`), out = [];
  const pool = MODELS.filter((m) => D.cats.includes(m.cat) && m.price < 250000);
  for (let i = 0; i < 7; i++) {
    const m = r.pick(pool), age = r.int(2, 12), miles = r.int(20, 160) * 1000, condition = r.int(48, 88);
    const price = Math.round(m.price * Math.pow(0.86, age) * (0.6 + 0.4 * condition / 100) / 100) * 100;
    out.push({ key: `used:${w}:${i}`, model: m.id, price: Math.max(2500, price), condition, miles, used: true, age, color: r.pick(PAINTS)[0] });
  }
  return out;
}
export function buy(item, color) {
  const g = ensureGarage(), M = model(item.model); if (!M) return no('Unknown car.');
  if (g.cars.some((c) => c.stockKey === item.key && item.used)) return no('You already bought that one.');
  const fees = Math.round(item.price * 0.06);   // tax and registration
  if (!spend(item.price + fees, `${item.used ? 'Used ' : ''}${M.name} (+${money(fees)} tax & registration)`)) return no(`You need ${money(item.price + fees)} including tax and registration.`);
  const c = { id: 'c' + g.nextId++, model: M.id, color: color || item.color || PAINTS[0][0], mods: {}, fuel: M.tank * (item.used ? 0.3 : 1), condition: item.condition, miles: item.miles, used: item.used, boughtDay: dayIndex() - (item.age || 0) * 365, paid: item.price, stockKey: item.key, pos: null, cityId: game.state.cityId };
  g.cars.push(c); if (!g.active) g.active = c.id;
  bus.emit('carBought', { car: c });
  return { ok: true, car: c, text: `You bought the ${M.name}! It's waiting outside.` };
}
export function sell(id) {
  const g = ensureGarage(), c = car(id); if (!c) return no('No such car.');
  const v = valueOf(c); transact(v, `Sold ${model(c.model).name}`);
  g.cars = g.cars.filter((x) => x !== c); if (g.active === id) g.active = g.cars[0]?.id || null;
  return { ok: true, text: `Sold the ${model(c.model).name} for ${money(v)}.` };
}
export function repairCost(c) { return c.condition >= 100 ? 0 : Math.max(60, Math.round((100 - c.condition) * model(c.model).price * 0.0016)); }
export function repair(id) {
  const c = car(id); if (!c) return no('No such car.'); const cost = repairCost(c); if (!cost) return no('It\'s in perfect shape.');
  if (!spend(cost, `Repairs — ${model(c.model).name}`)) return no(`Repairs cost ${money(cost)}.`);
  c.condition = 100; c.wrecked = false; return { ok: true, text: `Fixed up for ${money(cost)}. Good as new.` };
}
export function refuel(id, full = true, dollars = 0) {
  const c = car(id); if (!c) return no('No such car.'); const M = model(c.model), need = M.tank - c.fuel; if (need < 0.5) return no('The tank is already full.');
  let litres = full ? need : Math.min(need, dollars / FUEL_PRICE); const cost = Math.round(litres * FUEL_PRICE * 100) / 100;
  if (!spend(cost, `Gas — ${litres.toFixed(0)} L`)) { const can = Math.max(0, game.state.finances.cash); if (can < 5) return no('You can\'t afford gas.'); litres = can / FUEL_PRICE; transact(-can, `Gas — ${litres.toFixed(0)} L`); }
  c.fuel = Math.min(M.tank, c.fuel + litres); return { ok: true, text: `Filled up ${litres.toFixed(0)} L for ${money(litres * FUEL_PRICE)}.` };
}
export function applyMod(id, mod, opt) {
  const c = car(id), X = MODS[mod]; if (!c || !X) return no('Not possible.');
  if (mod !== 'paint' && mod !== 'rims' && mod !== 'neon' && c.mods[mod]) return no('Already installed.');
  if (!spend(X.cost, `${X.name} — ${model(c.model).name}`)) return no(`${X.name} costs ${money(X.cost)}.`);
  if (mod === 'paint') c.color = opt; else c.mods[mod] = opt || true;
  bus.emit('carModded', { car: c, mod });
  return { ok: true, text: `${X.name} done.` };
}
export function removeMod(id, mod) { const c = car(id); if (c && c.mods[mod]) { delete c.mods[mod]; return { ok: true, text: 'Removed.' }; } return no('Not installed.'); }
export function setActive(id) { const g = ensureGarage(); if (!car(id)) return no('No such car.'); g.active = id; return { ok: true, text: `${model(car(id).model).name} is your ride now.` }; }
// While driving: fuel, miles and wear.
export function drive(c, metres) { const M = statsOf(c); c.fuel = Math.max(0, c.fuel - metres / 1000 * M.burn / 10); c.miles += metres / 1609; }
export function damage(c, amt) { c.condition = Math.max(0, c.condition - amt); if (c.condition <= 0) c.wrecked = true; }
export const towCost = (c) => 250 + Math.round(model(c.model).price * 0.002);
export function weeklyCosts(s = game.state) {
  const g = ensureGarage(s), over = Math.max(0, g.cars.length - space(s));
  return g.cars.reduce((a, c) => a + model(c.model).weekly, 0) + over * STORAGE_WEEKLY;
}
bus.on('newWeek', () => {
  const s = game.state; if (!s) return; const g = ensureGarage(s); if (!g.cars.length) return;
  const ins = g.cars.reduce((a, c) => a + model(c.model).weekly, 0), over = Math.max(0, g.cars.length - space(s));
  transact(-ins, `Car insurance & maintenance (${g.cars.length} car${g.cars.length > 1 ? 's' : ''})`);
  if (over) transact(-over * STORAGE_WEEKLY, `Storage for ${over} extra car${over > 1 ? 's' : ''}`);
});
function no(text) { return { ok: false, text }; }
