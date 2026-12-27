import { uiActive } from '../ui/padnav.js';
// One input layer for keyboard + mouse, gamepad and touch. Game code reads `input.move`, `input.look`, and action flags.
export const input = {
  move: { x: 0, y: 0 },     // -1..1, y = forward
  look: { x: 0, y: 0 },     // accumulated camera delta this frame (radians-ish)
  zoom: 0,
  sprint: false, jump: false,
  throttle: null, handbrake: false,   // driving: analog triggers when a gamepad has them; handbrake is held
  held: new Set(),           // held actions this frame ('fire', 'aim', 'jump')
  pressed: new Set(),       // one-shot actions this frame: 'interact','map','pause','inventory','jump','music'
  device: 'keyboard',
  enabled: true,
};
const keys = new Set(); let mouseL = false, mouseR = false;
const KEYMAP = { KeyE: 'interact', KeyF: 'interact', Enter: 'interact', KeyM: 'map', Escape: 'pause', KeyP: 'phone', KeyI: 'inventory', Tab: 'inventory', KeyN: 'music', KeyK: 'industry', Space: 'jump', KeyQ: 'weapon', KeyG: 'holster', KeyR: 'reload', KeyX: 'surrender', Digit1: 'w1', Digit2: 'w2', Digit3: 'w3', Digit4: 'w4', Digit5: 'w5', Digit6: 'w6' };

export function initInput(canvas, touchRoot) {
  addEventListener('keydown', (e) => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    keys.add(e.code); input.device = 'keyboard';
    if (KEYMAP[e.code] && !e.repeat) { input.pressed.add(KEYMAP[e.code]); if (e.code === 'Tab' || e.code === 'Space') e.preventDefault(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  // mouse look: drag with any button, or pointer lock after a click
  let dragging = false, lx = 0, ly = 0;
  canvas.addEventListener('mousedown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; if (e.button === 0) mouseL = true; if (e.button === 2) mouseR = true; });
  addEventListener('mouseup', (e) => { dragging = false; if (e.button === 0) mouseL = false; if (e.button === 2) mouseR = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas) { input.look.x += e.movementX * 0.0025; input.look.y += e.movementY * 0.0025; return; }
    if (!dragging) return; input.look.x += (e.clientX - lx) * 0.005; input.look.y += (e.clientY - ly) * 0.005; lx = e.clientX; ly = e.clientY;
  });
  canvas.addEventListener('dblclick', () => { try { canvas.requestPointerLock && canvas.requestPointerLock()?.catch?.(() => {}); } catch {} });
  canvas.addEventListener('wheel', (e) => { input.zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  initTouch(touchRoot, canvas);
}

// ---- touch: left virtual stick, right-side drag to look, buttons ----
let stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 }, lookT = { id: null, x: 0, y: 0 };
function initTouch(root, canvas) {
  const base = root.querySelector('#stick'), knob = root.querySelector('#knob');
  const showTouch = () => { if (input.device !== 'touch') { input.device = 'touch'; document.body.classList.add('touch'); } };
  canvas.addEventListener('touchstart', (e) => {
    showTouch();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.45 && stick.id === null) { stick = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0 }; base.style.display = 'block'; base.style.left = t.clientX + 'px'; base.style.top = t.clientY + 'px'; knob.style.transform = 'translate(-50%,-50%)'; }
      else if (lookT.id === null) lookT = { id: t.identifier, x: t.clientX, y: t.clientY };
    }
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stick.id) {
        let dx = t.clientX - stick.ox, dy = t.clientY - stick.oy; const m = Math.hypot(dx, dy), R = 55;
        if (m > R) { dx *= R / m; dy *= R / m; }
        stick.x = dx / R; stick.y = -dy / R; knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      } else if (t.identifier === lookT.id) { input.look.x += (t.clientX - lookT.x) * 0.006; input.look.y += (t.clientY - lookT.y) * 0.006; lookT.x = t.clientX; lookT.y = t.clientY; }
    }
    e.preventDefault();
  }, { passive: false });
  const end = (e) => { for (const t of e.changedTouches) { if (t.identifier === stick.id) { stick = { id: null, x: 0, y: 0 }; base.style.display = 'none'; } if (t.identifier === lookT.id) lookT.id = null; } };
  canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
  root.querySelectorAll('[data-act]').forEach((b) => {
    const act = b.dataset.act;
    b.addEventListener('touchstart', (e) => { showTouch(); e.preventDefault(); touchHeld.add(act); if (act === 'sprint') { touchSprint = !touchSprint; b.classList.toggle('on', touchSprint); } else input.pressed.add(act); }, { passive: false });
    b.addEventListener('touchend', () => touchHeld.delete(act)); b.addEventListener('touchcancel', () => touchHeld.delete(act));
    b.addEventListener('click', () => { if (act === 'sprint') { touchSprint = !touchSprint; b.classList.toggle('on', touchSprint); } else input.pressed.add(act); });   // mouse clicks; real touches never get here
  });
}
let touchSprint = false; const touchHeld = new Set();

// ---- gamepad (standard mapping) ----
const padPrev = {};
function pollPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p) continue;
    // a menu owns the controller: remember button states so nothing fires when it closes
    if (uiActive()) { p.buttons.forEach((b, i) => { padPrev[i] = !!(b && b.pressed); }); input.device = 'gamepad'; return null; }
    const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
    const lx = dz(p.axes[0] || 0), ly = dz(p.axes[1] || 0), rx = dz(p.axes[2] || 0), ry = dz(p.axes[3] || 0);
    const btn = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
    const edge = (i, act) => { const b = btn(i); if (b && !padPrev[i]) input.pressed.add(act); padPrev[i] = b; };
    if (lx || ly || rx || ry || p.buttons.some((b) => b.pressed)) input.device = 'gamepad';
    edge(0, 'interact'); edge(1, 'jump'); edge(3, 'phone'); edge(4, 'inventory'); edge(2, 'music'); edge(8, 'map'); edge(9, 'pause'); edge(12, 'weapon'); edge(13, 'holster'); edge(14, 'surrender'); edge(15, 'reload');
    const val = (i) => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
    return { lx, ly, rx, ry, sprint: btn(10) || btn(5), rt: val(7), lt: val(6), b: btn(1), rb: btn(5), lb: btn(4) };
  }
  return null;
}

export function updateInput(dt) {
  let x = 0, y = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  let sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const pad = pollPad();
  if (pad) { x += pad.lx; y -= pad.ly; input.look.x += pad.rx * dt * 2.6; input.look.y += pad.ry * dt * 2.0; sprint = sprint || pad.sprint; }
  if (stick.id !== null) { x += stick.x; y += stick.y; }
  sprint = sprint || touchSprint;
  // driving + combat holds
  input.throttle = pad && (pad.rt > 0.05 || pad.lt > 0.05) ? pad.rt - pad.lt : null;
  input.handbrake = keys.has('Space') || !!(pad && pad.b) || touchHeld.has('jump');
  input.held.clear();
  if (mouseL || keys.has('KeyJ') || (pad && pad.rt > 0.5) || touchHeld.has('fire')) input.held.add('fire');
  if (mouseR || (pad && pad.lt > 0.5) || touchHeld.has('aim')) input.held.add('aim');
  if (pad && pad.rt > 0.5) sprint = false;
  const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
  input.move.x = x; input.move.y = y; input.sprint = sprint;
}
export function endFrame() { input.look.x = 0; input.look.y = 0; input.zoom = 0; input.pressed.clear(); }
export function consume(act) { if (input.pressed.has(act)) { input.pressed.delete(act); return true; } return false; }
