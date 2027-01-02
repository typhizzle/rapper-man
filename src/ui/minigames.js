// Shift minigames for the restaurant and retail jobs. Each lasts 50 real seconds and stands in for a whole shift.
// Controls: tap/click, or number keys to pick, Enter to serve/confirm, Backspace to clear.
import { esc } from './panels.js';

const $ = (id) => document.getElementById(id);
const SHIFT_SECONDS = 50;
let active = null;
export function miniOpen() { return !!active; }

function shell(title, sub) {
  const el = $('mini'); el.classList.remove('hidden');
  el.innerHTML = `<div class="mcard"><div class="mtop"><h2>${esc(title)}</h2><div class="mstat"><span id="mTime">${SHIFT_SECONDS}</span>s · <span id="mScore">0</span> done · <span id="mErr">0</span> mistakes</div></div><p class="msub">${esc(sub)}</p><div id="mBody"></div></div>`;
}
function close() { $('mini').classList.add('hidden'); $('mini').innerHTML = ''; removeEventListener('keydown', active.key); clearInterval(active.timer); active = null; }

function runTimer(onEnd) {
  const t0 = performance.now();
  active.timer = setInterval(() => {
    const left = Math.max(0, SHIFT_SECONDS - (performance.now() - t0) / 1000);
    const el = $('mTime'); if (el) el.textContent = Math.ceil(left);
    active.elapsed = SHIFT_SECONDS - left;
    if (left <= 0) onEnd();
  }, 200);
}
function results(title, lines, onDone, result) {
  $('mBody').innerHTML = `<div class="mres"><h3>${esc(title)}</h3>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}<button class="gold" id="mDone">Finish shift</button></div>`;
  clearInterval(active.timer);
  $('mDone').onclick = () => { close(); onDone(result); };
  $('mDone').focus();
}

// ---------------- Restaurant: build each order exactly ----------------
const MENU = [['Burger', '#c8742e'], ['Chicken', '#e0a030'], ['Fries', '#f2c230'], ['Salad', '#4caf50'], ['Soda', '#c8102e'], ['Shake', '#f4a7c0']];
export function runRestaurant(placeName, onDone) {
  shell(`Shift at ${placeName}`, 'Build each ticket exactly, then serve. Fast and correct orders earn tips.');
  active = { correct: 0, wrong: 0, tips: 0, tray: [], order: [], orderT: 0, elapsed: 0 };
  const newOrder = () => {
    const n = 2 + Math.floor(Math.random() * 3), pool = MENU.map((m) => m[0]);
    active.order = []; while (active.order.length < n) { const it = pool[Math.floor(Math.random() * pool.length)]; if (!active.order.includes(it)) active.order.push(it); }
    active.tray = []; active.orderT = performance.now(); draw();
  };
  const draw = () => {
    $('mBody').innerHTML = `<div class="ticket"><small>Ticket #${active.correct + active.wrong + 1}</small><b>${active.order.map(esc).join(' + ')}</b></div>
      <div class="tray">Tray: ${active.tray.length ? active.tray.map(esc).join(', ') : '<i>empty</i>'}</div>
      <div class="mgrid">${MENU.map(([n, c], i) => `<button data-item="${n}" class="${active.tray.includes(n) ? 'on' : ''}" style="--c:${c}"><kbd>${i + 1}</kbd>${n}</button>`).join('')}</div>
      <div class="row"><button class="ghost" id="mClear">Clear</button><button class="gold" id="mServe">Serve</button></div>`;
    $('mBody').querySelectorAll('[data-item]').forEach((b) => (b.onclick = () => toggle(b.dataset.item)));
    $('mClear').onclick = () => { active.tray = []; draw(); };
    $('mServe').onclick = serve;
    $('mScore').textContent = active.correct; $('mErr').textContent = active.wrong;
  };
  const toggle = (it) => { const i = active.tray.indexOf(it); if (i >= 0) active.tray.splice(i, 1); else active.tray.push(it); draw(); };
  const serve = () => {
    const ok = active.tray.length === active.order.length && active.order.every((o) => active.tray.includes(o));
    if (ok) { active.correct++; if ((performance.now() - active.orderT) / 1000 < 6) active.tips += 4; else active.tips += 1; } else active.wrong++;
    newOrder();
  };
  active.key = (e) => {
    const n = Number(e.key); if (n >= 1 && n <= MENU.length) { toggle(MENU[n - 1][0]); e.preventDefault(); }
    if (e.key === 'Enter') { serve(); e.preventDefault(); } if (e.key === 'Backspace') { active.tray = []; draw(); }
  };
  addEventListener('keydown', active.key);
  newOrder();
  runTimer(() => {
    const a = active, total = a.correct + a.wrong;
    const perf = Math.min(1, a.correct / 7.5) * (total ? a.correct / total : 0);
    results('Shift over', [`${a.correct} orders right, ${a.wrong} wrong.`, `Tips: $${a.tips}.`], onDone, { performance: perf, tips: a.tips });
  });
}

// ---------------- Retail: scan every item, then hand back the right change ----------------
const GOODS = [['Chips', 3.49], ['Water', 1.99], ['T-shirt', 12.99], ['Batteries', 6.49], ['Headphones', 19.99], ['Shampoo', 5.79], ['Phone case', 14.5], ['Candy', 1.25], ['Socks', 7.99], ['Notebook', 3.15]];
export function runRetail(placeName, onDone) {
  shell(`Shift at ${placeName}`, 'Tap each item to scan it, then pick the correct change.');
  active = { served: 0, wrong: 0, basket: [], scanned: new Set(), paid: 0, opts: [], elapsed: 0 };
  const fmt = (n) => '$' + n.toFixed(2);
  const total = () => Math.round(active.basket.reduce((a, b) => a + b[1], 0) * 100) / 100;
  const newCustomer = () => {
    const n = 2 + Math.floor(Math.random() * 3); active.basket = [];
    while (active.basket.length < n) { const g = GOODS[Math.floor(Math.random() * GOODS.length)]; if (!active.basket.includes(g)) active.basket.push(g); }
    active.scanned = new Set(); const t = total();
    active.paid = [5, 10, 20, 50, 100].find((b) => b >= t + 0.01);
    const right = Math.round((active.paid - t) * 100) / 100;
    const s = new Set([right]); while (s.size < 3) { const d = (Math.random() < 0.5 ? -1 : 1) * [0.1, 1, 0.5, 2, 5][Math.floor(Math.random() * 5)]; const v = Math.round((right + d) * 100) / 100; if (v >= 0) s.add(v); }
    active.opts = [...s].sort(() => Math.random() - 0.5); active.right = right; draw();
  };
  const draw = () => {
    const done = active.scanned.size === active.basket.length;
    $('mBody').innerHTML = `<div class="mgrid">${active.basket.map(([n, p], i) => `<button data-i="${i}" class="${active.scanned.has(i) ? 'on' : ''}" style="--c:#9aa3ad"><kbd>${i + 1}</kbd>${esc(n)}<small>${active.scanned.has(i) ? fmt(p) : 'scan'}</small></button>`).join('')}</div>
      <div class="ticket">${done ? `Total <b>${fmt(total())}</b> · customer pays <b>${fmt(active.paid)}</b> · change?` : `Scanned ${active.scanned.size} of ${active.basket.length}`}</div>
      ${done ? `<div class="mgrid">${active.opts.map((o, i) => `<button data-o="${i}" style="--c:#2e8b57"><kbd>${String.fromCharCode(65 + i)}</kbd>${fmt(o)}</button>`).join('')}</div>` : ''}`;
    $('mBody').querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => scan(Number(b.dataset.i))));
    $('mBody').querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => pay(Number(b.dataset.o))));
    $('mScore').textContent = active.served; $('mErr').textContent = active.wrong;
  };
  const scan = (i) => { if (i < active.basket.length) { active.scanned.add(i); draw(); } };
  const pay = (i) => { if (active.scanned.size !== active.basket.length || i >= active.opts.length) return; if (active.opts[i] === active.right) active.served++; else active.wrong++; newCustomer(); };
  active.key = (e) => {
    const n = Number(e.key); if (n >= 1 && n <= 5) { scan(n - 1); e.preventDefault(); }
    const k = e.key.toUpperCase(); if (['A', 'B', 'C'].includes(k)) { pay(k.charCodeAt(0) - 65); e.preventDefault(); }
  };
  addEventListener('keydown', active.key);
  newCustomer();
  runTimer(() => {
    const a = active, tot = a.served + a.wrong;
    const perf = Math.min(1, a.served / 5.8) * (tot ? a.served / tot : 0);
    results('Shift over', [`${a.served} customers served right, ${a.wrong} mistakes.`, `Tips: $${a.served * 3}.`], onDone, { performance: perf, tips: a.served * 3 });
  });
}
