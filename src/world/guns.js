// Gun models, muzzle flash, tracers, impact puffs and gunshot sounds.
// Models are built from many small parts (slide, frame, barrel, sights, trigger guard, magazine, grip
// texture strips) with metal/polymer/wood materials so they read as real firearms at third-person range.
import * as THREE from 'three';
import { audioContext } from '../music/beats.js';

const MAT = {
  steel: new THREE.MeshStandardMaterial({ color: 0x2b2d31, metalness: 0.85, roughness: 0.35 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x141518, metalness: 0.6, roughness: 0.5 }),
  poly: new THREE.MeshStandardMaterial({ color: 0x1c1c1e, metalness: 0.1, roughness: 0.8 }),
  tan: new THREE.MeshStandardMaterial({ color: 0x8b7355, metalness: 0.1, roughness: 0.8 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6b3a1e, metalness: 0.05, roughness: 0.6 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 1, roughness: 0.18 }),
  sight: new THREE.MeshBasicMaterial({ color: 0x7dff6b }),
};
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 14);
function box(g, m, w, h, d, x, y, z, rx = 0) { const o = new THREE.Mesh(BOX, m); o.scale.set(w, h, d); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); return o; }
function tube(g, m, r, len, x, y, z, axis = 'z') { const o = new THREE.Mesh(CYL, m); o.scale.set(r, len, r); o.position.set(x, y, z); if (axis === 'z') o.rotation.x = Math.PI / 2; if (axis === 'x') o.rotation.z = Math.PI / 2; g.add(o); return o; }
function grip(g, m, w, h, d, x, y, z, rake = 0.25) { const o = box(g, m, w, h, d, x, y, z, rake); for (let i = 0; i < 4; i++) box(g, MAT.dark, w + 0.002, 0.004, d * 0.8, x, y - h * 0.35 + i * h * 0.22, z - Math.sin(rake) * (i * h * 0.22 - h * 0.35), rake); return o; }

// All guns: barrel along +Z, grip down (-Y), origin at the grip/trigger, units in metres.
export function buildGun(id) {
  const g = new THREE.Group(); g.name = 'gun:' + id;
  const muzzle = new THREE.Object3D();
  if (id === 'pistol') {
    box(g, MAT.steel, 0.032, 0.034, 0.19, 0, 0.045, 0.05);             // slide
    for (let i = 0; i < 6; i++) box(g, MAT.dark, 0.033, 0.02, 0.003, 0, 0.048, -0.03 + i * 0.008); // serrations
    box(g, MAT.poly, 0.03, 0.022, 0.15, 0, 0.018, 0.045);               // frame + rail
    tube(g, MAT.dark, 0.008, 0.01, 0, 0.045, 0.146);                    // barrel crown
    box(g, MAT.dark, 0.006, 0.008, 0.008, 0, 0.066, 0.13); box(g, MAT.dark, 0.02, 0.008, 0.008, 0, 0.066, -0.03); // sights
    box(g, MAT.sight, 0.004, 0.004, 0.002, 0, 0.068, 0.135);
    grip(g, MAT.poly, 0.03, 0.1, 0.045, 0, -0.04, -0.012);
    box(g, MAT.poly, 0.006, 0.006, 0.05, 0, -0.004, 0.022);             // trigger guard bottom
    box(g, MAT.poly, 0.006, 0.03, 0.006, 0, 0.006, 0.045);              // guard front
    box(g, MAT.dark, 0.004, 0.018, 0.004, 0, 0.005, 0.012, 0.3);       // trigger
    box(g, MAT.dark, 0.028, 0.012, 0.04, 0, -0.095, -0.025, 0.25);      // magazine base
    muzzle.position.set(0, 0.045, 0.16);
  } else if (id === 'revolver') {
    tube(g, MAT.chrome, 0.011, 0.2, 0, 0.05, 0.12);                     // barrel
    box(g, MAT.chrome, 0.012, 0.012, 0.18, 0, 0.066, 0.12);             // rib
    box(g, MAT.dark, 0.004, 0.012, 0.006, 0, 0.076, 0.205);             // front sight
    const cyl = tube(g, MAT.chrome, 0.026, 0.05, 0, 0.042, 0.0);         // cylinder
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; tube(g, MAT.dark, 0.005, 0.052, Math.cos(a) * 0.016, 0.042 + Math.sin(a) * 0.016, 0); }
    box(g, MAT.chrome, 0.022, 0.05, 0.07, 0, 0.035, -0.035);            // frame
    box(g, MAT.dark, 0.006, 0.02, 0.014, 0, 0.07, -0.07, -0.6);         // hammer
    grip(g, MAT.wood, 0.03, 0.1, 0.04, 0, -0.035, -0.06, 0.35);
    box(g, MAT.chrome, 0.005, 0.005, 0.04, 0, -0.002, -0.005);          // guard
    box(g, MAT.dark, 0.004, 0.018, 0.004, 0, 0.008, -0.012, 0.3);
    muzzle.position.set(0, 0.05, 0.225); cyl.name = 'cyl';
  } else if (id === 'smg') {
    box(g, MAT.dark, 0.042, 0.06, 0.25, 0, 0.04, 0.06);                 // receiver
    box(g, MAT.poly, 0.044, 0.02, 0.17, 0, 0.0, 0.07);                  // lower
    tube(g, MAT.steel, 0.012, 0.09, 0, 0.045, 0.22);                    // barrel
    tube(g, MAT.dark, 0.017, 0.05, 0, 0.045, 0.27);                     // compensator
    box(g, MAT.poly, 0.032, 0.16, 0.035, 0, -0.09, 0.08, -0.05);        // long magazine
    grip(g, MAT.poly, 0.03, 0.095, 0.04, 0, -0.045, -0.03);
    box(g, MAT.poly, 0.03, 0.06, 0.03, 0, -0.03, 0.17);                 // front grip
    box(g, MAT.dark, 0.012, 0.012, 0.16, 0, 0.077, 0.06);               // top rail
    for (let i = 0; i < 8; i++) box(g, MAT.steel, 0.014, 0.004, 0.006, 0, 0.085, -0.01 + i * 0.02);
    box(g, MAT.dark, 0.03, 0.03, 0.05, 0, 0.1, 0.06);                   // red-dot
    box(g, MAT.sight, 0.01, 0.01, 0.002, 0, 0.1, 0.086);
    box(g, MAT.dark, 0.012, 0.012, 0.16, 0, 0.03, -0.14);               // folded stock arm
    muzzle.position.set(0, 0.045, 0.3);
  } else if (id === 'shotgun') {
    tube(g, MAT.steel, 0.012, 0.52, 0, 0.05, 0.3);                      // barrel
    tube(g, MAT.dark, 0.011, 0.45, 0, 0.025, 0.28);                     // mag tube
    box(g, MAT.wood, 0.04, 0.04, 0.16, 0, 0.026, 0.25);                 // pump forend
    for (let i = 0; i < 6; i++) box(g, MAT.dark, 0.041, 0.004, 0.004, 0, 0.026 + (i % 2 ? 0.01 : -0.01), 0.19 + i * 0.022);
    box(g, MAT.steel, 0.04, 0.06, 0.18, 0, 0.04, -0.02);                // receiver
    box(g, MAT.dark, 0.006, 0.006, 0.006, 0, 0.06, 0.55);               // bead sight
    box(g, MAT.wood, 0.035, 0.08, 0.06, 0, -0.01, -0.13, 0.25);         // wrist
    box(g, MAT.wood, 0.04, 0.11, 0.24, 0, -0.03, -0.3, 0.12);           // stock
    box(g, MAT.dark, 0.042, 0.12, 0.012, 0, -0.04, -0.42, 0.12);        // butt pad
    box(g, MAT.steel, 0.006, 0.006, 0.05, 0, -0.012, -0.04);
    muzzle.position.set(0, 0.05, 0.56);
  } else if (id === 'rifle') {
    box(g, MAT.dark, 0.035, 0.05, 0.2, 0, 0.045, 0.0);                  // upper
    box(g, MAT.dark, 0.034, 0.04, 0.17, 0, 0.005, -0.005);              // lower
    box(g, MAT.dark, 0.012, 0.016, 0.24, 0, 0.078, 0.06);               // rail
    for (let i = 0; i < 12; i++) box(g, MAT.steel, 0.014, 0.004, 0.006, 0, 0.088, -0.05 + i * 0.02);
    box(g, MAT.poly, 0.046, 0.05, 0.24, 0, 0.045, 0.21);                // handguard
    for (let i = 0; i < 5; i++) box(g, MAT.dark, 0.047, 0.012, 0.02, 0, 0.045, 0.12 + i * 0.045);
    tube(g, MAT.steel, 0.009, 0.16, 0, 0.045, 0.39);                    // barrel
    box(g, MAT.dark, 0.008, 0.05, 0.012, 0, 0.08, 0.31);                // front sight post
    tube(g, MAT.dark, 0.015, 0.05, 0, 0.045, 0.48);                     // flash hider
    box(g, MAT.poly, 0.03, 0.14, 0.05, 0, -0.06, 0.06, -0.25);          // curved mag
    grip(g, MAT.poly, 0.03, 0.09, 0.035, 0, -0.04, -0.06, 0.35);
    box(g, MAT.poly, 0.016, 0.016, 0.12, 0, 0.04, -0.15);               // buffer tube
    box(g, MAT.poly, 0.04, 0.09, 0.11, 0, 0.02, -0.24);                 // stock
    box(g, MAT.dark, 0.035, 0.035, 0.08, 0, 0.11, 0.0);                 // optic body
    tube(g, MAT.dark, 0.018, 0.02, 0, 0.11, 0.05); box(g, MAT.sight, 0.008, 0.008, 0.002, 0, 0.11, 0.061);
    box(g, MAT.steel, 0.006, 0.006, 0.05, 0, -0.016, -0.02);
    muzzle.position.set(0, 0.045, 0.51);
  }
  g.add(muzzle); g.userData.muzzle = muzzle;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// Put the gun in an avatar's right hand. The avatar is in "kit units" (scaled), so undo that scale.
export function holdGun(avatar, id) {
  const hand = avatar.userData.rightHand && avatar.userData.rightHand(); if (!hand) return null;
  const old = hand.getObjectByName('heldGun'); if (old) old.removeFromParent();
  if (!id || id === 'fists') return null;
  const g = buildGun(id), holder = new THREE.Group(); holder.name = 'heldGun';
  holder.add(g); holder.scale.setScalar(1 / (avatar.userData.kitScale || 0.65));
  holder.position.set(0, -0.5, 0.03); holder.rotation.x = Math.PI / 2;   // barrel along the forearm, grip in the palm
  hand.add(holder); holder.userData.muzzle = g.userData.muzzle;
  return holder;
}

// ---------- effects ----------
let fx = null;
export function initGunFx(scene) {
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  const flash = new THREE.Group();
  for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 6, 1, true), flashMat); p.rotation.x = Math.PI / 2; p.rotation.z = i; flash.add(p); }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), flashMat); flash.add(core);
  flash.visible = false; scene.add(flash);
  const light = new THREE.PointLight(0xffb84a, 0, 9, 2); scene.add(light);
  const tracerGeo = new THREE.BufferGeometry(); tracerGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6 * 24), 3));
  const tracers = new THREE.LineSegments(tracerGeo, new THREE.LineBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  tracers.frustumCulled = false; scene.add(tracers);
  const puffs = []; const puffGeo = new THREE.SphereGeometry(0.08, 6, 4);
  for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: 0xaaaaaa, transparent: true, depthWrite: false })); m.visible = false; scene.add(m); puffs.push({ m, t: 0, vx: 0, vy: 0, vz: 0 }); }
  fx = { scene, flash, light, tracers, tlist: [], puffs, pi: 0, flashT: 0 };
}
export function disposeGunFx() { if (!fx) return; for (const o of [fx.flash, fx.light, fx.tracers, ...fx.puffs.map((p) => p.m)]) o.removeFromParent(); fx = null; }
export function muzzleFlash(pos, dir) {
  if (!fx) return;
  fx.flash.position.copy(pos); fx.flash.lookAt(pos.x + dir.x, pos.y + dir.y, pos.z + dir.z); fx.flash.visible = true; fx.flash.scale.setScalar(0.8 + Math.random() * 0.6);
  fx.light.position.copy(pos); fx.light.intensity = 6; fx.flashT = 0.05;
}
export function tracer(a, b) { if (!fx) return; fx.tlist.push({ a: a.clone(), b: b.clone(), t: 0.06 }); if (fx.tlist.length > 24) fx.tlist.shift(); }
export function impact(p, kind = 'wall') {
  if (!fx) return;
  const n = kind === 'body' ? 6 : 4;
  for (let i = 0; i < n; i++) {
    const q = fx.puffs[fx.pi++ % fx.puffs.length]; q.m.position.copy(p); q.m.visible = true; q.t = 0.45;
    q.m.material.color.setHex(kind === 'body' ? 0x8a0a0a : 0xb8b0a0); q.m.material.opacity = 0.9;
    q.vx = (Math.random() - 0.5) * 2; q.vy = Math.random() * 2; q.vz = (Math.random() - 0.5) * 2;
  }
}
export function updateGunFx(dt) {
  if (!fx) return;
  fx.flashT -= dt; if (fx.flashT <= 0) { fx.flash.visible = false; fx.light.intensity = 0; }
  const arr = fx.tracers.geometry.attributes.position.array; arr.fill(0);
  fx.tlist = fx.tlist.filter((t) => (t.t -= dt) > 0);
  fx.tlist.forEach((t, i) => { const k = i * 6; arr[k] = t.a.x; arr[k + 1] = t.a.y; arr[k + 2] = t.a.z; arr[k + 3] = t.b.x; arr[k + 4] = t.b.y; arr[k + 5] = t.b.z; });
  fx.tracers.geometry.attributes.position.needsUpdate = true;
  for (const q of fx.puffs) if (q.t > 0) { q.t -= dt; q.m.position.x += q.vx * dt; q.m.position.y += q.vy * dt; q.m.position.z += q.vz * dt; q.vy -= 4 * dt; q.m.scale.setScalar(1 + (0.45 - q.t) * 3); q.m.material.opacity = Math.max(0, q.t / 0.45); if (q.t <= 0) q.m.visible = false; }
}

// ---------- sound: synthesized gunshots (no audio files needed) ----------
let noiseBuf = null;
export function gunshotSound(id, dist = 0) {
  let ac; try { ac = audioContext(); } catch { return; } if (!ac || ac.state === 'closed') return;
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2); }
  const P = { pistol: [1800, 0.18, 1], revolver: [1200, 0.32, 1.3], smg: [2400, 0.12, 0.8], shotgun: [900, 0.45, 1.5], rifle: [2000, 0.25, 1.2], fists: [400, 0.08, 0.4] }[id] || [1600, 0.2, 1];
  const vol = Math.max(0.03, 0.6 * P[2] / (1 + dist / 18));
  const t = ac.currentTime, src = ac.createBufferSource(); src.buffer = noiseBuf;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(P[0] * (dist > 40 ? 0.5 : 1), t); lp.frequency.exponentialRampToValueAtTime(200, t + P[1]);
  const gn = ac.createGain(); gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.001, t + P[1]);
  src.connect(lp).connect(gn).connect(ac.destination); src.start(t); src.stop(t + P[1] + 0.05);
  // low thump
  const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
  og.gain.setValueAtTime(vol * 0.8, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.15); o.connect(og).connect(ac.destination); o.start(t); o.stop(t + 0.16);
}
