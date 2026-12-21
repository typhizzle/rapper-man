// Procedural beat generator + player (Web Audio). Beats are real synthesized instrumentals:
// drums, 808/bass, chords and a lead line, generated from a seed + genre + mood + tempo.
// A beat is plain data ({ seed, genre, mood, bpm, ... }), so saves stay tiny and every
// device regenerates exactly the same beat from the same seed.
import { Rng } from '../core/rng.js';

// Per-genre production style. bpm = musical tempo; half = half-time drums (trap feel).
export const STYLES = {
  trap:      { bpm: [130, 150], half: true,  hats: 'rolls',   bass: '808',   chords: 'minor', lead: 'bell',   swing: 0 },
  drill:     { bpm: [138, 146], half: true,  hats: 'drill',   bass: 'slide', chords: 'minor', lead: 'pad',    swing: 0 },
  mumble:    { bpm: [140, 160], half: true,  hats: 'rolls',   bass: '808',   chords: 'minor', lead: 'pad',    swing: 0 },
  melodic:   { bpm: [120, 150], half: true,  hats: 'eighths', bass: '808',   chords: 'minor', lead: 'pluck',  swing: 0 },
  emo:       { bpm: [130, 160], half: true,  hats: 'eighths', bass: '808',   chords: 'minor', lead: 'guitar', swing: 0 },
  oldschool: { bpm: [86, 96],   half: false, hats: 'boombap', bass: 'bass',  chords: 'minor', lead: 'piano',  swing: 0.58 },
  lyricist:  { bpm: [80, 94],   half: false, hats: 'boombap', bass: 'bass',  chords: 'minor', lead: 'piano',  swing: 0.56 },
  southern:  { bpm: [68, 80],   half: false, hats: 'triplet', bass: '808',   chords: 'minor', lead: 'organ',  swing: 0 },
  slab:      { bpm: [60, 72],   half: false, hats: 'triplet', bass: '808',   chords: 'minor', lead: 'organ',  swing: 0, slowed: 0.86, chop: true },
  pop:       { bpm: [100, 122], half: false, hats: 'eighths', bass: 'bass',  chords: 'major', lead: 'pluck',  swing: 0, clap: true },
  twerk:     { bpm: [98, 108],  half: false, hats: 'bounce',  bass: '808',   chords: 'minor', lead: 'whistle', swing: 0, clap: true, bounce: true },
  meme:      { bpm: [136, 150], half: true,  hats: 'rolls',   bass: '808',   chords: 'major', lead: 'bell',   swing: 0 },
  christian: { bpm: [74, 90],   half: false, hats: 'eighths', bass: 'bass',  chords: 'gospel', lead: 'organ', swing: 0.54, clap: true },
  michigan:  { bpm: [92, 108],  half: false, hats: 'eighths', bass: '808',   chords: 'minor', lead: 'piano',  swing: 0 },
  psychedelic: { bpm: [118, 140], half: true, hats: 'eighths', bass: '808', chords: 'minor', lead: 'pad', swing: 0, slowed: 0.94 },
};
export const MOODS = [['dark', 'Dark'], ['hype', 'Hype'], ['chill', 'Chill'], ['sad', 'Sad'], ['happy', 'Happy'], ['aggressive', 'Aggressive']];
const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], gospel: [0, 2, 4, 5, 7, 9, 10] };
const PROGS = { minor: [[0, 5, 3, 6], [0, 3, 4, 4], [0, 6, 5, 4], [0, 5, 6, 4], [0, 0, 5, 6]], major: [[0, 4, 5, 3], [0, 5, 3, 4], [3, 4, 0, 5], [0, 3, 0, 4]], gospel: [[0, 3, 4, 0], [5, 1, 4, 0], [0, 3, 1, 4], [3, 4, 2, 5]] };

export function styleFor(genre) { return STYLES[genre] || STYLES.trap; }

// Build the full note data for a beat. 4 bars x 16 steps, looped.
export function compose(beat) {
  const st = styleFor(beat.genre), r = new Rng('beat:' + beat.seed);
  const mood = beat.mood || 'dark';
  const scaleName = st.chords === 'gospel' ? 'gospel' : (mood === 'happy' ? 'major' : mood === 'dark' || mood === 'sad' || mood === 'aggressive' ? 'minor' : st.chords);
  const scale = SCALES[scaleName];
  const root = 33 + r.int(0, 11);                    // A1..G#2 for bass
  const prog = r.pick(PROGS[scaleName === 'gospel' ? 'gospel' : scaleName === 'major' ? 'major' : 'minor']);
  const deg = (d, oct = 0) => root + 12 * oct + scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
  const steps = 64, kick = [], snare = [], hat = [], open = [], bass = [], chords = [], lead = [];
  const dens = mood === 'chill' || mood === 'sad' ? 0.7 : mood === 'hype' || mood === 'aggressive' ? 1.25 : 1;
  for (let bar = 0; bar < 4; bar++) {
    const b = bar * 16, chordRoot = prog[bar];
    // snare / clap
    const sn = st.half ? [8] : [4, 12];
    for (const x of sn) snare.push({ s: b + x, v: 1 });
    if (beat.genre === 'drill' && r.chance(0.5)) snare.push({ s: b + 15, v: 0.6 });
    // kick
    let kp;
    if (st.bounce) kp = [0, 3, 6, 10, 13];
    else if (st.hats === 'boombap') kp = [0, 7, 10, r.chance(0.5) ? 14 : 15];
    else if (beat.genre === 'pop') kp = [0, 4, 8, 12];
    else if (st.half) kp = [0, r.pick([3, 5, 6]), r.pick([10, 11, 13]), ...(r.chance(0.5 * dens) ? [r.pick([14, 15])] : [])];
    else kp = [0, r.pick([5, 6, 7]), 10];
    for (const x of kp) kick.push({ s: b + x, v: x === 0 ? 1 : 0.85 });
    // hats
    for (let i = 0; i < 16; i++) {
      const t = b + i;
      if (st.hats === 'boombap') { if (i % 2 === 0) hat.push({ s: t, v: i % 4 === 0 ? 0.7 : 0.45 }); }
      else if (st.hats === 'eighths' || st.hats === 'bounce') { if (i % 2 === 0) hat.push({ s: t, v: 0.55 }); if (st.hats === 'bounce' && i % 4 === 3) hat.push({ s: t, v: 0.35 }); }
      else if (st.hats === 'triplet') { hat.push({ s: t, v: 0.4, trip: i % 4 === 2 && r.chance(0.5) }); }
      else { // rolls / drill
        hat.push({ s: t, v: i % 2 ? 0.35 : 0.6 });
        if (r.chance(0.12 * dens)) hat.push({ s: t, v: 0.4, roll: r.pick([3, 4, 6]) });
      }
      if (i === 14 && r.chance(0.3)) open.push({ s: t, v: 0.4 });
    }
    // bass follows the kick on the chord root
    for (const k of kp) {
      const glide = st.bass === 'slide' && r.chance(0.5) ? deg(chordRoot + r.pick([2, 4, -1])) : null;
      bass.push({ s: b + k, n: deg(chordRoot), len: st.bass === 'bass' ? 3 : 6, glide });
    }
    // chords: triad on scale degrees, held for the bar
    chords.push({ s: b, notes: [deg(chordRoot, 2), deg(chordRoot + 2, 2), deg(chordRoot + 4, 2), ...(st.chords === 'gospel' ? [deg(chordRoot + 6, 2)] : [])], len: 16 });
    // lead melody: sparse notes from the scale, motif repeats every 2 bars
    if (bar < 2) {
      for (let i = 0; i < 16; i += r.pick([2, 2, 3, 4])) if (r.chance(0.55 * dens)) lead.push({ s: b + i, n: deg(chordRoot + r.pick([0, 2, 4, 7, 9]), 3), len: r.pick([1, 2, 3]) });
    } else {
      for (const l of lead.filter((x) => x.s >= (bar - 2) * 16 && x.s < (bar - 1) * 16)) lead.push({ s: l.s + 32, n: l.n + (bar === 3 && r.chance(0.3) ? scale[2] - scale[0] : 0), len: l.len });
    }
  }
  const pitch = st.slowed || 1;
  return { st, steps, kick, snare, hat, open, bass, chords, lead, root, pitch, chop: !!st.chop, swing: st.swing };
}

// ---------------- player ----------------
let ctx = null, master = null, noiseBuf = null;
function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function audioContext() { return ac(); }
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function noise(t, dur, type, freq, vol) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = ctx.createGain();
  s.connect(f); f.connect(g); g.connect(master); env(g, t, 0.002, vol, dur); s.start(t); s.stop(t + dur + 0.05);
}
function osc(t, type, freq, dur, vol, opts = {}) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.toT || dur));
  const g = ctx.createGain(); let node = o;
  if (opts.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opts.lp; o.connect(f); node = f; }
  node.connect(g); g.connect(opts.dest || master); env(g, t, opts.a || 0.005, vol, dur); o.start(t); o.stop(t + (opts.a || 0.005) + dur + 0.05);
  return o;
}
const VOICE = {
  kick(t, v) { osc(t, 'sine', 150, 0.4, 0.95 * v, { to: 42, toT: 0.12 }); },
  snare(t, v, clap) {
    if (clap) { for (let k = 0; k < 3; k++) noise(t + k * 0.012, 0.09, 'bandpass', 1500, 0.55 * v); }
    else { noise(t, 0.16, 'bandpass', 1900, 0.6 * v); osc(t, 'triangle', 190, 0.08, 0.35 * v); }
  },
  hat(t, v, open) { noise(t, open ? 0.22 : 0.035, 'highpass', 8000, 0.28 * v); },
  bass(t, n, len, glide, kind, sp, pitch) {
    const f = mtof(n) * pitch, dur = len * sp;
    if (kind === 'bass') { osc(t, 'triangle', f, dur, 0.5, { lp: 600 }); return; }
    const o = osc(t, 'sine', f, dur * 1.4, 0.75); if (glide) o.frequency.exponentialRampToValueAtTime(mtof(glide) * pitch, t + dur * 0.8);
    osc(t, 'sine', f * 2, 0.12, 0.12);
  },
  chord(t, notes, dur, kind, pitch) {
    const type = kind === 'organ' ? 'sine' : kind === 'piano' ? 'triangle' : 'sawtooth';
    for (const n of notes) {
      const f = mtof(n) * pitch;
      osc(t, type, f, dur, kind === 'pad' || kind === 'organ' ? 0.07 : 0.06, { a: kind === 'pad' ? 0.4 : 0.02, lp: kind === 'pad' ? 900 : 1600 });
      if (kind === 'organ') osc(t, 'sine', f * 2, dur, 0.03, { a: 0.03 });
    }
  },
  lead(t, n, dur, kind, pitch) {
    const f = mtof(n) * pitch;
    if (kind === 'bell') { osc(t, 'sine', f, 0.6, 0.16); osc(t, 'sine', f * 2.76, 0.25, 0.05); }
    else if (kind === 'pluck' || kind === 'guitar') osc(t, kind === 'guitar' ? 'sawtooth' : 'square', f, Math.min(0.35, dur), 0.08, { lp: kind === 'guitar' ? 2200 : 1400 });
    else if (kind === 'piano') { osc(t, 'triangle', f, 0.7, 0.14); osc(t, 'sine', f * 2, 0.3, 0.04); }
    else if (kind === 'whistle') osc(t, 'sine', f * 2, Math.min(0.3, dur), 0.1);
    else if (kind === 'organ') { osc(t, 'sine', f, dur, 0.08, { a: 0.02 }); osc(t, 'sine', f * 1.5, dur, 0.03, { a: 0.02 }); }
    else osc(t, 'triangle', f, dur, 0.07, { a: 0.1, lp: 1800 });
  },
};

// One beat plays at a time. play() must be called from a click/tap (browser audio rule).
export const beatPlayer = {
  playing: null, _timer: null, _step: 0, _next: 0, _song: null, onStep: null,
  play(beat, opts = {}) {
    this.stop(); ac();
    const song = compose(beat), st = song.st;
    const bpm = beat.bpm * (song.pitch || 1);
    const stepDur = 60 / bpm / 4 * (st.half ? 1 : 1);
    this._song = song; this.playing = beat; this._step = 0; this._next = ctx.currentTime + 0.08; this._stepDur = stepDur;
    this._loops = opts.loops || 0; this._loopCount = 0;
    const lead = st.lead === 'bell' || st.lead === 'pluck' || st.lead === 'guitar' || st.lead === 'piano' || st.lead === 'whistle' || st.lead === 'organ' ? st.lead : 'pad';
    const chordKind = st.lead === 'organ' ? 'organ' : st.lead === 'piano' ? 'piano' : st.lead === 'pad' ? 'pad' : 'keys';
    const at = (arr, s) => arr.filter((x) => x.s === s);
    this._timer = setInterval(() => {
      while (this._next < ctx.currentTime + 0.15) {
        let s = this._step % song.steps;
        if (song.chop && Math.floor(this._step / song.steps) % 2 === 1 && s >= 56) s = 48 + (s % 4);   // chopped: stutter the end of every other loop
        const sw = song.swing && s % 2 === 1 ? (song.swing - 0.5) * 2 * stepDur : 0, t = this._next + sw;
        for (const k of at(song.kick, s)) VOICE.kick(t, k.v);
        for (const k of at(song.snare, s)) VOICE.snare(t, k.v, st.clap);
        for (const h of at(song.hat, s)) {
          if (h.roll) for (let i = 0; i < h.roll; i++) VOICE.hat(t + i * stepDur / h.roll, h.v * 0.8);
          else if (h.trip) for (let i = 0; i < 3; i++) VOICE.hat(t + i * stepDur / 3, h.v * 0.8);
          else VOICE.hat(t, h.v);
        }
        for (const h of at(song.open, s)) VOICE.hat(t, h.v, true);
        for (const b of at(song.bass, s)) VOICE.bass(t, b.n, b.len, b.glide, st.bass, stepDur, song.pitch);
        for (const c of at(song.chords, s)) VOICE.chord(t, c.notes, c.len * stepDur, chordKind, song.pitch);
        for (const l of at(song.lead, s)) VOICE.lead(t, l.n, l.len * stepDur, lead, song.pitch);
        if (this.onStep) { const step = this._step, when = t; setTimeout(() => this.onStep && this.onStep(step, when), Math.max(0, (when - ctx.currentTime) * 1000)); }
        this._step++; this._next += stepDur;
        if (this._step % song.steps === 0) { this._loopCount++; if (this._loops && this._loopCount >= this._loops) { const stop = () => this.stop(); setTimeout(stop, 200); return; } }
      }
    }, 25);
  },
  stop() { clearInterval(this._timer); this._timer = null; this.playing = null; },
  secondsPerLoop(beat) { const song = compose(beat); return song.steps * 60 / (beat.bpm * (song.pitch || 1)) / 4; },
};

// Imported audio playback (MP3/WAV from the player's device).
export const filePlayer = {
  el: null, url: null,
  play(blob) { this.stop(); this.url = URL.createObjectURL(blob); this.el = new Audio(this.url); this.el.play().catch(() => {}); return this.el; },
  stop() { if (this.el) { this.el.pause(); this.el = null; } if (this.url) { URL.revokeObjectURL(this.url); this.url = null; } },
};
export function stopAll() { beatPlayer.stop(); filePlayer.stop(); }
