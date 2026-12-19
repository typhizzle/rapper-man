// Ambient traffic: cars drive the road grid on the right-hand lane, turn at intersections, stop for the player and each other.
// (Player-drivable cars arrive with the vehicle phase; these use the same road layout.)
import * as THREE from 'three';
import { N } from '../data/districts.js';
import { roadLine, HALF } from '../world/city.js';
import { mat } from '../character/avatar.js';

const LANE = 3.6;
const COLORS = ['#c8102e', '#f6efe6', '#111111', '#2f5fd0', '#9aa3ad', '#2e8b57', '#f2a20c', '#5b3b6b', '#444a52'];
function carMesh(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.7, 4.3), mat(color)); body.position.y = 0.65; g.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.6, 2.2), mat('#1b2430')); cab.position.set(0, 1.28, -0.2); g.add(cab);
  const wg = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 10); wg.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-0.9, 1.4], [0.9, 1.4], [-0.9, -1.4], [0.9, -1.4]]) { const w = new THREE.Mesh(wg, mat('#151515')); w.position.set(x, 0.36, z); g.add(w); }
  const hl = mat('#fff6d8', { emissive: '#fff2c0' }); for (const x of [-0.6, 0.6]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.05), hl); h.position.set(x, 0.75, 2.16); g.add(h); }
  const tl = mat('#8a0c12', { emissive: '#600000' }); for (const x of [-0.6, 0.6]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.05), tl); h.position.set(x, 0.75, -2.16); g.add(h); }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export class Traffic {
  constructor(scene, max = 14) { this.scene = scene; this.max = max; this.cars = []; }
  setMax(n) { this.max = n; while (this.cars.length > n) this.remove(this.cars[0]); }
  clear() { for (const c of [...this.cars]) this.remove(c); }
  remove(c) { c.mesh.removeFromParent(); this.cars.splice(this.cars.indexOf(c), 1); }
  logical(c) { // world position from lane state
    const line = roadLine(c.line);
    return c.axis === 'x' ? { x: c.t, z: line + LANE * c.dir } : { x: line - LANE * c.dir, z: c.t };
  }
  spawn(px, pz) {
    for (let k = 0; k < 10; k++) {
      const axis = Math.random() < 0.5 ? 'x' : 'z', line = Math.floor(Math.random() * (N + 1)), dir = Math.random() < 0.5 ? 1 : -1;
      const t = (axis === 'x' ? px : pz) + (Math.random() * 2 - 1) * 140;
      const c = { axis, line, dir, t: Math.max(-HALF + 10, Math.min(HALF - 10, t)), speed: 0, max: 9 + Math.random() * 5 };
      const p = this.logical(c); const d = Math.hypot(p.x - px, p.z - pz);
      if (d < 45 || d > 150) continue;
      if (this.cars.some((o) => Math.hypot(o.vx - p.x, o.vz - p.z) < 14)) continue;
      c.mesh = carMesh(COLORS[Math.floor(Math.random() * COLORS.length)]); c.vx = p.x; c.vz = p.z; c.ry = this.heading(c);
      c.next = this.nextCross(c);
      this.scene.add(c.mesh); this.cars.push(c); return;
    }
  }
  heading(c) { return c.axis === 'x' ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (c.dir > 0 ? 0 : Math.PI); }
  nextCross(c) { // index of next cross street ahead
    for (let i = 0; i <= N; i++) { const j = c.dir > 0 ? i : N - i; const v = roadLine(j); if ((v - c.t) * c.dir > 0.5) return j; }
    return -1;
  }
  update(dt, px, pz) {
    for (const c of [...this.cars]) {
      const p = this.logical(c);
      if (Math.hypot(p.x - px, p.z - pz) > 170) { this.remove(c); continue; }
      // obstacle check: player or car ahead in my lane
      const fx = c.axis === 'x' ? c.dir : 0, fz = c.axis === 'z' ? c.dir : 0;
      let clear = true;
      const look = (ox, oz, len, wid) => { const dx = ox - c.vx, dz = oz - c.vz; const a = dx * fx + dz * fz, lat = Math.abs(dx * -fz + dz * fx); return a > 0 && a < len && lat < wid; };
      if (look(px, pz, 9, 2.2)) clear = false;
      for (const o of this.cars) if (o !== c && look(o.vx, o.vz, 9, 1.8)) { clear = false; break; }
      const target = clear ? c.max : 0;
      c.speed += (target - c.speed) * Math.min(1, dt * (clear ? 1.2 : 5));
      c.t += c.dir * c.speed * dt;
      // reached the intersection centre: choose a new direction
      if (c.next >= 0 && (c.t - roadLine(c.next)) * c.dir >= 0) {
        const cross = c.next, here = c.line;
        const opts = [];
        // straight if there is more road
        if (c.dir > 0 ? cross < N : cross > 0) opts.push('s', 's');
        // turning onto the cross street: new axis, new line = cross, travel along old line coord
        if (here < N) opts.push('p'); if (here > 0) opts.push('m');
        const ch = opts[Math.floor(Math.random() * opts.length)];
        if (ch === 'p' || ch === 'm') {
          const newDir = ch === 'p' ? 1 : -1;
          c.axis = c.axis === 'x' ? 'z' : 'x'; c.t = roadLine(here); c.line = cross; c.dir = newDir; c.speed *= 0.5;
        }
        c.next = this.nextCross(c);
        if (c.next < 0) { c.dir *= -1; c.next = this.nextCross(c); }
      }
      const q = this.logical(c);
      c.vx += (q.x - c.vx) * Math.min(1, dt * 4); c.vz += (q.z - c.vz) * Math.min(1, dt * 4);
      const want = this.heading(c); let diff = Math.atan2(Math.sin(want - c.ry), Math.cos(want - c.ry)); c.ry += diff * Math.min(1, dt * 5);
      c.mesh.position.set(c.vx, 0, c.vz); c.mesh.rotation.y = c.ry;
    }
    if (this.cars.length < this.max) this.spawn(px, pz);
  }
  // push a circle out of car rectangles
  push(x, z, r) {
    for (const c of this.cars) {
      const s = Math.sin(c.ry), co = Math.cos(c.ry);
      const dx = x - c.vx, dz = z - c.vz;
      const lx = dx * co - dz * s, lz = dx * s + dz * co; // local (car faces +z)
      const hx = 0.95 + r, hz = 2.15 + r;
      if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
        let nlx = lx, nlz = lz; if (hx - Math.abs(lx) < hz - Math.abs(lz)) nlx = Math.sign(lx || 1) * hx; else nlz = Math.sign(lz || 1) * hz;
        x = c.vx + nlx * co + nlz * s; z = c.vz - nlx * s + nlz * co;
      }
    }
    return { x, z };
  }
}
