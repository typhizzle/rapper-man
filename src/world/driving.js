// Driving in the open world: your active car parked on the street, getting in and out, driving it with
// the follow camera, fuel/wear/damage, bumping traffic and people, dealership display cars, the speedometer.
import * as THREE from 'three';
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { input } from '../player/input.js';
import * as garage from '../systems/garage.js';
import { model, MODELS, PAINTS } from '../data/vehicles.js';
import { buildCar, Vehicle } from './vehicle.js';
import { roadLine, HALF } from './city.js';
import { N } from '../data/districts.js';

let ctx = null;          // { scene, R, toast, save }
let parked = null;       // { car, mesh } of the active car while you're on foot
let veh = null;          // Vehicle while driving
let vanParked = null;    // { car, mesh } the company van lent for a delivery shift, while you're on foot
const displays = [];
const $ = (id) => document.getElementById(id);

export function initDriving(c) { ctx = c; }
export const driving = () => !!veh;
export const vehicle = () => veh;

// Nearest street spot (lane edge) to a point: used to park new/towed cars by your door.
export function curbSpot(x, z) {
  let best = null;
  for (let i = 0; i <= N; i++) {
    const L = roadLine(i);
    for (const side of [-1, 1]) {
      const zx = { x, z: L + side * 5.6, ry: side > 0 ? -Math.PI / 2 : Math.PI / 2 }, xz = { x: L + side * 5.6, z, ry: side > 0 ? Math.PI : 0 };
      for (const p of [zx, xz]) { const d = Math.hypot(p.x - x, p.z - z); if (Math.abs(p.x) < HALF - 8 && Math.abs(p.z) < HALF - 8 && (!best || d < best.d)) best = { ...p, d }; }
    }
  }
  return best;
}
function homeDoor() { return ctx.R.city.interactables.find((i) => (i.target === 'home' && i.mine) || (i.target === 'prop' && i.mine)) || ctx.R.city.interactables.find((i) => i.target === 'home'); }

// (Re)build the parked active car for this city. Called on city load and after buying/swapping cars.
export function refreshParked() {
  if (!ctx || !ctx.R.city) return;
  if (parked) { parked.mesh.removeFromParent(); parked = null; }
  if (veh) return;
  const s = game.state, c = garage.activeCar(); if (!c) return;
  if (c.cityId && c.cityId !== s.cityId && c.pos) return;   // it's parked in another city
  if (!c.pos || c.cityId !== s.cityId) { const d = homeDoor(), sp = curbSpot(d ? d.x : s.player.pos.x, d ? d.z : s.player.pos.z); c.pos = { x: sp.x, z: sp.z, ry: sp.ry }; c.cityId = s.cityId; }
  const mesh = buildCar(c.model, { color: c.color, mods: c.mods }); mesh.position.set(c.pos.x, 0, c.pos.z); mesh.rotation.y = c.pos.ry;
  ctx.scene.add(mesh); parked = { car: c, mesh };
}
// The company van (job.van) parked where you left it, in the city it's in.
export function refreshVan() {
  if (vanParked) { vanParked.mesh.removeFromParent(); vanParked = null; }
  if (!ctx || !ctx.R.city) return;
  const s = game.state, v = s.job && s.job.van; if (!v || (veh && veh.car === v) || v.cityId !== s.cityId) return;
  const mesh = buildCar(v.model, { color: v.color }); mesh.position.set(v.pos.x, 0, v.pos.z); mesh.rotation.y = v.pos.ry;
  ctx.scene.add(mesh); vanParked = { car: v, mesh };
}
// Where the van is right now (driving it or parked), or null.
export function vanPos() { const v = game.state.job && game.state.job.van; if (!v) return null; if (veh && veh.car === v) return { x: veh.x, z: veh.z, driving: true }; return v.cityId === game.state.cityId ? { x: v.pos.x, z: v.pos.z, driving: false } : { other: true }; }
export function removeVan() { if (vanParked) { vanParked.mesh.removeFromParent(); vanParked = null; } if (veh && veh.car.company) { const pl = ctx.R.player, p = veh.exitPoint(), w = ctx.R.world.resolve(p.x, p.z, 0.4); veh.mesh.removeFromParent(); veh = null; pl.place(w.x, ctx.R.world.groundY(w.x, w.z), w.z, pl.rotY); pl.avatar.visible = true; garage.ensureGarage().driving = false; hud(false); } }
// Display cars in front of dealerships.
export function refreshDisplays() {
  for (const m of displays) m.removeFromParent(); displays.length = 0;
  for (const it of ctx.R.city.interactables.filter((i) => i.target === 'dealer')) {
    const list = MODELS.filter((m) => (it.dealer === 'luxury' ? ['super', 'luxury', 'sports'] : ['starter', 'suv', 'truck']).includes(m.cat)).slice(0, 3);
    list.forEach((m, k) => {
      const sp = curbSpot(it.x + Math.sin(it.ry) * 2, it.z + Math.cos(it.ry) * 2); if (!sp) return;
      const along = (k - 1) * 6.2, ax = Math.abs(Math.sin(sp.ry)) > 0.5 ? along : 0, az = Math.abs(Math.sin(sp.ry)) > 0.5 ? 0 : along;
      const mesh = buildCar(m.id, { color: PAINTS[(k * 3 + 1) % PAINTS.length][0] }); mesh.position.set(sp.x + ax, 0, sp.z + az); mesh.rotation.y = sp.ry + 0.35;
      ctx.scene.add(mesh); displays.push(mesh); mesh.userData.blocker = { x: sp.x + ax, z: sp.z + az };
    });
  }
}
export function clearAll() { if (parked) parked.mesh.removeFromParent(); parked = null; if (vanParked) vanParked.mesh.removeFromParent(); vanParked = null; if (veh) veh.mesh.removeFromParent(); veh = null; for (const m of displays) m.removeFromParent(); displays.length = 0; hud(false); }

// Focus: "Get in" when you're next to your parked car.
export function focus(px, pz) {
  if (veh) return null;
  if (vanParked && Math.hypot(vanParked.car.pos.x - px, vanParked.car.pos.z - pz) < 3.6 && (!parked || Math.hypot(vanParked.car.pos.x - px, vanParked.car.pos.z - pz) < Math.hypot(parked.car.pos.x - px, parked.car.pos.z - pz))) return { type: 'car', label: 'Get in the work van' };
  if (!parked) return null;
  const c = parked.car, d = Math.hypot(c.pos.x - px, c.pos.z - pz);
  if (d > 3.4) return null;
  return { type: 'car', label: c.wrecked ? `${model(c.model).name} is wrecked — call a tow from your phone (Garage)` : `Get in your ${model(c.model).name}` };
}
// Keep people from walking through the parked car (and display cars).
export function push(x, z, r) {
  const list = [...displays.map((m) => m)]; if (parked) list.push(parked.mesh); if (vanParked) list.push(vanParked.mesh);
  for (const m of list) { const dx = x - m.position.x, dz = z - m.position.z, s = Math.sin(m.rotation.y), co = Math.cos(m.rotation.y); const lx = dx * co - dz * s, lz = dx * s + dz * co; const S = m.userData.shape, hx = S.w / 2 + r, hz = S.l / 2 + r;
    if (Math.abs(lx) < hx && Math.abs(lz) < hz) { let nlx = lx, nlz = lz; if (hx - Math.abs(lx) < hz - Math.abs(lz)) nlx = Math.sign(lx || 1) * hx; else nlz = Math.sign(lz || 1) * hz; x = m.position.x + nlx * co + nlz * s; z = m.position.z - nlx * s + nlz * co; } }
  return { x, z };
}
export function enter() {
  if (veh) return false;
  const P = ctx.R.player.pos;
  if (vanParked && Math.hypot(vanParked.car.pos.x - P.x, vanParked.car.pos.z - P.z) < 3.6 && (!parked || Math.hypot(vanParked.car.pos.x - P.x, vanParked.car.pos.z - P.z) < Math.hypot(parked.car.pos.x - P.x, parked.car.pos.z - P.z))) {
    const v = vanParked.car;
    veh = new Vehicle(v, garage.statsOf(v), vanParked.mesh); veh.place(v.pos.x, v.pos.z, v.pos.ry); vanParked = null;
    ctx.R.player.avatar.visible = false; garage.ensureGarage().driving = true; ctx.R.cam.yaw = v.pos.ry + Math.PI; hud(true);
    bus.emit('carEnter', { car: v, van: true }); return true;
  }
  if (!parked) return false;
  const c = parked.car; if (c.wrecked) { ctx.toast('It won\'t start. Call a tow from the Garage app on your phone.'); return false; }
  veh = new Vehicle(c, garage.statsOf(c), parked.mesh); veh.place(c.pos.x, c.pos.z, c.pos.ry); parked = null;
  ctx.R.player.avatar.visible = false; garage.ensureGarage().driving = true;
  ctx.R.cam.yaw = c.pos.ry + Math.PI; hud(true);
  if (c.fuel <= 0) ctx.toast('The tank is empty. Push it... or call a tow and buy gas.');
  bus.emit('carEnter', { car: c });
  return true;
}
export function exit(force = false) {
  if (!veh) return false;
  if (!force && Math.abs(veh.v) > 3) { ctx.toast('Slow down before you get out.'); return false; }
  const c = veh.car, p = veh.exitPoint(), w = ctx.R.world.resolve(p.x, p.z, 0.4);
  c.pos = { x: veh.x, z: veh.z, ry: veh.ry }; c.cityId = game.state.cityId;
  if (c.company) vanParked = { car: c, mesh: veh.mesh }; else parked = { car: c, mesh: veh.mesh };
  veh = null; bus.emit('carExit', { car: c, van: !!c.company });
  const pl = ctx.R.player; pl.place(w.x, ctx.R.world.groundY(w.x, w.z), w.z, c.pos.ry); pl.avatar.visible = true;
  garage.ensureGarage().driving = false; hud(false); ctx.save && ctx.save('car');
  return true;
}
// Per-frame while driving. Returns metres moved.
export function update(dt, frozen) {
  if (!veh) return 0;
  const R = ctx.R, c = veh.car;
  const ctl = frozen ? { throttle: 0, steer: 0, handbrake: true } : { throttle: input.throttle ?? input.move.y, steer: -input.move.x, handbrake: input.handbrake };
  const world = { resolve: R.world.resolve, carHits: (x, z, r) => { const q = R.traffic.push(x, z, r); return { x: q.x, z: q.z, hit: Math.abs(q.x - x) + Math.abs(q.z - z) > 1e-4 }; } };
  const res = veh.update(dt, ctl, world);
  garage.drive(c, res.moved);
  if (res.hit > 4) {
    const dmg = Math.min(40, (res.hit - 3) * 1.6); garage.damage(c, dmg);
    bus.emit('carCrash', { speed: res.hit, traffic: !!res.traffic, x: veh.x, z: veh.z });
    if (c.wrecked) { if (c.company) { exit(true); bus.emit('vanWrecked', {}); return res.moved; } ctx.toast('Your car is wrecked. Call a tow from the Garage app.', 4000); exit(true); return res.moved; }
    if (res.hit > 12) ctx.toast(`Crash! Condition ${Math.round(c.condition)}%`, 1800);
  }
  // people in the way: they jump aside; at speed they get hit (the crime system decides what that means)
  if (Math.abs(veh.v) > 1) for (const p of R.peds.list) {
    if (p.state === 'down' || p.state === 'dead') continue;
    const dx = p.x - veh.x, dz = p.z - veh.z, s = Math.sin(veh.ry), co = Math.cos(veh.ry), lx = dx * co - dz * s, lz = dx * s + dz * co;
    if (Math.abs(lx) < veh.S.w / 2 + 0.35 && Math.abs(lz) < veh.S.l / 2 + 0.4) { if (Math.abs(veh.v) > 5) { bus.emit('pedHit', { ped: p, speed: Math.abs(veh.v) }); veh.v *= 0.7; } else { p.s += p.dir * 0.6; } }
  }
  R.player.pos.set(veh.x, 0, veh.z); R.player.rotY = veh.ry;
  // camera: settle behind the car unless you're looking around
  if (Math.abs(input.look.x) < 1e-4 && Math.abs(veh.v) > 2) { let d = (veh.ry + (veh.v < -1 ? 0 : Math.PI)) - R.cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); R.cam.yaw += d * Math.min(1, dt * 2.2); }
  c.pos = { x: veh.x, z: veh.z, ry: veh.ry };
  // smoke when badly damaged; headlights at night
  veh.mesh.userData.headMat.emissiveIntensity = R.city && R.nightLevel > 0.4 ? 1.6 : 0.6;
  hudUpdate();
  return res.moved;
}
// Speedometer HUD
function hud(on) { const h = $('drivehud'); if (h) h.classList.toggle('hidden', !on); document.body.classList.toggle('driving', !!on); const j = document.querySelector('#tbtns [data-act="jump"]'); if (j) j.textContent = on ? 'Brake' : 'Jump'; const u = document.querySelector('#tbtns [data-act="interact"]'); if (u) u.textContent = on ? 'Exit' : 'Use'; }
function hudUpdate() {
  const c = veh.car, M = model(c.model);
  $('dhSpeed').textContent = Math.round(Math.abs(veh.v) * 2.237);
  $('dhFuel').style.width = `${Math.round(c.fuel / M.tank * 100)}%`; $('dhFuel').style.background = c.fuel / M.tank < 0.15 ? '#e8322b' : '#ffd23f';
  $('dhCond').style.width = `${Math.round(c.condition)}%`; $('dhCond').style.background = c.condition < 30 ? '#e8322b' : '#2ad17a';
  $('dhName').textContent = M.name + (veh.v < -0.5 ? ' · R' : '');
}
// Phone "Garage" helpers
export function towHome(id) {
  const c = garage.car(id); if (!c) return { ok: false, text: 'No such car.' };
  const cost = garage.towCost(c); const s = game.state; if (s.finances.cash < cost) return { ok: false, text: `A tow costs $${Math.round(cost).toLocaleString('en-US')}.` };
  if (veh && veh.car === c) exit(true);
  ctx.pay(-cost, `Tow truck — ${model(c.model).name}`);
  c.pos = null; c.cityId = s.cityId; c.fuel = Math.max(c.fuel, 8); if (c.wrecked) { c.condition = 8; c.wrecked = false; }
  garage.ensureGarage().active = c.id; refreshParked();
  return { ok: true, text: 'Towed to your place. Get it to the mechanic soon.' };
}
// Is the active car (parked or driven) within d metres of (x,z)?
// Your own car's spot while you're on foot (for the map), or null.
export function parkedPos() { return !veh && parked ? { x: parked.car.pos.x, z: parked.car.pos.z } : null; }
export function carNear(x, z, d = 25) { const c = veh ? { x: veh.x, z: veh.z } : parked ? parked.car.pos : null; return !!c && Math.hypot(c.x - x, c.z - z) < d; }
