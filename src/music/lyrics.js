import { rhymeBars, internalRhymes } from './phonetics.js';
// Lyrics evaluation. Scores a song on 8 factors (0-100 each), never on word count alone.
// It's a heuristic text analyser (rhyme sounds, syllables, repetition, vocabulary, keywords),
// not an AI critic, so it rewards real craft signals: rhymes, consistent flow, varied words, a hook.

export const SECTION_TYPES = [['verse', 'Verse'], ['hook', 'Hook'], ['chorus', 'Chorus'], ['bridge', 'Bridge'], ['outro', 'Outro'], ['intro', 'Intro']];
export const MIN_WORDS = 75;

const STOP = new Set('a an the and or but to of in on at for with my your i me you we he she it is are was be am im i\'m its it\'s that this so up yeah uh huh oh'.split(' '));
const ADLIBS = new Set('yeah uh huh ayy ay woo skrrt skrt brr grr yuh what okay ok hey ha ooh oh yah lets let\'s go'.split(' '));
const CLICHES = ['no cap', 'on god', 'bands on me', 'pull up', 'drip', 'dripped out', 'ice on my', 'count it up', 'big bank', 'all my opps', 'rich forever', 'trap house', 'started from the bottom', 'real ones', 'stack it up', 'get money', 'money on my mind', 'diamonds dancing', 'in the bag', 'hit the gas', 'shawty bad'];
const PROFANITY = ['fuck', 'shit', 'bitch', 'nigga', 'hoe', 'pussy', 'dick', 'damn', 'ass'];
const GENRE_WORDS = {
  trap: ['trap', 'bando', 'plug', 'pack', 'bricks', 'bands', 'racks', 'whip', 'stove', 'serve', 'block', 'jugg', 'dope', 'cash', 'money', 'opps'],
  drill: ['opps', 'slide', 'spin', 'block', 'drill', 'smoke', 'mask', 'gang', 'packed', 'pole', 'tap', 'demon', 'oppy', 'ski', 'ops', 'war'],
  mumble: ['drip', 'ice', 'wrist', 'lean', 'gang', 'slime', 'rockstar', 'designer', 'vibes', 'yeah', 'woah', 'water', 'bust', 'flex', 'molly'],
  melodic: ['love', 'heart', 'night', 'feel', 'baby', 'alone', 'pain', 'soul', 'sky', 'dream', 'fly', 'stars', 'cry', 'away', 'cold'],
  emo: ['pain', 'sad', 'heart', 'broken', 'tears', 'lonely', 'die', 'demons', 'dark', 'cry', 'empty', 'numb', 'scars', 'ghost', 'pills'],
  oldschool: ['mic', 'rhyme', 'beat', 'cypher', 'crew', 'boom', 'bap', 'block', 'party', 'rhymes', 'old', 'school', 'kick', 'snare', 'tape', 'vinyl'],
  lyricist: ['metaphor', 'pen', 'bars', 'verse', 'mind', 'truth', 'knowledge', 'wisdom', 'poetry', 'legacy', 'write', 'think', 'struggle', 'system', 'history'],
  southern: ['south', 'country', 'trill', 'grill', 'candy', 'paint', 'cadillac', 'swang', 'drank', 'porch', 'mama', 'church', 'dirty', 'down', 'pimp'],
  slab: ['slab', 'swang', 'candy', 'paint', 'elbows', 'drank', 'screw', 'screwed', 'chopped', 'trunk', 'pop', 'htown', 'h-town', 'houston', 'syrup', 'tippin', 'fifth', 'wheel', 'slow'],
  pop: ['love', 'party', 'dance', 'night', 'baby', 'summer', 'feel', 'tonight', 'fun', 'heart', 'shine', 'star', 'radio', 'forever', 'world'],
  twerk: ['twerk', 'shake', 'throw', 'drop', 'bounce', 'booty', 'back', 'dance', 'club', 'floor', 'move', 'wobble', 'jiggle', 'hips', 'low', 'party'],
  meme: ['lol', 'funny', 'meme', 'clown', 'joke', 'sauce', 'goofy', 'chicken', 'nuggets', 'pizza', 'cheese', 'grandma', 'skibidi', 'vibe', 'bro', 'internet'],
  christian: ['god', 'jesus', 'lord', 'faith', 'pray', 'praise', 'grace', 'heaven', 'blessed', 'church', 'spirit', 'cross', 'savior', 'amen', 'glory', 'believe'],
};
// Expected syllables per bar by genre (low, high)
const DENSITY = { lyricist: [11, 18], oldschool: [10, 16], drill: [9, 15], trap: [8, 14], southern: [8, 14], slab: [7, 13], mumble: [6, 12], melodic: [6, 12], emo: [6, 12], pop: [6, 12], twerk: [6, 12], meme: [7, 14], christian: [9, 15] };
// Factor weights by genre (originality, wordplay, rhyming, flow, storytelling, structure, genreFit, replay)
const W_DEFAULT = [0.15, 0.15, 0.15, 0.15, 0.1, 0.1, 0.1, 0.1];
const WEIGHTS = {
  lyricist: [0.14, 0.22, 0.15, 0.13, 0.16, 0.07, 0.07, 0.06], oldschool: [0.14, 0.18, 0.17, 0.15, 0.12, 0.08, 0.08, 0.08],
  mumble: [0.12, 0.06, 0.1, 0.2, 0.04, 0.12, 0.12, 0.24], melodic: [0.13, 0.08, 0.13, 0.18, 0.08, 0.12, 0.1, 0.18],
  pop: [0.12, 0.08, 0.14, 0.15, 0.06, 0.15, 0.08, 0.22], twerk: [0.12, 0.08, 0.13, 0.16, 0.04, 0.14, 0.11, 0.22],
  emo: [0.15, 0.1, 0.13, 0.15, 0.17, 0.1, 0.1, 0.1], meme: [0.24, 0.12, 0.12, 0.13, 0.07, 0.08, 0.1, 0.14],
};

export const words = (text) => (String(text || '').toLowerCase().match(/[a-z0-9']+/g) || []).map((w) => w.replace(/^'+|'+$/g, '')).filter(Boolean);
export function wordCount(sections) { let n = 0; for (const s of sections || []) for (const b of s.bars) n += words(b).length; return n; }

export function syllables(w) {
  w = String(w).toLowerCase().replace(/[^a-z]/g, ''); if (!w) return 0; if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const m = w.match(/[aeiouy]{1,2}/g); return Math.max(1, m ? m.length : 1);
}
const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));

export function evaluate(sections, genre) {
  const all = [], verse = [], hooks = [];
  for (const s of sections || []) for (const b of s.bars) if (b && b.trim()) { all.push(b); (s.type === 'hook' || s.type === 'chorus' ? hooks : verse).push(b); }
  const allWords = all.flatMap(words), verseWords = verse.flatMap(words);
  const total = allWords.length;
  const notes = [];
  if (!total) return { total: 0, originality: 0, wordplay: 0, rhyming: 0, flow: 0, storytelling: 0, structure: 0, genreFit: 0, replay: 0, words: 0, bars: 0, notes: ['Write some bars first.'] };
  const vbars = verse.length ? verse : all;

  // --- rhyming (by sound, across word boundaries; see phonetics.js): does each bar rhyme with a bar up to two away?
  let rhymeSum = 0, multis = 0, sameWord = 0;
  const barRhymes = vbars.map(() => null);
  for (let i = 0; i < vbars.length; i++) {
    let best = { strength: 0, type: 'none' }, with_ = -1;
    for (const j of [i - 1, i + 1, i - 2, i + 2]) if (j >= 0 && j < vbars.length) { const r = rhymeBars(vbars[i], vbars[j]); if (r.strength > best.strength) { best = r; with_ = j; } }
    if (best.type === 'same') sameWord++;
    if (best.type === 'multi') multis++;
    barRhymes[i] = best.type === 'none' ? null : { type: best.type, syl: best.syl, with: with_ };
    rhymeSum += best.type === 'same' ? 0.2 : Math.min(1, best.strength);
  }
  const pairs = Math.max(1, vbars.length);
  const rhyming = clamp((rhymeSum / pairs) * 112 + (multis / pairs) * 15 - sameWord * 3);
  if (rhyming < 45) notes.push('Most bars don\'t rhyme with the bars around them.');
  if (sameWord > 2) notes.push('You keep rhyming a word with itself.');

  // --- wordplay: internal rhymes, multisyllable rhymes, similes, alliteration
  // Each distinct internal-rhyme pair / alliteration run only counts once per song.
  const internalPairs = new Set(), allitRuns = new Set(); let similes = 0;
  for (const bar of all) {
    for (const r of internalRhymes(bar)) internalPairs.add([r.a.split(' ').pop(), r.b.split(' ').pop()].sort().join('/'));
    if (/\blike (a|an|the|my|some)\b|\bas \w+ as\b|\bthan a\b/i.test(bar)) similes++;
    const ws = words(bar).filter((w) => !STOP.has(w) && w.length > 2);
    for (let i = 2; i < ws.length; i++) if (ws[i][0] === ws[i - 1][0] && ws[i][0] === ws[i - 2][0] && new Set([ws[i], ws[i - 1], ws[i - 2]]).size === 3) { allitRuns.add(ws.slice(i - 2, i + 1).join(' ')); break; }
  }
  const internal = internalPairs.size, allit = allitRuns.size;
  const wordplay = clamp((internal / all.length) * 60 + (multis / pairs) * 80 + Math.min(similes, 6) * 7 + allit * 5);

  // --- flow: syllables per bar near the genre's range, and consistent
  const syl = vbars.map((b) => words(b).reduce((a, w) => a + syllables(w), 0));
  const mean = syl.reduce((a, b) => a + b, 0) / syl.length;
  const sd = Math.sqrt(syl.reduce((a, b) => a + (b - mean) ** 2, 0) / syl.length);
  const [lo, hi] = DENSITY[genre] || [8, 15];
  const off = mean < lo ? lo - mean : mean > hi ? mean - hi : 0;
  const flow = clamp(0.5 * (100 - off * 9) + 0.5 * (100 - Math.max(0, sd - 1.5) * 11));
  if (off > 3) notes.push(mean < lo ? 'Bars are short for this genre: add more syllables.' : 'Bars are crowded for this genre: trim some syllables.');
  if (sd > 5) notes.push('Bar lengths jump around a lot, which makes the flow uneven.');

  // --- originality: varied vocabulary, few clichés, no copy-pasted bars, no gibberish
  const vw = verseWords.length ? verseWords : allWords;
  const content = vw.filter((w) => !STOP.has(w) && !ADLIBS.has(w));
  const uniq = new Set(content).size / Math.max(1, content.length);
  const text = ' ' + all.join(' ').toLowerCase() + ' ';
  const cliches = CLICHES.reduce((a, c) => a + (text.split(c).length - 1), 0);
  const dupBars = vbars.length - new Set(vbars.map((b) => b.trim().toLowerCase())).size;
  const gib = allWords.filter((w) => !/[aeiouy]/.test(w) && !ADLIBS.has(w) && !/^\d+$/.test(w) || /(.)\1\1/.test(w)).length;
  const rare = new Set(content.filter((w) => w.length >= 8)).size;
  const adlibShare = allWords.filter((w) => ADLIBS.has(w)).length / total;
  const adlibPenalty = Math.max(0, adlibShare - (genre === 'mumble' || genre === 'meme' ? 0.25 : 0.12)) * 120;
  const originality = clamp(uniq * 120 - 15 - cliches * 6 - dupBars * 10 - gib * 5 + rare * 2 - adlibPenalty);
  if (cliches >= 3) notes.push('Lots of familiar rap phrases: say it your own way.');
  if (dupBars > 1) notes.push('Some verse bars are repeated word for word.');
  if (gib > 2) notes.push('Some words look like gibberish.');

  // --- storytelling: time/sequence words, characters, places, past tense, feelings
  const STORY = ['when', 'then', 'back', 'remember', 'used', 'years', 'yesterday', 'tomorrow', 'now', 'before', 'after', 'since', 'until', 'once', 'grew', 'became', 'told', 'said', 'mama', 'daddy', 'brother', 'sister', 'homie', 'school', 'street', 'city', 'house', 'block', 'church', 'jail', 'job', 'dream', 'night', 'day', 'first', 'last', 'because', 'cause', 'why', 'how', 'felt', 'feel'];
  const storyHits = allWords.filter((w) => STORY.includes(w)).length;
  const past = allWords.filter((w) => w.length > 4 && /ed$/.test(w)).length;
  const people = new Set(all.flatMap((b) => (b.match(/(?<!^)\b[A-Z][a-z]{2,}/g) || []))).size;
  const pron = ['he', 'she', 'they', 'we', 'him', 'her', 'them'].filter((p) => allWords.includes(p)).length;
  const storytelling = clamp(storyHits * 5 + past * 4 + people * 6 + pron * 6);

  // --- structure
  const types = (sections || []).filter((s) => s.bars.some((b) => b && b.trim())).map((s) => s.type);
  const vcount = types.filter((t) => t === 'verse').length;
  const hasHook = types.some((t) => t === 'hook' || t === 'chorus');
  const firstVerse = (sections || []).find((s) => s.type === 'verse');
  const fvBars = firstVerse ? firstVerse.bars.filter((b) => b && b.trim()).length : 0;
  let structure = 0;
  structure += fvBars >= 16 ? 30 : fvBars >= 12 ? 22 : fvBars >= 8 ? 14 : 6;
  structure += hasHook ? 30 : 0;
  structure += vcount >= 2 ? 15 : 0;
  structure += types.some((t) => t === 'bridge' || t === 'outro' || t === 'intro') ? 10 : 0;
  structure += (sections || []).every((s) => s.bars.filter((b) => b && b.trim()).length % 4 === 0) ? 15 : 5;
  structure = clamp(structure);
  if (!hasHook) notes.push('No hook yet: add a Hook section to make it a full song.');

  // --- replayability: a hook that is short, rhymes and repeats
  let replay = 0;
  if (hooks.length) {
    replay += 35;
    const hs = hooks.map((b) => words(b).reduce((a, w) => a + syllables(w), 0));
    const hm = hs.reduce((a, b) => a + b, 0) / hs.length; replay += hm >= 4 && hm <= 12 ? 20 : 8;
    let hr = 0; for (let i = 1; i < hooks.length; i++) hr += Math.min(1, rhymeBars(hooks[i], hooks[i - 1]).strength);
    replay += (hr / Math.max(1, hooks.length - 1)) * 20;
    const hw = hooks.flatMap(words).filter((w) => !STOP.has(w)); const counts = {}; for (const w of hw) counts[w] = (counts[w] || 0) + 1;
    replay += Math.min(25, Object.values(counts).filter((c) => c >= 2).length * 8);
  } else {
    replay = 10 + Math.min(20, dupBars * 5);
  }
  replay = clamp(replay);

  // --- genre fit
  const gw = GENRE_WORDS[genre] || [];
  const barsWithGenre = all.filter((b) => words(b).some((w) => gw.includes(w.replace(/-/g, '')) || gw.includes(w))).length;
  // keywords + syllable density + the craft that genre is known for
  const craft = { lyricist: (wordplay + storytelling) / 2, oldschool: rhyming, mumble: replay, melodic: replay, pop: replay, twerk: replay, emo: storytelling, drill: flow, trap: flow, southern: flow, slab: flow, meme: originality, christian: storytelling }[genre] ?? 50;
  let genreFit = Math.min(100, (barsWithGenre / all.length) * 160) * 0.5 + (100 - off * 10) * 0.25 + craft * 0.25;
  const prof = allWords.filter((w) => PROFANITY.some((p) => w.startsWith(p))).length;
  if (genre === 'christian') { genreFit -= prof * 18; if (prof) notes.push('Profanity hurts a Christian Rap song a lot.'); }
  if (genre === 'lyricist') genreFit += multis * 4 + similes * 3;
  if (genre === 'meme') genreFit += similes * 3 + (allWords.some((w) => /lol|lmao|bro|goofy|skibidi/.test(w)) ? 10 : 0);
  genreFit = clamp(genreFit);

  const W = WEIGHTS[genre] || W_DEFAULT;
  const parts = [originality, wordplay, rhyming, flow, storytelling, structure, genreFit, replay];
  let score = parts.reduce((a, v, i) => a + v * W[i], 0);
  if (total < MIN_WORDS) { score *= 0.6; notes.unshift(`A full song needs at least ${MIN_WORDS} words (${total} so far).`); }
  return { total: clamp(score), barRhymes, verseBars: vbars, originality, wordplay, rhyming, flow, storytelling, structure, genreFit, replay, words: total, bars: all.length, notes: notes.slice(0, 4) };
}
export const FACTORS = [['originality', 'Originality'], ['wordplay', 'Wordplay'], ['rhyming', 'Rhyming'], ['flow', 'Flow'], ['storytelling', 'Storytelling'], ['structure', 'Structure'], ['genreFit', 'Genre fit'], ['replay', 'Replay value']];
