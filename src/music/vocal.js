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
// Voices come from the device (speechSynthesis) so they can match your character's gender:
// each of the four styles has a male and a female version. Claude's AI voice is only a fallback,
// because its voices have fixed genders.
const PITCH = {
  male:   { buttery: 0.9, airy: 1.02, glassy: 0.96, rounded: 0.75 },
  female: { buttery: 1.05, airy: 1.25, glassy: 1.15, rounded: 0.95 },
};
const FEMALE_RE = /female|woman|samantha|karen|victoria|zira|susan|moira|tessa|fiona|ava|allison|serena|kathy|shelley|sandy|flo|grandma|princess|zoe|joelle|noelle|nicky|catherine|martha|kate|emma|amy|joanna|salli|kimberly|ivy|libby|sonia|jenny|aria|michelle|hazel|heera|veena|siri.*female/i;
const MALE_RE = /\bmale\b|man\b|daniel|alex\b|fred|david|mark|aaron|arthur|tom\b|oliver|rishi|gordon|martin|evan|nathan|reed|rocko|eddy|grandpa|junior|ralph|albert|bruce|lee\b|james|matthew|joey|justin|brian|guy|ryan|eric|george|thomas|siri.*male/i;
function deviceVoices() {
  const all = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
  const en = all.filter((v) => /^en/i.test(v.lang));
  return en.length ? en : all;
}
// the device voice for a style and gender; null pool falls back to any voice (pitch does the rest)
function pickDeviceVoice(name, gender) {
  const vs = deviceVoices(); if (!vs.length) return null;
  const i = Math.max(0, VOICES.findIndex(([k]) => k === name));
  const fem = vs.filter((v) => FEMALE_RE.test(v.name));
  const male = vs.filter((v) => MALE_RE.test(v.name) && !FEMALE_RE.test(v.name));
  const pool = gender === 'female' ? fem : male;
  if (pool.length) return pool[i % pool.length];
  const neutral = vs.filter((v) => !FEMALE_RE.test(v.name) && !MALE_RE.test(v.name));
  return gender === 'male' ? (neutral[i % (neutral.length || 1)] || null) : (neutral[i % (neutral.length || 1)] || vs[i % vs.length]);
}
function deviceTts() {
  if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return null;
  try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices(); } catch {}
  let lineCb = null, cancelled = false;
  return {
    device: true,
    onLine(cb) { lineCb = cb; return () => { lineCb = null; }; },
    stop() { cancelled = true; try { speechSynthesis.cancel(); } catch {} },
    speak(lines) {
      if (typeof lines === 'string') lines = [{ text: lines }];
      cancelled = false; try { speechSynthesis.cancel(); } catch {}
      return new Promise((resolve, reject) => {
        let left = lines.length; if (!left) return resolve();
        lines.forEach((ln) => {
          const u = new SpeechSynthesisUtterance(ln.text);
          const g = ln.gender === 'female' ? 'female' : 'male', v = pickDeviceVoice(ln.voice || 'buttery', g); if (v) { try { u.voice = v; } catch {} }
          u.pitch = PITCH[g][ln.voice] || 1; u.rate = Math.max(0.7, Math.min(1.5, ln.rate || 1));
          u.onstart = () => { if (lineCb && ln.id != null) lineCb({ id: ln.id }); };
          u.onend = () => { if (--left === 0) resolve(); };
          u.onerror = (e) => { if (cancelled || e.error === 'interrupted' || e.error === 'canceled') reject({ code: 'interrupted' }); else reject({ code: 'device', message: 'Your device couldn\'t play the voice.' }); };
          speechSynthesis.speak(u);
        });
      });
    },
  };
}
let ttsP = null;
function tts() {
  if (!ttsP) {
    const dev = deviceTts();
    ttsP = dev ? Promise.resolve(dev) : (window.claude && window.claude.use ? window.claude.use('tts') : Promise.resolve(null)).catch(() => null);
  }
  return ttsP;
}
tts();   // resolve early so a tap can start speaking straight away (phones need that)
export async function voiceSource() { const t = await tts(); return !t ? null : t.device ? 'device' : 'claude'; }
export async function vocalAvailable() { return !!(await tts()); }

let playing = false;
// Plays the beat and reads each bar as its own line. onLine(index) highlights the bar being read.
export async function playDemo(song, beat, { voice = 'buttery', rateMul = 1, gender = 'male', onLine, onEnd } = {}) {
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
    await t.speak(lines.map((text, i) => (t.device ? { text, voice, rate, gender, id: String(i) } : { text, voice, rate, id: String(i) })));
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
export async function previewVoice(voice, rateMul, name, gender = 'male') {
  const t = await tts(); if (!t) throw { code: 'unavailable', message: 'No voice is available on this device, so you can\'t hear a preview. Your choice is still saved.' };
  try { t.stop && t.stop(); } catch {}
  await t.speak([{ text: `${name || 'Yeah'}. Remember the name, I'm just getting started.`, voice, rate: Math.max(0.8, Math.min(1.5, rateMul)), ...(t.device ? { gender } : {}) }]);
}
