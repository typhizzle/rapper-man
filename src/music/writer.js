// AI song writer: asks Claude (the artifact "sample" capability) to write lyrics for a topic,
// genre and mood. The result fills the lyrics editor; the player can edit or regenerate it.
// Players can always write their own songs instead.
import { genreName } from '../systems/music.js';

export const TOPICS = [
  ['flex', 'Flex', 'money, jewelry, cars, success, showing off'],
  ['love', 'Love', 'being in love, devotion, a special person'],
  ['heartbreak', 'Heartbreak', 'a breakup, betrayal in love, missing someone'],
  ['struggle', 'Pain & Struggle', 'hard times, poverty, loss, fighting through it'],
  ['emo', 'Emo / Dark Thoughts', 'depression, loneliness, inner demons, numbness (no instructions for self-harm)'],
  ['hustle', 'Hustle & Grind', 'working nonstop, ambition, chasing the dream'],
  ['comeup', 'Rags to Riches', 'starting from nothing and making it'],
  ['street', 'Street Life', 'the block, the neighborhood, surviving, loyalty and danger (no real-world crime instructions)'],
  ['party', 'Party & Club', 'the club, dancing, turning up, a wild night'],
  ['bedroom', 'Bedroom', 'attraction, seduction, a night together: flirty and suggestive, never graphic or explicit'],
  ['diss', 'Diss Track', 'calling out a rival rapper with clever insults (fictional rivals only, never real people)'],
  ['loyalty', 'Loyalty & Real Ones', 'real friends, fake friends, trust, the crew'],
  ['hometown', 'Hometown Pride', 'repping your city and neighborhood'],
  ['family', 'Family', 'mom, siblings, kids, the people who raised you'],
  ['motivation', 'Motivation', 'inspiring, never giving up, believing in yourself'],
  ['faith', 'Faith', 'God, prayer, blessings, gratitude, redemption'],
  ['funny', 'Funny / Meme', 'absurd, goofy, jokey, internet humor'],
  ['cars', 'Cars & Slab Culture', 'cars, candy paint, rims, riding slow, car culture'],
];
const MOOD_WORDS = { dark: 'dark and moody', hype: 'hype and high-energy', chill: 'laid-back and chill', sad: 'sad and emotional', happy: 'upbeat and happy', aggressive: 'aggressive and intense' };

let sampleP = null;
function sampler() { if (!sampleP) sampleP = (window.claude && window.claude.use ? window.claude.use('sample') : Promise.resolve(null)).catch(() => null); return sampleP; }
export async function writerAvailable() { return !!(await sampler()); }

// Returns { title, sections: [{ type, bars: [...] }] } or throws { code, message }.
export async function writeSong({ topic, customTopic, genre, mood, artistName, city, verses = 2, title, signal, onText }) {
  const sample = await sampler();
  if (!sample) throw { code: 'unavailable', message: 'The song writer isn\'t available here.' };
  const T = TOPICS.find((t) => t[0] === topic);
  const about = customTopic && customTopic.trim() ? customTopic.trim().slice(0, 300) : T ? `${T[1]}: ${T[2]}` : 'anything';
  const prompt = `Write original rap lyrics for a video game called Rapper Man. The player's rapper is named "${artistName}" from ${city}.
Genre: ${genreName(genre)}. Mood: ${MOOD_WORDS[mood] || mood}. Topic: ${about}.
${title ? `Song title: "${title}".` : 'Give the song a short, catchy title.'}
Structure: ${verses} verse(s) of exactly 16 bars each, a hook of 4 to 8 bars, and optionally a 2-4 bar outro. Order: verse 1, hook, verse 2${verses > 2 ? ', hook, verse 3' : ''}, hook, outro.
Each bar is one line of about 8-16 syllables. Make it sound like the genre: its slang, cadence and themes. Rhyme well (multisyllable rhymes welcome). Original lines only: don't quote or imitate real songs, and don't name real artists.
Keep it game-appropriate: profanity is fine for most genres (none for Christian Rap), sexual themes stay suggestive and never graphic, no slurs, no real people, no real-world instructions for crimes, drugs or self-harm.
Reply with JSON only: {"title": string, "sections": [{"type": "verse"|"hook"|"outro"|"bridge"|"intro", "bars": [string, ...]}]}`;
  const out = await sample.json(prompt, { modelTier: 'default', signal, onText });
  return clean(out);
}
function clean(out) {
  if (!out || !Array.isArray(out.sections)) throw { code: 'bad_answer', message: 'The writer sent back something unusable. Try again.' };
  const types = new Set(['verse', 'hook', 'chorus', 'bridge', 'outro', 'intro']);
  const sections = out.sections.filter((s) => s && Array.isArray(s.bars)).slice(0, 10).map((s) => ({
    type: types.has(s.type) ? s.type : 'verse',
    bars: s.bars.map((b) => String(b || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 160)).filter(Boolean).slice(0, 24),
  })).filter((s) => s.bars.length);
  if (!sections.length) throw { code: 'bad_answer', message: 'The writer sent back no lyrics. Try again.' };
  return { title: String(out.title || '').trim().slice(0, 60), sections };
}
