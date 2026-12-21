// Controller navigation for every menu: title, character creator, panels, dialogs, job minigames,
// court, the death screen. D-pad or left stick moves a highlight, A selects, B goes back / closes,
// LB / RB switch tabs, right stick scrolls, and left/right on a dropdown or slider changes it.
// While a menu is up, the controller doesn't also move the player or fire.

const OVERLAYS = ['#deathscreen', '#dialog', '#mini', '#stage', '#panel', '#creator', '#title'];
const FOCUSABLE = 'button, select, input, textarea, [data-action], .homecard, label.item.check';
let focused = null, prev = {}, repeatAt = 0, lastDir = null, active = false;

const visible = (el) => { if (!el || el.disabled) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.pointerEvents !== 'none'; };
// an overlay root can be click-through (the creator is, so the 3D preview shows); only its items need to take taps
const shown = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
function container() {
  for (const sel of OVERLAYS) {
    const el = document.querySelector(sel); if (!el || el.classList.contains('hidden') || !shown(el)) continue;
    if (sel === '#stage' && !el.querySelector('#stDone')) return 'game';   // the rhythm game reads A/B/X/Y itself
    return el;
  }
  return null;
}
function items(root) { return [...root.querySelectorAll(FOCUSABLE)].filter((el) => visible(el) && !el.closest('.hidden') && !(el.tagName === 'INPUT' && el.type === 'hidden')); }
export const uiActive = () => active;

function setFocus(el) {
  if (focused) focused.classList.remove('padfocus');
  focused = el; if (!el) return;
  el.classList.add('padfocus'); el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (el.tagName === 'INPUT' && el.type === 'text') el.focus({ preventScroll: true }); else if (document.activeElement && document.activeElement.blur && document.activeElement !== el) document.activeElement.blur();
}
// Spatial move: the nearest item in that direction, preferring ones lined up with the current one.
function move(list, dir) {
  if (!focused || !list.includes(focused)) return setFocus(list[0]);
  const a = focused.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  // pick the next row (or column) in that direction first, then the closest item on it,
  // so Down from a tab row lands on the first button below even if it sits at the far right
  const cand = [];
  for (const el of list) {
    if (el === focused) continue;
    const b = el.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2, dx = bx - ax, dy = by - ay;
    const along = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
    const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
    if (along <= 4) continue;
    cand.push({ el, along, across });
  }
  let best = null;
  if (cand.length) {
    const near = Math.min(...cand.map((c) => c.along)), band = dir === 'up' || dir === 'down' ? 24 : 40;
    const row = cand.filter((c) => c.along <= near + band);
    // horizontal moves stay on the same row when they can
    const pool = (dir === 'left' || dir === 'right') ? (cand.filter((c) => c.across < 18).length ? cand.filter((c) => c.across < 18) : cand) : row;
    best = pool.reduce((m, c) => (!m || c.across + c.along * 0.3 < m.across + m.along * 0.3 ? c : m), null).el;
  }
  if (best) setFocus(best);
}
function adjust(el, d) {
  if (el.tagName === 'SELECT') { const n = el.options.length; if (!n) return true; el.selectedIndex = (el.selectedIndex + d + n) % n; el.dispatchEvent(new Event('change', { bubbles: true })); return true; }
  if (el.tagName === 'INPUT' && (el.type === 'range' || el.type === 'number')) { const st = Number(el.step) || 1; el.value = String(Math.min(Number(el.max || 1e9), Math.max(Number(el.min || -1e9), Number(el.value) + d * st))); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; }
  return false;
}
function back(root) {
  const b = root.querySelector('[data-action="back"]:not(.hidden), #cBack, [data-action="close"]');
  if (b && visible(b)) { b.click(); return; }
  dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
}
function tabs(root, d) {
  const row = root.querySelector('.st-tabs, .tabs, #ctabs, .ptabs'); if (!row) return;
  const bs = [...row.querySelectorAll('button')].filter(visible); if (!bs.length) return;
  const i = Math.max(0, bs.findIndex((b) => b.classList.contains('on')));
  const nb = bs[(i + d + bs.length) % bs.length]; if (nb && nb.dataset.tab !== '__rand') nb.click(); else if (nb) bs[(i + d * 2 + bs.length) % bs.length].click();
  focused = null;
}

// Called every frame. Returns true when a menu owns the controller.
export function pollMenus(now = performance.now()) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : []; let p = null;
  for (const q of pads) if (q) { p = q; break; }
  const root = container();
  active = !!root && root !== 'game';
  if (!p || !active) { if (!active && focused) { focused.classList.remove('padfocus'); focused = null; } for (const k in prev) prev[k] = p ? !!(p.buttons[k] && p.buttons[k].pressed) : false; return active; }
  const btn = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
  const edge = (i) => { const b = btn(i), e = b && !prev[i]; prev[i] = b; return e; };
  const list = items(root);
  if (focused && (!document.contains(focused) || !list.includes(focused))) { focused.classList.remove('padfocus'); focused = null; }
  if (!focused && list.length) setFocus(list.find((el) => el.classList.contains('gold') || el.classList.contains('on')) || list[0]);
  // directions with auto-repeat
  const lx = p.axes[0] || 0, ly = p.axes[1] || 0;
  const dir = btn(12) || ly < -0.6 ? 'up' : btn(13) || ly > 0.6 ? 'down' : btn(14) || lx < -0.6 ? 'left' : btn(15) || lx > 0.6 ? 'right' : null;
  if (dir && (dir !== lastDir || now >= repeatAt)) {
    repeatAt = now + (dir !== lastDir ? 380 : 130);
    const horiz = dir === 'left' || dir === 'right';
    if (!(horiz && focused && adjust(focused, dir === 'left' ? -1 : 1))) move(list, dir);
  }
  lastDir = dir; for (const i of [12, 13, 14, 15]) prev[i] = btn(i);
  if (edge(0) && focused) { if (focused.tagName === 'SELECT') adjust(focused, 1); else focused.click(); }
  if (edge(1)) back(root);
  if (edge(4)) tabs(root, -1);
  if (edge(5)) tabs(root, 1);
  for (const i of [2, 3, 6, 7, 8, 9, 10, 11]) edge(i);
  const ry = p.axes[3] || 0;
  if (Math.abs(ry) > 0.2) { const sc = root.querySelector('#panelCard .pbody, #panelCard') || root; const t = [...root.querySelectorAll('*')].find((el) => el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY)) || sc; t.scrollTop += ry * 18; }
  return true;
}
