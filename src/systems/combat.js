// Player health, armor, weapons and ammo, plus the death rules.
// Owner's rules: shootouts are survivable (you can take a lot of shots), you kill others more easily,
// and if you do die, that character is gone for good. Getting downed normally means the hospital.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { WEAPONS, ARMOR, GUN_ORDER } from '../data/weapons.js';
import { spend, transact, money } from './economy.js';
import { dayIndex } from './calendar.js';

export const PLAYER_DAMAGE_TAKEN = 0.3;   // enemy bullets do 30% of their listed damage to you
export const PLAYER_DAMAGE_DEALT = 1.35;  // your bullets hit 35% harder than theirs
export const MAX_HP = 100;

export function ensureCombat(s = game.state) {
  if (!s.combat) s.combat = { hp: MAX_HP, armor: 0, guns: [], ammo: {}, mags: {}, equipped: 'fists', drawn: false, kills: 0, downs: 0, lastHit: 0, bleed: null };
  const c = s.combat; c.guns ||= []; c.ammo ||= {}; c.mags ||= {};
  if (!s.dead) s.dead = null;
  return c;
}
export const C = () => ensureCombat();
export const weapon = () => WEAPONS[C().equipped] || WEAPONS.fists;
export const owns = (id) => id === 'fists' || C().guns.includes(id);
export const hasGun = () => C().guns.length > 0;
export function maxHp() { const b = game.state.body; return Math.round(MAX_HP * (b ? 0.6 + 0.4 * Math.max(0, b.health) / 100 : 1)); }

export function addGun(id) { const c = C(); if (!c.guns.includes(id)) c.guns.push(id); c.mags[id] = c.mags[id] ?? 0; c.ammo[id] = c.ammo[id] ?? 0; bus.emit('gunOwned', { id }); }
export function removeGun(id) { const c = C(); c.guns = c.guns.filter((g) => g !== id); if (c.equipped === id) { c.equipped = 'fists'; c.drawn = false; } }
export function removeAllGuns() { const c = C(); c.guns = []; c.ammo = {}; c.mags = {}; c.equipped = 'fists'; c.drawn = false; }

// Cycle: holstered -> fists -> each gun -> back. Returns the new weapon id.
export function cycle(dir = 1) {
  const c = C(), list = ['fists', ...GUN_ORDER.filter((g) => c.guns.includes(g))];
  const i = list.indexOf(c.equipped); c.equipped = list[(i + dir + list.length) % list.length]; c.drawn = true;
  if (c.equipped !== 'fists' && !c.mags[c.equipped] && c.ammo[c.equipped]) reload();
  return c.equipped;
}
export function select(id) { const c = C(); if (!owns(id)) return false; c.equipped = id; c.drawn = true; if (id !== 'fists' && !c.mags[id]) reload(); return true; }
export function holster() { const c = C(); c.drawn = !c.drawn; return c.drawn; }
export function reload() {
  const c = C(), W = weapon(); if (!W.mag) return false;
  const need = W.mag - (c.mags[W.id] || 0), take = Math.min(need, c.ammo[W.id] || 0);
  if (take <= 0) return false; c.mags[W.id] = (c.mags[W.id] || 0) + take; c.ammo[W.id] -= take; return true;
}
export function useRound() { const c = C(), W = weapon(); if (!W.mag) return true; if ((c.mags[W.id] || 0) <= 0) return false; c.mags[W.id]--; return true; }
export const inMag = () => { const c = C(), W = weapon(); return W.mag ? (c.mags[W.id] || 0) : Infinity; };
export const reserve = () => { const c = C(), W = weapon(); return W.mag ? (c.ammo[W.id] || 0) : 0; };

// Damage to the player. Armor soaks most of it first. Returns 'ok' | 'downed' | 'dead'.
export function hurtPlayer(rawDmg, { source = 'gun', enemiesNear = 0 } = {}) {
  const s = game.state, c = C(); if (s.dead) return 'dead';
  let d = rawDmg * (source === 'gun' ? PLAYER_DAMAGE_TAKEN : 0.5);
  if (c.armor > 0) { const soak = Math.min(c.armor, d * 0.75); c.armor -= soak; d -= soak; }
  c.lastHit = performance.now();
  if (c.bleed) {
    // already down and bleeding: each further hit has a small chance to finish you
    c.bleed.hits++;
    if (Math.random() < 0.22) return die(source === 'gun' ? 'was shot and killed' : 'was beaten to death');
    return 'downed';
  }
  c.hp -= d;
  if (c.hp > 0) return 'ok';
  c.hp = 0; c.downs++;
  if (enemiesNear > 0) { c.bleed = { t: 8, hits: 0 }; bus.emit('playerDowned', { bleeding: true }); return 'downed'; }
  bus.emit('playerDowned', { bleeding: false });
  return 'downed';
}
// Called each frame while bleeding out. When the timer ends you're rushed to the hospital.
export function bleedTick(dt) { const c = C(); if (!c.bleed) return null; c.bleed.t -= dt; return c.bleed.t <= 0 ? 'rescued' : 'bleeding'; }
export function regen(dt) {
  const c = C(); if (c.bleed || c.hp <= 0) return;
  if (performance.now() - c.lastHit > 7000) c.hp = Math.min(maxHp(), c.hp + dt * 1.2);
}
export function die(cause) {
  const s = game.state; ensureCombat(s);
  s.dead = { day: dayIndex(), cause, age: s.player.age };
  s.combat.bleed = null; s.combat.hp = 0;
  bus.emit('playerDied', { cause });
  return 'dead';
}
// Hospital after being downed: patched up, a bill, a night lost.
export const HOSPITAL_BILL = 2_800;
export function hospitalize(reason = 'gunshot wounds') {
  const s = game.state, c = C(); c.bleed = null; c.hp = Math.round(maxHp() * 0.7);
  const bill = Math.round(HOSPITAL_BILL * (reason === 'gunshot wounds' ? 1 : 0.6));
  transact(-bill, `Hospital — ${reason}`);
  return bill;
}
export function healAtHospital() {
  const c = C(), need = maxHp() - c.hp; if (need < 1) return { ok: false, text: 'You\'re already healthy.' };
  const cost = Math.round(need * 12); if (!spend(cost, 'Hospital treatment')) return { ok: false, text: `Treatment costs ${money(cost)}.` };
  c.hp = maxHp(); return { ok: true, text: `Patched up for ${money(cost)}.` };
}
export function buyArmor() { const c = C(); if (c.armor >= ARMOR.points) return { ok: false, text: 'Your vest is already in good shape.' }; if (!spend(ARMOR.price, ARMOR.name)) return { ok: false, text: `A vest is ${money(ARMOR.price)}.` }; c.armor = ARMOR.points; return { ok: true, text: 'You strap on the vest. It soaks most of a few hits.' }; }
