// Live concert scene: your character performing on a real stage with a crowd, drawn behind the
// rhythm game's note highway (Fortnite Festival style). Four stage designs for now:
//   club    — open mics, local bars, underground shows, rehearsals
//   block   — neighborhood block party: a stage truck in the street under string lights
//   panels  — regional venues, festivals, concert halls: towers of glowing color panels
//   ring    — arenas and stadiums: a giant glowing ring, sail-shaped fins, beams and a huge crowd
// Rules kept so nothing flickers (z-fighting): no two faces share a plane; trims and screens sit
// at least 4 cm in front of what they're on.
import * as THREE from 'three';
import { buildAvatar } from '../character/avatar.js';

export const STAGE_FOR_VENUE = {
  openmic: 'club', local: 'club', underground: 'club', rehearsal: 'club',
  block: 'block', regional: 'panels', festival: 'panels', hall: 'panels', arena: 'ring', stadium: 'ring',
};
export const STAGE_NAMES = { club: 'Club stage', block: 'Block party', panels: 'Neon panels', ring: 'Arena ring' };

let C = null;   // the open concert
export const concertOpen = () => !!C;

const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1, ...o });
function box(w, h, d, m, x = 0, y = 0, z = 0, parent) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); if (parent) parent.add(b); return b; }

// One animated "LED wall" texture per stage, repainted a few times a second to the beat.
function ledScreen(colors, style) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
  const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const paint = (t, hype) => {
    const [a, b, c] = colors;
    g.fillStyle = a; g.fillRect(0, 0, 256, 256);
    if (style === 'squares') {
      for (let i = 0; i < 14; i++) { const s = 30 + ((i * 53) % 70), x = (i * 97 + t * 18 * (i % 3 + 1)) % 290 - 30, y = (i * 61) % 256; g.strokeStyle = i % 2 ? b : c; g.globalAlpha = 0.35 + 0.4 * hype; g.lineWidth = 4; g.strokeRect(x, y, s, s); }
    } else if (style === 'waves') {
      for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? b : c; g.globalAlpha = 0.85; g.beginPath(); for (let x = 0; x <= 256; x += 8) g.lineTo(x, 40 * i + 20 + Math.sin(x / 30 + t * 2 + i) * 18); g.lineTo(256, 40 * i + 46); g.lineTo(0, 40 * i + 46); g.fill(); }
    } else {
      for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? b : c; g.globalAlpha = 0.5 + 0.4 * hype; const r = ((t * 60 + i * 40) % 380); g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.lineWidth = 14; g.strokeStyle = g.fillStyle; g.stroke(); }
    }
    g.globalAlpha = 1;
    // pixel grid so it reads as an LED wall
    g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < 256; y += 8) g.fillRect(0, y, 256, 2); for (let x = 0; x < 256; x += 8) g.fillRect(x, 0, 2, 256);
    tex.needsUpdate = true;
  };
  paint(0, 0.5);
  return { tex, paint };
}

// Volumetric-looking light beam: an open cone, additive, never writes depth.
function beam(color, len = 16, radius = 1.6) {
  const geo = new THREE.ConeGeometry(radius, len, 20, 1, true); geo.translate(0, -len / 2, 0);
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const pivot = new THREE.Object3D(); pivot.add(new THREE.Mesh(geo, m)); pivot.userData.mat = m; return pivot;
}
function bulb(color, r = 0.12) { return new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), basic(color)); }

// Crowd: instanced people (body + head + raised arms), bobbing with the hype.
function crowd(scene, n, area, palette) {
  const bodyG = new THREE.CylinderGeometry(0.2, 0.24, 1.0, 7); bodyG.translate(0, 0.95, 0);
  const headG = new THREE.SphereGeometry(0.15, 8, 6); headG.translate(0, 1.62, 0);
  const armG = new THREE.CylinderGeometry(0.04, 0.05, 0.55, 6); armG.translate(0, 0.27, 0);
  const bodies = new THREE.InstancedMesh(bodyG, std(0xffffff, { roughness: 0.9 }), n);
  const heads = new THREE.InstancedMesh(headG, std(0xffffff, { roughness: 0.8 }), n);
  const arms = new THREE.InstancedMesh(armG, std(0xffffff, { roughness: 0.9 }), n * 2);
  const skins = [0x5a3a26, 0x8a5a3c, 0xc08a62, 0xe2b48c, 0x3a2418].map((c) => new THREE.Color(c));
  const people = [];
  for (let i = 0; i < n; i++) {
    let x, z; do { x = area.x0 + Math.random() * (area.x1 - area.x0); z = area.z0 + Math.random() * (area.z1 - area.z0); } while (area.keep && !area.keep(x, z));
    const p = { x, z, y: area.y ? area.y(x, z) : 0, ph: Math.random() * 6.28, s: 0.85 + Math.random() * 0.25, up: Math.random() };
    people.push(p);
    bodies.setColorAt(i, new THREE.Color(palette[i % palette.length]).multiplyScalar(0.55 + Math.random() * 0.4));
    const sk = skins[i % skins.length]; heads.setColorAt(i, sk); arms.setColorAt(i * 2, sk); arms.setColorAt(i * 2 + 1, sk);
  }
  scene.add(bodies, heads, arms);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();
  const update = (beat, hype) => {
    for (let i = 0; i < n; i++) {
      const p = people[i], jump = Math.max(0, Math.sin(beat * Math.PI + p.ph)) * 0.25 * hype * (p.up > 0.5 ? 1 : 0.4);
      S.setScalar(p.s); Q.identity(); P.set(p.x, p.y + jump, p.z);
      M.compose(P, Q, S); bodies.setMatrixAt(i, M); heads.setMatrixAt(i, M);
      const raise = p.up < hype ? 1 : 0.15;   // more hands go up as hype rises
      for (const sd of [-1, 1]) {
        E.set(0, 0, sd * (Math.PI - 0.22 - Math.sin(beat * Math.PI + p.ph) * 0.15) * raise + sd * 0.12 * (1 - raise)); Q.setFromEuler(E);
        P.set(p.x + sd * 0.2 * p.s, p.y + jump + (raise > 0.5 ? 1.36 : 1.4) * p.s, p.z); M.compose(P, Q, S); arms.setMatrixAt(i * 2 + (sd > 0 ? 1 : 0), M);
      }
    }
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = arms.instanceMatrix.needsUpdate = true;
  };
  update(0, 0.5);
  return update;
}

// ---------------- the four stages ----------------
// Every stage: the performer stands at (0, deckY, 0) facing +z (toward the crowd).
function buildClub(scene, crowdN) {
  scene.background = new THREE.Color(0x07040a); scene.fog = new THREE.Fog(0x07040a, 14, 38);
  const deckY = 0.8;
  box(40, 0.2, 40, std(0x1a1418, { roughness: 0.95 }), 0, -0.1, 6, scene);                         // floor
  box(14, deckY, 6, std(0x221a20), 0, deckY / 2, -1, scene);                                     // stage
  box(14.1, 0.06, 0.12, basic(0xff3a6e), 0, deckY - 0.08, 2.06, scene);                          // LED edge (in front of the stage face)
  // brick back wall with a neon sign
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), std(0x3a1f1c, { roughness: 1 })); wall.position.set(0, 4, -4.2); scene.add(wall);
  for (let r = 0; r < 14; r++) box(18, 0.03, 0.05, std(0x241210), 0, 0.3 + r * 0.55, -4.15, scene);   // mortar lines, 5 cm proud
  const led = ledScreen(['#1a0614', '#ff2e88', '#5a2cff'], 'squares');
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.2), basic(0xffffff, { map: led.tex })); scr.position.set(0, 4.2, -4.05); scene.add(scr);
  box(7.3, 0.12, 0.12, std(0x111111, { metalness: 0.6 }), 0, 5.86, -4.0, scene); box(7.3, 0.12, 0.12, std(0x111111, { metalness: 0.6 }), 0, 2.54, -4.0, scene);
  // speaker stacks and a truss with lamps
  for (const sx of [-5.6, 5.6]) { box(1.2, 1.6, 1, std(0x0d0d0f), sx, deckY + 0.8, -1.8, scene); box(1.0, 1.0, 0.9, std(0x0d0d0f), sx, deckY + 2.1, -1.8, scene); }
  box(13, 0.18, 0.18, std(0x333338, { metalness: 0.7 }), 0, 6.4, 0.4, scene);
  const beams = [];
  [-4.5, -1.5, 1.5, 4.5].forEach((x, i) => { const b = beam(i % 2 ? 0xff2e88 : 0x6a5cff, 9, 1.2); b.position.set(x, 6.3, 0.4); scene.add(b); beams.push(b); const l = bulb(i % 2 ? 0xff7ab0 : 0xa49cff, 0.16); l.position.set(x, 6.3, 0.4); scene.add(l); });
  const update = crowdN ? crowd(scene, crowdN, { x0: -7, x1: 7, z0: 3.2, z1: 12 }, [0x2a2a40, 0x402a2a, 0x203a30, 0x3a3a3a]) : null;
  const key = new THREE.SpotLight(0xffd9b0, 60, 18, 0.5, 0.5); key.position.set(0, 7, 6); key.target.position.set(0, deckY, 0); scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0x6a4a8a, 0x120a10, 0.9));
  return { deckY, leds: [led], beams, crowd: update, shots: SHOTS(deckY) };
}

function buildBlock(scene, crowdN) {
  scene.background = new THREE.Color(0x0b0d1c); scene.fog = new THREE.Fog(0x0b0d1c, 20, 60);
  const deckY = 1.3;
  box(80, 0.2, 80, std(0x26262b, { roughness: 0.95 }), 0, -0.1, 6, scene);                        // asphalt
  for (let z = -20; z < 40; z += 4) box(0.2, 0.02, 2, basic(0xd9c24a), 0.0, 0.01, z, scene);       // center line (sits on top, not in)
  // stage truck: trailer deck, back wall and roof
  box(10, deckY, 5, std(0x2a2a30, { metalness: 0.4 }), 0, deckY / 2, -0.8, scene);
  box(10, 5, 0.3, std(0x18181c), 0, deckY + 2.5, -3.2, scene);
  box(10.6, 0.3, 5.6, std(0x18181c, { metalness: 0.5 }), 0, deckY + 5.2, -0.8, scene);
  const led = ledScreen(['#101030', '#ffb43a', '#2ad1c4'], 'waves');
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.6), basic(0xffffff, { map: led.tex })); scr.position.set(0, deckY + 2.6, -3.0); scene.add(scr);
  // houses on both sides with lit windows
  for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) {
    const h = 6 + (k % 3) * 2, x = sx * (14 + (k % 2) * 2), z = -14 + k * 9;
    box(7, h, 7, std([0x3a2c2a, 0x2c3440, 0x40342a][k % 3], { roughness: 1 }), x, h / 2, z, scene);
    for (let wy = 1.6; wy < h - 0.8; wy += 2) for (const wz of [-1.8, 1.8]) box(0.06, 1.0, 1.1, basic((k + wy) % 3 < 1 ? 0xffd27a : 0x5a6a8a), x - sx * 3.54, wy, z + wz, scene);
  }
  // string lights over the street
  const bulbs = [];
  for (let k = 0; k < 4; k++) { const z = 3 + k * 5; for (let i = 0; i <= 14; i++) { const x = -12 + i * (24 / 14), y = 8.2 - Math.sin(i / 14 * Math.PI) * 1.1; const b = bulb([0xffd27a, 0xff6a6a, 0x7ad0ff, 0x9aff7a][(i + k) % 4], 0.09); b.position.set(x, y, z); scene.add(b); bulbs.push(b); } }
  const beams = [];
  [-4, 4].forEach((x, i) => { const b = beam(i ? 0xffb43a : 0x2ad1c4, 12, 1.5); b.position.set(x, deckY + 5, 1.6); scene.add(b); beams.push(b); });
  const update = crowdN ? crowd(scene, crowdN, { x0: -10, x1: 10, z0: 3.5, z1: 22 }, [0xd04040, 0x3a6ad0, 0xe0c040, 0x40a060, 0xffffff, 0x222222]) : null;
  const key = new THREE.SpotLight(0xfff0d0, 80, 24, 0.45, 0.5); key.position.set(0, 9, 7); key.target.position.set(0, deckY, 0); scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0x5a6aa0, 0x141418, 1.0));
  return { deckY, leds: [led], beams, crowd: update, bulbs, shots: SHOTS(deckY) };
}

function buildPanels(scene, crowdN) {
  scene.background = new THREE.Color(0x16264a); scene.fog = new THREE.Fog(0x16264a, 40, 110);
  const deckY = 1.6;
  box(160, 0.2, 160, std(0x10141e, { roughness: 1 }), 0, -0.1, 20, scene);
  // stepped stage deck with glowing step edges
  box(24, deckY, 10, std(0x1c2436, { metalness: 0.3 }), 0, deckY / 2, -2, scene);
  for (let k = 0; k < 3; k++) { box(8 - k * 1.6, 0.3, 1, std(0x202a40), 0, deckY + 0.15 + k * 0.3, -5.2 - k, scene); box(8 - k * 1.6, 0.05, 0.06, basic(0x3ad8ff), 0, deckY + 0.29 + k * 0.3, -4.68 - k, scene); }
  box(24.1, 0.08, 0.1, basic(0x3ad8ff), 0, deckY - 0.1, 3.06, scene);
  // towers of colored glass panels (the look of the first reference image), each a lit box with dark mullions in front
  const cols = [0xff4a4a, 0xffb43a, 0x2ad14a, 0x3ad8ff, 0xffd23f];
  const towers = [[-14, 10, 4, 0], [-9, 15, 4, 1], [-3.5, 20, 5, 2], [2.5, 24, 6, 0], [8.5, 17, 4, 1], [13.5, 12, 4, 3], [-19, 8, 4, 4], [18.5, 9, 4, 2]];
  const glows = [];
  for (const [x, h, w, ci] of towers) {
    const m = basic(cols[ci]); glows.push(m);
    box(w, h, 3, m, x, h / 2, -12, scene);
    const frame = std(0x0c0f18, { metalness: 0.5 });
    for (let y = 0; y <= h; y += 3) box(w + 0.1, 0.18, 0.1, frame, x, Math.min(h, y), -10.44, scene);
    for (const dx of [-w / 2, 0, w / 2]) box(0.18, h, 0.1, frame, x + dx, h / 2, -10.44, scene);
  }
  // two angled LED screens framing the stage
  const led = ledScreen(['#0a3a5a', '#7af0ff', '#2a8aff'], 'squares');
  for (const sx of [-1, 1]) {
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(7, 9), basic(0xffffff, { map: led.tex, side: THREE.DoubleSide }));
    scr.position.set(sx * 9, deckY + 4.8, -5); scr.rotation.y = -sx * 0.45; scr.rotation.z = sx * 0.12; scene.add(scr);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(7.4, 9.4, 0.2), std(0x0c0f18)); edge.position.copy(scr.position); edge.rotation.copy(scr.rotation); edge.translateZ(-0.16); scene.add(edge);
  }
  const beams = [];
  for (let i = 0; i < 7; i++) { const b = beam(0x7af0ff, 18, 1.4); b.position.set(-9 + i * 3, 0.2, 4.5); b.rotation.x = Math.PI; scene.add(b); beams.push(b); }   // up-lights from the stage front
  const update = crowdN ? crowd(scene, crowdN, { x0: -22, x1: 22, z0: 5.5, z1: 38 }, [0x3a4a8a, 0x8a3a6a, 0x2a6a5a, 0xc0c0d0]) : null;
  const key = new THREE.SpotLight(0xe0f0ff, 140, 34, 0.4, 0.5); key.position.set(0, 14, 10); key.target.position.set(0, deckY, 0); scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0x4a6aba, 0x0c0f18, 1.1));
  return { deckY, leds: [led], beams, glows, crowd: update, shots: SHOTS(deckY) };
}

function buildRing(scene, crowdN) {
  scene.background = new THREE.Color(0x1a1040); scene.fog = new THREE.Fog(0x1a1040, 50, 150);
  const deckY = 2;
  box(220, 0.2, 220, std(0x120c22, { roughness: 1 }), 0, -0.1, 30, scene);
  // round main stage with stacked lit rims
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.6, deckY, 48), std(0x2a1a2a, { metalness: 0.4 })); deck.position.set(0, deckY / 2, 0); scene.add(deck);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(9.62, 0.08, 8, 64), basic(0xff7a2a)); rim.rotation.x = Math.PI / 2; rim.position.set(0, deckY - 0.2, 0); scene.add(rim);
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.5, 40), std(0x3a2030)); riser.position.set(0, deckY + 0.25, -4.5); scene.add(riser);
  // the giant ring behind the stage, with a glowing inner band and a turning truss ring of lamps
  const big = new THREE.Mesh(new THREE.TorusGeometry(12, 1.6, 20, 80), std(0x40121a, { metalness: 0.3, emissive: 0x3a0a08 })); big.position.set(0, 15, -18); scene.add(big);
  const glow = basic(0xffb42a); const inner = new THREE.Mesh(new THREE.TorusGeometry(10.25, 0.32, 10, 80), glow); inner.position.set(0, 15, -17.2); scene.add(inner);
  const lampRing = new THREE.Group(); lampRing.position.set(0, 15, -16.6); scene.add(lampRing);
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, l = bulb(0xffe0a0, 0.22); l.position.set(Math.cos(a) * 8.2, Math.sin(a) * 8.2, 0); lampRing.add(l); }
  const led = ledScreen(['#5a0a10', '#ffb42a', '#ff3a2a'], 'waves');
  const disc = new THREE.Mesh(new THREE.CircleGeometry(7.6, 48), basic(0xffffff, { map: led.tex })); disc.position.set(0, 15, -18.6); scene.add(disc);
  // sail-shaped fins on both sides
  const sail = new THREE.Shape(); sail.moveTo(0, 0); sail.quadraticCurveTo(2, 14, 9, 22); sail.quadraticCurveTo(6, 10, 7, 0); sail.lineTo(0, 0);
  const sailGeo = new THREE.ExtrudeGeometry(sail, { depth: 0.6, bevelEnabled: false });
  const glows = [];
  for (const sx of [-1, 1]) for (let k = 0; k < 2; k++) {
    const m = std([0xd0301a, 0xe0501a][k], { emissive: [0x6a0a04, 0x7a1a04][k] }); glows.push(m);
    const f = new THREE.Mesh(sailGeo, m); f.scale.set(sx, 1, 1); f.position.set(sx * (16 + k * 9), 0, -12 + k * 6); f.rotation.y = sx * (0.5 + k * 0.25); scene.add(f);
  }
  // speaker towers and many beams sweeping the sky
  for (const sx of [-11, 11]) box(1.2, 12, 1.2, std(0x101014, { metalness: 0.5 }), sx, 6, -2, scene);
  const beams = [];
  for (let i = 0; i < 10; i++) { const b = beam(i % 2 ? 0xff5aa0 : 0xffd06a, 40, 2.4); b.position.set(-18 + i * 4, 0.4, -6); b.rotation.x = Math.PI; scene.add(b); beams.push(b); }
  const update = crowdN ? crowd(scene, crowdN, { x0: -40, x1: 40, z0: 11, z1: 60, keep: (x, z) => Math.hypot(x, z) > 11 }, [0x6a4aa0, 0x8a2a5a, 0x2a4a8a, 0xd0a0c0, 0x2a2a3a]) : null;
  const key = new THREE.SpotLight(0xfff0e0, 220, 40, 0.35, 0.5); key.position.set(0, 18, 12); key.target.position.set(0, deckY, 0); scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0x8a5ac0, 0x120c22, 1.1));
  return { deckY, leds: [led], beams, glows, lampRing, crowd: update, shots: SHOTS(deckY) };
}

// Camera shots, all aimed at the performer. side: which side of the screen they stand on, so the
// note highway in the middle never covers them (0 = wide crowd shot, centered).
const SHOTS = (deckY) => [
  { pos: [1.3, deckY + 1.15, 3.1], look: [0, deckY + 1.3, 0], side: -1 },
  { pos: [-1.5, deckY + 0.95, 2.8], look: [0, deckY + 1.35, 0], side: 1 },
  { pos: [0.4, deckY + 4.2, 9.5], look: [0, deckY + 1.2, -1.5], side: 0 },
  { pos: [-0.9, deckY + 1.5, 2.2], look: [0, deckY + 1.55, 0], side: -1 },
];
const BUILD = { club: buildClub, block: buildBlock, panels: buildPanels, ring: buildRing };
const CROWD_N = { openmic: 40, local: 110, underground: 260, rehearsal: 0, block: 320, regional: 600, festival: 1100, hall: 800, arena: 1400, stadium: 1800 };

// Open a concert for a venue. touch=true leaves room for the taller highway on phones.
export function openConcert(venueId, appearance, { quality = 'medium', touch = false } = {}) {
  closeConcert();
  const kind = STAGE_FOR_VENUE[venueId] || 'club';
  const scene = new THREE.Scene();
  const n = Math.round((CROWD_N[venueId] ?? 200) * (quality === 'low' ? 0.5 : quality === 'high' ? 1.3 : 1));
  const st = BUILD[kind](scene, n);
  const me = buildAvatar(appearance || {}, { shadows: false });
  me.position.set(0, st.deckY, 0); scene.add(me);
  // key + rim light so the performer always reads clearly against the stage
  const key = new THREE.DirectionalLight(0xfff2e6, 2.4); key.position.set(2, st.deckY + 4, 6); key.target = me; scene.add(key);
  const rim = new THREE.DirectionalLight(0x9a7aff, 1.6); rim.position.set(-3, st.deckY + 3, -4); rim.target = me; scene.add(rim);
  // a microphone in the mic hand
  const mic = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.28, 12), std(0x1a1a1e, { metalness: 0.6, roughness: 0.4 })); mic.add(handle);
  const grille = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 12), std(0xc8c8d0, { metalness: 0.85, roughness: 0.25 })); grille.position.y = 0.17; mic.add(grille);
  // held in the fist: the handle runs through the hand and the grille pokes out of the top, toward the mouth
  const hand = me.userData.leftHand && me.userData.leftHand(); if (hand) { mic.position.set(0, -0.5, 0.05); mic.rotation.x = Math.PI; hand.add(mic); }
  const cam = new THREE.PerspectiveCamera(touch ? 58 : 48, innerWidth / innerHeight, 0.1, 400);
  C = { kind, venueId, scene, st, me, cam, touch, t: 0, shot: 0, shotT: 0, beat: 0, hype: 0.5, barDur: 2, style: 0 };
  setShot(0);
  return kind;
}
export function closeConcert() { if (!C) return; C.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); } } }); C = null; }
// The rhythm game tells the scene where the song is (seconds), the bar length and the crowd's hype.
export function feedConcert(t, barDur, hype) { if (!C) return; C.songT = t; if (barDur) C.barDur = barDur; C.hype = hype; }
export const _me = () => C && C.me;   // tests
export function concertShot(i) { if (C) { C.shotT = 0; setShot(i); } }
export function concertInfo() { return C ? { kind: C.kind, shot: C.shot, crowd: !!C.st.crowd } : null; }

function setShot(i) {
  const s = C.st.shots[i % C.st.shots.length]; C.shot = i % C.st.shots.length; C.side = s.side;
  const back = C.portrait && s.side ? 1.55 : 1;   // phones held upright: step back so the whole body fits above the notes
  const p = new THREE.Vector3(...s.pos), l = new THREE.Vector3(...s.look); p.sub(l).multiplyScalar(back).add(l);
  C.cam.position.copy(p); C.cam.lookAt(l); C.cam.userData.base = C.cam.position.clone();
}

export function renderConcert(renderer, dt) {
  if (!C) return;
  C.t += dt;
  const beatLen = (C.barDur || 2) / 4, songT = C.songT ?? C.t;
  const beat = Math.max(0, songT) / beatLen, hype = C.hype ?? 0.5, st = C.st;
  // camera cuts every ~7 s, with a slow drift so the shot is never frozen
  C.shotT += dt; if (C.shotT > 7) { C.shotT = 0; setShot(C.shot + 1); C.style = (C.style + 1) % 3; }
  const b = C.cam.userData.base; if (b) C.cam.position.set(b.x + Math.sin(C.t * 0.25) * 0.35, b.y + Math.sin(C.t * 0.4) * 0.08, b.z);
  C.me.userData.perform(dt, beat, 0.6 + hype * 0.8, C.style);
  C.me.rotation.y = Math.sin(C.t * 0.3) * 0.25;
  if (st.crowd) st.crowd(beat, hype);
  const pulse = 0.5 + 0.5 * Math.abs(Math.sin(beat * Math.PI));
  for (const [i, bm] of st.beams.entries()) {
    bm.userData.rx ??= bm.rotation.x;   // down-lights hang (0), up-lights point at the sky (PI)
    bm.rotation.z = Math.sin(C.t * 0.6 + i) * 0.45; bm.rotation.x = bm.userData.rx + Math.sin(C.t * 0.5 + i * 0.7) * 0.25 + (bm.userData.rx ? 0 : 0.2);
    bm.userData.mat.opacity = 0.06 + 0.1 * pulse * (0.5 + hype);
  }
  if (st.lampRing) st.lampRing.rotation.z += dt * 0.15;
  if (st.glows) for (const [i, m] of st.glows.entries()) {
    const k = 0.7 + 0.3 * Math.abs(Math.sin(beat * Math.PI * 0.5 + i));
    if (m.emissive) m.emissiveIntensity = k * 1.5; else { m.userData.base ??= m.color.clone(); m.color.copy(m.userData.base).multiplyScalar(k); }
  }
  C.ledT = (C.ledT || 0) + dt; if (C.ledT > 0.08) { C.ledT = 0; for (const l of st.leds) l.paint(C.t, hype); }
  const w = renderer.domElement.clientWidth || innerWidth, h = renderer.domElement.clientHeight || innerHeight;
  // Frame the performer beside the highway: shift the view sideways on wide screens, upward on
  // tall phone screens (the highway fills the lower half there).
  const portrait = h > w; if (portrait !== C.portrait) { C.portrait = portrait; setShot(C.shot); }
  const offX = portrait ? 0 : -C.side * w * 0.24, offY = portrait ? h * 0.27 : h * 0.06;
  C.cam.aspect = w / h; C.cam.setViewOffset(w, h, offX, offY, w, h);
  renderer.render(C.scene, C.cam);
}
