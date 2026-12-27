// Block-style 3D people, built on the Football Man graphics kit's look (chunky boxes, bright colours,
// blob shadow, merged meshes) and pushed further: full faces, bending knees/elbows, hands, shoe soles,
// layered clothing, hair, tattoos, piercings and jewelry.
// Faces +Z. Origin at the feet. Call avatar.userData.animate(dt, speed) every frame.
import * as THREE from 'three';

// ---------- shared caches (many pedestrians share geometry & materials) ----------
const MC = new Map(), GC = new Map();
export function mat(color, opts = {}) {
  const key = String(color) + JSON.stringify(opts);
  if (!MC.has(key)) MC.set(key, new THREE.MeshLambertMaterial({ color, ...opts }));
  return MC.get(key);
}
const boxG = (w, h, d) => { const k = `${w}_${h}_${d}`; if (!GC.has(k)) GC.set(k, new THREE.BoxGeometry(w, h, d)); return GC.get(k); };
function bx(parent, w, h, d, m, x, y, z) {
  const mesh = new THREE.Mesh(boxG(w, h, d), typeof m === 'object' && m.isMaterial ? m : mat(m));
  mesh.position.set(x, y, z); parent.add(mesh); return mesh;
}
const shade = (hex, f) => { const c = new THREE.Color(hex); c.multiplyScalar(f); return '#' + c.getHexString(); };
const SHADOW = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false });
const SHADOW_G = new THREE.CircleGeometry(0.62, 16); SHADOW_G.rotateX(-Math.PI / 2);

// Tattoo sleeve texture on skin (one per skin tone).
const TAT = new Map();
function tattooMat(skin) {
  if (TAT.has(skin)) return TAT.get(skin);
  const c = document.createElement('canvas'); c.width = 32; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = skin; g.fillRect(0, 0, 32, 64);
  g.fillStyle = 'rgba(25,20,40,.85)';
  for (let y = 2; y < 64; y += 9) { g.fillRect(0, y, 32, 2); g.fillRect((y * 7) % 24, y + 3, 7, 4); }
  g.fillRect(12, 20, 8, 8); g.fillStyle = skin; g.fillRect(14, 22, 4, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
  const m = new THREE.MeshLambertMaterial({ map: t }); TAT.set(skin, m); return m;
}
// Jersey number texture.
const NUM = new Map();
function numberMat(text, col, bg) {
  const k = text + col + bg; if (NUM.has(k)) return NUM.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 64, 64);
  g.font = '900 46px "Anton", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 5; g.strokeStyle = '#111'; g.strokeText(text, 32, 36); g.fillStyle = col; g.fillText(text, 32, 36);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshLambertMaterial({ map: t }); NUM.set(k, m); return m;
}

// ---------- merge: combine a group's plain boxes into one vertex-coloured mesh (fewer draw calls) ----------
const VCM = new THREE.MeshLambertMaterial({ vertexColors: true });
function merge(G) {
  const list = G.children.filter((c) => c.isMesh && !c.children.length && c.material === MC.get(c.material.userData.k) && !c.material.transparent && !c.material.map && !(c.material.emissive && c.material.emissive.getHex()));
  if (list.length < 2) return G;
  let nv = 0, ni = 0; for (const c of list) { nv += c.geometry.attributes.position.count; ni += c.geometry.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint16Array(ni);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3(); let vo = 0, io = 0;
  for (const c of list) {
    c.updateMatrix(); nm.getNormalMatrix(c.matrix);
    const pa = c.geometry.attributes.position, na = c.geometry.attributes.normal, ix = c.geometry.index, C = c.material.color;
    for (let i = 0; i < pa.count; i++) {
      const o = (vo + i) * 3;
      v.fromBufferAttribute(pa, i).applyMatrix4(c.matrix); pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z;
      v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); nor[o] = v.x; nor[o + 1] = v.y; nor[o + 2] = v.z;
      col[o] = C.r; col[o + 1] = C.g; col[o + 2] = C.b;
    }
    for (let i = 0; i < ix.count; i++) idx[io + i] = ix.getX(i) + vo;
    vo += pa.count; io += ix.count; G.remove(c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
  G.add(new THREE.Mesh(g, VCM));
  return G;
}
// tag cached materials so merge() can tell plain ones apart
const _mat = mat;
function tagged(color, opts) { const m = _mat(color, opts); m.userData.k = String(color) + JSON.stringify(opts || {}); return m; }

// ---------- the model ----------
// Built in "kit units" (about 2.7 tall) then scaled to the requested height in metres.
const MIC_POSE = [-1.2, -1.25, 0, -2.0];   // upper arm x, z, y; elbow x
export function buildAvatar(a, { shadows = true } = {}) {
  const M = (c, o) => tagged(c, o);
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const fem = a.gender === 'female', nb = a.gender === 'nonbinary';
  const bd = { slim: 0, average: 1, athletic: 2, heavy: 3 }[a.build] ?? 1;
  const wid = [0.88, 1, 1.08, 1.22][bd];
  const sh = (fem ? 0.86 : nb ? 0.94 : 1) * [0.94, 1, 1.12, 1.08][bd];   // shoulder width
  const hip = (fem ? 1.1 : nb ? 1.0 : 0.94) * [0.92, 1, 1.02, 1.2][bd];
  const skin = M(a.skin), skinD = M(shade(a.skin, 0.82)), lip = M(fem ? '#b0304a' : shade(a.skin, 0.62));
  const top = M(a.topColor), topD = M(shade(a.topColor, 0.78)), bot = M(a.bottomColor), botD = M(shade(a.bottomColor, 0.75));
  const shoe = M(a.shoeColor), sole = M(a.shoes === 'boots' ? '#2a1d15' : '#f4f4f4');
  const hair = M(a.hairColor), hairD = M(shade(a.hairColor, 0.7));
  const gold = M('#f2c230', { emissive: '#3a2a00' }), silver = M('#e4e8ee', { emissive: '#202428' });
  const shorts = a.bottom === 'shorts', skirt = a.bottom === 'skirt';

  // ----- legs (hip pivot -> knee pivot) -----
  const legs = [-0.2, 0.2].map((x) => {
    const L = new THREE.Group(); L.position.set(x * hip, 1.05, 0); body.add(L);
    const lw = 0.32 * Math.sqrt(wid);
    bx(L, lw, 0.56, 0.38, skirt ? skin : bot, 0, -0.27, 0);
    if (a.bottom === 'cargo') bx(L, 0.05, 0.18, 0.2, botD, x < 0 ? -lw / 2 - 0.02 : lw / 2 + 0.02, -0.32, 0);
    if (a.bottom === 'joggers') bx(L, lw + 0.02, 0.04, 0.4, botD, 0, -0.02, 0);
    const K = new THREE.Group(); K.position.set(0, -0.53, 0); L.add(K); L.userData.K = K;
    bx(K, lw - 0.01, 0.46, 0.36, shorts || skirt ? skin : bot, 0, -0.23, 0);
    if (a.bottom === 'joggers') bx(K, lw + 0.01, 0.07, 0.38, botD, 0, -0.42, 0);
    if (a.bottom === 'jeans') bx(K, lw + 0.01, 0.05, 0.38, botD, 0, -0.44, 0);
    // shoes: upper + sole + toe cap (+ ankle collar for high-tops/boots)
    const tall = a.shoes === 'hightops' || a.shoes === 'boots';
    if (a.shoes === 'slides') { bx(K, 0.34, 0.05, 0.54, sole, 0, -0.52, 0.06); bx(K, 0.34, 0.08, 0.2, shoe, 0, -0.46, 0.1); }
    else {
      bx(K, 0.36, tall ? 0.26 : 0.16, 0.52, shoe, 0, tall ? -0.42 : -0.46, 0.06);
      bx(K, 0.38, 0.06, 0.56, sole, 0, -0.54, 0.07);
      bx(K, 0.3, 0.05, 0.12, sole, 0, -0.39 + (tall ? 0.02 : -0.03), 0.28);
      if (a.shoes === 'sneakers' || a.shoes === 'hightops') bx(K, 0.02, 0.08, 0.26, M(shade(a.shoeColor, 0.55)), x < 0 ? -0.19 : 0.19, -0.46, 0.05);
    }
    return L;
  });
  // ----- hips / torso -----
  bx(body, 0.78 * hip, 0.26, 0.46, bot, 0, 1.1, 0);
  bx(body, 0.8 * hip, 0.05, 0.48, M('#1a1a1a'), 0, 1.22, 0);                   // belt
  bx(body, 0.1, 0.05, 0.02, gold, 0, 1.22, 0.245);                              // buckle
  if (skirt) bx(body, 0.9 * hip, 0.42, 0.54, bot, 0, 0.96, 0);
  const chest = new THREE.Group(); chest.position.y = 1.25; body.add(chest);     // twists while walking
  const crop = a.top === 'crop', tank = a.top === 'tank';
  const tw = 0.78 * Math.max(sh, hip * 0.9) * (fem ? 0.92 : 1);
  bx(chest, (fem ? 0.6 : 0.76) * wid, 0.3, 0.46 * Math.sqrt(wid), crop ? skin : top, 0, 0.15, 0);       // waist
  if (bd === 3) bx(chest, 0.7 * wid, 0.32, 0.12, crop ? skin : top, 0, 0.2, 0.25);                      // belly
  bx(chest, tw, 0.32, 0.48 * Math.sqrt(wid), top, 0, 0.44, 0);                                          // chest
  bx(chest, 1.06 * sh, 0.24, 0.54, tank ? skin : top, 0, 0.66, 0);                                       // shoulders
  if (tank) { bx(chest, tw, 0.1, 0.5, top, 0, 0.58, 0); for (const s of [-1, 1]) bx(chest, 0.1, 0.12, 0.5, top, s * 0.2, 0.7, 0); }
  if (fem) bx(chest, 0.5, 0.18, 0.12, top, 0, 0.47, 0.25);
  switch (a.top) {
    case 'hoodie':
      bx(chest, 0.6, 0.3, 0.2, top, 0, 0.82, -0.25);                       // hood folded behind neck
      bx(chest, 0.5, 0.18, 0.04, topD, 0, 0.17, 0.25);                     // front pocket
      for (const s of [-1, 1]) bx(chest, 0.03, 0.2, 0.03, M('#eeeeee'), s * 0.08, 0.6, 0.26);
      break;
    case 'jacket':
      bx(chest, 0.18, 0.62, 0.03, M('#f2f2f2'), 0, 0.42, 0.245);           // shirt under open jacket
      for (const s of [-1, 1]) bx(chest, 0.14, 0.22, 0.05, topD, s * 0.15, 0.68, 0.25);  // collar
      bx(chest, tw + 0.04, 0.05, 0.5, topD, 0, 0.01, 0);
      break;
    case 'jersey':
      bx(chest, 0.3, 0.3, 0.02, numberMat(String((a.height || 7) % 100), '#ffffff', a.topColor), 0, 0.42, 0.25);
      bx(chest, 1.07 * sh, 0.04, 0.55, M('#ffffff'), 0, 0.77, 0);
      break;
    case 'tee': bx(chest, 0.26, 0.05, 0.04, topD, 0, 0.76, 0.24); break;
  }
  // ----- arms (shoulder pivot -> elbow pivot) -----
  const sleeve = { tee: 'short', crop: 'short', jersey: 'none', tank: 'none', hoodie: 'long', jacket: 'long' }[a.top] || 'short';
  const arms = [-1, 1].map((s) => {
    const A = new THREE.Group(); A.position.set(s * (0.53 * sh + 0.11), 1.91, 0); chest.add(A); A.position.y -= 1.25;
    const tat = a.tattooArms === 'both' || (a.tattooArms === 'left' && s > 0) || (a.tattooArms === 'right' && s < 0);
    const bare = tat ? tattooMat(a.skin) : skin;
    const aw = 0.24 * Math.sqrt(wid);
    bx(A, aw, 0.5, 0.28, sleeve === 'none' ? bare : sleeve === 'short' ? top : top, 0, -0.24, 0);
    if (sleeve === 'short') { bx(A, aw + 0.02, 0.08, 0.3, topD, 0, -0.32, 0); bx(A, aw - 0.01, 0.14, 0.26, bare, 0, -0.42, 0); }
    const E = new THREE.Group(); E.position.set(0, -0.48, 0); A.add(E); A.userData.E = E;
    bx(E, aw - 0.01, 0.4, 0.27, sleeve === 'long' ? top : bare, 0, -0.18, 0);
    if (sleeve === 'long') bx(E, aw + 0.01, 0.07, 0.29, topD, 0, -0.36, 0);
    bx(E, aw - 0.02, 0.18, 0.26, skin, 0, -0.47, 0.01);                  // hand
    bx(E, 0.06, 0.1, 0.08, skin, -s * 0.1, -0.44, 0.1);                   // thumb
    if (a.watch && s < 0) { bx(E, aw + 0.03, 0.07, 0.3, gold, 0, -0.33, 0); bx(E, 0.1, 0.09, 0.04, M('#dfe8ff', { emissive: '#30405a' }), 0, -0.33, 0.16); }
    if (a.rings) bx(E, aw, 0.03, 0.28, gold, 0, -0.52, 0.01);
    return A;
  });
  // ----- neck & head -----
  bx(body, 0.2, 0.16, 0.2, a.tattooNeck ? M('#3a3550') : skin, 0, 1.99, 0);
  if (a.tattooNeck) bx(body, 0.21, 0.06, 0.21, skin, 0, 2.05, 0);
  const head = new THREE.Group(); head.position.set(0, 2.35, 0); body.add(head);
  buildHead(head, a, { M, skin, skinD, lip, hair, hairD, gold, silver, fem });
  // ----- jewelry on the chest -----
  if (a.chain !== 'none') {
    const cm = a.chain === 'silver' ? silver : gold, t = a.chain === 'cuban' ? 0.06 : 0.04;
    for (let i = 0; i <= 8; i++) { const u = i / 8 - 0.5; bx(chest, t, t, t, cm, u * 0.36, 0.72 - (0.25 - u * u) * 0.9, 0.26); }
    if (a.chain === 'pendant') { bx(chest, 0.14, 0.16, 0.04, M('#e8f6ff', { emissive: '#5a90c0' }), 0, 0.42, 0.27); bx(chest, 0.06, 0.06, 0.05, M('#9fe0ff', { emissive: '#3aa0e0' }), 0, 0.42, 0.28); }
  }
  // blob shadow (kit style)
  const blob = new THREE.Mesh(SHADOW_G, SHADOW); blob.position.y = 0.03; blob.renderOrder = -1; root.add(blob);

  // merge static boxes per moving part
  for (const g of [body, chest, head, ...legs, ...legs.map((l) => l.userData.K), ...arms, ...arms.map((x) => x.userData.E)]) merge(g);

  const unit = 2.72; // model height in kit units (to top of hair)
  const s = ((a.height || 178) / 100) / unit;
  root.scale.setScalar(s);
  root.userData.height = (a.height || 178) / 100;
  root.traverse((o) => { if (o.isMesh && o !== blob) { o.castShadow = shadows; } });

  let phase = 0, t = 0;
  root.userData.animate = (dt, speed, running) => {
    t += dt; root.rotation.z = 0;
    const moving = speed > 0.2, run = running ?? speed > 4;
    phase += dt * (moving ? 3 + Math.min(speed, 11) * 1.15 : 0);
    const amp = moving ? Math.min(0.9, 0.35 + speed * 0.1) : 0;
    const sw = Math.sin(phase) * amp;
    legs[0].rotation.x = sw; legs[1].rotation.x = -sw;
    legs[0].userData.K.rotation.x = Math.max(0, Math.sin(phase - 1.2)) * amp * 1.4;
    legs[1].userData.K.rotation.x = Math.max(0, -Math.sin(phase - 1.2)) * amp * 1.4;
    arms[0].rotation.x = -sw * 0.9; arms[1].rotation.x = sw * 0.9;
    arms[0].rotation.z = -0.06; arms[1].rotation.z = 0.06;
    const bend = moving ? (run ? -1.2 : -0.35) : -0.12;
    arms[0].userData.E.rotation.x = bend; arms[1].userData.E.rotation.x = bend;
    body.position.y = moving ? Math.abs(Math.cos(phase)) * 0.06 * amp : Math.sin(t * 1.8) * 0.008;
    chest.rotation.y = moving ? Math.sin(phase) * 0.1 * amp : Math.sin(t * 0.7) * 0.02;
    body.rotation.x = run ? 0.12 : 0;
    head.rotation.y = moving ? 0 : Math.sin(t * 0.4) * 0.12;
    root.rotation.x = 0;
    // combat poses (set by the combat system): aiming a gun, throwing a punch, knocked down
    const P = root.userData.pose;
    if (P.aim > 0) {
      const two = P.twoHand, k = P.aim, up = -Math.PI / 2 - P.pitch;
      arms[0].rotation.x += (up - arms[0].rotation.x) * k; arms[0].rotation.z = -0.06 + 0.12 * k; arms[0].userData.E.rotation.x = -0.05 * k - P.recoil;
      if (two) { arms[1].rotation.x += (up + 0.15 - arms[1].rotation.x) * k; arms[1].rotation.z = 0.06 - 0.5 * k; arms[1].userData.E.rotation.x = -0.35 * k; }
      chest.rotation.y = -0.15 * k; head.rotation.y = 0.15 * k;
      P.recoil = Math.max(0, P.recoil - dt * 6);
    }
    if (P.punch > 0) { const q = Math.sin(Math.min(1, P.punch / 0.3) * Math.PI); arms[0].rotation.x = -1.5 * q; arms[0].userData.E.rotation.x = -0.2 * (1 - q); chest.rotation.y = -0.4 * q; P.punch = Math.max(0, P.punch - dt); }
    if (P.carry && !P.hands && !(P.aim > 0)) { arms[0].rotation.x = arms[1].rotation.x = -1.25; arms[0].rotation.z = -0.32; arms[1].rotation.z = 0.32; arms[0].userData.E.rotation.x = arms[1].userData.E.rotation.x = -0.5; }
    if (P.hands) { arms[0].rotation.x = arms[1].rotation.x = -2.9; arms[0].rotation.z = -0.25; arms[1].rotation.z = 0.25; arms[0].userData.E.rotation.x = arms[1].userData.E.rotation.x = -0.4; }
    if (P.down) { root.rotation.x = -Math.PI / 2 * Math.min(1, P.down); P.down = Math.min(1, P.down + dt * 3); legs[0].rotation.x = legs[1].rotation.x = 0; arms[0].rotation.x = -0.3; arms[1].rotation.x = 0.4; body.position.y = 0.12; }
  };
  root.userData.pose = { aim: 0, pitch: 0, recoil: 0, twoHand: false, punch: 0, down: 0, hands: false, carry: false };
  root.userData.rightHand = () => arms[0].userData.E;
  root.userData.leftHand = () => arms[1].userData.E;
  root.userData.kitScale = s;
  // Dancing: a few styles (bounce, two-step, arms up, sway). seed varies timing so a crowd isn't in lockstep.
  root.userData.dance = (dt, style = 0, energy = 1, seed = 0) => {
    t += dt; const k = (t + seed) * (2.1 + (style % 2) * 0.5), e = Math.min(1.4, energy);
    const bounce = Math.abs(Math.sin(k * Math.PI)) * 0.09 * e;
    body.position.y = bounce; body.rotation.x = 0.05;
    chest.rotation.y = Math.sin(k * Math.PI * 0.5) * 0.35 * e; head.rotation.y = Math.sin(k * Math.PI * 0.5 + 0.6) * 0.2;
    const step = Math.sin(k * Math.PI) * 0.35 * e;
    legs[0].rotation.x = style === 1 ? step : 0.05; legs[1].rotation.x = style === 1 ? -step : -0.05;
    legs[0].userData.K.rotation.x = 0.15 + bounce * 3; legs[1].userData.K.rotation.x = 0.15 + bounce * 3;
    if (style === 2) { arms[0].rotation.x = -2.6 + Math.sin(k * Math.PI) * 0.3; arms[1].rotation.x = -2.6 - Math.sin(k * Math.PI) * 0.3; arms[0].rotation.z = -0.3; arms[1].rotation.z = 0.3; arms[0].userData.E.rotation.x = -0.3; arms[1].userData.E.rotation.x = -0.3; }
    else { arms[0].rotation.x = -0.5 + Math.sin(k * Math.PI) * 0.6 * e; arms[1].rotation.x = -0.5 - Math.sin(k * Math.PI) * 0.6 * e; arms[0].rotation.z = -0.25; arms[1].rotation.z = 0.25; arms[0].userData.E.rotation.x = -1.3; arms[1].userData.E.rotation.x = -1.3; }
    if (style === 3) { root.rotation.z = Math.sin(k * Math.PI * 0.5) * 0.06; } else root.rotation.z = 0;
  };
  // Performing on stage: mic hand up at the mouth, free hand punching the beat, knees bouncing.
  // beat: beats elapsed (fractional); energy 0..1.5 from the crowd's hype; style changes the free-hand move.
  root.userData.perform = (dt, beat, energy = 1, style = 0) => {
    t += dt; const e = Math.min(1.5, Math.max(0.3, energy)), ph = beat * Math.PI, b = Math.abs(Math.sin(ph));
    root.rotation.z = 0; root.rotation.x = 0;
    body.position.y = b * 0.07 * e; body.rotation.x = 0.06 + b * 0.04 * e;
    legs[0].rotation.x = 0.12 + Math.sin(ph * 0.5) * 0.12 * e; legs[1].rotation.x = -0.05 - Math.sin(ph * 0.5) * 0.12 * e;
    legs[0].userData.K.rotation.x = 0.2 + b * 0.35 * e; legs[1].userData.K.rotation.x = 0.2 + b * 0.35 * e;
    // mic hand (left arm) at the mouth
    const mp = root.userData.micPose || MIC_POSE; arms[1].rotation.x = mp[0]; arms[1].rotation.z = mp[1]; arms[1].rotation.y = mp[2]; arms[1].userData.E.rotation.x = mp[3];
    // free hand: bars on the beat, a wave over the crowd, or pointing out
    const k = Math.sin(ph);
    if (style === 1) { arms[0].rotation.x = -2.5 + k * 0.25; arms[0].rotation.z = -0.35 + Math.sin(ph * 0.5) * 0.35; arms[0].userData.E.rotation.x = -0.25; }
    else if (style === 2) { arms[0].rotation.x = -1.55 + b * 0.25; arms[0].rotation.z = -0.15; arms[0].userData.E.rotation.x = -0.1; }
    else { arms[0].rotation.x = -0.9 - b * 0.7 * e; arms[0].rotation.z = -0.2; arms[0].userData.E.rotation.x = -1.1 + b * 0.5; }
    chest.rotation.y = Math.sin(ph * 0.5) * 0.18 * e - 0.1; head.rotation.y = Math.sin(ph * 0.25) * 0.25; head.rotation.x = -b * 0.08;
  };
  root.userData.animate(0, 0);
  return root;
}

function buildHead(H, a, { M, skin, skinD, lip, hair, hairD, gold, silver, fem }) {
  const fw = 0.9 + a.faceWidth * 0.2, jaw = 0.86 + a.jaw * 0.24;
  const F = 0.31; // front face plane z
  bx(H, 0.62 * fw, 0.42, 0.62, skin, 0, 0.06, 0);                   // cranium
  bx(H, 0.58 * fw * jaw, 0.2, 0.6, skin, 0, -0.24, 0.005);           // jaw
  for (const s of [-1, 1]) { bx(H, 0.06, 0.14, 0.12, skin, s * 0.32 * fw, 0.0, 0.0); bx(H, 0.03, 0.08, 0.07, skinD, s * 0.345 * fw, 0.0, 0.0); }
  // eyes: white, iris, pupil glint, lid
  const es = 0.85 + a.eyeSize * 0.35, ex = 0.14 * fw;
  for (const s of [-1, 1]) {
    bx(H, 0.15 * es, 0.11 * es, 0.03, M('#fbfbf6'), s * ex, 0.04, F);
    bx(H, 0.08 * es, 0.1 * es, 0.035, M(a.eyeColor), s * ex + s * 0.012, 0.035, F + 0.004);
    bx(H, 0.035, 0.035, 0.04, M('#ffffff'), s * ex + s * 0.03, 0.06, F + 0.008);
    bx(H, 0.16 * es, 0.025, 0.035, skinD, s * ex, 0.04 + 0.065 * es, F);
    if (fem) bx(H, 0.04, 0.03, 0.04, M('#111111'), s * (ex + 0.08 * es), 0.08, F);   // lashes
    const bt = 0.025 + a.brows * 0.035;
    const brow = bx(H, 0.17, bt, 0.04, hairD, s * ex, 0.15, F + 0.005); brow.rotation.z = s * -0.08;
  }
  const ns = 0.8 + a.nose * 0.45;
  bx(H, 0.08 * ns, 0.14, 0.06, skin, 0, -0.06, F + 0.02);
  bx(H, 0.11 * ns, 0.04, 0.05, skinD, 0, -0.12, F + 0.02);
  const ls = 0.75 + a.lips * 0.5;
  bx(H, 0.2 * ls, 0.04 * ls, 0.035, lip, 0, -0.22, F);
  bx(H, 0.18 * ls, 0.035 * ls, 0.03, M(shade(fem ? '#b0304a' : a.skin, fem ? 0.85 : 0.72)), 0, -0.255, F - 0.005);
  if (a.grill) bx(H, 0.16, 0.03, 0.04, gold, 0, -0.237, F + 0.004);
  if (fem) for (const s of [-1, 1]) bx(H, 0.08, 0.05, 0.02, M('#f0a0b4'), s * 0.2 * fw, -0.1, F - 0.004);
  // piercings & face tattoo
  if (a.pierceEars) for (const s of [-1, 1]) bx(H, 0.04, 0.04, 0.04, a.chain === 'silver' ? silver : M('#e8f6ff', { emissive: '#5a90c0' }), s * 0.36 * fw, -0.06, 0.02);
  if (a.pierceNose) bx(H, 0.025, 0.04, 0.03, silver, 0.04, -0.12, F + 0.05);
  if (a.pierceBrow) bx(H, 0.025, 0.04, 0.03, silver, 0.22 * fw, 0.16, F + 0.02);
  if (a.pierceLip) bx(H, 0.03, 0.03, 0.03, silver, 0.06, -0.26, F + 0.02);
  if (a.tattooFace) bx(H, 0.03, 0.05, 0.02, M('#1a1622'), -0.16 * fw, -0.04, F + 0.003);
  // facial hair
  const fh = a.facialHair;
  if (fh === 'stubble') { bx(H, 0.56 * fw * jaw, 0.16, 0.02, M(shade(a.skin, 0.7)), 0, -0.25, F - 0.001); }
  if (fh === 'mustache' || fh === 'goatee' || fh === 'beard') bx(H, 0.26, 0.05, 0.04, hair, 0, -0.17, F + 0.01);
  if (fh === 'goatee') bx(H, 0.14, 0.12, 0.05, hair, 0, -0.32, F - 0.005);
  if (fh === 'beard') { bx(H, 0.62 * fw * jaw, 0.22, 0.12, hair, 0, -0.29, F - 0.04); for (const s of [-1, 1]) bx(H, 0.06, 0.3, 0.4, hair, s * 0.3 * fw * jaw, -0.12, 0.08); bx(H, 0.18, 0.04, 0.035, lip, 0, -0.22, F + 0.012); }
  // hair
  const W = 0.64 * fw, top = (h = 0.12) => bx(H, W, h, 0.64, hair, 0, 0.27 + h / 2 - 0.02, 0);
  const sides = (h = 0.2) => { for (const s of [-1, 1]) bx(H, 0.04, h, 0.5, hair, s * (W / 2), 0.26 - h / 2 + 0.04, -0.05); bx(H, W, h, 0.04, hair, 0, 0.26 - h / 2 + 0.04, -0.32); };
  const hatOn = a.hat !== 'none';
  switch (a.hair) {
    case 'buzz': top(0.05); sides(0.14); break;
    case 'fade': top(0.12); bx(H, W - 0.02, 0.05, 0.05, hair, 0, 0.27, F - 0.02); sides(0.1); break;
    case 'afro': if (!hatOn) bx(H, 0.92 * fw, 0.52, 0.86, hair, 0, 0.36, -0.06); else top(0.1); break;
    case 'twists': top(0.1); sides(0.2); if (!hatOn) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) bx(H, 0.09, 0.14, 0.09, i % 2 === j % 2 ? hair : hairD, -0.22 + i * 0.147, 0.38, -0.22 + j * 0.147); break;
    case 'dreads': top(0.12); sides(0.2); for (let i = 0; i < 9; i++) { const ang = Math.PI * (0.05 + 0.9 * i / 8); bx(H, 0.07, 0.62, 0.07, i % 2 ? hair : hairD, Math.cos(ang) * 0.33 * fw, -0.12, -Math.sin(ang) * 0.32 + 0.02); } break;
    case 'braids': top(0.1); sides(0.12); if (!hatOn) for (let i = 0; i < 5; i++) bx(H, 0.05, 0.05, 0.66, hairD, -0.2 + i * 0.1, 0.34, -0.01); break;
    case 'long': top(0.14); bx(H, W + 0.02, 0.8, 0.14, hair, 0, -0.08, -0.3); for (const s of [-1, 1]) bx(H, 0.07, 0.62, 0.42, hair, s * (W / 2 + 0.01), 0.0, 0.02); bx(H, W - 0.06, 0.08, 0.06, hair, 0, 0.24, F - 0.02); break;
    case 'ponytail': top(0.14); sides(0.16); bx(H, 0.16, 0.16, 0.12, hairD, 0, 0.16, -0.36); bx(H, 0.14, 0.5, 0.12, hair, 0, -0.14, -0.4); break;
    case 'bun': top(0.14); sides(0.16); if (!hatOn) bx(H, 0.28, 0.24, 0.28, hair, 0, 0.44, -0.12); break;
    case 'mohawk': sides(0.06); if (!hatOn) bx(H, 0.14, 0.3, 0.68, hair, 0, 0.4, 0); break;
    default: break; // bald
  }
  // headwear
  const hm = M(a.hatColor), hmD = M(shade(a.hatColor, 0.75));
  switch (a.hat) {
    case 'cap': case 'backwards': {
      bx(H, 0.68 * fw, 0.22, 0.68, hm, 0, 0.34, 0);
      bx(H, 0.08, 0.04, 0.08, hmD, 0, 0.47, 0);
      const f = a.hat === 'cap' ? 1 : -1;
      bx(H, 0.6 * fw, 0.05, 0.3, hmD, 0, 0.25, f * 0.46);
      if (f < 0) bx(H, 0.3, 0.08, 0.04, hmD, 0, 0.3, 0.34);
      break; }
    case 'beanie': bx(H, 0.68 * fw, 0.3, 0.68, hm, 0, 0.36, 0); bx(H, 0.7 * fw, 0.1, 0.7, hmD, 0, 0.24, 0); break;
    case 'bucket': bx(H, 0.66 * fw, 0.24, 0.66, hm, 0, 0.38, 0); bx(H, 0.96 * fw, 0.04, 0.96, hmD, 0, 0.26, 0); break;
    case 'durag': bx(H, 0.66 * fw, 0.18, 0.66, hm, 0, 0.32, 0); bx(H, 0.66 * fw, 0.12, 0.04, hm, 0, 0.2, -0.33); bx(H, 0.12, 0.5, 0.03, hmD, 0, -0.06, -0.35); break;
    default: break;
  }
  // glasses
  if (a.glasses !== 'none') {
    const shades = a.glasses === 'shades';
    const fm = M('#111111');
    bx(H, 0.62 * fw, 0.035, 0.04, fm, 0, 0.1, F + 0.03);
    for (const s of [-1, 1]) {
      if (shades) bx(H, 0.2, 0.13, 0.03, M('#0c0c12'), s * 0.14 * fw, 0.035, F + 0.03);
      else { bx(H, 0.2, 0.025, 0.03, fm, s * 0.14 * fw, -0.03, F + 0.03); for (const e of [-1, 1]) bx(H, 0.025, 0.13, 0.03, fm, s * 0.14 * fw + e * 0.09, 0.035, F + 0.03); }
      bx(H, 0.03, 0.03, 0.34, fm, s * 0.33 * fw, 0.1, 0.14);
    }
  }
}

export function disposeAvatar(obj) { obj.removeFromParent(); }
