// Rap beef: diss tracks between the player and other artists (owner's rules).
//  - You can diss anyone. Two or more fame tiers above you: they don't recognize it (a few curious listens).
//  - One tier above: real recognition (streams/fans boost) and they ALWAYS respond somehow:
//    a diss track back, a call-out post, or a dismissive comment.
//  - Same tier or below: they usually respond.
//  - Their diss tracks appear in the game: you can hear them (AI-written lyrics over a beat in their
//    genre) and answer with your own. Artists near your level can also diss you first.
// Until the Phase 3 population exists, targets are the owner's roster artists (with their tiers).
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex } from './calendar.js';
import { ROSTER_LISTS, HOTTEST_NOW, TIERS } from '../data/roster.js';
import * as music from './music.js';
import { STYLES } from '../music/beats.js';

const TIER_IDX = Object.fromEntries(TIERS.map((t, i) => [t.name, i]));
const GOAT_IDX = TIERS.length - 1;

export function targets() {
  const seen = new Map();
  for (const l of ROSTER_LISTS) for (const a of l.artists) if (!seen.has(a.name)) seen.set(a.name, { name: a.name, tier: l.tier, tierIdx: TIER_IDX[l.tier], genre: a.genres[0], deceased: !!a.deceased, group: a.type === 'group' });
  // Hottest-list stars who aren't in a rap tier are treated as top-tier for recognition.
  for (const a of HOTTEST_NOW.artists) if (!seen.has(a.name)) seen.set(a.name, { name: a.name, tier: 'Superstar', tierIdx: GOAT_IDX, genre: a.genres[0], deceased: false, group: a.type === 'group' });
  return [...seen.values()].sort((a, b) => a.tierIdx - b.tierIdx || a.name.localeCompare(b.name));
}
export const target = (name) => targets().find((t) => t.name === name);
export function playerTierIdx() { return TIER_IDX[music.careerTier()] ?? 0; }

export function ensureBeef(s = game.state) { if (!s.beef) s.beef = { beefs: [], pending: [], npcTracks: [], nextId: 1 }; return s.beef; }
export const beefWith = (name) => ensureBeef().beefs.find((b) => b.target === name && b.status === 'active');
function beefFor(name) {
  const B = ensureBeef(); let b = beefWith(name);
  if (!b) { b = { id: 'f' + (B.nextId++), target: name, startedDay: dayIndex(), heat: 0, events: [], status: 'active', playerTracks: 0, theirTracks: 0 }; B.beefs.push(b); }
  return b;
}
const note = (b, who, kind, text, extra = {}) => { b.events.push({ day: dayIndex(), who, kind, text, ...extra }); bus.emit('toast', text); };

// How a release aimed at someone lands. Called by the music system when a diss song comes out.
export function onDissReleased(x) {
  const s = game.state, t = target(x.diss); if (!t || !x.stats) return;
  const gap = t.tierIdx - playerTierIdx();
  const r = new Rng(`${s.worldSeed}:diss:${x.id}`);
  const b = beefFor(t.name); b.playerTracks++; b.heat += 1;
  if (t.deceased) {
    x.stats.base *= 0.8; s.career.fans *= 0.96;
    note(b, 'world', 'backlash', `Fans aren't happy you dissed ${t.name}, who passed away. You lost some fans.`); b.status = 'over'; return;
  }
  if (gap >= 2) {
    x.stats.base *= 1.1;
    note(b, 'world', 'ignored', `${t.name} is way above you right now. They didn't even notice "${x.title}".`); b.status = b.theirTracks ? b.status : 'over'; return;
  }
  const boost = gap === 1 ? 1.8 : gap === 0 ? 1.35 : 1.15;
  x.stats.base *= boost * (1 + Math.min(1, b.heat * 0.15));
  s.career.followers += Math.round((gap === 1 ? 40 : 12) * (1 + s.career.fans / 2000));
  const responds = gap === 1 ? true : r.chance(gap === 0 ? 0.85 : 0.6);
  if (gap === 1) note(b, 'world', 'noticed', `People are talking: you came at ${t.name} on "${x.title}".`);
  if (!responds) { note(b, 'world', 'silent', `${t.name} hasn't said anything about "${x.title}".`); return; }
  const roll = r.next(); const kind = roll < 0.5 ? 'diss' : roll < 0.8 ? 'callout' : 'dismiss';
  ensureBeef().pending.push({ beef: b.id, due: dayIndex() + r.int(2, 7), kind, about: x.id });
}

const CALLOUTS = (t, p) => [`${t}: "Who is ${p}? Somebody tell this kid to get a job."`, `${t} posted: "I don't reply to fans. Stay blessed ${p}."`, `${t} went live and laughed at ${p}'s diss for five minutes.`, `${t}: "${p} needed a hit so bad they had to say my name."`];
const DISMISS = (t, p) => [`${t} was asked about ${p} and said "never heard of 'em."`, `${t} liked a comment calling ${p} corny. That was the whole response.`, `${t} posted a picture of their plaques. No caption. Everyone knew it was for ${p}.`];

function process(day) {
  const s = game.state; if (!s) return; const B = ensureBeef(s);
  const due = B.pending.filter((p) => p.due <= day); B.pending = B.pending.filter((p) => p.due > day);
  for (const p of due) {
    const b = B.beefs.find((q) => q.id === p.beef); if (!b) continue;
    const t = target(b.target), me = s.player.artistName, r = new Rng(`${s.worldSeed}:resp:${b.id}:${b.events.length}`);
    if (p.kind === 'diss') {
      const track = npcDiss(t, b, r);
      note(b, b.target, 'diss', `${b.target} fired back with a diss track: "${track.title}". Go listen and respond.`, { track: track.id });
    } else if (p.kind === 'callout') { b.heat += 0.5; note(b, b.target, 'callout', r.pick(CALLOUTS(b.target, me))); s.career.followers += 15; }
    else note(b, b.target, 'dismiss', r.pick(DISMISS(b.target, me)));
  }
  // Artists near your level sometimes start it (rare, and only once you have some fans).
  if (day % 7 === 0 && s.career.fans >= 50) {
    const r = new Rng(`${s.worldSeed}:npcbeef:${day}`), mine = playerTierIdx();
    if (r.chance(0.04)) {
      const pool = targets().filter((t) => !t.deceased && Math.abs(t.tierIdx - mine) <= 1 && !beefWith(t.name));
      if (pool.length) { const t = r.pick(pool); const b = beefFor(t.name); const track = npcDiss(t, b, r); note(b, t.name, 'diss', `${t.name} just dropped a diss track about YOU: "${track.title}". Listen and decide if you'll respond.`, { track: track.id }); }
    }
  }
}
function npcDiss(t, b, r) {
  const B = ensureBeef(), st = STYLES[t.genre] || STYLES.trap;
  const title = r.pick(['Clown Shoes', 'Know Your Place', 'Paper Thin', 'Ghostwriter', 'Back to Unknown', 'Little League', 'Wrong One', 'Smoke Signals', 'Receipts', 'No Features', 'Lesson Plan', 'Fake Plaques']);
  const track = { id: 't' + (B.nextId++), artist: t.name, genre: STYLES[t.genre] ? t.genre : 'trap', title, day: dayIndex(), beef: b.id, lyrics: null,
    beat: { id: 'npcbeat', seed: Math.floor(r.next() * 1e9), name: title, producer: `${t.name}'s producer`, producerId: 'npc', genre: STYLES[t.genre] ? t.genre : 'trap', mood: 'aggressive', bpm: r.int(st.bpm[0], st.bpm[1]), quality: 0.8 } };
  B.npcTracks.push(track); b.theirTracks++; b.heat += 1;
  // Their diss pulls attention to you too (your catalogue gets curious listeners).
  for (const x of game.state.music.songs) if (x.stats && dayIndex() - x.stats.day < 90) x.stats.base *= 1.1;
  return track;
}
export const npcTrack = (id) => ensureBeef().npcTracks.find((t) => t.id === id);
export function endBeef(name) { const b = beefWith(name); if (b) { b.status = 'over'; b.events.push({ day: dayIndex(), who: 'you', kind: 'peace', text: `You squashed the beef with ${name}.` }); } }

bus.on('newDay', ({ day }) => process(day));
bus.on('released', ({ rel }) => { for (const id of rel.songIds) { const x = music.song(id); if (x && x.diss && x.releaseId === rel.id) onDissReleased(x); } });
