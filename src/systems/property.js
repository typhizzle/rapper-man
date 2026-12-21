// Properties: rent or buy better places (condos, houses, large homes, penthouses, mansions,
// estates), in any of the cities, including vacation homes. Buy outright or with a mortgage.
// Owned places cost maintenance and property tax every week; you can move in, rent them out for
// income, furnish them, or sell them (prices drift with the market).
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex, weekIndex } from './calendar.js';
import { transact, spend, money } from './economy.js';
import { HOMES } from '../data/housing.js';

export const PROPS = {
  condo:     { name: 'Downtown condo',        district: 'downtown', price: 185_000,    rentWeekly: 520,   rooms: 'condo',    size: 'm', blurb: 'Two rooms, city views, walk to the clubs.' },
  house:     { name: 'Suburban family house', district: 'suburbs',  price: 320_000,    rentWeekly: 0,     rooms: 'house',    size: 'm', blurb: 'Three bedrooms, a yard, a garage for a car or a studio.' },
  bighouse:  { name: 'Large suburban home',   district: 'suburbs',  price: 780_000,    rentWeekly: 0,     rooms: 'big',      size: 'l', blurb: 'Five bedrooms, home theater space, room to entertain.' },
  penthouse: { name: 'Downtown penthouse',    district: 'downtown', price: 2_400_000,  rentWeekly: 4200,  rooms: 'penthouse', size: 'l', blurb: 'Top floor, floor-to-ceiling glass, private elevator.' },
  mansion:   { name: 'Mansion',               district: 'luxury',   price: 6_500_000,  rentWeekly: 0,     rooms: 'mansion',  size: 'xl', blurb: 'Gated, pool, guest house. Where stars live.' },
  estate:    { name: 'Luxury estate',         district: 'luxury',   price: 18_000_000, rentWeekly: 0,     rooms: 'estate',   size: 'xl', blurb: 'Acres, a recording wing, the biggest house in the city.' },
};
export const CITY_PRICE = { houston: 0.85, atlanta: 0.95, chicago: 1.1, detroit: 0.75, newyork: 1.6, losangeles: 1.45 };
const MORTGAGE_RATE = 0.065, MORTGAGE_YEARS = 15, DOWN = 0.2;

export function ensureProps(s = game.state) {
  s.properties ||= []; s.propNext ||= 1;
  if (s.home && !s.home.cityId) s.home.cityId = s.cityId;
  s.market ||= { idx: 1, hist: [] };
  return s.properties;
}
export const priceOf = (type, cityId) => Math.round(PROPS[type].price * (CITY_PRICE[cityId] || 1) * (game.state.market?.idx || 1) / 1000) * 1000;
export const rentOf = (type, cityId) => Math.round(PROPS[type].rentWeekly * (CITY_PRICE[cityId] || 1) / 10) * 10;
export function valueOf(p) { return Math.round(PROPS[p.type].price * (CITY_PRICE[p.cityId] || 1) * game.state.market.idx * (1 + furnitureValue(p) / PROPS[p.type].price * 0.5) / 1000) * 1000; }
export const maintOf = (p) => Math.round(valueOf(p) * 0.00045 + 40);    // upkeep + property tax per week
const furnitureValue = (p) => (p.furniture || []).reduce((a, id) => a + (FURNITURE.find((f) => f.id === id)?.cost || 0), 0);
export const prop = (id) => ensureProps().find((p) => p.id === id) || null;

// What the player's current home is, whether rented (starting homes, rented condos) or owned.
export function homeInfo(s = game.state) {
  const h = s.home; if (!h) return null;
  if (h.propId) { const p = prop(h.propId); if (p) return { name: PROPS[p.type].name, rentWeekly: 0, rooms: PROPS[p.type].rooms, district: PROPS[p.type].district, owned: true, p, type: p.type, cityId: p.cityId }; }
  if (PROPS[h.type]) return { name: PROPS[h.type].name + ' (rented)', rentWeekly: rentOf(h.type, h.cityId || s.cityId), rooms: PROPS[h.type].rooms, district: PROPS[h.type].district, owned: false, type: h.type, cityId: h.cityId };
  const H = HOMES[h.type]; return H ? { name: H.name, rentWeekly: H.rentWeekly, rooms: H.rooms, district: H.district, owned: false, type: h.type, cityId: h.cityId } : null;
}
export function listings(cityId) { return Object.keys(PROPS).map((type) => ({ type, ...PROPS[type], price: priceOf(type, cityId), rent: rentOf(type, cityId), owned: ensureProps().some((p) => p.type === type && p.cityId === cityId) })); }
export function mortgageWeekly(principal) { const r = MORTGAGE_RATE / 52, n = MORTGAGE_YEARS * 52; return Math.round(principal * r / (1 - (1 + r) ** -n) * 100) / 100; }
export function buy(type, cityId, financed) {
  const s = game.state; ensureProps(s);
  if (s.properties.some((p) => p.type === type && p.cityId === cityId)) return { ok: false, msg: 'You already own that one.' };
  const price = priceOf(type, cityId), down = financed ? Math.round(price * DOWN) : price;
  if (financed) {
    const d0 = dayIndex() - 28, income = s.finances.ledger.filter((l) => l.day >= d0 && l.amount > 0 && !/^Starting|^Sold|^Advance/.test(l.label)).reduce((a, l) => a + l.amount, 0) / 4;
    const weekly = mortgageWeekly(price - down);
    if (weekly > Math.max(400, income * 0.45 + s.finances.cash / 300)) return { ok: false, msg: `The bank says no: ${money(weekly)}/week is too much for your income. Bring a bigger down payment (buy with cash) or earn more first.` };
  }
  if (!spend(down, `${financed ? 'Down payment' : 'Bought'} — ${PROPS[type].name}`)) return { ok: false, msg: `You need ${money(down)}${financed ? ' for the 20% down payment' : ''}.` };
  const p = { id: 'p' + s.propNext++, type, cityId, boughtDay: dayIndex(), paid: price, furniture: [], rentedOut: false, mortgage: financed ? { balance: price - down, weekly: mortgageWeekly(price - down) } : null };
  s.properties.push(p);
  return { ok: true, msg: `You bought the ${PROPS[type].name.toLowerCase()} for ${money(price)}${financed ? ` (20% down, ${money(p.mortgage.weekly)}/week mortgage)` : ''}.`, p };
}
export function rentPlace(type, cityId) {
  const s = game.state, r = rentOf(type, cityId); if (!r) return { ok: false, msg: 'That one is only for sale.' };
  if (s.finances.cash < r * 2) return { ok: false, msg: `Landlord wants two weeks up front: ${money(r * 2)}.` };
  transact(-r * 2, `Deposit — ${PROPS[type].name}`);
  s.home = { type, cityId, gear: s.home?.gear || false, propId: null };
  return { ok: true, msg: `You're renting the ${PROPS[type].name.toLowerCase()} for ${money(r)}/week.` };
}
export function moveIn(id) {
  const s = game.state, p = prop(id); if (!p) return { ok: false, msg: '?' };
  if (p.rentedOut) p.rentedOut = false;
  s.home = { type: p.type, cityId: p.cityId, propId: p.id, gear: s.home?.gear || false };
  return { ok: true, msg: `You moved into your ${PROPS[p.type].name.toLowerCase()}.` };
}
export function setRentedOut(id, on) {
  const s = game.state, p = prop(id); if (!p) return { ok: false, msg: '?' };
  if (on && s.home.propId === id) return { ok: false, msg: 'You live there. Move somewhere else first.' };
  p.rentedOut = !!on; return { ok: true, msg: on ? `Tenants found: ${money(tenantRent(p))}/week.` : 'Tenants moved out.' };
}
export const tenantRent = (p) => Math.round(valueOf(p) * 0.0011);
export function sell(id) {
  const s = game.state, p = prop(id); if (!p) return { ok: false, msg: '?' };
  if (s.home.propId === id) return { ok: false, msg: 'Move out before you sell it.' };
  const v = valueOf(p), owed = p.mortgage ? Math.round(p.mortgage.balance) : 0, fee = Math.round(v * 0.05);
  transact(v - owed - fee, `Sold ${PROPS[p.type].name} (${money(v)} − ${owed ? `${money(owed)} mortgage − ` : ''}${money(fee)} fees)`);
  s.properties = s.properties.filter((q) => q !== p);
  return { ok: true, msg: `Sold for ${money(v)}. After fees${owed ? ' and paying off the mortgage' : ''} you cleared ${money(v - owed - fee)}.` };
}
export const equity = () => ensureProps().reduce((a, p) => a + valueOf(p) - (p.mortgage ? p.mortgage.balance : 0), 0);

// ---------- furniture ----------
// Slots are filled in order inside the home; studio gear upgrades recording quality at home.
export const FURNITURE = [
  { id: 'couch',      name: 'Leather couch',          cost: 1800,   kind: 'living',  blurb: 'Better rest at home.' },
  { id: 'bigtv',      name: '85" TV',                 cost: 3200,   kind: 'living' },
  { id: 'console',    name: 'Gaming setup',           cost: 1400,   kind: 'living',  blurb: 'Restores more energy when you relax.' },
  { id: 'art',        name: 'Gallery art',            cost: 9000,   kind: 'decor' },
  { id: 'plants',     name: 'Plants',                 cost: 300,    kind: 'decor' },
  { id: 'platinum',   name: 'Plaque wall',            cost: 2500,   kind: 'decor',   blurb: 'Shows your certified songs.' },
  { id: 'booth',      name: 'Vocal booth + treatment', cost: 7500,  kind: 'studio',  blurb: 'Home recordings sound like a block studio.' },
  { id: 'prostudio',  name: 'Pro studio room',        cost: 65_000, kind: 'studio',  blurb: 'Home recordings sound like a pro studio.', needs: 'l' },
  { id: 'pooltable',  name: 'Pool table',             cost: 5000,   kind: 'living',  needs: 'l' },
  { id: 'jacuzzi',    name: 'Jacuzzi',                cost: 22_000, kind: 'luxury',  needs: 'xl' },
  { id: 'chandelier', name: 'Crystal chandelier',     cost: 40_000, kind: 'luxury',  needs: 'xl' },
];
const SIZE_RANK = { s: 0, m: 1, l: 2, xl: 3 };
export function buyFurniture(id) {
  const s = game.state, info = homeInfo(s), F = FURNITURE.find((f) => f.id === id);
  if (!F) return { ok: false, msg: '?' };
  if (!info.owned) return { ok: false, msg: 'Landlords don\'t let you remodel. Buy a place to furnish it.' };
  const sz = PROPS[info.type].size; if (F.needs && SIZE_RANK[sz] < SIZE_RANK[F.needs]) return { ok: false, msg: `${F.name} needs a bigger place.` };
  if (info.p.furniture.includes(id)) return { ok: false, msg: 'Already have it.' };
  if (!spend(F.cost, `${F.name} for your ${info.name.toLowerCase()}`)) return { ok: false, msg: `${F.name} costs ${money(F.cost)}.` };
  info.p.furniture.push(id); if (F.kind === 'studio') s.home.gear = true;
  return { ok: true, msg: `${F.name} delivered and set up.` };
}
export function homeStudioLevel(s = game.state) { const info = homeInfo(s); const f = info && info.p ? info.p.furniture : []; return f.includes('prostudio') ? 'pro' : f.includes('booth') ? 'block' : 'home'; }
export const hasFurniture = (id, s = game.state) => { const info = homeInfo(s); return !!(info && info.p && info.p.furniture.includes(id)); };

// ---------- weekly ----------
function weekly({ week }) {
  const s = game.state; if (!s) return; ensureProps(s);
  const r = new Rng(`${s.worldSeed}:market:${week}`);
  s.market.idx = Math.max(0.7, Math.min(1.6, s.market.idx * (1 + r.float(-0.012, 0.016))));
  for (const p of s.properties) {
    transact(-maintOf(p), `Upkeep & tax — ${PROPS[p.type].name}`);
    if (p.mortgage && p.mortgage.balance > 0) {
      const interest = p.mortgage.balance * MORTGAGE_RATE / 52, pay = Math.min(p.mortgage.weekly, p.mortgage.balance + interest);
      transact(-pay, `Mortgage — ${PROPS[p.type].name}`); p.mortgage.balance = Math.max(0, p.mortgage.balance + interest - pay);
      if (p.mortgage.balance < 1) { p.mortgage = null; bus.emit('toast', `Your ${PROPS[p.type].name.toLowerCase()} is paid off!`); }
    }
    if (p.rentedOut) transact(tenantRent(p), `Tenant rent — ${PROPS[p.type].name}`);
  }
}
bus.on('newWeek', weekly);
