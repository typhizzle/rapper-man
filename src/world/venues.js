// 3D venue interiors: nightclub (dance floor, DJ, VIP balcony), bar, strip club, restaurant,
// house party and a mansion for celebrity parties. Moving coloured lights, a crowd that dances or
// hangs out, and interaction points. Crowd members are real citizens/artists you can talk to.
import { defaultAppearance } from '../core/state.js';
import * as THREE from 'three';
import { room, boxMesh, makeResolver } from './interiors.js';
import { buildAvatar } from '../character/avatar.js';
import { Rng } from '../core/rng.js';

const LAYOUT = {
  club:       { W: 24, D: 18, H: 6,   floor: 0x15101c, wall: 0x1c1226, light: 0x6a3bd8 },
  bar:        { W: 14, D: 10, H: 3.4, floor: 0x4a3426, wall: 0x5a3e2c, light: 0xffb36b },
  stripclub:  { W: 18, D: 14, H: 4.5, floor: 0x1a0f18, wall: 0x2a1024, light: 0xff3fa4 },
  restaurant: { W: 16, D: 12, H: 4,   floor: 0x6a4a34, wall: 0xe8dcc8, light: 0xffe2b8 },
  houseparty: { W: 15, D: 11, H: 2.9, floor: 0x7a5a3e, wall: 0xc9b99e, light: 0x5ad1ff },
  celebparty: { W: 26, D: 18, H: 6,   floor: 0xe8e2d6, wall: 0xf4efe6, light: 0xffd88a },
};
function emissiveBox(g, w, h, d, color, x, y, z, intensity = 1) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: 0x111111, emissive: color, emissiveIntensity: intensity }));
  m.position.set(x, y + h / 2, z); g.add(m); return m;
}

export function buildVenueInterior(kind, crowd, opts = {}) {
  const L = LAYOUT[kind], { W, D, H } = L;
  const g = room(W, D, H, L.floor, L.wall);
  const solids = [], points = [], anim = [], spots = { dance: [], stand: [], sit: [] };
  const r = new Rng('venue:' + kind);
  // Ambient + mood lighting
  const amb = new THREE.AmbientLight(L.light, kind === 'restaurant' || kind === 'celebparty' ? 0.9 : 0.35); g.add(amb);
  const party = kind === 'club' || kind === 'stripclub' || kind === 'houseparty' || kind === 'celebparty';

  if (kind === 'club') {
    // Light-up dance floor
    const tiles = [];
    for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { const t = emissiveBox(g, 1.15, 0.05, 1.15, 0x000000, -4.2 + i * 1.2, 0, -2.5 + j * 1.2, 1); tiles.push(t); spots.dance.push([-4.2 + i * 1.2, -2.5 + j * 1.2]); }
    anim.push((t) => tiles.forEach((m, k) => { const h = (t * 0.15 + (k % 8) * 0.07 + Math.floor(k / 8) * 0.11) % 1; m.material.emissive.setHSL(h, 1, 0.25 + 0.2 * Math.max(0, Math.sin(t * 4 + k))); }));
    points.push({ kind: 'dance', x: 0, z: 0.5, label: 'Dance' });
    // DJ booth
    boxMesh(g, 4, 1.1, 1.2, 0x1a1a1a, 0, 0, -D / 2 + 1.4, solids); const panel = emissiveBox(g, 3.8, 0.4, 0.05, 0x00d1ff, 0, 0.6, -D / 2 + 2.02);
    anim.push((t) => panel.material.emissive.setHSL((t * 0.2) % 1, 1, 0.5));
    for (const sx of [-3.4, 3.4]) boxMesh(g, 1.1, 2.4, 1, 0x0c0c0c, sx, 0, -D / 2 + 1.2, solids);
    const dj = buildAvatar({ ...defaultAppearance(), ...(crowd.dj || {}), gender: 'male', top: 'hoodie', topColor: '#111111', hat: 'backwards', glasses: 'shades', height: 180 }, { shadows: false }); dj.position.set(0, 0, -D / 2 + 0.6); g.add(dj); anim.push((t, dt) => dj.userData.dance(dt, 3, 0.5, 0.3));
    points.push({ kind: 'dj', x: 0, z: -D / 2 + 2.9, label: 'Ask the DJ to play your song' });
    // Bar along the right wall
    boxMesh(g, 1.2, 1.1, 8, 0x2a1a12, W / 2 - 1.4, 0, 2, solids); emissiveBox(g, 0.05, 0.12, 8, 0xff3fa4, W / 2 - 2.03, 1.0, 2);
    for (let k = 0; k < 14; k++) boxMesh(g, 0.12, 0.35, 0.12, [0x2ad17a, 0xd1a02a, 0xd12a5a, 0x9ad1ff][k % 4], W / 2 - 0.4, 1.3, -1.5 + k * 0.5);
    boxMesh(g, 0.3, 1.6, 8, 0x3a2418, W / 2 - 0.2, 0, 2);
    points.push({ kind: 'bar', x: W / 2 - 2.8, z: 2, label: 'Order a drink' });
    for (let k = 0; k < 5; k++) spots.stand.push([W / 2 - 2.6, -0.5 + k * 1.3]);
    // VIP balcony (raised) with rope
    const vx = -W / 2 + 3.2;
    boxMesh(g, 5.6, 0.6, 9, 0x2a1838, vx, 0, 2, null);
    emissiveBox(g, 5.6, 0.05, 0.05, 0xffd23f, vx, 0.62, -2.5);
    for (const z of [-2.5, 6.5]) for (const x of [vx - 2.8, vx + 2.8]) boxMesh(g, 0.1, 1.0, 0.1, 0xd4af37, x, 0.6, z);
    for (let k = 0; k < 3; k++) { boxMesh(g, 2.4, 0.5, 0.9, 0x7a1a3a, vx - 1.2, 0.6, -1 + k * 2.6, solids); spots.sit.push([vx + 0.6, -1 + k * 2.6]); }
    points.push({ kind: 'vip', x: vx + 2.2, z: 3.2, label: 'VIP section' });
  } else if (kind === 'stripclub') {
    boxMesh(g, 6, 0.8, 4, 0x2a0a20, 0, 0, -D / 2 + 3, solids); emissiveBox(g, 6.1, 0.06, 4.1, 0xff3fa4, 0, 0.8, -D / 2 + 3);
    for (const x of [-1.6, 1.6]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, H - 0.8, 8), new THREE.MeshLambertMaterial({ color: 0xdddddd, emissive: 0x333333 })); pole.position.set(x, 0.8 + (H - 0.8) / 2, -D / 2 + 3); g.add(pole); }
    (crowd.dancers || []).forEach((a, i) => { const av = buildAvatar(a, { shadows: false }); av.position.set(i ? 1.6 : -1.6, 0.8, -D / 2 + 3.6); av.rotation.y = 0; g.add(av); anim.push((t, dt) => av.userData.dance(dt, 3, 0.9, i * 0.7)); });
    points.push({ kind: 'rain', x: 0, z: -D / 2 + 5.6, label: 'Make it rain' });
    for (let k = 0; k < 6; k++) { const x = -6 + (k % 3) * 6, z = 1.5 + Math.floor(k / 3) * 3.2; boxMesh(g, 1.6, 0.5, 1.6, 0x4a1a3a, x, 0, z, solids); spots.sit.push([x, z + 1.2]); }
    boxMesh(g, 1.2, 1.1, 6, 0x2a1a12, W / 2 - 1.4, 0, 1, solids); points.push({ kind: 'bar', x: W / 2 - 2.8, z: 1, label: 'Order a drink' });
    for (let k = 0; k < 4; k++) spots.stand.push([W / 2 - 2.6, -1 + k * 1.3]);
    points.push({ kind: 'vip', x: -W / 2 + 2, z: -D / 2 + 1.5, label: 'Private section' });
    spots.dance.push([0, 2], [-2, 3], [2, 3]);
  } else if (kind === 'bar') {
    boxMesh(g, 7, 1.1, 1.2, 0x3a2418, 0, 0, -D / 2 + 1.6, solids); boxMesh(g, 7, 2.2, 0.3, 0x2a1a12, 0, 0, -D / 2 + 0.2);
    for (let k = 0; k < 16; k++) boxMesh(g, 0.12, 0.35, 0.12, [0x2ad17a, 0xd1a02a, 0xd12a5a, 0x9ad1ff][k % 4], -3.2 + k * 0.42, 1.3, -D / 2 + 0.3);
    for (let k = 0; k < 6; k++) { boxMesh(g, 0.45, 0.75, 0.45, 0x1a1a1a, -2.8 + k * 1.1, 0, -D / 2 + 2.6); spots.sit.push([-2.8 + k * 1.1, -D / 2 + 2.9]); }
    points.push({ kind: 'bar', x: 0, z: -D / 2 + 3.2, label: 'Order a drink' });
    boxMesh(g, 2.4, 0.85, 1.3, 0x1f5a2a, 3.5, 0, 2, solids); // pool table
    for (let k = 0; k < 3; k++) { boxMesh(g, 1.1, 0.75, 1.1, 0x5a3a24, -4.5 + k * 2.6, 0, 2.6, solids); spots.sit.push([-4.5 + k * 2.6, 3.5]); }
    const tv = emissiveBox(g, 2, 1.1, 0.05, 0x3a6aff, -W / 2 + 0.1, 1.6, 0, 0.6); tv.rotation.y = Math.PI / 2;
    for (let k = 0; k < 4; k++) spots.stand.push([2 + k * 0.8, 0]);
  } else if (kind === 'restaurant') {
    for (let k = 0; k < 6; k++) { const x = -5 + (k % 3) * 5, z = -2.5 + Math.floor(k / 3) * 4.5; boxMesh(g, 1.6, 0.76, 1.1, 0xf4efe6, x, 0, z, solids); const c = emissiveBox(g, 0.08, 0.15, 0.08, 0xffb040, x, 0.76, z, 1.2); spots.sit.push([x - 1.1, z], [x + 1.1, z]); anim.push((t) => { c.material.emissiveIntensity = 0.9 + 0.3 * Math.sin(t * 7 + k); }); }
    points.push({ kind: 'table', x: 0, z: 4.3, label: 'Get a table' });
    const waiter = buildAvatar({ ...defaultAppearance(), ...(crowd.dj || {}), top: 'jacket', topColor: '#111111', bottomColor: '#111111', height: 176 }, { shadows: false }); waiter.position.set(5, 0, 4); g.add(waiter);
    anim.push((t, dt) => { waiter.position.x = 5 * Math.cos(t * 0.15); waiter.rotation.y = -Math.sin(t * 0.15) > 0 ? -Math.PI / 2 : Math.PI / 2; waiter.userData.animate(dt, 1.2); });
  } else if (kind === 'houseparty') {
    boxMesh(g, 2.6, 0.45, 0.9, 0x3b4a6b, -4.5, 0, -3.5, solids); boxMesh(g, 2.6, 0.45, 0.9, 0x6b3b3b, -4.5, 0, 3.5, solids);
    spots.sit.push([-5, -3], [-4, -3], [-5, 3], [-4, 3]);
    for (const x of [-1.5, 1.5]) boxMesh(g, 0.6, 1.4, 0.6, 0x111111, x * 2.6, 0, -D / 2 + 0.6, solids);
    boxMesh(g, 3, 0.9, 1, 0x7a6a58, W / 2 - 1.6, 0, -2, solids); points.push({ kind: 'bar', x: W / 2 - 3, z: -2, label: 'Grab a drink' });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) spots.dance.push([-1.5 + i * 1.1, -2 + j * 1.2]);
    points.push({ kind: 'dance', x: 0, z: 0, label: 'Dance' });
    points.push({ kind: 'dj', x: 0, z: -D / 2 + 1.6, label: 'Put your song on' });
  } else if (kind === 'celebparty') {
    for (const x of [-7, 0, 7]) { const ch = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8), new THREE.MeshLambertMaterial({ color: 0xfff2c0, emissive: 0xffd88a, emissiveIntensity: 0.8 })); ch.position.set(x, H - 0.8, 0); g.add(ch); }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshLambertMaterial({ color: 0x3fb2d9, emissive: 0x0a3a5a })); pool.rotation.x = -Math.PI / 2; pool.position.set(5, 0.02, 4.5); g.add(pool);
    solids.push({ x0: 0, z0: 2, x1: 10, z1: 7 });
    anim.push((t) => { pool.material.emissive.setHSL(0.55, 0.7, 0.18 + 0.05 * Math.sin(t * 2)); });
    for (let k = 0; k < 4; k++) { boxMesh(g, 2.6, 0.5, 1, 0xf4efe6, -9 + k * 3.2, 0, -5.5, solids); spots.sit.push([-9 + k * 3.2, -4.6]); }
    boxMesh(g, 4, 1.1, 1.2, 0x2a2a2a, -W / 2 + 3, 0, 4, solids); points.push({ kind: 'bar', x: -W / 2 + 3, z: 2.6, label: 'Champagne bar' });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) spots.dance.push([-6 + i * 1.3, -1.5 + j * 1.2]);
    for (let k = 0; k < 6; k++) spots.stand.push([-2 + k * 1.2, 1.2]);
    points.push({ kind: 'dance', x: -4, z: -0.5, label: 'Dance' });
  }
  // Moving coloured spotlights for party venues.
  if (party) {
    const cols = kind === 'celebparty' ? [0xffd88a, 0xffffff] : [0xff3fa4, 0x3fd2ff, 0x9b5cff, 0xffd23f];
    const lights = cols.map((c, i) => { const p = new THREE.PointLight(c, kind === 'celebparty' ? 10 : 26, 16, 1.6); p.position.set(0, H - 0.4, 0); g.add(p); return { p, i }; });
    anim.push((t) => lights.forEach(({ p, i }) => { p.position.x = Math.sin(t * (0.6 + i * 0.17) + i) * W * 0.32; p.position.z = Math.cos(t * (0.5 + i * 0.13) + i * 2) * D * 0.3; if (kind !== 'celebparty') p.intensity = 18 + 14 * Math.max(0, Math.sin(t * 5 + i)); }));
  } else { const p = new THREE.PointLight(L.light, 16, 20, 1.5); p.position.set(0, H - 0.4, 0); g.add(p); }
  // Exit door
  emissiveBox(g, 1.4, 2.3, 0.08, kind === 'club' || kind === 'stripclub' ? 0xff2244 : 0x222222, 0, 0, D / 2 - 0.05, 0.4);
  points.push({ kind: 'exit', x: 0, z: D / 2 - 0.9, label: 'Leave' });
  // Crowd: place people at dance / stand / sit spots. Dancers dance, others idle and turn.
  const people = [], all = [...crowd.people.map((c) => ({ c })), ...crowd.celebs.map((c) => ({ c, celeb: true }))];
  const free = { dance: spots.dance.slice(), stand: spots.stand.slice(), sit: spots.sit.slice() };
  all.forEach((p, i) => {
    let kindSpot = p.celeb ? (free.sit.length ? 'sit' : 'stand') : free.dance.length && (i % 3 !== 2) ? 'dance' : free.stand.length ? 'stand' : free.sit.length ? 'sit' : 'dance';
    let spot = free[kindSpot].splice(Math.floor(r.next() * free[kindSpot].length), 1)[0];
    if (!spot) { spot = [r.float(-W / 3, W / 3), r.float(-D / 3, D / 3)]; kindSpot = 'stand'; }
    const av = buildAvatar(p.c.appearance, { shadows: false }); av.position.set(spot[0], kindSpot === 'sit' && kind === 'club' && p.celeb ? 0.6 : 0, spot[1]);
    av.rotation.y = r.float(-Math.PI, Math.PI); g.add(av);
    const o = { c: p.c, celeb: !!p.celeb, x: spot[0], z: spot[1], avatar: av, mode: kindSpot, style: r.int(0, 3), seed: r.float(0, 10) };
    if (p.celeb) { const tag = nameTag(p.c.name); tag.position.set(0, 2.35, 0); av.add(tag); }
    people.push(o);
  });
  anim.push((t, dt) => { for (const o of people) { if (o.talking) { o.avatar.userData.animate(dt, 0); continue; } if (o.mode === 'dance') o.avatar.userData.dance(dt, o.style, 1, o.seed); else { o.avatar.userData.animate(dt, 0); if (party && o.mode === 'stand') o.avatar.userData.dance(dt, 3, 0.25, o.seed); } } });
  let T = 0;
  const update = (dt) => { T += dt; for (const f of anim) f(T, dt); };
  // Colliders for people so you can't walk through them.
  const resolveBase = makeResolver(W, D, solids);
  const resolve = (x, z, rad) => { let p = resolveBase(x, z, rad); for (const o of people) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = rad + 0.3; if (d < m && d > 1e-6) p = { x: o.x + dx / d * m, z: o.z + dz / d * m }; } return p; };
  return { group: g, resolve, points, people, update, spawn: { x: 0, z: D / 2 - 1.8, ry: Math.PI }, size: [W, D, H], kind };
}
function nameTag(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d');
  x.fillStyle = 'rgba(20,10,14,.75)'; x.beginPath(); x.roundRect(4, 8, 504, 80, 30); x.fill();
  x.fillStyle = '#ffd23f'; x.font = 'bold 44px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text.slice(0, 22), 256, 50);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); s.scale.set(1.6, 0.3, 1); s.renderOrder = 10; return s;
}
