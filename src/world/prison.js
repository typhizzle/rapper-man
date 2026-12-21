// State prison: your cell (bed, desk to write lyrics), the cell-block phone, the kitchen job,
// the yard (weights, other inmates) and the release desk.
import * as THREE from 'three';
import { room, boxMesh, makeResolver } from './interiors.js';
import { buildAvatar } from '../character/avatar.js';
import { defaultAppearance } from '../core/state.js';
import { Rng } from '../core/rng.js';

export function buildPrisonInterior(seed = 'p') {
  const W = 22, D = 16, H = 4;
  const g = room(W, D, H, 0x8a8a84, 0xb9b6ac);
  const solids = [], points = [], people = [];
  // cell block along the back wall: four cells with bars, yours on the left
  for (let i = 0; i < 4; i++) {
    const x = -8 + i * 4;
    boxMesh(g, 0.2, H, 4, 0x9e9b92, x - 2, 0, -6, solids); if (i === 3) boxMesh(g, 0.2, H, 4, 0x9e9b92, x + 2, 0, -6, solids);
    for (let b = 0; b < 9; b++) if (!(i === 0 && b >= 3 && b <= 5)) boxMesh(g, 0.05, H, 0.05, 0x3a3a3a, x - 1.8 + b * 0.45, 0, -4, b % 2 ? null : solids);
    boxMesh(g, 0.9, 0.45, 2, 0xd9d4c8, x - 1.4, 0, -6.8, solids);  // bunk
    boxMesh(g, 0.92, 0.12, 2, 0x5a6b8a, x - 1.4, 0.45, -6.8);       // blanket
    boxMesh(g, 0.5, 0.45, 0.5, 0xeeeeee, x + 1.4, 0, -7.4);          // toilet
  }
  boxMesh(g, 1, 0.75, 0.6, 0x7a5a3a, -7.2, 0, -7.4, solids);           // your desk
  boxMesh(g, 0.5, 0.02, 0.35, 0xf6efe6, -7.2, 0.76, -7.35);
  points.push({ kind: 'p_sleep', x: -9.4, z: -5.4, label: 'Sleep on your bunk' });
  points.push({ kind: 'p_write', x: -7.2, z: -6.6, label: 'Write lyrics at your desk' });
  // phone, kitchen pass, release desk, yard
  boxMesh(g, 0.6, 1.8, 0.3, 0x2a2a2a, 3, 0, D / 2 - 0.2); boxMesh(g, 0.2, 0.35, 0.12, 0x111111, 3, 1.3, D / 2 - 0.4);
  points.push({ kind: 'p_phone', x: 3, z: D / 2 - 1.2, label: 'Use the phone' });
  boxMesh(g, 4, 1, 0.8, 0xb0b0b0, -6, 0, 4.5, solids);
  points.push({ kind: 'p_work', x: -6, z: 3.4, label: 'Kitchen shift (commissary money)' });
  boxMesh(g, 3, 1.1, 0.8, 0x2f3f5c, 8.5, 0, D / 2 - 1, solids);
  points.push({ kind: 'p_release', x: 8.5, z: D / 2 - 2.2, label: 'Release desk' });
  // yard corner: weights + bench
  boxMesh(g, 6, 0.02, 5, 0x6f6a60, 6.5, 0.01, -0.5);
  boxMesh(g, 1.8, 0.45, 0.4, 0x333333, 6, 0, -1, solids); boxMesh(g, 1.6, 0.06, 0.06, 0xaaaaaa, 6, 1.2, -1); for (const s of [-1, 1]) boxMesh(g, 0.08, 0.35, 0.35, 0x111111, 6 + s * 0.8, 1.05, -1);
  points.push({ kind: 'p_yard', x: 6, z: 0.4, label: 'Work out in the yard' });
  points.push({ kind: 'p_serve', x: 0, z: 1, label: 'Do your time (skip ahead)' });
  // inmates + guards
  const r = new Rng('prison' + seed);
  const look = (guard) => { const a = defaultAppearance(); Object.assign(a, { skin: r.pick(['#f1d3b8', '#d9a47c', '#b07a52', '#8a5a3a', '#6f4125', '#4a2b1a']), hair: r.pick(['buzz', 'bald', 'fade', 'braids', 'dreads']), top: guard ? 'jacket' : 'tee', topColor: guard ? '#2b2b2b' : '#e8742a', bottom: 'joggers', bottomColor: guard ? '#2b2b2b' : '#e8742a', shoes: 'slides', shoeColor: '#ffffff', facialHair: r.pick(['none', 'goatee', 'beard', 'stubble']), tattooArms: guard ? 'none' : r.pick(['none', 'both', 'left']), height: 168 + r.int(0, 22), build: r.pick(['athletic', 'heavy', 'average']) }); return a; };
  for (const [x, z, ry, guard] of [[5, -2.5, 0.4, 0], [8, 1.5, -2.2, 0], [-2, 2.5, 1.2, 0], [-9, 5, 0.6, 1], [10, -5, -0.9, 1]]) {
    const av = buildAvatar(look(guard), { shadows: true }); av.position.set(x, 0, z); av.rotation.y = ry; g.add(av); people.push({ avatar: av, x, z, guard: !!guard });
  }
  const light = new THREE.PointLight(0xfff4dd, 30, 40, 1.4); light.position.set(0, H - 0.4, 0); g.add(light);
  const l2 = new THREE.PointLight(0xfff4dd, 18, 25, 1.4); l2.position.set(-7, H - 0.4, -6); g.add(l2);
  return {
    group: g, resolve: makeResolver(W, D, solids), points, spawn: { x: -8, z: -2.5, ry: Math.PI }, name: 'State Prison', size: [W, D, H], decor: people,
    update(dt) { for (const p of people) p.avatar.userData.animate(dt, 0); },
  };
}
