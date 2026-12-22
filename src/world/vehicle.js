// Drivable cars: the 3D model (built per body style, with paint, rims, tint, underglow, swangas)
// and arcade driving physics (throttle, brake, reverse, steering, handbrake, collisions, damage).
import * as THREE from 'three';
import { model } from '../data/vehicles.js';

const PC = new Map();
const paint = (c) => { const k = 'p' + c; if (!PC.has(k)) PC.set(k, new THREE.MeshPhongMaterial({ color: c, shininess: 90, specular: 0x777777 })); return PC.get(k); };
const flat = (c, o = {}) => { const k = 'f' + c + JSON.stringify(o); if (!PC.has(k)) PC.set(k, new THREE.MeshLambertMaterial({ color: c, ...o })); return PC.get(k); };
const glass = (dark) => { const k = 'g' + dark; if (!PC.has(k)) PC.set(k, new THREE.MeshPhongMaterial({ color: dark ? 0x07090c : 0x1d2a38, shininess: 120, specular: 0xbfd6ff, transparent: true, opacity: dark ? 0.96 : 0.82 })); return PC.get(k); };
const chrome = (c = 0xd9d9d9) => { const k = 'c' + c; if (!PC.has(k)) PC.set(k, new THREE.MeshPhongMaterial({ color: c, shininess: 140, specular: 0xffffff })); return PC.get(k); };
const BG = new Map();
const box = (w, h, d) => { const k = `${w}|${h}|${d}`; if (!BG.has(k)) BG.set(k, new THREE.BoxGeometry(w, h, d)); return BG.get(k); };
function add(g, geo, m, x, y, z, rx = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); return o; }

// Body proportions per style: [width, body height, length, cabin height, cabin length, cabin offset, ground clearance, wheel radius, hood slope]
const SHAPE = {
  hatch:  { w: 1.75, bh: 0.62, l: 3.9, ch: 0.62, cl: 2.0, co: -0.35, gc: 0.22, wr: 0.32 },
  sedan:  { w: 1.85, bh: 0.62, l: 4.7, ch: 0.58, cl: 2.3, co: -0.15, gc: 0.22, wr: 0.34 },
  limo:   { w: 1.95, bh: 0.7,  l: 5.6, ch: 0.62, cl: 2.8, co: -0.25, gc: 0.24, wr: 0.38 },
  coupe:  { w: 1.9,  bh: 0.56, l: 4.6, ch: 0.48, cl: 1.8, co: -0.35, gc: 0.18, wr: 0.36 },
  sports: { w: 1.92, bh: 0.5,  l: 4.4, ch: 0.46, cl: 1.7, co: -0.3,  gc: 0.15, wr: 0.35 },
  muscle: { w: 1.95, bh: 0.62, l: 4.9, ch: 0.5,  cl: 1.9, co: -0.4,  gc: 0.2,  wr: 0.36 },
  super:  { w: 2.0,  bh: 0.46, l: 4.5, ch: 0.42, cl: 1.6, co: -0.15, gc: 0.12, wr: 0.36 },
  suv:    { w: 2.0,  bh: 0.85, l: 4.95, ch: 0.72, cl: 2.9, co: -0.3, gc: 0.38, wr: 0.42 },
  boxsuv: { w: 2.0,  bh: 0.9,  l: 4.7, ch: 0.8,  cl: 2.6, co: -0.4,  gc: 0.42, wr: 0.44 },
  truck:  { w: 2.05, bh: 0.85, l: 5.6, ch: 0.75, cl: 1.7, co: 0.75,  gc: 0.45, wr: 0.45 },
  van:    { w: 2.05, bh: 0.95, l: 5.4, ch: 0.9,  cl: 1.3, co: 1.55,  gc: 0.3,  wr: 0.38 },
};
export function shapeOf(modelId) { return SHAPE[model(modelId)?.body] || SHAPE.sedan; }

// opts: { color, mods } (mods as stored on an owned car), or plain { color } for traffic.
export function buildCar(modelId, opts = {}) {
  const S = shapeOf(modelId), mods = opts.mods || {}, g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const low = mods.lowered ? -0.08 : 0, P = paint(opts.color || '#c8102e');
  const y0 = S.gc + S.wr * 0.4 + low, hw = S.w / 2, hl = S.l / 2;
  // lower body, with a slightly narrower top edge and bumpers
  add(body, box(S.w, S.bh, S.l), P, 0, y0 + S.bh / 2, 0);
  add(body, box(S.w + 0.04, 0.16, 0.22), flat(0x1b1b1b), 0, y0 + 0.12, hl + 0.02);
  add(body, box(S.w + 0.04, 0.16, 0.22), flat(0x1b1b1b), 0, y0 + 0.12, -hl - 0.02);
  // hood / trunk lips give the silhouette some shape
  if (S !== SHAPE.truck) { add(body, box(S.w - 0.1, 0.06, S.l * 0.28), P, 0, y0 + S.bh + 0.02, hl - S.l * 0.15, -0.06); add(body, box(S.w - 0.1, 0.05, S.l * 0.18), P, 0, y0 + S.bh + 0.02, -hl + S.l * 0.1, 0.05); }
  // cabin: glass box with painted roof and pillars
  const cy = y0 + S.bh + S.ch / 2, G = glass(!!mods.tint);
  add(body, box(S.w - 0.18, S.ch, S.cl), G, 0, cy, S.co);
  add(body, box(S.w - 0.12, 0.07, S.cl * 0.82), P, 0, y0 + S.bh + S.ch + 0.02, S.co);
  for (const sx of [-1, 1]) add(body, box(0.06, S.ch, 0.12), P, sx * (hw - 0.12), cy, S.co + S.cl / 2 - 0.06);
  for (const sx of [-1, 1]) add(body, box(0.06, S.ch, 0.14), P, sx * (hw - 0.12), cy, S.co - S.cl / 2 + 0.07);
  // truck bed
  if (S === SHAPE.van) {   // tall cargo box behind the cab, with a company stripe and rear doors
    const cargoL = S.l - S.cl - 0.55, cz = -hl + cargoL / 2 + 0.02, top = y0 + S.bh + S.ch + 0.12;
    add(body, box(S.w, S.ch + 0.12, cargoL), P, 0, y0 + S.bh + (S.ch + 0.12) / 2, cz);
    for (const sx of [-1, 1]) add(body, box(0.03, 0.32, cargoL * 0.86), flat(0xf2a20c), sx * (hw + 0.005), y0 + S.bh + 0.38, cz);
    add(body, box(0.03, S.ch, 0.03), flat(0x333333), 0, y0 + S.bh + S.ch / 2, -hl - 0.01);
    add(body, box(S.w - 0.12, 0.05, cargoL - 0.1), P, 0, top + 0.02, cz);
  }
  if (S === SHAPE.truck) { add(body, box(S.w, 0.5, 2.2), P, 0, y0 + S.bh + 0.25, -hl + 1.1); add(body, box(S.w - 0.24, 0.48, 2.0), flat(0x222222), 0, y0 + S.bh + 0.27, -hl + 1.1); }
  // spoiler on sports/super
  if (/sports|super/.test(model(modelId)?.body)) { add(body, box(S.w - 0.2, 0.05, 0.32), P, 0, y0 + S.bh + 0.32, -hl + 0.22); for (const sx of [-0.6, 0.6]) add(body, box(0.05, 0.3, 0.08), flat(0x111111), sx, y0 + S.bh + 0.16, -hl + 0.25); }
  // grille, lights, mirrors, plate
  add(body, box(S.w * 0.5, 0.18, 0.04), chrome(0x2a2a2a), 0, y0 + S.bh * 0.55, hl + 0.01);
  const head = flat(0xfff6d8, { emissive: 0xfff2c0, emissiveIntensity: 0.6 }), tail = flat(0x8a0c12, { emissive: 0x7a0000, emissiveIntensity: 0.5 });
  for (const sx of [-1, 1]) { add(body, box(0.42, 0.14, 0.05), head, sx * (hw - 0.32), y0 + S.bh * 0.72, hl + 0.01); add(body, box(0.42, 0.12, 0.05), tail, sx * (hw - 0.3), y0 + S.bh * 0.72, -hl - 0.01); add(body, box(0.16, 0.1, 0.22), P, sx * (hw + 0.06), y0 + S.bh + 0.08, S.co + S.cl / 2 - 0.2); }
  add(body, box(0.5, 0.12, 0.02), flat(0xf2f2f2), 0, y0 + 0.28, -hl - 0.04);
  // wheels: tyre + rim, poking swangas if fitted
  const wheels = [], tyre = new THREE.CylinderGeometry(S.wr, S.wr, 0.28, 18); tyre.rotateZ(Math.PI / 2);
  const rimG = new THREE.CylinderGeometry(S.wr * 0.66, S.wr * 0.66, 0.3, 12); rimG.rotateZ(Math.PI / 2);
  const rimM = chrome(new THREE.Color(mods.rims || (opts.rims ?? '#bfbfbf')).getHex());
  const ax = hl - Math.max(0.75, S.l * 0.18);
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const wg = new THREE.Group(); wg.position.set(sx * (hw - 0.1), S.wr, sz * ax);
    add(wg, tyre, flat(0x111111), 0, 0, 0); add(wg, rimG, rimM, 0, 0, 0);
    if (mods.swangas) { const el = new THREE.CylinderGeometry(0.05, S.wr * 0.5, 0.55, 10); el.rotateZ(-sx * Math.PI / 2); add(wg, el, chrome(0xe8e8e8), sx * 0.38, 0, 0); }
    wg.userData.front = sz > 0; g.add(wg); wheels.push(wg);
  }
  if (mods.neon) { const n = new THREE.Mesh(new THREE.PlaneGeometry(S.w + 0.4, S.l + 0.3), new THREE.MeshBasicMaterial({ color: mods.neon, transparent: true, opacity: 0.55 })); n.rotation.x = -Math.PI / 2; n.position.y = 0.05; g.add(n); }
  // soft contact shadow
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(S.w + 0.3, S.l + 0.3), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; g.add(sh);
  g.userData = { wheels, body, shape: S, headMat: head, smoke: null };
  return g;
}

// Arcade car physics. world: { resolve(x,z,r), carHits?(x,z,r) -> {x,z,hit} } ; input: { throttle -1..1, steer -1..1, handbrake }
export class Vehicle {
  constructor(car, stats, mesh) {
    this.car = car; this.stats = stats; this.mesh = mesh; this.S = mesh.userData.shape;
    this.x = 0; this.z = 0; this.ry = 0; this.v = 0; this.steer = 0; this.drift = 0; this.lastHit = 0; this.spin = 0;
  }
  place(x, z, ry) { this.x = x; this.z = z; this.ry = ry; this.v = 0; this.sync(0); }
  get speedKmh() { return Math.abs(this.v) * 3.6; }
  update(dt, ctl, world) {
    const st = this.stats, out = { hit: 0, moved: 0 };
    let thr = ctl.throttle || 0; if (this.car.fuel <= 0 || this.car.wrecked) thr = Math.min(0, thr) * (this.car.wrecked ? 0 : 1);
    // accelerate / brake / reverse
    if (thr > 0.05) { if (this.v < -0.3) this.v += st.brake * dt; else this.v += st.accel * thr * Math.max(0.05, 1 - this.v / st.top) * dt; }
    else if (thr < -0.05) { if (this.v > 0.3) this.v -= st.brake * -thr * dt; else this.v = Math.max(-st.top * 0.28, this.v + st.accel * 0.6 * thr * dt); }
    else this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), (1.2 + 0.012 * this.v * this.v) * dt);   // rolling resistance + drag
    if (ctl.handbrake) this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), st.brake * 0.7 * dt);
    // steering: less lock at speed; grip limits the turn rate
    const lock = 0.62 * (1 - Math.min(0.6, Math.abs(this.v) / (st.top * 1.4)));
    this.steer += ((ctl.steer || 0) * lock - this.steer) * Math.min(1, dt * 6);
    const wb = this.S.l * 0.62;
    let yawRate = this.v * Math.tan(this.steer) / wb;
    const maxYaw = 0.9 + st.handling * 2.2 + (ctl.handbrake ? 1.2 : 0); yawRate = Math.max(-maxYaw, Math.min(maxYaw, yawRate));
    this.drift += ((ctl.handbrake && Math.abs(this.v) > 6 ? Math.sign(this.steer) * 0.35 : 0) - this.drift) * Math.min(1, dt * 3);
    this.ry += yawRate * dt;
    const fx = Math.sin(this.ry + this.drift), fz = Math.cos(this.ry + this.drift);
    let nx = this.x + fx * this.v * dt, nz = this.z + fz * this.v * dt;
    // collision: two circles (front and back) against buildings, then traffic
    const r = this.S.w * 0.55, off = this.S.l * 0.5 - r * 0.8, hx = Math.sin(this.ry), hz = Math.cos(this.ry);
    let cx = 0, cz = 0, hit = false;
    for (const s of [1, -1]) {
      const px = nx + hx * off * s, pz = nz + hz * off * s;
      const q = world.resolve(px, pz, r); if (Math.abs(q.x - px) + Math.abs(q.z - pz) > 1e-4) { hit = true; cx += q.x - px; cz += q.z - pz; }
      if (world.carHits) { const t = world.carHits(px, pz, r); if (t.hit) { hit = true; cx += t.x - px; cz += t.z - pz; out.traffic = true; } }
    }
    if (hit) {
      nx += cx; nz += cz;
      const impact = Math.abs(this.v); if (impact > 2 && performance.now() - this.lastHit > 350) { out.hit = impact; this.lastHit = performance.now(); }
      this.v *= -0.25;
    }
    out.moved = Math.hypot(nx - this.x, nz - this.z); this.x = nx; this.z = nz;
    this.sync(dt);
    return out;
  }
  sync(dt) {
    const m = this.mesh; m.position.set(this.x, 0, this.z); m.rotation.y = this.ry;
    this.spin += this.v * dt / this.S.wr;
    for (const w of m.userData.wheels) { w.children.forEach((c) => { c.rotation.x = this.spin; }); w.rotation.y = w.userData.front ? this.steer : 0; }
    m.userData.body.rotation.z = -this.steer * Math.min(1, Math.abs(this.v) / 25) * 0.06;   // body roll
  }
  // Where the driver gets out (left side).
  exitPoint() { return { x: this.x - Math.cos(this.ry) * (this.S.w / 2 + 0.9), z: this.z + Math.sin(this.ry) * (this.S.w / 2 + 0.9) }; }
}
