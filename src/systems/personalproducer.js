// Personal producer: hire one producer on a weekly retainer. They make you custom beats every
// week at no extra cost, and the more songs you release on their beats, the better your chemistry
// and the better the beats get (your signature sound). They stay with you when you travel.
// If you can't pay the retainer, they walk.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { spend, money } from './economy.js';
import * as music from './music.js';
import { customBeat, TIERS } from '../music/producers.js';
import { weekIndex } from './calendar.js';

export const BEATS_PER_WEEK = 2, MAX_CHEM = 10;
export const retainerOf = (p) => Math.round((p.price * 1.25 + 50) / 10) * 10;
export const current = () => music.ensureMusic().personal || null;
const tierIdx = (p) => TIERS.findIndex((t) => t.id === p.tier);

// They have to know you first: buy from them before asking (more for the bigger names).
export function canHire(p) {
  const m = music.ensureMusic(), c = game.state.career, need = Math.max(1, tierIdx(p) - 1);
  if (p.id === 'free') return { ok: false, msg: 'Free type beats don\'t come with a producer.' };
  if (c.fans < p.minFans) return { ok: false, msg: `${p.name} only works with artists who have ${p.minFans.toLocaleString()}+ fans.` };
  if ((m.producerRel[p.id] || 0) < need) return { ok: false, msg: `Buy ${need} beat${need > 1 ? 's' : ''} from ${p.name} first. They want to know how you work before they sign on.` };
  return { ok: true };
}
export function hire(p) {
  const m = music.ensureMusic();
  if (m.personal && m.personal.p.id === p.id) return { ok: false, msg: `${p.name} is already your producer.` };
  const chk = canHire(p); if (!chk.ok) return chk;
  const fee = retainerOf(p);
  if (!spend(fee, `Retainer — ${p.name} (first week)`)) return { ok: false, msg: `The first week's retainer is ${money(fee)}.` };
  const prev = m.personal;
  m.personal = { p: { ...p }, since: weekIndex(), chem: 0, left: BEATS_PER_WEEK, paidWeek: weekIndex(), beats: 0 };
  return { ok: true, msg: `${p.name} is now your personal producer: ${BEATS_PER_WEEK} custom beats a week for ${money(fee)}/week.${prev ? ` ${prev.p.name} is off the team.` : ''}` };
}
export function fire() {
  const m = music.ensureMusic(), x = m.personal; if (!x) return { ok: false, msg: 'You don\'t have a personal producer.' };
  m.personal = null; return { ok: true, msg: `You parted ways with ${x.p.name}. Their beats you already have are still yours.` };
}
// Quality of their beats for you: their own level, plus a bit for working on retainer, plus chemistry.
export const bonus = (x = current()) => x ? 0.02 + x.chem * 0.006 : 0;
export function makeBeat(genre, mood, bpm) {
  const m = music.ensureMusic(), x = m.personal; if (!x) return { ok: false, msg: 'Hire a personal producer first.' };
  if (x.left <= 0) return { ok: false, msg: `${x.p.name} already made your ${BEATS_PER_WEEK} beats this week. More next week.` };
  const b = customBeat(x.p, genre, mood, bpm, 1000 + (x.beats++), 1);
  b.price = 0; b.quality = Math.min(0.99, b.quality + bonus(x)); b.personal = true;
  music.ownBeat(b); x.left--; m.producerRel[x.p.id] = (m.producerRel[x.p.id] || 0) + 1;
  return { ok: true, beat: b, msg: `${x.p.name} made you "${b.name}" (${music.genreName(b.genre)}, ${b.bpm} BPM, quality ${Math.round(b.quality * 100)}).` };
}
// Weekly retainer.
bus.on('newWeek', ({ week }) => {
  const s = game.state; if (!s || !s.music || !s.music.personal) return; const x = s.music.personal;
  if (x.paidWeek >= week) return;
  const fee = retainerOf(x.p);
  if (spend(fee, `Retainer — ${x.p.name}`)) { x.paidWeek = week; x.left = BEATS_PER_WEEK; }
  else { s.music.personal = null; bus.emit('toast', `${x.p.name} quit: you couldn't pay the ${money(fee)} retainer.`); }
});
// Chemistry grows with every release on their beats.
bus.on('released', ({ rel }) => {
  const x = current(); if (!x) return; let n = 0;
  for (const id of rel.songIds) { const sg = music.song(id), b = sg && music.beatOf(sg); if (b && b.producerId === x.p.id) n++; }
  if (n) { const before = x.chem; x.chem = Math.min(MAX_CHEM, x.chem + n); if (x.chem > before) bus.emit('toast', `Chemistry with ${x.p.name} is up (${x.chem}/${MAX_CHEM}). Their beats for you keep getting better.`); }
});
