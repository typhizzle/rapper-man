// HUD: clock, location, money, needs, minimap, interaction prompt, toasts and the autosave status line.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { formatDate, formatTime } from '../systems/calendar.js';
import { money } from '../systems/economy.js';
import { status as saveStatus } from '../systems/save.js';

const $ = (id) => document.getElementById(id);
let mm = null, mctx = null;

export function initHud() {
  mm = $('minimap'); mctx = mm.getContext('2d');
  bus.on('toast', (t) => { if (!game.simming) toast(t); });
}
export function toast(text, ms = 3200) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = text;
  $('toasts').appendChild(el); setTimeout(() => el.remove(), ms);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
}
export function setPrompt(text, key) {
  const p = $('prompt');
  if (!text) { p.classList.add('hidden'); return; }
  const k = key || (document.body.classList.contains('touch') ? 'Use' : 'E');
  p.innerHTML = `<kbd>${k}</kbd>`; p.appendChild(document.createTextNode(text)); p.classList.remove('hidden');
}
let lastSecond = -1;
export function updateHud(whereText) {
  const s = game.state;
  $('hTime').textContent = formatTime();
  $('hDate').textContent = formatDate();
  $('hWhere').textContent = whereText;
  const c = $('hCash'); c.textContent = money(s.finances.cash); c.style.color = s.finances.cash < 0 ? '#ff8a80' : '#9cff8a';
  $('hEnergy').style.width = s.needs.energy + '%';
  $('hHunger').style.width = s.needs.hunger + '%';
  $('hEnergy').closest('.barrow').classList.toggle('low', s.needs.energy < 20);
  $('hHunger').closest('.barrow').classList.toggle('low', s.needs.hunger < 20);
  const f = Math.floor((s.career && s.career.fans) || 0);
  $('hFans').textContent = f >= 1e6 ? (f / 1e6).toFixed(1) + 'M' : f >= 1e4 ? (f / 1e3).toFixed(1) + 'K' : f.toLocaleString('en-US');
  const sec = Math.floor(Date.now() / 1000);
  if (sec !== lastSecond) {
    lastSecond = sec;
    const t = saveStatus.lastSave ? new Date(saveStatus.lastSave).toLocaleTimeString() : '—';
    const where = [saveStatus.local && 'device', saveStatus.mirror && 'backup', saveStatus.cloud && 'cloud'].filter(Boolean).join(' + ') || 'not saved!';
    const ok = where !== 'not saved!'; $('savestat').textContent = ok ? '✓ Saved' : '⚠ Not saved'; $('savestat').title = `Autosaved ${t} · ${where}`; $('savestat').classList.toggle('bad', !ok);
  }
}
// Draws the rotating minimap centred on the player.
// A GTA-style car icon (side view) for vehicle markers on the minimap and the big map.
export function drawCarIcon(g, x, y, color, sz = 1) {
  g.save(); g.translate(x, y); g.scale(sz, sz);
  g.fillStyle = '#1a0a0e'; g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.fill();
  g.fillStyle = color; g.strokeStyle = '#1a0a0e'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(-8.5, 3); g.lineTo(-8.5, -1); g.lineTo(-5.5, -1.8); g.lineTo(-3, -5.5); g.lineTo(3.5, -5.5); g.lineTo(6, -1.8); g.lineTo(8.5, -1); g.lineTo(8.5, 3); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#1a0a0e'; g.fillRect(-2.6, -4.6, 2.3, 2.9); g.fillRect(0.6, -4.6, 2.5, 2.9);
  g.beginPath(); g.arc(-4.8, 3.6, 2.3, 0, Math.PI * 2); g.arc(4.8, 3.6, 2.3, 0, Math.PI * 2); g.fill();
  g.restore();
}
export function drawMinimap(city, px, pz, yaw, extraDots = [], playerRot = 0) {
  const W = mm.width, ctx = mctx, src = city.mapCanvas;
  const view = 220; // metres across
  const scale = src.width / (city.half * 2);
  ctx.save();
  ctx.clearRect(0, 0, W, W);
  ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#3b5a2c'; ctx.fillRect(0, 0, W, W);
  ctx.translate(W / 2, W / 2);
  ctx.rotate(yaw); // camera-forward points up
  const k = W / view;
  ctx.scale(k / scale, k / scale);
  ctx.drawImage(src, -(px + city.half) * scale, -(pz + city.half) * scale);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // markers
  const rot = (x, z) => { const dx = (x - px) * k, dz = (z - pz) * k, a = yaw; return [W / 2 + dx * Math.cos(a) - dz * Math.sin(a), W / 2 + dx * Math.sin(a) + dz * Math.cos(a)]; };
  for (const d of extraDots) {
    let [x, y] = rot(d.x, d.z); const dx = x - W / 2, dy = y - W / 2, r = Math.hypot(dx, dy), max = W / 2 - 12;
    if (r > max) { if (!d.edge) continue; x = W / 2 + dx / r * max; y = W / 2 + dy / r * max; }
    if (d.ring) { ctx.strokeStyle = d.ringColor || 'rgba(80,140,255,.8)'; ctx.fillStyle = d.ringFill || 'rgba(80,140,255,.12)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, d.ring * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    if (d.icon === 'car') { drawCarIcon(ctx, x, y, d.color, 1.35); continue; }
    ctx.fillStyle = d.color; ctx.beginPath(); ctx.arc(x, y, d.r || 7, 0, Math.PI * 2); ctx.fill();
    if (d.label) { ctx.fillStyle = '#111'; ctx.font = 'bold 13px Archivo, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(d.label, x, y + 1); }
  }
  // player arrow, turned to the way the player faces
  ctx.translate(W / 2, W / 2); ctx.rotate(Math.PI - (playerRot - yaw));
  ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#1a0a0e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(9, 10); ctx.lineTo(0, 5); ctx.lineTo(-9, 10); ctx.closePath(); ctx.stroke(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#f6efe6'; ctx.font = 'bold 18px Archivo, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('N', W / 2 + Math.sin(yaw) * (W / 2 - 16), W / 2 - Math.cos(yaw) * (W / 2 - 16) + 6);
}
