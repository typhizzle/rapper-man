// The live-performance rhythm game (Guitar Hero / Fortnite Festival style).
// Four lanes: controller A B X Y, keyboard D F J K, or the four touch pads. Notes come from the
// actual song: for beats made in the game, from its drums/chords/melody; for imported MP3/WAV
// files, from onsets detected in the audio itself. The song plays while its lyrics scroll.
// Easy mode (a setting): any button hits any lane; only timing matters.
// It's drawn as a see-through note highway over the live 3D stage (world/concert.js), the same on
// PC, controller and phone. On phones (opts.tiles) you tap the highway's columns as notes reach the
// line, Piano Tiles style: the whole width of the screen is split into the four columns.
import { compose, beatPlayer, audioContext, stopAll } from '../music/beats.js';
import { getAudio } from '../music/audiostore.js';
import { esc } from './panels.js';
import { feedConcert, concertOpen } from '../world/concert.js';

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
  el.classList.toggle('live', concertOpen()); document.body.classList.add('onstage');
  el.innerHTML = `<canvas id="stCanvas"></canvas><div id="stHud"><div><b>${esc(opts.title || '')}</b><small>${esc(opts.venue || '')}</small></div></div>
    <div id="stLyric"></div><div id="stMsg">Get ready…</div>
    <div id="stScoreBox"><div id="stStars"></div><div class="sb"><span>VOCAL SCORE</span><b id="stScore">0</b></div></div>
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
  // tap a column of the highway (outside it counts as the nearest edge column)
  if (A.tiles) cv.addEventListener('pointerdown', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(), hw = A.hw || { cx: r.width / 2, w: r.width }; hit(Math.max(0, Math.min(3, Math.floor((e.clientX - r.left - (hw.cx - hw.w / 2)) / hw.w * 4)))); });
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
    $('stDone').onclick = () => { document.body.classList.remove('onstage'); el.classList.add('hidden'); el.innerHTML = ''; active = null; opts.onDone && opts.onDone(res); };
  };
  // Fortnite Festival look: a see-through purple highway in perspective, notes as glowing gems,
  // a hit line near the bottom, multiplier dial under it, score and stars in the corner.
  const pad = () => navigator.getGamepads && [...navigator.getGamepads()].some((p) => p);
  const live = concertOpen();
  const draw = () => {
    if (!active || A !== active) return;
    const dpr = devicePixelRatio, W = cv.width = cv.clientWidth * dpr, H = cv.height = cv.clientHeight * dpr, t = now();
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) { if (!p) continue; for (let i = 0; i < 4; i++) { const b = !!(p.buttons[i] && p.buttons[i].pressed); if (b && !padPrev[i]) hit(i); padPrev[i] = b; } break; }
    g.clearRect(0, 0, W, H);
    feedConcert(t, A.barDur, A.hype);
    if (!live) { const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, `rgba(${60 + A.hype * 120},20,${110 - A.hype * 50},1)`); grd.addColorStop(1, '#0a0406'); g.fillStyle = grd; g.fillRect(0, 0, W, H); }
    const portrait = H > W;
    // highway shape: phones get a taller, wider one (you tap it); PC/controller a narrower centered one
    const cx = W / 2;
    const shortScr = H / dpr < 520, topY = A.tiles ? H * (portrait ? 0.46 : 0.28) : H * 0.4, botY = H * (A.tiles ? (portrait ? 0.86 : 0.78) : (shortScr ? 0.8 : 0.84));
    const botW = A.tiles ? W * (portrait ? 0.98 : 0.62) : Math.min(W * 0.46, 760 * dpr), topW = botW * (A.tiles ? 0.62 : 0.5);
    const edge = (k) => topW + (botW - topW) * k;
    const yAt = (k) => topY + (botY - topY) * k;
    const X = (lane, y) => { const k = (y - topY) / (botY - topY), w = edge(k); return cx - w / 2 + w * (lane + 0.5) / 4; };
    const LW = (y) => edge((y - topY) / (botY - topY)) / 4;
    const LOOK = A.tiles ? 1.6 : 2.0;
    A.hw = { cx: cx / dpr, w: botW / dpr };
    // road
    const road = g.createLinearGradient(0, topY, 0, botY); road.addColorStop(0, 'rgba(40,16,90,0.25)'); road.addColorStop(1, 'rgba(46,18,110,0.78)');
    g.fillStyle = road; g.beginPath(); g.moveTo(cx - topW / 2, topY); g.lineTo(cx + topW / 2, topY); g.lineTo(cx + botW / 2 * 1.02, botY + 30 * dpr); g.lineTo(cx - botW / 2 * 1.02, botY + 30 * dpr); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(190,150,255,.55)'; g.lineWidth = 2 * dpr; g.stroke();
    for (let i = 1; i < 4; i++) { g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 1.5 * dpr; g.beginPath(); g.moveTo(cx - topW / 2 + topW * i / 4, topY); g.lineTo(cx - botW / 2 + botW * i / 4, botY + 30 * dpr); g.stroke(); }
    // beat lines scrolling down
    if (A.barDur) for (let k = Math.floor(t / (A.barDur / 4)); k < t / (A.barDur / 4) + 12; k++) { const dt = k * A.barDur / 4 - t; if (dt < 0 || dt > LOOK) continue; const y = yAt(1 - dt / LOOK); g.strokeStyle = k % 4 ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(X(0, y) - LW(y) / 2, y); g.lineTo(X(3, y) + LW(y) / 2, y); g.stroke(); }
    // hit line: one glowing bar per lane + the hype bar right under it
    const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
    for (let i = 0; i < 4; i++) {
      const w = LW(botY) * 0.82, x = X(i, botY) - w / 2, h = 12 * dpr;
      g.fillStyle = A.flash[i] > 0 ? 'rgba(255,255,255,.95)' : 'rgba(20,8,40,.6)'; rr(x, botY - h / 2, w, h, h / 2); g.fill();
      g.strokeStyle = LANES[i][2]; g.lineWidth = 3 * dpr; g.globalAlpha = 0.75 + A.flash[i] * 2; g.stroke(); g.globalAlpha = 1;
      A.flash[i] = Math.max(0, A.flash[i] - 0.016);
    }
    const hbW = botW * 0.9; g.fillStyle = 'rgba(0,0,0,.5)'; rr(cx - hbW / 2, botY + 14 * dpr, hbW, 6 * dpr, 3 * dpr); g.fill();
    g.fillStyle = A.hype > 0.66 ? '#ffb43a' : A.hype > 0.33 ? '#ffd23f' : '#ff4a4a'; rr(cx - hbW / 2, botY + 14 * dpr, hbW * A.hype, 6 * dpr, 3 * dpr); g.fill();
    // notes: rounded glossy gems in their lane color
    for (const nt of A.notes) {
      const dt = nt.t - t; if (dt > LOOK) break;
      if (nt.hit !== null && nt.hit > 0) continue;
      if (dt < -WIN.good && nt.hit === null) { nt.hit = 0; A.judged++; A.combo = 0; A.hype = Math.max(0, A.hype - 0.03); A.msg = 'MISS'; A.msgT = 0.3; continue; }
      if (dt < -0.3) continue;
      const y = yAt(1 - dt / LOOK), w = LW(y) * 0.78, h = Math.max(8 * dpr, w * 0.28), x = X(nt.lane, y) - w / 2;
      const c = nt.hit === 0 ? '#777' : LANES[nt.lane][2];
      g.fillStyle = c; rr(x, y - h / 2, w, h, h / 2.2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.55)'; rr(x + w * 0.12, y - h / 2 + h * 0.14, w * 0.76, h * 0.3, h * 0.15); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5 * dpr; rr(x, y - h / 2, w, h, h / 2.2); g.stroke();
    }
    // multiplier dial
    const mult = 1 + Math.min(3, Math.floor(A.combo / 10));
    // short screens (phones on their side): the dial sits beside the hit line, not under it
    const dialR = shortScr && !portrait ? 22 * dpr : Math.min(34 * dpr, botW * 0.07);
    const dx = shortScr && !portrait ? Math.min(W - dialR - 6 * dpr, cx + botW / 2 + dialR + 10 * dpr) : cx, dy = shortScr && !portrait ? botY : Math.min(H - dialR - 4 * dpr, botY + 30 * dpr + dialR * 0.6);
    g.fillStyle = 'rgba(30,14,70,.85)'; g.beginPath(); g.arc(dx, dy, dialR, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffb43a'; g.lineWidth = 4 * dpr; g.beginPath(); g.arc(dx, dy, dialR - 3 * dpr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ((A.combo % 10) / 10 || (mult === 4 ? 1 : 0))); g.stroke();
    g.fillStyle = '#fff'; g.font = `italic 900 ${Math.round(dialR * 0.8)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${mult}x`, dx, dy + 1);
    // button names under the lanes (keyboard letters or controller buttons); phones tap, so none
    if (!A.tiles) { g.font = `700 ${Math.round(12 * dpr)}px system-ui,sans-serif`; const usePad = pad(); for (let i = 0; i < 4; i++) { const lx = X(i, botY); g.fillStyle = 'rgba(0,0,0,.6)'; rr(lx - 12 * dpr, H - 26 * dpr, 24 * dpr, 20 * dpr, 4 * dpr); g.fill(); g.fillStyle = '#fff'; g.fillText(usePad ? LANES[i][0] : LANES[i][1], lx, H - 16 * dpr); } }
    // judgement text beside the hit line
    if (!A.done && t >= 0 && A.msgT > 0) { g.font = `italic 900 ${Math.round(22 * dpr)}px system-ui,sans-serif`; g.fillStyle = A.msg === 'MISS' ? '#ff6a6a' : '#fff'; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 8 * dpr; g.fillText(A.msg, cx, botY - 34 * dpr); g.shadowBlur = 0; g.textAlign = 'center'; }
    // score panel and stars (5 stars by accuracy so far)
    $('stScore').textContent = A.score.toLocaleString('en-US');
    const acc = A.judged ? A.pts / A.judged : 0, stars = Math.max(0, Math.min(5, Math.floor((acc - 40) / 11)));
    const sh = '★'.repeat(stars) + '☆'.repeat(5 - stars); if ($('stStars').textContent !== sh) $('stStars').textContent = sh;
    if (!A.done) {
      if (t < 0) $('stMsg').textContent = `Get ready… ${Math.ceil(-t)}`; else { $('stMsg').textContent = ''; A.msgT -= 0.016; }
      if (lines.length && t >= 0 && A.barDur) $('stLyric').textContent = lines[Math.floor(t / A.barDur) % lines.length];
      if (t > A.total + 0.6) finish(false);
    }
    requestAnimationFrame(draw);
  };
  A.geom = () => { const W = cv.clientWidth, H = cv.clientHeight; return { W, H }; };
  requestAnimationFrame(draw);
}
