// Rhyme engine built on real pronunciations (CMU Pronouncing Dictionary, ~126,000 words,
// BSD-style licence in assets/cmudict-LICENSE.txt). Words the dictionary doesn't know
// (slang, names) get a spelling-based pronunciation guess.
//
// Rap rhymes are about SOUND across word boundaries, so a bar ending is turned into a list of
// syllables (vowel + following consonants) spanning its last few words, then two endings are
// aligned from the end. That catches:
//   perfect      door / floor
//   multisyllable reason / season, orange / door hinge / score in / pour it / it's a Taurus
//   slant/near   hens / hinge, orange / four hens
//   compound     multi-word endings on either side (I tore it / orange)
// and a syllable can be swallowed in delivery (Mandalorian -> "Mandalor-yan" / orange).

const VOWELS = new Set(['AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW']);
let DICT = null, loading = null;

export function loadDictFromText(text) {
  const m = new Map();
  for (const line of text.split('\n')) { const i = line.indexOf(' '); if (i > 0) m.set(line.slice(0, i), line.slice(i + 1)); }
  DICT = m; return m.size;
}
// Browser: fetch the gzipped dictionary once. Handles servers that already un-gzip it.
export function loadDict(url = 'assets/cmu.bin') {
  if (DICT) return Promise.resolve(DICT.size);
  if (!loading) loading = (async () => {
    const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
    let text;
    if (buf[0] === 0x1f && buf[1] === 0x8b) text = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    else text = new TextDecoder().decode(buf);
    return loadDictFromText(text);
  })().catch((e) => { loading = null; throw e; });
  return loading;
}
export const dictReady = () => !!DICT;

// ---------- numbers and spelling fallback ----------
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function numberWords(n) {
  n = Number(n); if (!isFinite(n) || n < 0 || n > 99999) return [String(n)];
  if (n < 20) return [ONES[n]];
  if (n < 100) return n % 10 ? [TENS[Math.floor(n / 10)], ONES[n % 10]] : [TENS[n / 10]];
  if (n < 1000) return [ONES[Math.floor(n / 100)], 'hundred', ...(n % 100 ? numberWords(n % 100) : [])];
  return [...numberWords(Math.floor(n / 1000)), 'thousand', ...(n % 1000 ? numberWords(n % 1000) : [])];
}
// Rough letter-to-sound for unknown words. Stress can't be guessed reliably from spelling,
// so every vowel is marked as (secondary) stressed and none is treated as swallowable.
const LTS_V = [[/^igh/, 'AY'], [/^ia/, 'IY AH'], [/^(ee|ea|ie)/, 'IY'], [/^(ai|ay|ei|ey)/, 'EY'], [/^(oa|oe)/, 'OW'], [/^(oo|ew|ue)/, 'UW'], [/^(ou|ow)/, 'AW'], [/^(oi|oy)/, 'OY'], [/^(er|ir|ur)/, 'ER'], [/^ar/, 'AA R'], [/^or/, 'AO R'], [/^a(?=[^aeiou]e$)/, 'EY'], [/^i(?=[^aeiou]e$)/, 'AY'], [/^o(?=[^aeiou]e$)/, 'OW'], [/^u(?=[^aeiou]e$)/, 'UW'], [/^a/, 'AE'], [/^e/, 'EH'], [/^i/, 'IH'], [/^o/, 'AA'], [/^u/, 'AH'], [/^y/, 'IY']];
const LTS_C = [[/^(ck|k|c(?=[^eiy])|q)/, 'K'], [/^sh/, 'SH'], [/^ch/, 'CH'], [/^th/, 'TH'], [/^ng/, 'NG'], [/^ph/, 'F'], [/^(j|g(?=[eiy]))/, 'JH'], [/^c/, 'S'], [/^x/, 'K S'], [/^wh/, 'W'], [/^([bdfghlmnprstvwz])/, null]];
function guess(word) {
  let w = word.replace(/[^a-z]/g, ''), out = [], first = true;
  if (!w) return [];
  if (/^[^aeiou]*y$/.test(w)) w = w.slice(0, -1) + 'igh';                     // sky, fly
  else if (/[^aeiou]y$/.test(w)) w = w.slice(0, -1) + 'ee';                  // money -> monee
  if (/[^aeiou]e$/.test(w) && w.length > 3 && !/[aeiou][^aeiou]e$/.test(w)) w = w.slice(0, -1);
  while (w) {
    if (w === 'e' && out.length) break;                                         // silent final e
    if (w === 'a' && out.length) { out.push('AH0'); break; }                    // final a is a schwa: holla, mama
    let hit = false;
    for (const [re, ph] of LTS_V) { const m = w.match(re); if (m) { const parts = ph.split(' '); parts.forEach((p, k) => out.push(VOWELS.has(p) ? p + (k > 0 ? '0' : '2') : p)); first = false; w = w.slice(m[0].length); hit = true; break; } }
    if (hit) continue;
    for (const [re, ph] of LTS_C) { const m = w.match(re); if (m) { const p = ph || m[0].toUpperCase(); out.push(...p.split(' ')); w = w.slice(m[0].length); hit = true; break; } }
    if (!hit) w = w.slice(1);
  }
  return out;
}
export function pron(word) {
  word = String(word).toLowerCase().replace(/[^a-z0-9']/g, '');
  if (!word) return [];
  if (/^\d+$/.test(word)) return numberWords(word).flatMap(pron);
  const d = DICT && (DICT.get(word) || DICT.get(word.replace(/'/g, '')) || (word.endsWith("in'") && DICT.get(word.slice(0, -1) + 'g')));
  if (d) return d.split(' ');
  if (DICT && word.endsWith("'s") && DICT.get(word.slice(0, -2))) return [...DICT.get(word.slice(0, -2)).split(' '), 'Z'];
  return guess(word);
}

// ---------- syllable units ----------
// unit = { v: 'AO', s: 0|1|2, coda: [consonants after the vowel], w: word index }
function units(wordList) {
  const out = [];
  wordList.forEach((w, wi) => {
    for (const p of pron(w)) {
      const base = p.replace(/\d/, '');
      if (VOWELS.has(base)) out.push({ v: base, s: Number(p.slice(-1)) || 0, coda: [], w: wi });
      else if (out.length) out[out.length - 1].coda.push(base);
    }
  });
  return out;
}
const NEAR = { 'IH|EH': 0.75, 'IH|IY': 0.65, 'EH|AE': 0.75, 'EH|EY': 0.55, 'AA|AO': 0.85, 'AA|AH': 0.6, 'AO|OW': 0.6, 'AO|AH': 0.5, 'UH|UW': 0.7, 'OW|UW': 0.5, 'AE|AA': 0.5, 'ER|AH': 0.55, 'AH|UH': 0.65, 'AY|AA': 0.4, 'AW|AA': 0.45, 'AH|IH': 0.6, 'AH|EH': 0.55 };
const REDUCED = new Set(['AH', 'IH', 'ER', 'IY', 'UH', 'EH']);
function vowelSim(a, b) {
  if (a.v === b.v) return 1;
  if (!a.s && !b.s && REDUCED.has(a.v) && REDUCED.has(b.v)) return 0.85;          // two weak syllables: "-in" / "-ange" / "-it"
  if ((!a.s && (a.v === 'AH' || a.v === 'IH')) || (!b.s && (b.v === 'AH' || b.v === 'IH'))) { const o = !a.s ? b.v : a.v; if (['IH', 'EH', 'AH', 'UH', 'IY', 'ER'].includes(o)) return 0.75; }
  return NEAR[a.v + '|' + b.v] || NEAR[b.v + '|' + a.v] || 0;
}
const CLS = { M: 'nas', N: 'nas', NG: 'nas', B: 'vs', D: 'vs', G: 'vs', P: 'us', T: 'us', K: 'us', F: 'fr', V: 'fr', TH: 'fr', DH: 'fr', S: 'fr', Z: 'fr', SH: 'fr', ZH: 'fr', CH: 'af', JH: 'af', L: 'liq', R: 'liq', W: 'gl', Y: 'gl', HH: 'h' };
function cSim(a, b) { if (a === b) return 1; const x = CLS[a], y = CLS[b]; if (x === y) return 0.75; if ((x === 'vs' && y === 'us') || (x === 'us' && y === 'vs')) return 0.6; if ((x === 'fr' && y === 'af') || (x === 'af' && y === 'fr')) return 0.65; return 0.25; }
function codaSim(A, B) {
  A = A.filter((c) => c !== 'HH'); B = B.filter((c) => c !== 'HH');
  if (!A.length && !B.length) return 1;
  if (!A.length || !B.length) { const o = A.length ? A : B; return o.every((c) => CLS[c] === 'liq' || c === 'Z' || c === 'S') ? 0.6 : 0.35; }
  let s = 0; const n = Math.max(A.length, B.length);
  for (let i = 1; i <= Math.min(A.length, B.length); i++) s += cSim(A[A.length - i], B[B.length - i]);
  return Math.max(0.3, s / n);                 // vowels carry a rap rhyme; clashing end consonants only weaken it
}
function unitSim(a, b, final) {
  const v = vowelSim(a, b); if (v < 0.5) return 0;
  return final ? v * 0.75 + codaSim(a.coda, b.coda) * 0.25 : v * 0.85 + (codaSim(a.coda.slice(0, 1), b.coda.slice(0, 1)) * 0.15);
}

// Compare two phrase endings (arrays of words). Returns { type, syl, score, strength }.
//  type: 'none' | 'same' (identical words) | 'slant' | 'perfect' | 'multi'
//  strength: 0 none, 0.2 same word, 0.6 slant, 1 perfect, 1.35+ multisyllable (more syllables = higher, max 2)
export function compareEndings(wordsA, wordsB) {
  const NONE = { type: 'none', syl: 0, score: 0, strength: 0 };
  const A = units(wordsA), B = units(wordsB);
  if (!A.length || !B.length) return NONE;
  let i = A.length - 1, j = B.length - 1, skips = 1, allExact = true;
  const lastStressA = lastStressed(A), lastStressB = lastStressed(B);
  let reachedA = false, reachedB = false; const m = [];                       // matched syllables, last first: { s, wa, wb }
  while (i >= 0 && j >= 0 && m.length < 5) {
    const final = m.length === 0; const s = unitSim(A[i], B[j], final);
    if (s < 0.55 && skips > 0 && !final) {                                      // a weak syllable mid-phrase can be swallowed (never the last one)
      if (A[i].s !== 1 && i > 0 && unitSim(A[i - 1], B[j], final) >= 0.55) { i--; skips--; continue; }
      if (B[j].s !== 1 && j > 0 && unitSim(A[i], B[j - 1], final) >= 0.55) { j--; skips--; continue; }
    }
    if (s < 0.55) break;
    if (A[i].v !== B[j].v || (final && A[i].coda.join() !== B[j].coda.join())) allExact = false;
    m.push({ s, wa: A[i].w, wb: B[j].w });
    if (i <= lastStressA) reachedA = true; if (j <= lastStressB) reachedB = true;
    i--; j--;
    if (reachedA && reachedB && (i < 0 || j < 0 || unitSim(A[i], B[j], false) < 0.55)) break;
  }
  if (!m.length || !reachedA || !reachedB) return NONE;                         // must reach the stressed vowel on both sides
  // The same word on both sides in front of the rhyme ("THE floor / THE door") adds no rhyme syllables.
  while (m.length > 1) { const x = m[m.length - 1]; if (wordsA[x.wa] === wordsB[x.wb] && x.wa !== m[0].wa && x.wb !== m[0].wb) m.pop(); else break; }
  // Unstressed filler words ("a", "the", "and") don't add rhyme syllables either.
  const weak = (w) => FILLER.has(w) || SMALL.has(w);
  const counted = m.filter((x, k) => k === 0 || !(weak(wordsA[x.wa]) || weak(wordsB[x.wb])));
  const n = counted.length, score = counted.reduce((t, x) => t + x.s, 0) / n;
  const spanA = wordsA.slice(Math.min(...m.map((x) => x.wa))).join(' ').toLowerCase(), spanB = wordsB.slice(Math.min(...m.map((x) => x.wb))).join(' ').toLowerCase();
  if (spanA === spanB) return { type: 'same', syl: n, score, strength: 0.2 };
  if (n >= 2 && score >= 0.62) return { type: 'multi', syl: n, score, strength: Math.min(2, 1 + 0.35 * (n - 1)) * Math.min(1, score + 0.15) };
  if (n === 1 && allExact) return { type: 'perfect', syl: 1, score, strength: 1 };
  if (score >= 0.6) return { type: 'slant', syl: n, score, strength: 0.6 };
  return NONE;
}
function lastStressed(U) { for (let k = U.length - 1; k >= 0; k--) if (U[k].s) return k; return U.length - 1; }

const ADLIB = new Set(['yeah', 'uh', 'huh', 'ayy', 'ay', 'woo', 'skrrt', 'skrt', 'brr', 'grr', 'yuh', 'what', 'okay', 'ok', 'hey', 'ooh', 'oh', 'yah']);
// The last few words of a bar, trailing ad-libs and (parenthesised) ad-libs removed.
export function barEnding(bar, maxWords = 4) {
  const ws = (String(bar || '').replace(/\([^)]*\)/g, ' ').toLowerCase().match(/[a-z0-9']+/g) || []);
  while (ws.length > 1 && ADLIB.has(ws[ws.length - 1])) ws.pop();
  return ws.slice(-maxWords);
}
export function rhymeBars(a, b) { return compareEndings(barEnding(a), barEnding(b)); }
const SMALL = new Set(['a', 'an', 'i', 'my', 'to', 'of', 'in', 'on', 'is', 'at', 'it', 'me', 'we', 'be']);
const FILLER = new Set(['the', 'and', 'then', 'that', 'this', 'with', 'from', 'for', 'but', 'you', 'your', 'are', 'was', 'his', 'her', 'its', "it's", 'they', 'them', 'have', 'had', 'just', 'like', 'into', 'onto', 'when', 'what', 'who', 'how', 'all', 'can', 'got', 'get', 'not', 'too', 'out', 'our', 'she', 'him']);
// Internal rhymes: distinct pairs of word groups inside one bar that rhyme with each other or the bar's end.
export function internalRhymes(bar) {
  const ws = (String(bar || '').replace(/\([^)]*\)/g, ' ').toLowerCase().match(/[a-z0-9']+/g) || []).filter((w) => !ADLIB.has(w));
  const found = [];
  for (let e1 = 1; e1 < ws.length; e1++) for (let e2 = e1 + 1; e2 <= ws.length; e2++) {
    const a = ws.slice(Math.max(0, e1 - 2), e1), b = ws.slice(Math.max(e1, e2 - 2), e2);
    if (FILLER.has(a[a.length - 1]) || FILLER.has(b[b.length - 1]) || a[a.length - 1].length < 3 || b[b.length - 1].length < 3) continue;
    const r = compareEndings(a, b); if (r.type === 'multi' || r.type === 'perfect' || (r.type === 'slant' && r.score >= 0.8)) found.push({ a: a.join(' '), b: b.join(' '), type: r.type, syl: r.syl });
  }
  // keep distinct endings only
  const seen = new Set(); return found.filter((f) => { const k = f.a.split(' ').pop() + '|' + f.b.split(' ').pop(); if (seen.has(k)) return false; seen.add(k); return true; });
}
