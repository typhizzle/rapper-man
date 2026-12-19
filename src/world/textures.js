// Procedural canvas textures: building windows (day + lit-at-night versions) and business signs.
import * as THREE from 'three';
import { Rng } from '../core/rng.js';

function tex(canvas, repeat = true) {
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4; return t;
}
// 4x4 window cells per texture: each cell = one 4m x 3.5m bay.
export function windowTextures(kind) {
  const S = 256, cells = 4, cs = S / cells, r = new Rng('win' + kind);
  const day = document.createElement('canvas'); day.width = day.height = S;
  const lit = document.createElement('canvas'); lit.width = lit.height = S;
  const d = day.getContext('2d'), l = lit.getContext('2d');
  d.fillStyle = '#ffffff'; d.fillRect(0, 0, S, S);
  l.fillStyle = '#000000'; l.fillRect(0, 0, S, S);
  d.fillStyle = 'rgba(0,0,0,0.12)'; d.fillRect(0, 0, S, 2); // subtle floor line at top
  for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
    const x = i * cs, y = j * cs;
    let wx, wy, ww, wh;
    if (kind === 'glass') { wx = x + 2; wy = y + 6; ww = cs - 4; wh = cs - 12; }
    else if (kind === 'warehouse') { wx = x + cs * 0.3; wy = y + cs * 0.15; ww = cs * 0.4; wh = cs * 0.2; }
    else { wx = x + cs * 0.25; wy = y + cs * 0.22; ww = cs * 0.5; wh = cs * 0.5; }
    d.fillStyle = kind === 'glass' ? '#5d7a93' : '#3c4a58'; d.fillRect(wx, wy, ww, wh);
    d.fillStyle = 'rgba(255,255,255,0.18)'; d.fillRect(wx, wy, ww * 0.35, wh);
    if (kind !== 'glass') { d.fillStyle = 'rgba(0,0,0,0.25)'; d.fillRect(wx - 2, wy + wh, ww + 4, 3); }
    if (r.chance(kind === 'glass' ? 0.45 : 0.4)) { l.fillStyle = r.pick(['#ffd98a', '#ffe9b8', '#fff3d6', '#bfe3ff']); l.fillRect(wx, wy, ww, wh); }
  }
  // texture v runs bottom-to-top in our UVs; canvas y is top-down — fine since pattern is symmetric per cell.
  return { map: tex(day), emissive: tex(lit) };
}

const signCache = new Map();
export function signTexture(text, bg, fg, neon = false) {
  const key = text + bg + fg + neon;
  if (signCache.has(key)) return signCache.get(key);
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, 496, 112);
  let size = 64; g.font = `900 ${size}px "Anton", Impact, "Arial Black", sans-serif`;
  while (g.measureText(text.toUpperCase()).width > 460 && size > 20) { size -= 2; g.font = `900 ${size}px "Anton", Impact, "Arial Black", sans-serif`; }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (neon) { g.shadowColor = fg; g.shadowBlur = 18; }
  g.fillText(text.toUpperCase(), 256, 68);
  const t = tex(c, false); signCache.set(key, t); return t;
}
