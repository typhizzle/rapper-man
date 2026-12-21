// Orbiting third-person camera that follows the player and pulls in when a building is behind it.
import * as THREE from 'three';
import { input } from './input.js';

export class FollowCamera {
  constructor(camera) { this.cam = camera; this.yaw = Math.PI; this.pitch = 0.32; this.dist = 5.5; this.cur = 5.5; this.target = new THREE.Vector3(); this.invertY = false; this.sens = 1; }
  snap(pos, yaw) { this.yaw = yaw; this.target.set(pos.x, pos.y + 1.6, pos.z); this.update(0, pos, null, true); }
  update(dt, pos, world, instant = false, { minDist = 2, maxDist = 12, side = 0, height = 1.55 } = {}) {
    this.yaw -= input.look.x * this.sens;
    this.pitch += input.look.y * this.sens * (this.invertY ? -1 : 1);
    this.pitch = Math.max(-0.35, Math.min(1.25, this.pitch));
    this.dist = Math.max(minDist, Math.min(maxDist, this.dist + input.zoom * 0.6));
    this.side = (this.side || 0) + (side - (this.side || 0)) * Math.min(1, dt * 10);
    const t = new THREE.Vector3(pos.x + Math.cos(this.yaw) * this.side, pos.y + height, pos.z - Math.sin(this.yaw) * this.side);
    this.target.lerp(t, instant ? 1 : Math.min(1, dt * 12));
    // pull the camera in if a wall is in the way
    let want = this.dist;
    if (world && world.blocked) {
      for (let d = 0.8; d <= this.dist; d += 0.5) {
        const x = this.target.x + Math.sin(this.yaw) * Math.cos(this.pitch) * d, z = this.target.z + Math.cos(this.yaw) * Math.cos(this.pitch) * d;
        if (world.blocked(x, z)) { want = Math.max(1.0, d - 0.6); break; }
      }
    }
    if (world && world.maxCam) want = Math.min(want, world.maxCam(this.target, this.yaw, this.pitch));
    this.cur += (want - this.cur) * (instant ? 1 : Math.min(1, dt * (want < this.cur ? 18 : 4)));
    const c = this.cur;
    this.cam.position.set(this.target.x + Math.sin(this.yaw) * Math.cos(this.pitch) * c, this.target.y + Math.sin(this.pitch) * c, this.target.z + Math.cos(this.yaw) * Math.cos(this.pitch) * c);
    if (this.cam.position.y < 0.3) this.cam.position.y = 0.3;
    this.cam.lookAt(this.target);
  }
}
