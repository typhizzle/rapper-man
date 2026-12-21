// Substances (fictional effects) and jewelry.
// Drugs: a high with short-term effects, then tolerance, addiction, withdrawal, health damage, and
// knock-on effects on relationships, shows, songwriting and your public image. Rehab at the hospital.
// Jewelry: bought at Prestige Jewelers; adds drip (image), shows on your character, resells for less.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { DRUGS } from '../data/drugs.js';
import { JEWELRY, RESALE } from '../data/jewelry.js';
import { totalMinutes, dayIndex, advance } from './calendar.js';
import { spend, transact, money } from './economy.js';
import { restore } from './needs.js';
import * as rel from './relations.js';
import * as ind from '../industry/industry.js';

export function ensureBody(s = game.state) {
  if (!s.body) s.body = { health: 100, addiction: {}, tolerance: {}, uses: {}, lastUse: {}, high: null, ods: 0, rehabUntil: null, clean: 0 };
  if (!s.drugs) s.drugs = {};
  if (!s.jewelry) { s.jewelry = { owned: [], worn: {} }; const a = s.player.appearance; a._baseChain = a.chain || 'none'; a._baseWatch = !!a.watch; a._baseGrill = !!a.grill; a._baseRings = !!a.rings; a._baseEars = !!a.pierceEars; }
  return s.body;
}
const B = () => ensureBody();
export const totalAddiction = () => Math.max(0, ...Object.values(B().addiction));
export const highNow = () => { const h = B().high; return h && totalMinutes() < h.until ? h : null; };
export function withdrawal() { const b = B(); let w = 0; for (const [id, a] of Object.entries(b.addiction)) { if (a < 25) continue; const since = (totalMinutes() - (b.lastUse[id] || 0)) / 60; if (since > 18) w = Math.max(w, Math.min(1, (a - 25) / 60) * Math.min(1, (since - 18) / 30)); } return highNow() ? 0 : w; }
// Modifiers other systems read.
export function creativityMod() { const h = highNow(); return (h ? DRUGS[h.id].creativity : 0) - withdrawal() * 8 - (B().health < 40 ? 4 : 0); }
export function stageMod() { const h = highNow(); return (h ? DRUGS[h.id].stage : 0) - withdrawal() * 10; }

export function buyDrug(id, n = 1, price = DRUGS[id].price) {
  if (!spend(price * n, `${DRUGS[id].name} (street)`)) return { ok: false, text: `That's ${money(price * n)}.` };
  const s = game.state; ensureBody(s); s.drugs[id] = (s.drugs[id] || 0) + n; return { ok: true, text: `Bought ${n} × ${DRUGS[id].name}.` };
}
// Use one. public = in the city where people (and phones) can see you.
export function use(id, { publicPlace = false } = {}) {
  const s = game.state, b = ensureBody(s), D = DRUGS[id];
  if (!(s.drugs[id] > 0)) return { ok: false, text: 'You don\'t have any.' };
  if (b.rehabUntil && dayIndex() < b.rehabUntil) return { ok: false, text: 'You\'re in rehab.' };
  s.drugs[id]--;
  const day = dayIndex(); b.uses[id] = (b.uses[id] || []).filter((d) => day - d < 2); b.uses[id].push(day);
  const today = b.uses[id].filter((d) => d === day).length;
  const tol = b.tolerance[id] || 0;
  restore('energy', D.energy * (1 - tol / 200)); restore('hunger', D.hunger);
  b.tolerance[id] = Math.min(100, tol + D.addict * 0.8);
  b.addiction[id] = Math.min(100, (b.addiction[id] || 0) + D.addict * (1 - (b.addiction[id] || 0) / 160));
  b.health = Math.max(0, b.health - D.health * (1 + today * 0.4));
  b.lastUse[id] = totalMinutes(); b.clean = 0;
  b.high = { id, until: totalMinutes() + D.high * (1 - tol / 250) };
  bus.emit('drugUse', { id });
  // overdose: rare, grows with how much you used today; low tolerance makes it worse
  const pOd = D.od * (1 + (today - 1) * 2.2) * (1.3 - tol / 150);
  if (Math.random() < pOd || b.health <= 0) return overdose(id);
  let out = `You took ${D.name.toLowerCase()}. You feel ${D.label}.`;
  // seen using in public when you're known: a tabloid story
  const known = s.career && s.career.followers > 20_000;
  if (publicPlace && known && Math.random() < 0.12 + Math.min(0.3, s.career.followers / 5e6)) out += ' ' + tabloid(id);
  // a partner notices when it becomes a habit
  const p = rel.partner(); if (p && (b.addiction[id] || 0) > 35 && Math.random() < 0.35) { rel.bump(p, { trust: -4, romance: -3 }); out += ` ${p.name} is worried about you.`; }
  return { ok: true, text: out };
}
function tabloid(id) {
  const c = game.state.career, lost = Math.round(c.followers * (id === 'weed' ? 0.002 : id === 'crack' ? 0.04 : 0.015));
  c.followers = Math.max(0, c.followers - lost);
  ind.news(`Fan video shows ${game.state.player.artistName} using ${id === 'weed' ? 'weed' : 'hard drugs'} in public.`, [], 'player');
  return `Someone filmed it. It's on every gossip page. (−${lost.toLocaleString('en-US')} followers)`;
}
// Overdose: hospital, a big health hit, a bill, and headlines if you're known. Death only if it keeps
// happening while your health is already ruined (very rare; owner wants the player hard to kill).
function overdose(id) {
  const s = game.state, b = B(); b.ods++; b.high = null;
  const fatal = b.health < 10 && b.ods >= 3 && Math.random() < 0.35;
  if (fatal) { bus.emit('overdoseFatal', { id }); return { ok: false, fatal: true, text: 'You overdosed.' }; }
  b.health = Math.max(5, b.health - 25);
  transact(-3_500, 'ER — overdose');
  advance(18 * 60);
  if (s.career.followers > 20_000) ind.news(`${s.player.artistName} was rushed to the hospital after a reported overdose.`, [], 'player');
  const p = rel.partner(); if (p) rel.bump(p, { trust: -12, romance: -8 });
  bus.emit('overdose', { id });
  return { ok: true, od: true, text: `You overdosed and woke up in the ER the next day. $3,500 bill. Your health took a hit.` };
}
export function rehab() {
  const b = B(); if (totalAddiction() < 15) return { ok: false, text: 'You don\'t need rehab.' };
  if (!spend(18_000, 'Rehab program')) return { ok: false, text: 'Rehab costs $18,000.' };
  b.rehabUntil = dayIndex() + 28; for (const k in b.addiction) b.addiction[k] *= 0.15; for (const k in b.tolerance) b.tolerance[k] = 0;
  const s = game.state; for (const k in s.drugs) s.drugs[k] = 0;
  advance(28 * 1440); b.health = Math.min(100, b.health + 30);
  const p = rel.partner(); if (p) rel.bump(p, { trust: 10, romance: 4 });
  return { ok: true, text: '28 days of rehab. You come out clean, healthier, and with a clearer head.' };
}
// Daily: tolerance fades, addiction slowly fades while clean, health recovers, withdrawal hurts.
bus.on('newDay', () => {
  const s = game.state; if (!s || !s.body || s.dead) return; const b = s.body;
  let used = false;
  for (const id of Object.keys(b.tolerance)) { b.tolerance[id] = Math.max(0, b.tolerance[id] - 3); }
  for (const id of Object.keys(b.addiction)) { const since = (totalMinutes() - (b.lastUse[id] || 0)) / 1440; if (since < 1) used = true; else b.addiction[id] = Math.max(0, b.addiction[id] - (since > 7 ? 1.5 : 0.6)); }
  b.clean = used ? 0 : b.clean + 1;
  b.health = Math.min(100, b.health + (used ? 0.2 : 0.8));
  const w = withdrawal(); if (w > 0.2) restore('energy', -25 * w);
});

// ---------- jewelry ----------
export const jewel = (id) => JEWELRY.find((j) => j.id === id);
export function drip() { const J = ensureJ(); return Object.values(J.worn).reduce((a, id) => a + (jewel(id)?.drip || 0), 0); }
function ensureJ() { ensureBody(); return game.state.jewelry; }
export function buyJewel(id) {
  const J = ensureJ(), it = jewel(id); if (!it) return { ok: false, text: 'Not in stock.' };
  if (J.owned.includes(id)) return { ok: false, text: 'You already own that.' };
  if (!spend(it.price, it.name)) return { ok: false, text: `That's ${money(it.price)}.` };
  J.owned.push(id); wear(id);
  return { ok: true, text: `${it.name} — you're wearing it now.` };
}
export function sellJewel(id) { const J = ensureJ(), it = jewel(id); if (!J.owned.includes(id)) return { ok: false, text: 'You don\'t own that.' }; J.owned = J.owned.filter((x) => x !== id); if (J.worn[it.slot] === id) { delete J.worn[it.slot]; applyLook(); } transact(Math.round(it.price * RESALE), `Sold ${it.name}`); return { ok: true, text: `Sold for ${money(it.price * RESALE)}.` }; }
export function wear(id) { const J = ensureJ(), it = jewel(id); if (!J.owned.includes(id)) return false; if (J.worn[it.slot] === id) delete J.worn[it.slot]; else J.worn[it.slot] = id; applyLook(); return true; }
// Lose worn pieces (robbed).
export function loseWorn() { const J = ensureJ(), lost = Object.values(J.worn); J.owned = J.owned.filter((x) => !lost.includes(x)); J.worn = {}; applyLook(); return lost.map((id) => jewel(id).name); }
export const jewelryValue = () => ensureJ().owned.reduce((a, id) => a + Math.round((jewel(id)?.price || 0) * RESALE), 0);
function applyLook() {
  const a = game.state.player.appearance, w = ensureJ().worn;
  a.chain = w.chain ? jewel(w.chain).look : (a._baseChain ?? 'none');
  a.watch = !!w.watch || !!a._baseWatch; a.grill = !!w.grill || !!a._baseGrill; a.rings = !!w.rings || !!a._baseRings; a.pierceEars = !!w.ears || !!a._baseEars;
  bus.emit('lookChanged', {});
}
