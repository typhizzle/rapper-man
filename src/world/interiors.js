// Enterable interiors. Each is its own little scene area with walls, furniture, colliders and interaction points.
import * as THREE from 'three';
import { HOMES } from '../data/housing.js';
import { buildAvatar } from '../character/avatar.js';
import { defaultAppearance } from '../core/state.js';

export function room(w, d, h, floor, wall) {
  const g = new THREE.Group();
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ color: floor })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; g.add(fl);
  const ce = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ color: 0xf0ebe2 })); ce.rotation.x = Math.PI / 2; ce.position.y = h; g.add(ce);
  const wm = new THREE.MeshLambertMaterial({ color: wall }); // front side only: walls between camera and player become see-through
  for (const [x, z, ry, len] of [[0, -d / 2, 0, w], [0, d / 2, Math.PI, w], [-w / 2, 0, Math.PI / 2, d], [w / 2, 0, -Math.PI / 2, d]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, h), wm); m.position.set(x, h / 2, z); m.rotation.y = ry; m.receiveShadow = true; g.add(m);
  }
  return g;
}
export function boxMesh(g, w, h, d, color, x, y, z, solidList) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color })); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; g.add(m);
  if (solidList) solidList.push({ x0: x - w / 2, z0: z - d / 2, x1: x + w / 2, z1: z + d / 2 });
  return m;
}
export function makeResolver(w, d, solids) {
  return (x, z, r) => {
    for (const c of solids) {
      const px = Math.max(c.x0, Math.min(x, c.x1)), pz = Math.max(c.z0, Math.min(z, c.z1));
      const dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-8) { const dd = Math.sqrt(d2); x += (dx / dd) * (r - dd); z += (dz / dd) * (r - dd); }
    }
    x = Math.max(-w / 2 + r, Math.min(w / 2 - r, x)); z = Math.max(-d / 2 + r, Math.min(d / 2 - r, z));
    return { x, z };
  };
}

// Bigger bought places: room size and finish by property type.
const PROP_ROOM = {
  condo:     { W: 13, D: 10, H: 3.0, floor: 0x6e6a66, wall: 0xe6e2dc },
  house:     { W: 15, D: 11, H: 2.9, floor: 0x8a6a4a, wall: 0xdccfb8 },
  bighouse:  { W: 18, D: 13, H: 3.2, floor: 0x7a5a3c, wall: 0xe8dcc6 },
  penthouse: { W: 20, D: 14, H: 3.6, floor: 0x2c2c30, wall: 0xf0eeea, glass: true },
  mansion:   { W: 24, D: 16, H: 4.2, floor: 0xd8d0c4, wall: 0xf4efe6 },
  estate:    { W: 28, D: 18, H: 4.6, floor: 0xe4dccf, wall: 0xf8f3ea },
};
export function buildHomeInterior(homeType, ownsGear = false, opts = {}) {
  const pr = PROP_ROOM[homeType];
  const home = HOMES[homeType] || { name: opts.name || 'Home', rooms: 'house', studioGear: false };
  const big = !!pr || home.rooms === 'house';
  const W = pr ? pr.W : big ? 14 : 10, D = pr ? pr.D : big ? 10 : 8, H = pr ? pr.H : 2.8;
  const g = room(W, D, H, pr ? pr.floor : big ? 0x8a6a4a : 0x9c8a74, pr ? pr.wall : big ? 0xd9cdb8 : 0xcfc4b0);
  const solids = [], points = [];
  // bed
  boxMesh(g, 2, 0.5, 2.3, 0x5a3a2a, -W / 2 + 1.2, 0, -D / 2 + 1.4, solids);
  boxMesh(g, 1.9, 0.18, 2.2, 0xe8e4dc, -W / 2 + 1.2, 0.5, -D / 2 + 1.4);
  boxMesh(g, 0.7, 0.14, 0.4, 0xffffff, -W / 2 + 1.2, 0.68, -D / 2 + 0.5);
  points.push({ kind: 'sleep', x: -W / 2 + 2.6, z: -D / 2 + 1.4, label: 'Sleep until morning' });
  // wardrobe + mirror
  boxMesh(g, 1.6, 2.1, 0.6, 0x6b4a32, W / 2 - 1.2, 0, -D / 2 + 0.35, solids);
  const mir = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.5), new THREE.MeshLambertMaterial({ color: 0xbfd6e0, emissive: 0x223038 })); mir.position.set(W / 2 - 2.4, 1.2, -D / 2 + 0.02); g.add(mir);
  points.push({ kind: 'wardrobe', x: W / 2 - 1.8, z: -D / 2 + 1.3, label: 'Change your look' });
  // kitchen corner: fridge + counter
  boxMesh(g, 0.8, 1.8, 0.7, 0xe6e6e6, W / 2 - 0.5, 0, D / 2 - 2.6, solids);
  boxMesh(g, 0.7, 0.9, 1.6, 0x7a6a58, W / 2 - 0.45, 0, D / 2 - 1.2, solids);
  points.push({ kind: 'fridge', x: W / 2 - 1.5, z: D / 2 - 2.6, label: 'Fridge: eat something' });
  // couch + TV
  boxMesh(g, 2.2, 0.45, 0.9, 0x3b4a6b, -0.5, 0, 0.6, solids);
  boxMesh(g, 2.2, 0.5, 0.25, 0x34425f, -0.5, 0.45, 1.0);
  boxMesh(g, 1.4, 0.5, 0.4, 0x2a2a2a, -0.5, 0, -1.6, solids);
  const tv = boxMesh(g, 1.3, 0.75, 0.06, 0x0a0a0a, -0.5, 0.6, -1.6); tv.material = new THREE.MeshLambertMaterial({ color: 0x0a0a0a, emissive: 0x1a2a4a });
  // rug
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), new THREE.MeshLambertMaterial({ color: 0x8a2b2b })); rug.rotation.x = -Math.PI / 2; rug.position.set(-0.5, 0.01, -0.5); g.add(rug);
  // writing desk (always); recording gear on it once you own some
  const gear = home.studioGear || ownsGear;
  boxMesh(g, 1.6, 0.75, 0.7, 0x2b2b2b, -W / 2 + 1, 0, D / 2 - 1.2, solids);
  boxMesh(g, 0.3, 0.02, 0.22, 0xf4efe4, -W / 2 + 0.7, 0.75, D / 2 - 1.2);              // notebook
  if (gear) {
    boxMesh(g, 0.5, 0.03, 0.35, 0x9a9a9a, -W / 2 + 1, 0.75, D / 2 - 1.2);            // laptop
    boxMesh(g, 0.25, 0.08, 0.15, 0xc8102e, -W / 2 + 1.5, 0.75, D / 2 - 1.1);          // audio interface
    boxMesh(g, 0.04, 1.5, 0.04, 0x111111, -W / 2 + 2.4, 0, D / 2 - 1.6);              // mic stand
    const mic = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.1, 3, 8), new THREE.MeshLambertMaterial({ color: 0x777777 })); mic.position.set(-W / 2 + 2.4, 1.6, D / 2 - 1.6); g.add(mic);
    for (const s of [-1, 1]) boxMesh(g, 0.2, 0.3, 0.2, 0x151515, -W / 2 + 1 + s * 0.65, 0.75, D / 2 - 1.35);
  }
  points.push({ kind: 'homestudio', x: -W / 2 + 1.2, z: D / 2 - 2.2, label: gear ? 'Home recording setup' : 'Desk: write songs' });
  if (big) { // extra furniture for houses: dining table, shelf
    boxMesh(g, 1.6, 0.75, 1, 0x7a5a3a, 3, 0, 2, solids);
    boxMesh(g, 0.4, 1.8, 1.6, 0x5a4030, -W / 2 + 0.25, 0, 0.5, solids);
  }
  if (pr) addFurniture(g, W, D, H, opts.furniture || [], solids, points, pr);
  // exit door
  const door = boxMesh(g, 1.1, 2.2, 0.08, 0x6b2d1f, 0, 0, D / 2 - 0.05);
  points.push({ kind: 'exit', x: 0, z: D / 2 - 0.9, label: 'Go outside' });
  const light = new THREE.PointLight(0xffe2b8, pr ? 10 + W : 14, pr ? W * 1.4 : 16, 1.6); light.position.set(0, H - 0.3, 0); g.add(light);
  if (pr && W > 16) for (const sx of [-1, 1]) { const l2 = new THREE.PointLight(0xfff0d8, 10, W, 1.6); l2.position.set(sx * W / 4, H - 0.3, 0); g.add(l2); }
  return { group: g, resolve: makeResolver(W, D, solids), points, spawn: { x: 0, z: D / 2 - 1.6, ry: Math.PI }, name: opts.name || home.name, size: [W, D, H] };
}

// Furniture the player bought shows up in fixed spots in owned homes.
function addFurniture(g, W, D, H, f, solids, points, pr) {
  const has = (id) => f.includes(id);
  if (pr.glass) { const gl = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.8, H * 0.75), new THREE.MeshLambertMaterial({ color: 0x7fb0d8, emissive: 0x1a3048 })); gl.position.set(0, H * 0.45, -D / 2 + 0.02); g.add(gl); }
  if (has('couch')) { boxMesh(g, 3, 0.45, 1, 0x2a1a12, W / 2 - 3, 0, 1, solids); boxMesh(g, 3, 0.55, 0.3, 0x24160f, W / 2 - 3, 0.45, 1.4); points.push({ kind: 'relax', x: W / 2 - 3, z: 2.3, label: 'Relax on the couch' }); }
  if (has('bigtv')) { const tv = boxMesh(g, 2.4, 1.35, 0.08, 0x050505, W / 2 - 3, 0.7, -1.4); tv.material = new THREE.MeshLambertMaterial({ color: 0x050505, emissive: 0x1a3a6a }); }
  if (has('console')) { boxMesh(g, 0.5, 0.12, 0.35, 0x111111, W / 2 - 3, 0.55, -1.25); points.push({ kind: 'relax', x: W / 2 - 4.6, z: -0.4, label: 'Play video games' }); }
  if (has('art')) for (const [x, c] of [[-W / 4, 0xd8463a], [W / 4, 0x2a6ad8]]) { const a = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.1), new THREE.MeshLambertMaterial({ color: c })); a.position.set(x, 1.7, D / 2 - 0.03); a.rotation.y = Math.PI; g.add(a); }
  if (has('plants')) for (const [x, z] of [[-W / 2 + 0.5, D / 2 - 0.5], [W / 2 - 0.5, D / 2 - 0.5], [W / 2 - 0.5, -D / 2 + 1.5]]) { boxMesh(g, 0.4, 0.4, 0.4, 0x6b4a32, x, 0, z, solids); const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshLambertMaterial({ color: 0x2f8a3a })); leaf.position.set(x, 0.85, z); g.add(leaf); }
  if (has('platinum')) for (let i = 0; i < 4; i++) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshLambertMaterial({ color: i % 2 ? 0xd8d8e0 : 0xe8c23a, emissive: 0x302810 })); pl.position.set(-W / 2 + 0.03, 1.6, -2 + i * 0.8); pl.rotation.y = Math.PI / 2; g.add(pl); }
  if (has('booth')) { boxMesh(g, 1.6, 2.2, 1.6, 0x3a3a44, -W / 2 + 4, 0, D / 2 - 1.2, solids); }
  if (has('prostudio')) { boxMesh(g, 3, 0.9, 1, 0x1a1a1a, -W / 2 + 4.5, 0, -D / 2 + 1.2, solids); for (let k = 0; k < 8; k++) boxMesh(g, 0.2, 0.04, 0.2, [0xff3a3a, 0x3aff7a, 0xffd23a][k % 3], -W / 2 + 3.3 + k * 0.33, 0.9, -D / 2 + 1.2); for (const sx of [-1.8, 1.8]) boxMesh(g, 0.5, 1.4, 0.5, 0x0c0c0c, -W / 2 + 4.5 + sx, 0, -D / 2 + 0.7, solids); points.push({ kind: 'homestudio', x: -W / 2 + 4.5, z: -D / 2 + 2.3, label: 'Pro studio room' }); }
  if (has('pooltable')) { boxMesh(g, 2.4, 0.8, 1.3, 0x4a2a14, 2, 0, D / 2 - 3, solids); boxMesh(g, 2.2, 0.03, 1.1, 0x1a6a3a, 2, 0.8, D / 2 - 3); points.push({ kind: 'relax', x: 2, z: D / 2 - 1.8, label: 'Shoot pool' }); }
  if (has('jacuzzi')) { boxMesh(g, 2.6, 0.7, 2.6, 0xd8d8d8, -W / 2 + 2, 0, -1.5, solids); const w = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), new THREE.MeshLambertMaterial({ color: 0x3ac8e8, emissive: 0x0a4a6a })); w.rotation.x = -Math.PI / 2; w.position.set(-W / 2 + 2, 0.66, -1.5); g.add(w); points.push({ kind: 'relax', x: -W / 2 + 3.8, z: -1.5, label: 'Get in the jacuzzi' }); }
  if (has('chandelier')) { const ch = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), new THREE.MeshLambertMaterial({ color: 0xfff8e0, emissive: 0x8a7a40 })); ch.position.set(0, H - 0.9, 0); g.add(ch); const l = new THREE.PointLight(0xfff0c0, 14, W, 1.4); l.position.set(0, H - 1.2, 0); g.add(l); }
  // big homes always have a dining table and an extra sofa so they never feel empty
  boxMesh(g, 2.4, 0.75, 1.2, 0x5a3a24, 0, 0, -D / 2 + 2, solids);
}

export function buildStoreInterior(storeId) {
  const W = 12, D = 10, H = 3.2;
  const g = room(W, D, H, 0xd8d4cc, 0xeeeae2);
  const solids = [], points = [];
  const colors = [0xd84a3a, 0x3a7ad8, 0xe8c23a, 0x3ab86a, 0xa04ad8];
  for (let i = 0; i < 3; i++) {
    const x = -3 + i * 3;
    boxMesh(g, 1, 1.7, 5, 0x9a9a9a, x, 0, -0.5, solids);
    for (let s = 0; s < 3; s++) for (let k = 0; k < 6; k++) boxMesh(g, 1.06, 0.22, 0.5, colors[(i + s + k) % colors.length], x, 0.35 + s * 0.5, -2.6 + k * 0.85);
  }
  boxMesh(g, 3, 1, 0.8, 0x6b4a32, 3.8, 0, 3, solids);
  boxMesh(g, 0.4, 0.3, 0.3, 0x111111, 3.2, 1, 3);
  const clerk = buildAvatar({ ...defaultAppearance(), skin: '#6f4125', hair: 'buzz', top: 'tee', topColor: '#c8102e', bottomColor: '#222222', height: 172 }, { shadows: true });
  clerk.position.set(3.8, 0, 3.9); clerk.rotation.y = Math.PI; g.add(clerk);
  points.push({ kind: 'shop', x: 3.8, z: 1.9, label: 'Buy food & drinks' });
  boxMesh(g, 1.2, 2.2, 0.08, 0x2f6fd0, 0, 0, D / 2 - 0.05);
  points.push({ kind: 'exit', x: 0, z: D / 2 - 0.9, label: 'Leave store' });
  const light = new THREE.PointLight(0xffffff, 18, 18, 1.5); light.position.set(0, H - 0.3, 0); g.add(light);
  return { group: g, resolve: makeResolver(W, D, solids), points, spawn: { x: 0, z: D / 2 - 1.4, ry: Math.PI }, name: '24/7 Corner Store', size: [W, D, H], clerk };
}

export const STORE_ITEMS = [
  { id: 'snacks', name: 'Chips & a soda', price: 4, hunger: 15, energy: 3 },
  { id: 'meals', name: 'Hot meal (deli counter)', price: 11, hunger: 45, energy: 5 },
  { id: 'drinks', name: 'Energy drink', price: 3, hunger: 0, energy: 22 },
];
