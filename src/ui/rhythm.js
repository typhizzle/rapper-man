// The live-performance rhythm game (Guitar Hero / Fortnite Festival style).
// Four lanes: controller A B X Y, keyboard D F J K, or the four touch pads. Notes come from the
// actual song: for beats made in the game, from its drums/chords/melody; for imported MP3/WAV
// files, from onsets detected in the audio itself. The song plays while its lyrics scroll.
// Easy mode (a setting): any button hits any lane; only timing matters.
// On phones (opts.tiles) it plays like Piano Tiles: four columns, tiles slide down, tap the column
// as its tile reaches the line at the bottom.
import { compose, beatPlayer, audioContext, stopAll } from '../music/beats.js';
import { getAudio } from '../music/audiostore.js';
import { esc } from './panels.js';

const $ = (id) => document.getElementById(id);
export const GRADES = [[92, 'Perfect'], [82, 'Great'], [68, 'Good'], [50, 'Average'], [30, 'Poor'], [0, 'Terrible']];
export const gradeOf = (pct) => GRADES.find(([t]) => pct >= t)[1];
export const gradeValue = (g) => ({ Perfect: 1, Great: 0.85, Good: 0.7, Average: 0.55, Poor: 0.35, Terrible: 0.15 }[g] ?? 0.5);
const LANES = [['A', 'D', '#2ad17a'], ['B', 'F', '#ff4a4a'], ['X', 'J', '#3a8bff'], ['Y', 'K', '#ffd23f']];
const KEYS = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };
const WIN = { perfect: 0.055, great: 0.095, good: 0.145 };
const DENSITY = { easy: 0.45, normal: 0.75, hard: 1 };
let active = null;
export const stageOpen = () => !!active;

// ---- charts ----
// Generated beats: kick → A, snare → B, chords → X, melody → Y, thinned by difficulty.
function chartFromBeat(beat, seconds, diff) {
  const song = compose(beat), bpm = beat.bpm * (song.pitch || 1), stepDur = 60 / bpm / 4;
  const loopSteps = song.steps, loops = Math.max(1, Math.round(seconds / (loopSteps * stepDur)));
  const notes = [], dens = DENSITY[diff] || 0.75;
  let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let L = 0; L < loops; L++) {
    const add = (arr, lane, keep) => { for (const x of arr) if (rnd() < keep) notes.push({ t: (L * loopSteps + x.s) * stepDur, lane }); };
    add(song.kick, 0, dens); add(song.snare, 1, Math.min(1, dens + 0.2)); add(song.chords, 2, dens); add(song.lead, 3, dens * 0.9);
    if (diff === 'hard') add(song.hat.filter((h) => h.s % 4 === 2), 2, 0.35);
  }
  return { notes: tidy(notes), stepDur, barDur: stepDur * 16, total: loops * loopSteps * stepDur, loops, bpm };
}
// Imported audio: energy-flux onsets, lane by where the energy is (low → A … high → Y).
async function chartFromAudio(buf, seconds, diff) {
  const sr = buf.sampleRate, ch = buf.getChannelData(0), start = Math.min(Math.max(0, buf.duration * 0.15), Math.max(0, buf.duration - seconds));
  const len = Math.min(buf.duration - start, seconds), hop = 1024, n = Math.floor(len * sr / hop);
  const e = new Float32Array(n), lo = new Float32Array(n), hi = new Float32Array(n);
  let lp = 0;
  for (let f = 0; f < n; f++) {
    let s = 0, l = 0, h = 0; const o = Math.floor(start * sr) + f * hop;
    for (let k = 0; k < hop; k++) { const v = ch[o + k] || 0; lp += 0.05 * (v - lp); s += v * v; l += lp * lp; h += (v - lp) * (v - lp); }
    e[f] = Math.sqrt(s / hop); lo[f] = l; hi[f] = h;
  }
  const notes = [], gap = { easy: 0.42, normal: 0.26, hard: 0.17 }[diff] || 0.26; let last = -1;
  for (let f = 8; f < n - 1; f++) {
    let avg = 0; for (let k = f - 8; k < f; k++) avg += e[k]; avg /= 8;
    const t = f * hop / sr;
    if (e[f] > avg * 1.35 + 0.01 && e[f] >= e[f + 1] && t - last >= gap) {
      const ratio = hi[f] / (lo[f] + hi[f] + 1e-9), lane = Math.min(3, Math.floor(ratio * 4.2 + (f % 2) * 0.4));
      notes.push({ t, lane }); last = t;
    }
  }
  return { notes: tidy(notes), start, total: len, barDur: 2, loops: 0 };
}
function tidy(notes) { notes.sort((a, b) => a.t - b.t); const out = []; for (const x of notes) { const p = out[out.length - 1]; if (p && Math.abs(p.t - x.t) < 0.06 && p.lane === x.lane) continue; if (p && Math.abs(p.t - x.t) < 0.03) continue; out.push({ ...x, hit: null }); } return out; }

// ---- the show ----
// opts: { song, beat (for generated songs), title, venue, crowd, easy, difficulty, seconds, onDone(result) }
export async function runStage(opts) {
  if (active) return;
  const seconds = opts.seconds || 60, diff = opts.difficulty || 'normal';
  const el = $('stage'); el.classList.remove('hidden'); el.classList.toggle('tiles', !!opts.tiles);
  el.innerHTML = `<canvas id="stCanvas"></canvas><div id="stHud"><div><b>${esc(opts.title || '')}</b><small>${esc(opts.venue || '')}</small></div><div id="stScore">0</div></div>
    <div id="stLyric"></div><div id="stMsg">Get ready…</div>
    ${opts.tiles ? '' : `<div id="stPads">${LANES.map(([b, k, c], i) => `<button data-lane="${i}" style="--c:${c}">${b}<small>${k}</small></button>`).join('')}</div>`}
    <button id="stQuit" class="ghost">Stop performing</button>`;
  const cv = $('stCanvas'), g = cv.getContext('2d');
  active = { notes: [], score: 0, combo: 0, best: 0, hits: 0, judged: 0, pts: 0, hype: 0.5, flash: [0, 0, 0, 0], msg: '', msgT: 0, done: false, easy: !!opts.easy, stray: 0, tiles: !!opts.tiles };
  const A = active;
  // Lyrics: one line per bar of the song.
  const lines = []; for (const sec of opts.song.sections || []) for (const b of sec.bars) if (String(b).trim()) lines.push(String(b).trim());
  // Build the chart and start audio.
  const ctx = audioContext(); if (ctx.state === 'suspended') try { await ctx.resume(); } catch {}
  let chart, src = null;
  try {
    if (opts.song.imported) {
      const blob = await getAudio(opts.song.imported.key);
      if (!blob) throw new Error('missing');
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      chart = await chartFromAudio(buf, seconds, diff);
      src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination);
      A.t0 = ctx.currentTime + 2.2; src.start(A.t0, chart.start, chart.total + 0.5);
    } else {
      chart = chartFromBeat(opts.beat, seconds, diff);
      A.t0 = ctx.currentTime + 2.2;
      setTimeout(() => { if (A.done) return; beatPlayer.play(opts.beat, { loops: chart.loops }); A.t0 = beatPlayer._next; }, 2100);
    }
  } catch (e) {
    // Imported audio missing on this device: fall back to a generated beat in the song's genre.
    chart = chartFromBeat(opts.beat || { seed: opts.song.id, genre: opts.song.genre, bpm: 140, mood: 'hype' }, seconds, diff);
    A.fallback = true; A.t0 = ctx.currentTime + 2.2;
    const b = opts.beat || { seed: opts.song.id, genre: opts.song.genre, bpm: 140, mood: 'hype' };
    setTimeout(() => { if (A.done) return; beatPlayer.play(b, { loops: chart.loops }); A.t0 = beatPlayer._next; }, 2100);
  }
  A.notes = chart.notes; A.total = chart.total; A.barDur = chart.barDur;
  if (A.fallback) A.msg = 'Song file is not on this device: performing over a beat instead.', A.msgT = 4;
  const now = () => ctx.currentTime - A.t0;
  window.__stage = { A, now };   // read by the automated tests
  const hit = (lane) => {
    if (A.done) return; const t = now(); A.flash[lane] = 0.15;
    let best = null, bd = 9;
    for (const nt of A.notes) { if (nt.hit !== null) continue; if (nt.t - t > WIN.good) break; if (!A.easy && nt.lane !== lane) continue; const d = Math.abs(nt.t - t); if (d < bd) { bd = d; best = nt; } }
    if (!best || bd > WIN.good) { A.combo = 0; A.stray++; A.pts = Math.max(0, A.pts - 25); A.hype = Math.max(0, A.hype - 0.01); return; }   // button mashing costs points
    const q = bd <= WIN.perfect ? 100 : bd <= WIN.great ? 80 : 50;
    best.hit = q; A.judged++; A.hits++; A.pts += q; A.combo++; A.best = Math.max(A.best, A.combo);
    A.score += q * (1 + Math.min(3, Math.floor(A.combo / 10)));
    A.hype = Math.min(1, A.hype + q / 4000);
    A.msg = q === 100 ? 'PERFECT' : q === 80 ? 'GREAT' : 'GOOD'; A.msgT = 0.4;
  };
  A.key = (e) => { const l = KEYS[e.code]; if (l != null && !e.repeat) { e.preventDefault(); e.stopPropagation(); hit(l); } };
  addEventListener('keydown', A.key, true);
  el.querySelectorAll('[data-lane]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); hit(Number(b.dataset.lane)); }));
  // tiles: tap anywhere in a column (several fingers at once work)
  if (A.tiles) cv.addEventListener('pointerdown', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); hit(Math.max(0, Math.min(3, Math.floor((e.clientX - r.left) / r.width * 4)))); });
  $('stQuit').onclick = () => finish(true);
  const padPrev = [];
  const finish = (quit) => {
    if (A.done) return; A.done = true;
    removeEventListener('keydown', A.key, true); if (src) try { src.stop(); } catch {} stopAll();
    for (const nt of A.notes) if (nt.hit === null && (quit || nt.t <= now() + 1)) { nt.hit = 0; A.judged++; }
    const total = A.notes.length || 1, pct = Math.round(A.pts / total) ;
    const grade = quit && A.judged < total * 0.5 ? 'Terrible' : gradeOf(pct);
    const res = { pct, grade, combo: A.best, hits: A.hits, notes: total, score: A.score, quit, fallback: !!A.fallback };
    $('stMsg').innerHTML = `<div class="stRes"><h2>${grade}</h2><p>${pct}% accuracy · ${A.hits}/${total} notes · best combo ${A.best}</p><button class="gold" id="stDone">Continue</button></div>`;
    $('stLyric').textContent = '';
    $('stDone').onclick = () => { el.classList.add('hidden'); el.innerHTML = ''; active = null; opts.onDone && opts.onDone(res); };
  };
  // Piano Tiles look: flat columns, tall tiles falling to a line near the bottom
  const LOOK = 1.6;   // seconds a tile takes to fall from the top to the line
  const drawTiles = (W, H, t) => {
    const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, `rgba(${40 + A.hype * 120},14,${70 - A.hype * 30},1)`); grd.addColorStop(1, '#0a0406'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
    const cw = W / 4, lineY = H * 0.84, topY = H * 0.13, tileH = Math.max(H * 0.11, 60 * devicePixelRatio);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = A.flash[i] > 0 ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.03)'; g.fillRect(i * cw, 0, cw, H);
      if (i) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(i * cw - 1, 0, 2 * devicePixelRatio, H); }
      A.flash[i] = Math.max(0, A.flash[i] - 0.016);
    }
    // the line you tap on
    g.fillStyle = 'rgba(255,210,63,.85)'; g.fillRect(0, lineY - 2 * devicePixelRatio, W, 4 * devicePixelRatio);
    for (const nt of A.notes) {
      const dt = nt.t - t; if (dt > LOOK) break;
      if (nt.hit !== null && nt.hit > 0) { if (dt > -0.15) { const y = lineY - (dt / LOOK) * (lineY - topY); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(nt.lane * cw + 4, y - tileH, cw - 8, tileH); } continue; }
      if (dt < -WIN.good && nt.hit === null) { nt.hit = 0; A.judged++; A.combo = 0; A.hype = Math.max(0, A.hype - 0.03); A.msg = 'MISS'; A.msgT = 0.3; continue; }
      if (dt < -0.3) continue;
      const y = lineY - (dt / LOOK) * (lineY - topY);   // tile's bottom edge reaches the line on the beat
      const x0 = nt.lane * cw + 4 * devicePixelRatio, w = cw - 8 * devicePixelRatio;
      g.fillStyle = nt.hit === 0 ? 'rgba(120,120,120,.6)' : LANES[nt.lane][2];
      g.beginPath(); g.roundRect ? g.roundRect(x0, y - tileH, w, tileH, 10 * devicePixelRatio) : g.rect(x0, y - tileH, w, tileH); g.fill();
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x0, y - 8 * devicePixelRatio, w, 8 * devicePixelRatio);
    }
    // hype meter along the bottom
    g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(0, H - 8 * devicePixelRatio, W, 8 * devicePixelRatio);
    g.fillStyle = A.hype > 0.66 ? '#2ad17a' : A.hype > 0.33 ? '#ffd23f' : '#ff4a4a'; g.fillRect(0, H - 8 * devicePixelRatio, W * A.hype, 8 * devicePixelRatio);
    $('stScore').textContent = `${A.score.toLocaleString('en-US')}  ×${1 + Math.min(3, Math.floor(A.combo / 10))}  combo ${A.combo}`;
    if (!A.done) {
      if (t < 0) $('stMsg').textContent = `Get ready… ${Math.ceil(-t)}`; else { $('stMsg').textContent = A.msgT > 0 ? A.msg : ''; A.msgT -= 0.016; }
      if (lines.length && t >= 0 && A.barDur) $('stLyric').textContent = lines[Math.floor(t / A.barDur) % lines.length];
      if (t > A.total + 0.6) finish(false);
    }
  };
  const draw = () => {
    if (!active || A !== active) return;
    const W = cv.width = cv.clientWidth * devicePixelRatio, H = cv.height = cv.clientHeight * devicePixelRatio, t = now();
    // gamepad buttons A B X Y
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) { if (!p) continue; for (let i = 0; i < 4; i++) { const b = !!(p.buttons[i] && p.buttons[i].pressed); if (b && !padPrev[i]) hit(i); padPrev[i] = b; } break; }
    g.clearRect(0, 0, W, H);
    if (A.tiles) { drawTiles(W, H, t); return requestAnimationFrame(draw); }
    // crowd glow
    const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, `rgba(${80 + A.hype * 150},20,${120 - A.hype * 60},1)`); grd.addColorStop(1, '#0a0406'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
    // highway in perspective
    const cx = W / 2, topY = H * 0.12, botY = H * 0.82, topW = Math.min(W * 0.22, 260 * devicePixelRatio), botW = Math.min(W * 0.92, 720 * devicePixelRatio);
    const X = (lane, y) => { const k = (y - topY) / (botY - topY), w = topW + (botW - topW) * k; return cx - w / 2 + w * (lane + 0.5) / 4; };
    const LW = (y) => (topW + (botW - topW) * (y - topY) / (botY - topY)) / 4;
    g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.moveTo(cx - topW / 2, topY); g.lineTo(cx + topW / 2, topY); g.lineTo(cx + botW / 2, botY + 40); g.lineTo(cx - botW / 2, botY + 40); g.closePath(); g.fill();
    for (let i = 1; i < 4; i++) { g.strokeStyle = 'rgba(255,255,255,.15)'; g.beginPath(); g.moveTo(cx - topW / 2 + topW * i / 4, topY); g.lineTo(cx - botW / 2 + botW * i / 4, botY + 40); g.stroke(); }
    // beat lines
    if (A.barDur) for (let k = Math.floor(t / (A.barDur / 4)); k < t / (A.barDur / 4) + 10; k++) { const dt = k * A.barDur / 4 - t; if (dt < 0) continue; const y = botY - (botY - topY) * Math.min(1, dt / 2.2); g.strokeStyle = k % 4 ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(X(0, y) - LW(y) / 2, y); g.lineTo(X(3, y) + LW(y) / 2, y); g.stroke(); }
    // hit line + targets
    for (let i = 0; i < 4; i++) { const c = LANES[i][2]; g.strokeStyle = c; g.lineWidth = 4 * devicePixelRatio; g.globalAlpha = 0.5 + A.flash[i] * 3; g.beginPath(); g.ellipse(X(i, botY), botY, LW(botY) * 0.38, LW(botY) * 0.16, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; A.flash[i] = Math.max(0, A.flash[i] - 0.016); }
    // notes (2.2 s of lookahead)
    for (const nt of A.notes) {
      const dt = nt.t - t; if (dt > 2.2) break; if (nt.hit !== null && nt.hit > 0) continue;
      if (dt < -WIN.good && nt.hit === null) { nt.hit = 0; A.judged++; A.combo = 0; A.hype = Math.max(0, A.hype - 0.03); A.msg = 'MISS'; A.msgT = 0.3; continue; }
      if (dt < -0.3) continue;
      const k = 1 - dt / 2.2, y = topY + (botY - topY) * k, w = LW(y) * 0.36;
      g.fillStyle = nt.hit === 0 ? 'rgba(120,120,120,.5)' : LANES[nt.lane][2]; g.beginPath(); g.ellipse(X(nt.lane, y), y, w, w * 0.45, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(X(nt.lane, y), y - w * 0.12, w * 0.5, w * 0.18, 0, 0, Math.PI * 2); g.fill();
    }
    // hype meter
    g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(W * 0.04, H * 0.2, 14 * devicePixelRatio, H * 0.5);
    g.fillStyle = A.hype > 0.66 ? '#2ad17a' : A.hype > 0.33 ? '#ffd23f' : '#ff4a4a'; g.fillRect(W * 0.04, H * 0.2 + H * 0.5 * (1 - A.hype), 14 * devicePixelRatio, H * 0.5 * A.hype);
    $('stScore').textContent = `${A.score.toLocaleString('en-US')}  ×${1 + Math.min(3, Math.floor(A.combo / 10))}  combo ${A.combo}`;
    if (!A.done) {
      if (t < 0) $('stMsg').textContent = `Get ready… ${Math.ceil(-t)}`; else { $('stMsg').textContent = A.msgT > 0 ? A.msg : ''; A.msgT -= 0.016; }
      if (lines.length && t >= 0 && A.barDur) $('stLyric').textContent = lines[Math.floor(t / A.barDur) % lines.length];
      if (t > A.total + 0.6) finish(false);
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}
