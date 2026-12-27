// Third-person on-foot movement with collision, kerb steps, jumping and sprinting.
import * as THREE from 'three';
import { input } from './input.js';

// metres per second
export const SPEED = { walk: 6.5, run: 14, walkIn: 4.5, runIn: 7.5, tired: 10, tiredIn: 6 };   // In = inside a building

export class PlayerController {
  constructor(avatar) {
    this.avatar = avatar; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.rotY = 0; this.vy = 0; this.grounded = true;
    this.speed = 0; this.radius = 0.38;
  }
  setAvatar(a) { const p = this.avatar.parent; if (p) { p.remove(this.avatar); p.add(a); } this.avatar = a; this.sync(); }
  place(x, y, z, ry = 0) { this.pos.set(x, y, z); this.rotY = ry; this.vy = 0; this.vel.set(0, 0, 0); this.sync(); }
  sync() { this.avatar.position.copy(this.pos); this.avatar.rotation.y = this.rotY; }
  // world: { resolve(x,z,r), groundY(x,z) }, camYaw: camera yaw so input is camera-relative
  update(dt, world, camYaw, { canSprint = true, frozen = false, inside = false } = {}) {
    let mx = frozen ? 0 : input.move.x, my = frozen ? 0 : input.move.y;
    const run = input.sprint;   // out of energy (canSprint false) you still run, just slower
    const target = (inside ? (run ? (canSprint ? SPEED.runIn : SPEED.tiredIn) : SPEED.walkIn) : (run ? (canSprint ? SPEED.run : SPEED.tired) : SPEED.walk)) * Math.min(1, Math.hypot(mx, my));
    // camera-relative direction: forward = away from camera
    const fwdX = -Math.sin(camYaw), fwdZ = -Math.cos(camYaw);
    const rightX = -fwdZ, rightZ = fwdX;
    let dx = fwdX * my + rightX * mx, dz = fwdZ * my + rightZ * mx;
    const dl = Math.hypot(dx, dz); if (dl > 0) { dx /= dl; dz /= dl; }
    const accel = this.grounded ? 14 : 4;
    this.vel.x += (dx * target - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (dz * target - this.vel.z) * Math.min(1, accel * dt);
    if (dl > 0.01) {
      const want = Math.atan2(dx, dz);
      let diff = want - this.rotY; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.rotY += diff * Math.min(1, 12 * dt);
    }
    if (!frozen && this.grounded && input.pressed.has('jump')) { this.vy = 4.6; this.grounded = false; }
    // small steps, so a fast run on a slow phone can't skip through a wall
    const x0 = this.pos.x, z0 = this.pos.z, n = Math.max(1, Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / 0.25));
    for (let i = 0; i < n; i++) { const r = world.resolve(this.pos.x + this.vel.x * dt / n, this.pos.z + this.vel.z * dt / n, this.radius); this.pos.x = r.x; this.pos.z = r.z; }
    const moved = Math.hypot(this.pos.x - x0, this.pos.z - z0);
    const gy = world.groundY(this.pos.x, this.pos.z);
    this.vy -= 13 * dt; this.pos.y += this.vy * dt;
    if (this.pos.y <= gy) { this.pos.y = gy; this.vy = 0; this.grounded = true; }
    else if (this.pos.y - gy < 0.2 && this.vy <= 0 && this.grounded) { this.pos.y = gy; this.vy = 0; } // step down off kerb
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.sync();
    this.avatar.userData.animate(dt, this.grounded ? this.speed : 0, run && this.speed > 4);
    return moved;
  }
}
