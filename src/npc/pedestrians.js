// Pedestrians: a small pool of physical NPCs spawned near the player, walking the sidewalk loops around blocks.
import { buildAvatar } from '../character/avatar.js';
import { citizen, DISTRICT_ORDER, PER_DISTRICT } from './citizens.js';
import { BLOCK, N, PITCH, ROAD, SIZE, blockCenter, GRID, CODE } from '../data/districts.js';
import { CURB } from '../world/city.js';

const L = BLOCK / 2 - 1.6; // sidewalk loop half-size
const PER = 8 * L;
export function loopPos(cx, cz, s) {
  s = ((s % PER) + PER) % PER;
  if (s < 2 * L) return { x: cx - L + s, z: cz - L, dx: 1, dz: 0 };
  s -= 2 * L; if (s < 2 * L) return { x: cx + L, z: cz - L + s, dx: 0, dz: 1 };
  s -= 2 * L; if (s < 2 * L) return { x: cx + L - s, z: cz + L, dx: -1, dz: 0 };
  s -= 2 * L; return { x: cx - L, z: cz + L - s, dx: 0, dz: -1 };
}

export class Pedestrians {
  constructor(scene, cityId, max = 20) { this.scene = scene; this.cityId = cityId; this.max = max; this.list = []; this.seq = 0; }
  setMax(n) { this.max = n; while (this.list.length > n) this.despawn(this.list[0]); }
  clear() { for (const p of [...this.list]) this.despawn(p); }
  despawn(p) { p.avatar.removeFromParent(); this.list.splice(this.list.indexOf(p), 1); }
  spawn(px, pz, near) {
    // pick a block within ~2 blocks of the player
    for (let tries = 0; tries < 12; tries++) {
      const o = -SIZE / 2 + ROAD / 2;
      const pbx = Math.floor((px - o) / PITCH), pbz = Math.floor((pz - o) / PITCH);
      const bx = Math.max(0, Math.min(N - 1, pbx + Math.floor(Math.random() * 5) - 2));
      const bz = Math.max(0, Math.min(N - 1, pbz + Math.floor(Math.random() * 5) - 2));
      const { x: cx, z: cz } = blockCenter(bx, bz);
      const s = Math.random() * PER;
      const lp = loopPos(cx, cz, s);
      const d = Math.hypot(lp.x - px, lp.z - pz);
      if (d > (near ? 85 : 95) || d < (near ? 6 : 30)) continue;
      const district = CODE[GRID[bz][bx]];
      const di = DISTRICT_ORDER.indexOf(district);
      const id = di * PER_DISTRICT + Math.floor(Math.random() * PER_DISTRICT);
      if (this.list.some((p) => p.c.id === id)) continue;
      const c = citizen(this.cityId, id);
      const avatar = buildAvatar(c.appearance, { shadows: false });
      this.scene.add(avatar);
      const p = { c, avatar, cx, cz, s, dir: Math.random() < 0.5 ? 1 : -1, speed: 1.1 + Math.random() * 0.6, state: 'walk', t: 0, x: lp.x, z: lp.z, ry: 0 };
      this.place(p);
      this.list.push(p); return p;
    }
    return null;
  }
  place(p) {
    const lp = loopPos(p.cx, p.cz, p.s);
    const side = 0.9 * p.dir; // keep to one side of the sidewalk
    p.x = lp.x + -lp.dz * side; p.z = lp.z + lp.dx * side;
    p.avatar.position.set(p.x, CURB, p.z);
    if (p.state === 'walk') p.ry = Math.atan2(lp.dx * p.dir, lp.dz * p.dir);
    p.avatar.rotation.y = p.ry;
  }
  update(dt, player, talkingTo) {
    const px = player.x, pz = player.z;
    for (const p of [...this.list]) {
      const d = Math.hypot(p.x - px, p.z - pz);
      if (d > (p.keep ? 160 : 115) && p !== talkingTo) { this.despawn(p); continue; }
      if (p.ext) { p.avatar.visible = d < 110; p.ext(dt, p, d); continue; }
      let speed = 0;
      if (p === talkingTo) { p.ry = Math.atan2(px - p.x, pz - p.z); p.avatar.rotation.y = p.ry; }
      else {
        p.t -= dt;
        if (p.state === 'walk') {
          // stop if the player is right in front
          const lp = loopPos(p.cx, p.cz, p.s);
          const ahead = (px - p.x) * lp.dx * p.dir + (pz - p.z) * lp.dz * p.dir;
          const blocked = d < 1.4 && ahead > 0;
          if (!blocked) { p.s += p.dir * p.speed * dt; speed = p.speed; }
          if (p.t <= 0) { p.t = 6 + Math.random() * 18; if (Math.random() < 0.18) { p.state = 'idle'; p.t = 2 + Math.random() * 4; } }
          // at corners, sometimes switch to the neighbouring block (crossing the street)
          this.place(p);
        } else if (p.t <= 0) { p.state = 'walk'; p.t = 8 + Math.random() * 12; if (Math.random() < 0.3) p.dir *= -1; }
      }
      // only animate people near the camera (cheap LOD)
      p.avatar.visible = d < 95;
      if (d < 60) p.avatar.userData.animate(dt, speed);
    }
    let guard = 0;
    while (this.list.filter((q) => !q.free).length < this.max && guard++ < 3) this.spawn(px, pz, this.list.length < this.max / 2);
  }
  // A free-moving NPC (police, gang members, bodyguards...) driven by its own ext(dt, p, dist) function.
  addFree(c, x, z, opts = {}) {
    const avatar = buildAvatar(c.appearance, { shadows: false }); this.scene.add(avatar);
    const p = { c, avatar, x, z, ry: opts.ry || 0, cx: 0, cz: 0, s: 0, dir: 1, speed: 0, state: 'free', t: 0, free: true, ...opts };
    avatar.position.set(x, CURB, z); avatar.rotation.y = p.ry; this.list.push(p); return p;
  }
  nearest(px, pz, maxD = 2.4) {
    let best = null, bd = maxD;
    for (const p of this.list) {
      if (p.state === 'dead' || p.state === 'down' || p.hostile || p.cop) continue; const d = Math.hypot(p.x - px, p.z - pz); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  // keep the player from walking through people
  push(x, z, r) {
    for (const p of this.list) { if (p.state === 'dead' || p.state === 'down') continue; const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), m = r + 0.3; if (d < m && d > 1e-4) { x = p.x + (dx / d) * m; z = p.z + (dz / d) * m; } }
    return { x, z };
  }
}
