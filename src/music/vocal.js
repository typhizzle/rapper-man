// Demo vocal: an AI voice (the artifact "tts" capability) reads the lyrics over the beat.
// It is spoken, not rapped on beat or sung, and plays live (it can't be saved as audio).
import { beatPlayer } from './beats.js';

export const VOICES = [['buttery', 'Buttery'], ['airy', 'Airy'], ['glassy', 'Glassy'], ['rounded', 'Rounded']];
// What each name is going for. Tap "Hear this voice" to judge for yourself.
export const VOICE_DESC = {
  buttery: 'Smooth and warm, easy on the ear. Good for melodic and laid-back songs.',
  airy: 'Light and breathy, softer edges. Good for emo, melodic and late-night songs.',
  glassy: 'Clear and bright, every word cuts through. Good for lyrical and fast songs.',
  rounded: 'Full and mellow, a fuller low end. Good for old-school and heavier beats.',
};
export const DELIVERY_DESC = { '0.85': 'Slower, relaxed read.', '1': 'Normal speed.', '1.2': 'Quicker read, for faster flows.' };
let ttsP = null;
function tts() { if (!ttsP) ttsP = (window.claude && window.claude.use ? window.claude.use('tts') : Promise.resolve(null)).catch(() => null); return ttsP; }
export async function vocalAvailable() { return !!(await tts()); }

let playing = false;
// Plays the beat and reads each bar as its own line. onLine(index) highlights the bar being read.
export async function playDemo(song, beat, { voice = 'buttery', rateMul = 1, onLine, onEnd } = {}) {
  const t = await tts(); if (!t) throw { code: 'unavailable', message: 'The AI voice isn\'t available here.' };
  stopDemo();
  const lines = [];
  for (const sec of song.sections) for (const b of sec.bars) if (b && b.trim()) lines.push(b.trim());
  if (!lines.length) throw { code: 'empty', message: 'Write some bars first.' };
  playing = true;
  if (beat) beatPlayer.play(beat);
  const offLine = t.onLine ? t.onLine(({ id }) => { if (onLine && id != null) onLine(Number(id)); }) : null;
  try {
    // Faster genres get a quicker read; 1.5 is the fastest the voice allows.
    const rate = Math.max(0.8, Math.min(1.5, (beat ? beat.bpm : 120) / 100 * rateMul));
    await t.speak(lines.map((text, i) => ({ text, voice, rate, id: String(i) })));
  } catch (e) {
    if (e && e.code && e.code !== 'viewer_stopped' && e.code !== 'interrupted') throw e;
  } finally {
    if (typeof offLine === 'function') offLine();
    if (playing) { playing = false; beatPlayer.stop(); onEnd && onEnd(); }
  }
}
export async function stopDemo() { if (!playing) return; playing = false; beatPlayer.stop(); const t = await tts(); try { t && t.stop(); } catch {} }
export const demoPlaying = () => playing;
export const DELIVERY = [['0.85', 'Laid-back'], ['1', 'Natural'], ['1.2', 'Fast']];
// A short sample of a voice (character creator).
export async function previewVoice(voice, rateMul, name) {
  const t = await tts(); if (!t) throw { code: 'unavailable', message: 'The AI voice isn\'t available here, so you can\'t hear a preview. Your choice is still saved.' };
  try { t.stop && t.stop(); } catch {}
  await t.speak([{ text: `${name || 'Yeah'}. Remember the name, I'm just getting started.`, voice, rate: Math.max(0.8, Math.min(1.5, rateMul)) }]);
}
