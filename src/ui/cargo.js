// The back of the delivery van: a small 3D view of the cargo bay. Find the box with your package number, lift it
// (only if nothing sits on it), and either take it or put it down somewhere else. Lifting turns the label face up;
// putting a box down drops it with a little bounce, and it leans or slides off if it lands half over an edge.
import * as THREE from 'three';
import * as C from '../systems/cargo.js';

let R = null;   // { renderer, scene, camera, boxes: Map(id → mesh), held, anim[], raf, opts, task, sel, spot, padPrev }
const $ = (id) => document.getElementById(id);
export const cargoOpen = () => !!R;

const CARD = ['#c89b62', '#b98a52', '#d4a96f', '#c29257', '#b08049'];
function labelTex(num, area) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#c89b62'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fbfaf5'; g.fillRect(22, 40, 212, 176); g.strokeStyle = '#222'; g.lineWidth = 4; g.strokeRect(22, 40, 212, 176);
  g.fillStyle = '#111'; g.textAlign = 'center'; g.font = 'bold 104px system-ui, sans-serif'; g.fillText('#' + num, 128, 148);
  g.font = 'bold 24px system-ui, sans-serif'; g.fillText(String(area || '').toUpperCase().slice(0, 16), 128, 196);
  for (let i = 0; i < 14; i++) g.fillRect(40 + i * 13, 60, i % 3 ? 4 : 7, 22);   // barcode stripes
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function tapeTex(col) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = col; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(120,80,30,.35)'; g.fillRect(26, 0, 12, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function boxMesh(b, i) {
  const col = CARD[i % CARD.length], plain = new THREE.MeshStandardMaterial({ map: tapeTex(col), roughness: 0.9 });
  const mats = [0, 1, 2, 3, 4, 5].map((f) => f === b.label ? new THREE.MeshStandardMaterial({ map: labelTex(b.num, b.area), roughness: 0.85 }) : plain);
  const m = new THREE.Mesh(new THREE.BoxGeometry(b.dims[0], b.dims[1], b.dims[2]), mats);
  m.userData.id = b.id; return m;
}
// The box's resting orientation: its 90° turn, then the lean about a world axis.
function restQuat(b) {
  const m = b.m, M = new THREE.Matrix4().set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
  const q = new THREE.Quaternion().setFromRotationMatrix(M);
  if (b.tilt) q.premultiply(new THREE.Quaternion().setFromAxisAngle(b.tilt.axis === 'z' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), b.tilt.a));
  return q;
}
const HOLD = new THREE.Vector3(0.42, 1.0, 1.55);   // off to the right so you can still see the other boxes
const live = () => R.task.cargo.filter((b) => !b.gone);
const byId = (id) => R.task.cargo.find((b) => b.id === id);

function buildScene() {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#14100d');
  scene.add(new THREE.HemisphereLight('#fff4e0', '#3a2a1a', 1.1));
  const lamp = new THREE.PointLight('#fff2d6', 14, 7, 1.6); lamp.position.set(0, 1.5, 0.2); scene.add(lamp);
  const sun = new THREE.DirectionalLight('#ffe9c4', 1.1); sun.position.set(0.6, 2.5, 4); scene.add(sun);
  const W = C.BAY.x1 - C.BAY.x0, D = C.BAY.z1 - C.BAY.z0, cz = (C.BAY.z0 + C.BAY.z1) / 2;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 0.06, D + 0.1), new THREE.MeshStandardMaterial({ color: '#4a4a4f', roughness: 0.8 }));
  floor.position.set(0, -0.03, cz); floor.userData.floor = true; scene.add(floor);
  // ridged floor strips
  for (let i = -3; i <= 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, D), new THREE.MeshStandardMaterial({ color: '#5d5d63' })); s.position.set(i * 0.24, 0.006, cz); scene.add(s); }
  const wallM = new THREE.MeshStandardMaterial({ color: '#e9e6de', roughness: 0.9 });
  for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.06, C.BAY.h, D), wallM); w.position.set(sx * (W / 2 + 0.03), C.BAY.h / 2, cz); scene.add(w);
    const door = new THREE.Mesh(new THREE.BoxGeometry(W / 2, C.BAY.h, 0.05), new THREE.MeshStandardMaterial({ color: '#f3efe6' })); door.position.set(sx * (W / 2 + W / 4 + 0.05), C.BAY.h / 2, C.BAY.z1 + 0.35); door.rotation.y = sx * -1.2; scene.add(door);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(W / 2 + 0.01, 0.14, 0.055), new THREE.MeshStandardMaterial({ color: '#f07a1a' })); stripe.position.copy(door.position); stripe.position.y = 0.75; stripe.rotation.y = door.rotation.y; scene.add(stripe); }
  const back = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, C.BAY.h, 0.06), wallM); back.position.set(0, C.BAY.h / 2, C.BAY.z0 - 0.03); scene.add(back);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.05, D), wallM); roof.position.set(0, C.BAY.h + 0.02, cz); scene.add(roof);
  return scene;
}
function syncMesh(b) {
  const m = R.boxes.get(b.id); if (!m) return;
  if (b.held) return;
  m.position.set(b.p[0], b.p[1], b.p[2]); m.quaternion.copy(restQuat(b));
}

// Open the bay. opts: { want: package number, onTake(num), onClose(), msg(text) }
export function openCargo(task, opts) {
  if (R) return;
  const el = $('cargo'); el.classList.remove('hidden');
  // a fresh canvas each time: a closed WebGL context can't be reused
  const old = $('cargoCanvas'), canvas = document.createElement('canvas'); canvas.id = 'cargoCanvas'; old.replaceWith(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace;
  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 30);
  R = { renderer, scene: buildScene(), camera, boxes: new Map(), held: null, anim: [], opts, task, sel: 0, spot: 0, padPrev: {}, t: 0 };
  live().forEach((b, i) => { const m = boxMesh(b, i); R.boxes.set(b.id, m); R.scene.add(m); syncMesh(b); });
  // something you were carrying goes back into your hands
  if (task.carry != null) { const b = live().find((x) => x.num === task.carry); if (b) { b.held = true; R.held = b; R.boxes.get(b.id).position.copy(HOLD); } task.carry = null; opts.onCarry && opts.onCarry(null); }
  canvas.onpointerdown = onTap;
  addEventListener('keydown', onKey, true);
  $('cargoClose').onclick = closeCargo;
  $('cargoTake').onclick = take;
  resize(); addEventListener('resize', resize);
  update(); loop();
}
function resize() {
  if (!R) return; const c = $('cargoCanvas'), w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight;
  R.renderer.setSize(w, h, false); R.camera.aspect = w / h;
  // fit the whole bay: pull the camera back on narrow (portrait) screens
  HOLD.x = w / h < 0.9 ? 0.2 : 0.42; const far = w / h < 0.9 ? 3.45 : 2.95; R.camera.position.set(0, 1.85, far); R.camera.lookAt(0, 0.35, -0.25); R.camera.updateProjectionMatrix();
}
export function closeCargo() {
  if (!R) return;
  if (R.held) putDown(0, 1.05, true);   // closing with a box in your hands puts it back
  cancelAnimationFrame(R.raf); removeEventListener('keydown', onKey, true); removeEventListener('resize', resize);
  R.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); } });
  R.renderer.dispose(); R.renderer.forceContextLoss && R.renderer.forceContextLoss();
  const o = R.opts; R = null; $('cargo').classList.add('hidden'); o.onClose && o.onClose();
}
function say(t, bad) { const m = $('cargoMsg'); m.textContent = t; m.classList.toggle('bad', !!bad); }
function update() {
  if (!R) return;
  $('cargoHead').innerHTML = `Find package <b>#${R.opts.want}</b>${R.opts.area ? ` for ${R.opts.area}` : ''}`;
  const h = R.held, right = h && h.num === R.opts.want;
  $('cargoTake').classList.toggle('hidden', !right);
  if (!h) say(R.padMode ? 'Pick a box with the arrows / D-pad, then press E / A to lift it.' : 'Tap a box to lift it. Boxes with something on top have to be moved first.');
  else if (right) say(`That's it: #${h.num}. Take it, or put it down somewhere.`);
  else say(`That's #${h.num}, not #${R.opts.want}. Put it down somewhere${R.padMode ? ' (arrows pick a spot, E / A drops it)' : ' (tap the floor or another box)'}.`, true);
}
function pickable() { return live().filter((b) => !b.held); }
function lift(b) {
  if (R.held) return;
  const blockers = C.onTop(R.task.cargo, b);
  if (blockers.length) { say(`Something's sitting on #${b.num}. Move ${blockers.length > 1 ? 'the boxes' : `#${blockers[0].num}`} on top first.`, true); shake(b); return; }
  const m = R.boxes.get(b.id), from = m.position.clone(), q0 = m.quaternion.clone();
  b.m = C.labelUp(b); b.tilt = null; b.held = true; R.held = b; b.on = [];
  const q1 = restQuat(b); q1.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.35));   // tipped toward you so the label reads
  R.anim.push({ m, t: 0, dur: 0.38, f: (k) => { const e = 1 - (1 - k) ** 3; m.position.lerpVectors(from, HOLD, e); m.position.y += Math.sin(k * Math.PI) * 0.15; m.quaternion.slerpQuaternions(q0, q1, e); } });
  update();
}
function putDown(x, z, instant) {
  const b = R.held; if (!b) return;
  b.held = false; R.held = null;
  const res = C.place(R.task.cargo, b, x, z);
  const m = R.boxes.get(b.id), from = m.position.clone(), q0 = m.quaternion.clone(), to = new THREE.Vector3(...b.p), q1 = restQuat(b);
  if (instant) { syncMesh(b); return; }
  const wob = res.tipped ? 0.05 : 0.03, axis = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
  R.anim.push({ m, t: 0, dur: 0.75, f: (k) => {
    if (k < 0.45) { const e = (k / 0.45) ** 2; m.position.lerpVectors(from, to, e); m.quaternion.slerpQuaternions(q0, q1, Math.min(1, e * 1.1)); }
    else { const w = (k - 0.45) / 0.55, d = Math.exp(-w * 5) * Math.sin(w * 18); m.position.copy(to); m.position.y += Math.abs(d) * 0.02; m.quaternion.copy(q1).multiply(new THREE.Quaternion().setFromAxisAngle(axis, d * wob * 6)); }
    if (k >= 1) syncMesh(b); } });
  say(res.slid ? `#${b.num} slid off the edge.` : res.tipped ? `#${b.num} landed half over the edge and is leaning.` : `Put #${b.num} down.`);
  setTimeout(update, 900);
}
function shake(b) { const m = R.boxes.get(b.id), p = m.position.clone(); R.anim.push({ m, t: 0, dur: 0.3, f: (k) => { m.position.copy(p); m.position.x += Math.sin(k * 40) * 0.015 * (1 - k); } }); }
function take() {
  const b = R.held; if (!b || b.num !== R.opts.want) return;
  R.held = null; b.held = false; R.task.carry = b.num;
  const o = R.opts; const t = R.task; R.boxes.get(b.id).visible = false;
  closeCargo(); o.onTake && o.onTake(b.num, t);
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function onTap(ev) {
  if (!R) return; R.padMode = false;
  const r = ev.target.getBoundingClientRect(); ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, R.camera);
  const meshes = [...R.boxes.values()].filter((m) => m.visible && !(R.held && m.userData.id === R.held.id));
  if (!R.held) {
    const hit = ray.intersectObjects(meshes)[0]; if (hit) lift(byId(hit.object.userData.id)); return;
  }
  // holding: drop where you tapped (the floor or a box top)
  const hit = ray.intersectObjects([...meshes, ...R.scene.children.filter((o) => o.userData.floor)])[0];
  if (hit) putDown(hit.point.x, hit.point.z);
}
// Keyboard / controller: arrows move a highlight, E / Enter / A act, Esc / B close.
const SPOTS = (() => { const a = []; for (const z of [-1.2, -0.55, 0.1, 0.75, 1.25]) for (const x of [-0.55, 0, 0.55]) a.push([x, z]); return a; })();
function onKey(e) {
  if (!R) return; const k = e.code;
  const nav = { ArrowLeft: -1, ArrowUp: -1, KeyA: -1, KeyW: -1, ArrowRight: 1, ArrowDown: 1, KeyD: 1, KeyS: 1 }[k];
  if (nav || ['KeyE', 'Enter', 'Space', 'Escape', 'KeyT'].includes(k)) { e.preventDefault(); e.stopPropagation(); }
  if (nav) return move(nav);
  if (k === 'Escape') return closeCargo();
  if (k === 'KeyT') return take();
  if (k === 'KeyE' || k === 'Enter' || k === 'Space') return act();
}
function move(d) {
  R.padMode = true;
  if (!R.held) { const p = pickable(); if (p.length) R.sel = (R.sel + d + p.length) % p.length; }
  else R.spot = (R.spot + d + SPOTS.length) % SPOTS.length;
  update();
}
function act() {
  R.padMode = true;
  if (!R.held) { const p = pickable(); if (p[R.sel % p.length]) lift(p[R.sel % p.length]); }
  else if (R.held.num === R.opts.want && R.spot === -1) take();
  else putDown(...SPOTS[R.spot]);
}
function pollPad() {
  const pad = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find(Boolean); if (!pad) return;
  const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed), prev = R.padPrev, edge = (i) => b(i) && !prev[i];
  const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
  if (edge(14) || edge(12)) move(-1); if (edge(15) || edge(13)) move(1);
  if (Math.abs(ax) > 0.6 || Math.abs(ay) > 0.6) { if (!prev.stick) move(ax + ay > 0 ? 1 : -1); prev.stick = true; } else prev.stick = false;
  if (edge(0)) act(); if (edge(1)) return closeCargo(); if (edge(3) || edge(2)) take();
  for (let i = 0; i < 16; i++) prev[i] = b(i);
}
let hl = null;
function loop() {
  if (!R) return;
  R.raf = requestAnimationFrame(loop);
  const now = performance.now(), dt = Math.min(0.05, (now - (R.last || now)) / 1000); R.last = now; R.t += dt;
  pollPad(); if (!R) return;
  R.anim = R.anim.filter((a) => { a.t += dt; const k = Math.min(1, a.t / a.dur); a.f(k); return k < 1; });
  if (R.held && !R.anim.length) { const m = R.boxes.get(R.held.id); m.position.y = HOLD.y + Math.sin(R.t * 2) * 0.01; }
  // highlight for keyboard / controller
  if (!hl) { hl = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.21, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false, transparent: true })); hl.renderOrder = 9; }
  if (hl.parent !== R.scene) R.scene.add(hl);
  hl.visible = !!R.padMode;
  if (R.padMode) {
    if (!R.held) { const p = pickable()[R.sel % Math.max(1, pickable().length)]; if (p) { const bb = C.bounds(p); hl.position.set(p.p[0], bb.top + 0.02, p.p[2]); } }
    else { const [x, z] = SPOTS[R.spot]; hl.position.set(x, 0.02, z); const top = live().filter((o) => !o.held).map((o) => ({ o, r: C.bounds(o) })).filter(({ r }) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1).reduce((m, u) => Math.max(m, u.r.top), 0); hl.position.y = top + 0.02; }
  }
  R.renderer.render(R.scene, R.camera);
}
export function _debug() { return R ? { held: R.held && R.held.num, want: R.opts.want, boxes: live().map((b) => ({ num: b.num, p: b.p, tilt: b.tilt, on: b.on, blocked: C.onTop(R.task.cargo, b).length > 0 })) } : null; }
export const _lift = (num) => { if (!R) return; const b = live().find((x) => x.num === num); if (b) lift(b); };
export const _drop = (x, z) => R && putDown(x, z);
export const _take = () => take();
