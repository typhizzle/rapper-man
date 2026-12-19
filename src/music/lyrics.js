// Lyrics: bars and word counts only (owner's decision: the game does not judge rhymes or wording).
// A standard song starts with a 16-bar verse, one field per bar, and needs at least 75 words.

export const SECTION_TYPES = [['verse', 'Verse'], ['hook', 'Hook'], ['chorus', 'Chorus'], ['bridge', 'Bridge'], ['outro', 'Outro'], ['intro', 'Intro']];
export const MIN_WORDS = 75;

export const words = (text) => (String(text || '').toLowerCase().match(/[a-z0-9']+/g) || []).map((w) => w.replace(/^'+|'+$/g, '')).filter(Boolean);
export function wordCount(sections) { let n = 0; for (const s of sections || []) for (const b of s.bars) n += words(b).length; return n; }

// What the song has: used to show progress and for the small "complete song" bonus.
export function barStats(sections) {
  const out = { words: 0, bars: 0, filledBars: 0, sections: 0, hasHook: false, fullVerse: false };
  for (const s of sections || []) {
    const filled = s.bars.filter((b) => b && b.trim()).length;
    out.bars += s.bars.length; out.filledBars += filled; out.words += s.bars.reduce((a, b) => a + words(b).length, 0);
    if (filled) out.sections++;
    if (filled && (s.type === 'hook' || s.type === 'chorus')) out.hasHook = true;
    if (s.type === 'verse' && filled >= 16) out.fullVerse = true;
  }
  out.ready = out.words >= MIN_WORDS;
  return out;
}
