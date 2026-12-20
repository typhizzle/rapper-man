// Car screens: dealerships (new and used), gas station, mechanic & custom shop, and the phone Garage app.
import { game } from '../core/state.js';
import { money } from '../systems/economy.js';
import * as garage from '../systems/garage.js';
import { model, MODELS, CATEGORIES, DEALERS, PAINTS, MODS, FUEL_PRICE } from '../data/vehicles.js';
import * as drive from '../world/driving.js';
import { openPanel, closePanel, esc } from './panels.js';

let ctx = {};
export function initCarsUi(c) { ctx = c; }
const toast = (t, ms = 3500) => ctx.toast && ctx.toast(t, ms);
const save = () => ctx.save && ctx.save();
const kmh = (ms) => Math.round(ms * 2.237);
const bar = (v, max, col = '#ffd23f') => `<span class="mbar"><i style="width:${Math.round(Math.min(1, v / max) * 100)}%;background:${col}"></i></span>`;
function specs(M, extra = '') { return `${CATEGORIES[M.cat]} · top ${kmh(M.top)} mph · 0-60 ~${(26.8 / M.accel).toFixed(1)}s · handling ${Math.round(M.handling * 100)} · insurance & upkeep ${money(M.weekly)}/wk${extra}`; }

export function openDealer(dealer, cat) {
  const D = DEALERS[dealer], items = garage.stock(dealer), cats = [...new Set(items.map((i) => model(i.model).cat))];
  cat = cat && cats.includes(cat) ? cat : cats[0];
  const list = items.filter((i) => model(i.model).cat === cat);
  openPanel(`<h2>🚗 ${esc(D.name)}</h2><p class="muted">${D.used ? 'Used cars: cheaper, with miles and wear. Stock changes every week.' : 'Brand-new cars, full tank, perfect condition.'} Plus 6% tax & registration. Cash ${money(game.state.finances.cash)} · garage space ${garage.cars().length}/${garage.space()}</p>
    <div class="row tight">${cats.map((c) => `<button class="${c === cat ? 'gold' : ''}" data-action="cat" data-c="${c}">${esc(CATEGORIES[c])}</button>`).join('')}</div>
    ${D.used ? '' : `<p class="muted">Color: <select id="dColor">${PAINTS.map(([h, n]) => `<option value="${h}">${esc(n)}</option>`).join('')}</select></p>`}
    <div class="list">${list.map((i, k) => { const M = model(i.model); return `<div class="item"><div><b>${esc(M.name)}</b>${i.used ? ` <span class="tag">${i.age} yrs · ${Math.round(i.miles / 1000)}k mi · ${i.condition}%</span>` : ''}<small>${specs(M)}</small></div><button data-action="buy" data-k="${k}">${money(i.price)}</button></div>`; }).join('')}</div>
    <div class="row"><button class="ghost" data-action="close">Leave</button></div>`, (a, ds) => {
    if (a === 'cat') return openDealer(dealer, ds.c);
    if (a === 'buy') {
      const it = list[Number(ds.k)], M = model(it.model); if (!confirm(`Buy the ${M.name} for ${money(it.price * 1.06)} (with tax)?`)) return;
      const r = garage.buy(it, D.used ? null : document.getElementById('dColor')?.value); toast(r.text, 4500);
      if (r.ok) {
        // park it on the street in front of the dealership, past the display cars
        const p = ctx.pos(), sp = drive.curbSpot(p.x, p.z);
        if (sp) { const alongX = Math.abs(Math.sin(sp.ry)) > 0.5; r.car.pos = { x: sp.x + (alongX ? 13 : 0), z: sp.z + (alongX ? 0 : 13), ry: sp.ry }; r.car.cityId = game.state.cityId; }
        garage.setActive(r.car.id); drive.refreshParked(); save(); closePanel();
      }
    }
  }, null, { wide: true, plain: true });
}
export function openGas() {
  const c = garage.activeCar();
  const here = c && drive.carNear(ctx.pos().x, ctx.pos().z, 30);
  const M = c && model(c.model), need = c ? M.tank - c.fuel : 0;
  openPanel(`<h2>⛽ Gas station</h2><p class="muted">Gas is ${money(FUEL_PRICE)} a litre. Snacks inside.</p>
    ${!c ? '<p>You don\'t have a car.</p>' : !here ? `<p>Bring your ${esc(M.name)} here to fill it up.</p>` : `<p><b>${esc(M.name)}</b> · tank ${Math.round(c.fuel)}/${M.tank} L ${bar(c.fuel, M.tank)}</p>
    <div class="row"><button class="gold" data-action="full" ${need < 0.5 ? 'disabled' : ''}>Fill up (${money(need * FUEL_PRICE)})</button><button data-action="d20">$20 worth</button></div>`}
    <div class="row"><button data-action="snack">Snack ($6)</button><button class="ghost" data-action="close">Leave</button></div>`, (a) => {
    if (a === 'full' || a === 'd20') { const r = garage.refuel(c.id, a === 'full', 20); toast(r.text); save(); return openGas(); }
    if (a === 'snack') { if (ctx.eat && ctx.eat(6, 25)) toast('That hit the spot.'); }
  });
}
export function openMechanic(tab = 'repair') {
  const c = garage.activeCar(), here = c && drive.carNear(ctx.pos().x, ctx.pos().z, 35);
  if (!c || !here) return openPanel(`<h2>🔧 Torque Garage & Customs</h2><p>${c ? `Drive your ${esc(model(c.model).name)} here (or tow it) to work on it.` : 'You don\'t have a car yet.'}</p><div class="row"><button class="ghost" data-action="close">Leave</button></div>`, () => {});
  const M = model(c.model), rc = garage.repairCost(c), st = garage.statsOf(c);
  const modRow = (id, X) => { const on = c.mods[id]; const opts = X.opts ? `<select id="mo_${id}">${X.opts.map(([h, n]) => `<option value="${h}">${esc(n)}</option>`).join('')}</select>` : '';
    return `<div class="item"><div><b>${esc(X.name)}</b>${on ? ' <span class="tag">installed</span>' : ''}<small>${esc(X.note || '')}</small></div>${opts}${on && !X.opts ? `<button class="ghost" data-action="unmod" data-m="${id}">Remove</button>` : `<button data-action="mod" data-m="${id}">${money(X.cost)}</button>`}</div>`; };
  openPanel(`<h2>🔧 Torque Garage & Customs</h2><p><b>${esc(M.name)}</b> · condition ${Math.round(c.condition)}% ${bar(c.condition, 100, c.condition < 30 ? '#e8322b' : '#2ad17a')} · ${Math.round(c.miles).toLocaleString('en-US')} mi · top ${kmh(st.top)} mph · handling ${Math.round(st.handling * 100)}</p>
    <div class="row"><button class="gold" data-action="repair" ${rc ? '' : 'disabled'}>${rc ? `Repair everything (${money(rc)})` : 'No repairs needed'}</button></div>
    <h3>Custom shop</h3><div class="list">
      <div class="item"><div><b>Paint</b><small>New color, ${money(MODS.paint.cost)}</small></div><select id="mo_paint">${PAINTS.map(([h, n]) => `<option value="${h}" ${h === c.color ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><button data-action="mod" data-m="paint">${money(MODS.paint.cost)}</button></div>
      ${Object.entries(MODS).filter(([id]) => id !== 'paint').map(([id, X]) => modRow(id, X)).join('')}</div>
    <div class="row"><button class="ghost" data-action="close">Leave</button></div>`, (a, ds) => {
    if (a === 'repair') { const r = garage.repair(c.id); toast(r.text); }
    if (a === 'mod') { const sel = document.getElementById('mo_' + ds.m); const r = garage.applyMod(c.id, ds.m, sel ? sel.value : true); toast(r.text); }
    if (a === 'unmod') { toast(garage.removeMod(c.id, ds.m).text); }
    drive.refreshParked(); save(); openMechanic();
  }, null, { wide: true, plain: true });
}
// Phone app
export function garageView() {
  const g = garage.ensureGarage(), act = garage.activeCar();
  return { html: `<h2>🚗 Garage</h2><p class="muted">${g.cars.length} car${g.cars.length === 1 ? '' : 's'} · space at home ${garage.space()} (extra cars cost storage) · weekly ${money(garage.weeklyCosts())} insurance & upkeep</p>
    <div class="list">${g.cars.map((c) => { const M = model(c.model); const where = c.cityId && c.cityId !== game.state.cityId ? ` · parked in another city` : '';
      return `<div class="item"><div><b>${esc(M.name)}</b>${c.id === g.active ? ' <span class="tag">driving this</span>' : ''}${c.wrecked ? ' <span class="tag">wrecked</span>' : ''}<small>${CATEGORIES[M.cat]} · condition ${Math.round(c.condition)}% · fuel ${Math.round(c.fuel)}/${M.tank} L · worth about ${money(garage.valueOf(c))}${where}</small></div>
      ${c.id !== g.active ? `<button data-action="use" data-id="${c.id}">Bring it out</button>` : ''}<button data-action="tow" data-id="${c.id}">Tow home (${money(garage.towCost(c))})</button><button class="ghost" data-action="sell" data-id="${c.id}">Sell</button></div>`; }).join('') || '<p class="muted">No cars yet. Luxury Motors (luxury district) sells new; Second Chance Auto (the hood) sells used.</p>'}</div>`,
    on: (a, ds) => {
      if (a === 'use') { if (drive.driving()) return toast('Park and get out first.'); const r = garage.setActive(ds.id); const c = garage.car(ds.id); if (c.cityId !== game.state.cityId) c.pos = null; drive.refreshParked(); toast(r.text + ' It\'s parked outside your place.'); }
      if (a === 'tow') { const r = drive.towHome(ds.id); toast(r.text); }
      if (a === 'sell') { const c = garage.car(ds.id); if (drive.driving() && c === garage.activeCar()) return toast('Get out of it first.'); if (!confirm(`Sell the ${model(c.model).name} for about ${money(garage.valueOf(c))}?`)) return; toast(garage.sell(ds.id).text); drive.refreshParked(); }
      save(); ctx.reopen && ctx.reopen('garage');
    } };
}
