// The street: guns in your hands, shooting, fist fights, robberies, gang shootouts, muggings,
// celebrity sightings, police with visible sight circles (Football Man style), chases and arrests.
// Rules live in systems/combat.js and systems/crime.js; this module is the physical side.
import * as THREE from 'three';
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { input, consume } from '../player/input.js';
import { Rng } from '../core/rng.js';
import { WEAPONS } from '../data/weapons.js';
import * as cb from '../systems/combat.js';
import * as crime from '../systems/crime.js';
import * as life from '../systems/lifestyle.js';
import * as cal from '../systems/calendar.js';
import { transact, money } from '../systems/economy.js';
import { holdGun, initGunFx, disposeGunFx, muzzleFlash, tracer, impact, updateGunFx, gunshotSound } from './guns.js';
import { citizen, DISTRICT_ORDER, PER_DISTRICT } from '../npc/citizens.js';
import { defaultAppearance } from '../core/state.js';
import { celebCitizen, pickCelebs } from '../systems/nightlife.js';
import * as ind from '../industry/industry.js';
import { roadLine } from './city.js';
import { N, blockCenter } from '../data/districts.js';
import { loopPos } from '../npc/pedestrians.js';

export const COP_SIGHT = 16, CIV_SIGHT = 12;
let ctx = null, ringPool = [], ringGeo = null, heldId = null, held = null;
const S = { fireCd: 0, aimK: 0, lastShot: -99, incident: 0, eventCd: 60 * 6, arrestT: 0, downT: 0, hurtFx: 0, posts: [], copsSee: false, nextPostCheck: 0, warnedArrest: 0, robCd: 0, targetPed: null, muggerWarned: false };
const $ = (id) => document.getElementById(id);
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

export function initStreet(c) { ctx = c; }
// Called when the city loads; builds the effect pools and ring meshes.
export function attachCity() {
  disposeGunFx(); initGunFx(ctx.scene);
  for (const r of ringPool) r.removeFromParent(); ringPool = [];
  ringGeo ||= new THREE.RingGeometry(0.985, 1, 64);
  S.posts = []; S.eventCd = Math.max(S.eventCd, 120);
  refreshHeld(true);
}
export function detachCity() { disposeGunFx(); for (const r of ringPool) r.removeFromParent(); ringPool = []; if (game.state) { crime.ensureCrime().dispatch = null; } }

// ---------- held weapon ----------
export function refreshHeld(force = false) {
  const R = ctx.R; if (!R.player) return;
  const c = cb.ensureCombat(), id = c.drawn && c.equipped !== 'fists' ? c.equipped : null;
  const av = R.player.avatar;
  if (!force && id === heldId && held && held.parent && av.getObjectByName('heldGun') === held) return;
  heldId = id; held = holdGun(av, id);
  document.body.classList.toggle('hasgun', c.guns.length > 0);
  document.body.classList.toggle('armed', !!c.drawn);
}
const armed = () => { const c = cb.ensureCombat(); return c.drawn; };
const touch = () => document.body.classList.contains('touch');
const key = (k, t) => (touch() ? t : k);
const gunOut = () => { const c = cb.ensureCombat(); return c.drawn && c.equipped !== 'fists'; };

// ---------- helpers ----------
function district(x, z) { return ctx.R.city.districtAt(x, z); }
function los(x0, z0, x1, z1) {
  const w = ctx.R.world; if (!w.blocked) return true;
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 1.2);
  for (let i = 1; i < n; i++) { const t = i / n; if (w.blocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; }
  return true;
}
const alive = (p) => p.state !== 'dead' && p.state !== 'down';
function peds() { return ctx.R.peds ? ctx.R.peds.list : []; }
export const underFire = () => hostileNear().length > 0;
function hostileNear(r = 45) { const pl = ctx.R.player.pos; return peds().filter((p) => p.hostile && alive(p) && Math.hypot(p.x - pl.x, p.z - pl.z) < r).length; }
// Everyone with a clear line of sight to (x,z) within their sight radius.
export function witnessesAt(x, z, exclude = null) {
  const out = [];
  for (const p of peds()) {
    if (p === exclude || !alive(p) || p.hostile && !p.cop) continue;
    const rr = p.cop ? COP_SIGHT : CIV_SIGHT, d = Math.hypot(p.x - x, p.z - z);
    if (d < rr && los(p.x, p.z, x, z)) out.push({ c: p.c, cop: !!p.cop, ped: p });
  }
  return out;
}
function commit(type, x, z, victim = null) {
  const w = witnessesAt(x, z, victim && victim.ped);
  if (victim && victim.ped && alive(victim.ped) && !victim.ped.cop) w.push({ c: victim.ped.c, cop: false });
  const r = crime.report(type, { witnesses: w, district: district(x, z), victim: victim ? { famous: !!victim.famous, name: victim.name } : null });
  if (r && victim && victim.famous) { r.kase.evidence += 2; r.kase.open = true; crime.raiseWanted(r.copSaw ? 5 : 2); }
  if (r && r.copSaw) ctx.toast(`A cop saw that. ${'★'.repeat(crime.wanted())}`, 2500);
  else if (r && r.snitches) S.snitchNote = 1;
  return r;
}

// ---------- spawning NPCs ----------
function copLook(seed) { const r = new Rng('cop' + seed), a = defaultAppearance(); Object.assign(a, { gender: r.chance(0.8) ? 'male' : 'female', skin: r.pick(['#f1d3b8', '#d9a47c', '#b07a52', '#8a5a3a', '#6f4125', '#4a2b1a']), top: 'jacket', topColor: '#1d2f5a', bottom: 'cargo', bottomColor: '#1a2540', shoes: 'boots', shoeColor: '#111111', hat: 'cap', hatColor: '#1d2f5a', hair: 'buzz', glasses: r.chance(0.3) ? 'shades' : 'none', build: 'athletic', height: 172 + r.int(0, 18) }); return a; }
function gangLook(base, gang) { const a = { ...base }; a.topColor = gang === 'a' ? '#c8102e' : '#1d5fd1'; a.hat = 'backwards'; a.hatColor = a.topColor; a.top = 'hoodie'; return a; }
function spawnAround(minD, maxD, tries = 20) {
  const pl = ctx.R.player.pos, w = ctx.R.world;
  for (let i = 0; i < tries; i++) {
    const a = Math.random() * Math.PI * 2, d = minD + Math.random() * (maxD - minD), x = pl.x + Math.sin(a) * d, z = pl.z + Math.cos(a) * d;
    if (w.blocked && w.blocked(x, z)) continue; const q = w.resolve(x, z, 0.4); if (Math.hypot(q.x - x, q.z - z) > 0.3) continue;
    return { x, z };
  }
  return null;
}
let seq = 0;
function addNpc(c, at, opts) {
  const p = ctx.R.peds.addFree(c, at.x, at.z, { keep: true, hp: 100, ...opts });
  if (p.gun) { p.held = holdGun(p.avatar, p.gun); }
  p.avatar.position.y = ctx.R.world.groundY(at.x, at.z);
  return p;
}
// Someone who walks up to you. onMeet when they reach you, onGone if you leave or something happens first.
export function walkUp(c, { onMeet, onGone, speed = 3.4 } = {}) {
  const at = spawnAround(13, 20); if (!at) return null;
  const p = addNpc(c, at, { t: 30, hp: 100 }); let met = false;
  p.leave = () => { p.keep = false; p.dirA = Math.random() * 6.28; p.t = 5; p.ext = celebAI; };
  p.ext = (dt, q, d) => {
    if (!alive(q)) { if (!met) { met = true; onGone && onGone(); } return lying(q, dt); }
    if (q.scared) { if (!met) { met = true; onGone && onGone(); } return fleeAI(dt, q); }
    const pl = ctx.R.player.pos; q.t -= dt;
    if (!met && (q.t <= 0 || d > 45)) { met = true; q.leave(); onGone && onGone(); return; }
    const sp = d > 1.9 ? moveNpc(q, pl.x - q.x, pl.z - q.z, d > 8 ? speed * 1.6 : speed, dt) : 0;
    face(q, pl.x, pl.z, dt); place(q); q.avatar.userData.animate(dt, sp);
    if (!met && d <= 2.3) { met = true; onMeet(q); }
  };
  return p;
}
function spawnCop(at, mode = 'chase') {
  const c = { id: 'cop' + (++seq), name: 'Officer ' + ['Diaz', 'Brooks', 'Nguyen', 'Walker', 'Patel', 'Kim', 'Reyes', 'Hall'][seq % 8], firstName: 'Officer', appearance: copLook(seq), district: 'downtown' };
  return addNpc(c, at, { cop: true, gun: 'pistol', hp: 130, mode, ext: copAI, cool: 1 + Math.random() });
}
function spawnGang(at, gang, mode = 'attack') {
  const base = citizen(game.state.cityId, DISTRICT_ORDER.indexOf('hood') * PER_DISTRICT + Math.floor(Math.random() * PER_DISTRICT));
  const c = { ...base, id: 'g' + (++seq), appearance: gangLook(base.appearance, gang) };
  return addNpc(c, at, { hostile: true, gang, gun: Math.random() < 0.25 ? 'smg' : 'pistol', hp: 120, mode, ext: hostileAI, cool: 1.5 + Math.random() * 1.5, keepD: 9 + Math.random() * 8, strafe: Math.random() < 0.5 ? 1 : -1 });
}

// ---------- NPC behaviours (ext functions) ----------
function moveNpc(p, dx, dz, speed, dt) {
  const l = Math.hypot(dx, dz); if (l < 1e-3) return 0;
  const w = ctx.R.world, nx = p.x + dx / l * speed * dt, nz = p.z + dz / l * speed * dt, q = w.resolve(nx, nz, 0.35);
  const moved = Math.hypot(q.x - p.x, q.z - p.z); p.x = q.x; p.z = q.z; return moved / Math.max(dt, 1e-3);
}
function place(p) { p.avatar.position.set(p.x, ctx.R.world.groundY(p.x, p.z), p.z); p.avatar.rotation.y = p.ry; }
function face(p, x, z, dt, k = 8) { const want = Math.atan2(x - p.x, z - p.z); let d = want - p.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); p.ry += d * Math.min(1, dt * k); }
function lying(p, dt) { const P = p.avatar.userData.pose; P.aim = 0; if (!P.down) P.down = 0.01; p.avatar.userData.animate(dt, 0); if (p.state === 'down') { p.t -= dt; if (p.t <= 0) { P.down = 0; p.state = 'free'; p.ext = fleeAI; p.fleeT = 8; } } }
function fleeAI(dt, p) {
  if (!alive(p)) return lying(p, dt);
  const pl = ctx.R.player.pos, from = p.from || pl; const sp = moveNpc(p, p.x - from.x + (p.jit || 0), p.z - from.z, 8.5, dt);
  face(p, p.x + (p.x - from.x), p.z + (p.z - from.z), dt); place(p); p.avatar.userData.animate(dt, sp);
  p.fleeT -= dt; if (p.fleeT <= 0 && !p.keep) { p.ext = null; p.state = 'walk'; }
}
function handsUpAI(dt, p) { if (!alive(p)) return lying(p, dt); const pl = ctx.R.player.pos; face(p, pl.x, pl.z, dt); place(p); const P = p.avatar.userData.pose; P.hands = true; p.avatar.userData.animate(dt, 0); p.t -= dt; if (p.t <= 0) { P.hands = false; p.from = { x: pl.x, z: pl.z }; p.fleeT = 10; p.ext = fleeAI; } }
function npcShoot(p, dist) {
  const W = WEAPONS[p.gun], pl = ctx.R.player.pos;
  const mz = p.held && p.held.userData.muzzle; if (mz) { mz.getWorldPosition(tmp); } else tmp.set(p.x, 1.4, p.z);
  const moving = Math.hypot(input.move.x, input.move.y) > 0.3, inCar = ctx.inCar();
  let hitP = (p.cop ? 0.34 : 0.26) * Math.max(0.15, 1 - dist / W.range) * (moving ? 0.65 : 1) * (inCar ? 0.6 : 1);
  const hit = Math.random() < hitP;
  tmp2.set(pl.x + (hit ? 0 : (Math.random() - 0.5) * 3), (pl.y || 0) + 1.2 + (hit ? 0 : Math.random()), pl.z + (hit ? 0 : (Math.random() - 0.5) * 3));
  muzzleFlash(tmp, tmp2.clone().sub(tmp).normalize()); tracer(tmp, tmp2); gunshotSound(p.gun, dist);
  p.avatar.userData.pose.recoil = 0.35; S.enemyShots = (S.enemyShots || 0) + 1;
  if (hit) {
    impact(tmp2, 'body');
    const r = cb.hurtPlayer(W.dmg, { source: 'gun', enemiesNear: hostileNear() });
    S.hurtFx = 1; if (r === 'downed') playerDowned(); if (r === 'dead') ctx.onDeath(game.state.dead.cause);
  } else impact(tmp2, 'wall');
  if (!S.panicT || S.panicT < 0) panic(p.x, p.z);
}
function hostileAI(dt, p, d) {
  if (!alive(p)) return lying(p, dt);
  const pl = ctx.R.player.pos, P = p.avatar.userData.pose;
  if (game.state.dead || cb.ensureCombat().bleed || S.downed) { face(p, pl.x, pl.z, dt); P.aim = 0; place(p); p.avatar.userData.animate(dt, 0); return; }
  if (p.mode === 'mug') return muggerAI(dt, p, d);
  if (p.mode === 'guard') return guardAI(dt, p, d);
  const see = d < 55 && los(p.x, p.z, pl.x, pl.z);
  // keep a fighting distance, strafe, close in when they can't see you
  let mx = 0, mz = 0;
  if (!see || d > p.keepD + 3) { mx = pl.x - p.x; mz = pl.z - p.z; }
  else if (d < p.keepD - 3) { mx = p.x - pl.x; mz = p.z - pl.z; }
  else { mx = (pl.z - p.z) * p.strafe; mz = -(pl.x - p.x) * p.strafe; if (Math.random() < dt * 0.3) p.strafe *= -1; }
  const sp = moveNpc(p, mx, mz, see ? 3.4 : 8, dt);
  face(p, pl.x, pl.z, dt); place(p);
  P.aim = see && d < 40 ? 1 : 0; P.pitch = 0; P.twoHand = true;
  p.avatar.userData.animate(dt, sp);
  p.cool -= dt;
  if (see && d < WEAPONS[p.gun].range && p.cool <= 0) { npcShoot(p, d); p.cool = 1 / WEAPONS[p.gun].rate * (p.gun === 'smg' ? 1.8 : 2.4) + Math.random() * 0.9; }
  if (d > 140) { p.keep = false; }
}
function muggerAI(dt, p, d) {
  const pl = ctx.R.player.pos, P = p.avatar.userData.pose;
  if (d > 3) { const sp = moveNpc(p, pl.x - p.x, pl.z - p.z, 7, dt); face(p, pl.x, pl.z, dt); place(p); P.aim = d < 10 ? 1 : 0; p.avatar.userData.animate(dt, sp); return; }
  face(p, pl.x, pl.z, dt); place(p); P.aim = 1; P.twoHand = false; p.avatar.userData.animate(dt, 0);
  S.yieldUntil = performance.now() + 600;
  if (!S.muggerWarned) { S.muggerWarned = true; p.t = 7; ctx.toast(`"Run your pockets!" ${key('Press X', 'Tap Give up')} to hand it over, or fight back.`, 6500); }
  p.t -= dt;
  if (consume('surrender')) { const cash = Math.min(Math.max(0, game.state.finances.cash), Math.max(60, Math.round(game.state.finances.cash * 0.35)), 400 + Math.round(Math.random() * 800)); transact(-cash, 'Robbed on the street'); const lost = life.loseWorn(); ctx.relook(); ctx.toast(`You handed over ${money(cash)}${lost.length ? ` and your ${lost.join(', ').toLowerCase()}` : ''}. They ran off.`, 5000); p.mode = 'leave'; p.ext = fleeAI; p.from = { x: pl.x, z: pl.z }; p.fleeT = 12; p.keep = false; p.hostile = false; S.muggerWarned = false; return; }
  if (p.t <= 0 || cb.ensureCombat().drawn) { p.mode = 'attack'; p.keepD = 6; S.muggerWarned = false; ctx.toast('They\'re shooting!', 1500); }
}
function guardAI(dt, p, d) {
  const boss = p.boss, P = p.avatar.userData.pose;
  if (!boss || !alive(boss) || p.angry) { p.mode = 'attack'; return; }
  const tx = boss.x + Math.sin(boss.ry + p.side) * 1.4, tz = boss.z + Math.cos(boss.ry + p.side) * 1.4 - 0.6;
  const sp = Math.hypot(tx - p.x, tz - p.z) > 0.4 ? moveNpc(p, tx - p.x, tz - p.z, 1.6, dt) : 0; p.ry = boss.ry; place(p); P.aim = 0; p.avatar.userData.animate(dt, sp);
}
function celebAI(dt, p, d) {
  if (!alive(p)) return lying(p, dt);
  if (p.scared) return fleeAI(dt, p);
  p.t -= dt; if (p.t <= 0) { p.dirA += (Math.random() - 0.5) * 1.2; p.t = 4 + Math.random() * 5; }
  const sp = moveNpc(p, Math.sin(p.dirA), Math.cos(p.dirA), 1.3, dt); if (sp < 0.5) p.dirA += Math.PI * 0.5; p.ry = p.dirA; place(p); p.avatar.userData.animate(dt, sp);
}
// Off duty from chasing: stroll the sidewalk around the block like anyone else, stopping now and then.
function patrol(dt, p) {
  if (!p.route) {
    let best = null;
    for (let bx = 0; bx < N; bx++) for (let bz = 0; bz < N; bz++) { const b = blockCenter(bx, bz), q = Math.hypot(b.x - p.x, b.z - p.z); if (!best || q < best.q) best = { q, cx: b.x, cz: b.z }; }
    let s = 0, bd = 1e9; for (let k = 0; k < 600; k += 3) { const l = loopPos(best.cx, best.cz, k), q = Math.hypot(l.x - p.x, l.z - p.z); if (q < bd) { bd = q; s = k; } }
    p.route = { cx: best.cx, cz: best.cz, s, dir: Math.random() < 0.5 ? 1 : -1, on: false, t: 6 + Math.random() * 15, rest: 0, join: 0 };
  }
  const r = p.route, at = () => { const l = loopPos(r.cx, r.cz, r.s); return { ...l, x: l.x - l.dz * 0.9 * r.dir, z: l.z + l.dx * 0.9 * r.dir }; };
  let sp = 0;
  if (!r.on) {   // walk over to the sidewalk first
    const l = at(), q = Math.hypot(l.x - p.x, l.z - p.z); r.join += dt;
    if (q < 0.5 || r.join > 12) r.on = true; else { sp = moveNpc(p, l.x - p.x, l.z - p.z, 1.4, dt); face(p, l.x, l.z, dt); }
  } else if (r.rest > 0) r.rest -= dt;
  else {
    r.t -= dt; if (r.t <= 0) { r.t = 8 + Math.random() * 18; if (Math.random() < 0.25) r.rest = 2 + Math.random() * 4; }
    r.s += r.dir * 1.35 * dt; sp = 1.35; const l = at(), gx = l.x - p.x, gz = l.z - p.z, g = Math.hypot(gx, gz), k = g > 0 ? Math.min(1, 2.4 * dt / g) : 0; p.x += gx * k; p.z += gz * k; face(p, p.x + l.dx * r.dir, p.z + l.dz * r.dir, dt);   // glide round corners
  }
  place(p); p.avatar.userData.animate(dt, sp);
}
function copAI(dt, p, d) {
  if (!alive(p)) return lying(p, dt);
  const pl = ctx.R.player.pos, P = p.avatar.userData.pose, W = crime.wanted();
  if (p.mode === 'post' && W === 0) {
    P.aim = 0; patrol(dt, p);
    if (crime.ensureCrime().warrant && d < 16 && los(p.x, p.z, pl.x, pl.z)) { crime.raiseWanted(1); ctx.toast('A cop recognized you. There\'s a warrant out for you!', 3500); }
    return;
  }
  p.route = null;
  if (W === 0 && !S.downed) { p.mode = 'post'; return; }
  const see = d < 60 && los(p.x, p.z, pl.x, pl.z);
  const lethal = W >= 3 || S.shotCopT > 0;
  const keep = lethal ? 10 : 1.4;
  let mx = 0, mz = 0; if (d > keep) { mx = pl.x - p.x; mz = pl.z - p.z; }
  const sp = moveNpc(p, mx, mz, d > 12 ? 12 : 7, dt);
  face(p, pl.x, pl.z, dt); place(p);
  P.aim = see && (lethal || gunOut()) && d < 30 ? 1 : 0; P.twoHand = true; p.avatar.userData.animate(dt, sp);
  p.cool -= dt;
  if (lethal && see && p.cool <= 0 && d < 40) { npcShoot(p, d); p.cool = 1.1 + Math.random(); }
}

// ---------- the police presence & sight rings ----------
function ring(i) {
  if (!ringPool[i]) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x5aa0ff, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0x5aa0ff, transparent: true, opacity: 0.08, depthWrite: false })); fill.position.z = -0.001; m.add(fill); ctx.scene.add(m); ringPool[i] = m; }
  return ringPool[i];
}
function updateRings() {
  const pl = ctx.R.player.pos, showCiv = ctx.showRings(), wantedNow = crime.wanted() > 0;   // cop rings only while you're wanted; everyone's if turned on in Settings
  let i = 0; S.copsSee = false;
  for (const p of peds()) {
    if (!alive(p)) continue;
    const isCop = !!p.cop, show = (showCiv || (isCop && wantedNow)) && !p.hostile && !p.celeb;
    const d = Math.hypot(p.x - pl.x, p.z - pl.z); if (d > (isCop ? 125 : 40)) continue;
    const rr = isCop ? COP_SIGHT : CIV_SIGHT, sees = d < rr && los(p.x, p.z, pl.x, pl.z);
    if (isCop && sees) S.copsSee = true;
    if (!show) continue;
    const m = ring(i++); m.visible = true; m.position.set(p.x, ctx.R.world.groundY(p.x, p.z) + 0.06, p.z); m.scale.setScalar(rr);
    const col = sees ? (isCop ? 0xff3b3b : 0xff8a3b) : isCop ? 0x5aa0ff : 0xd8d8d8;
    m.material.color.setHex(col); m.material.opacity = sees ? 0.85 : isCop ? 0.55 : 0.35; m.children[0].material.color.setHex(col);
    // the fill only matters when being seen is a problem (armed or wanted); otherwise just the outline
    const fill = sees && (armed() || crime.wanted() > 0) ? 0.05 : 0; m.children[0].visible = fill > 0; m.children[0].material.opacity = fill;
  }
  for (; i < ringPool.length; i++) ringPool[i].visible = false;
}
// Keep a few police posted at intersections near you (fewer in the hood), plus chasers when wanted.
function managePolice(dt) {
  const pl = ctx.R.player.pos, list = peds(), cops = list.filter((p) => p.cop && alive(p));
  S.nextPostCheck -= dt;
  if (S.nextPostCheck <= 0) {
    S.nextPostCheck = 3;
    const dist = district(pl.x, pl.z), want = { hood: 1, industrial: 1, suburbs: 2, luxury: 3, downtown: 3, entertainment: 2 }[dist] ?? 2;
    const posted = cops.filter((p) => p.mode === 'post');
    if (posted.length < want) {
      // nearest intersections 35-110 m away, deterministic corner per intersection
      const cand = [];
      for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const x = roadLine(i) + 9, z = roadLine(j) + 9, d = Math.hypot(x - pl.x, z - pl.z); if (d > 35 && d < 110) cand.push({ x, z, d, k: i * 31 + j }); }
      cand.sort((a, b) => ((a.k * 7919) % 13) - ((b.k * 7919) % 13));
      const c = cand.find((q) => !posted.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < 20)); if (c) { const q = ctx.R.world.resolve(c.x, c.z, 0.4); const p = spawnCop({ x: q.x, z: q.z }, 'post'); p.keep = false; p.t = 0; }
    }
  }
  const W = crime.wanted();
  if (W > 0) {
    const chasing = cops.filter((p) => p.mode !== 'post').length, want = Math.min(8, 1 + Math.round(W * 1.4));
    S.copSpawnT = (S.copSpawnT || 0) - dt;
    if (chasing < want && S.copSpawnT <= 0) { const at = spawnAround(35, 60); if (at) { spawnCop(at, 'chase'); S.copSpawnT = Math.max(1.2, 5 - W); } }
    for (const p of cops) if (p.mode === 'post' && Math.hypot(p.x - pl.x, p.z - pl.z) < 70) p.mode = 'chase';
  } else for (const p of cops) if (p.mode === 'chase') { p.mode = 'post'; p.keep = false; }
}
// Arrest: a cop right next to you while you're wanted and not fighting back, or you surrender (X).
function checkArrest(dt) {
  const W = crime.wanted(); if (!W || ctx.inCar()) { S.arrestT = 0; return; }
  const pl = ctx.R.player.pos, near = peds().filter((p) => p.cop && alive(p)).map((p) => Math.hypot(p.x - pl.x, p.z - pl.z));
  const closest = near.length ? Math.min(...near) : 99;
  if (closest < 25) S.yieldUntil = performance.now() + 600;
  if (closest < 25 && consume('surrender')) { doArrest(); return; }
  if (closest < 8 && performance.now() - S.warnedArrest > 6000) { S.warnedArrest = performance.now(); ctx.toast(`"Police! Get on the ground!" (${key('X', 'Give up')} to surrender, or run)`, 3000); }
  if (closest < 2.2 && performance.now() / 1000 - S.lastShot > 1.5) { S.arrestT += dt; if (S.arrestT > 1.4) doArrest(); } else S.arrestT = Math.max(0, S.arrestT - dt);
}
function doArrest() {
  S.arrestT = 0; const c = cb.ensureCombat();
  const R = ctx.R; R.player.avatar.userData.pose.hands = true;
  // carrying an illegal street gun or drugs adds charges
  const extra = [];
  if (c.guns.some((g) => (c.street || []).includes(g))) extra.push('gun');
  if (Object.values(game.state.drugs || {}).some((n) => n > 0)) extra.push('drugs');
  for (const t of extra) crime.report(t, { witnesses: [{ c: { id: 'cop', district: 'downtown' }, cop: true }] });
  if (extra.includes('drugs')) game.state.drugs = {};
  const list = crime.arrest();
  c.drawn = false; cb.removeAllGuns(); refreshHeld(true);
  for (const p of peds().filter((q) => q.cop || q.hostile)) ctx.R.peds.despawn(p);
  ctx.onArrest(list);
}

// ---------- shooting & fighting (player) ----------
function aimRay() {
  const cam = ctx.camera, o = cam.position.clone(), d = new THREE.Vector3(); cam.getWorldDirection(d); return { o, d };
}
// First person the crosshair ray passes through (within range), and where the ray hits a wall.
function castRay(o, d, range, rad = 0.42) {
  let best = null, bt = range;
  for (const p of peds()) {
    if (p.state === 'dead') continue;
    const by = ctx.R.world.groundY(p.x, p.z), h = p.state === 'down' ? 0.4 : 1.8;
    // closest approach in XZ, then check height
    const ox = p.x - o.x, oz = p.z - o.z, dl = Math.hypot(d.x, d.z) || 1e-6, t = (ox * d.x + oz * d.z) / (dl * dl);
    if (t < 0 || t > bt) continue;
    const cx = o.x + d.x * t - p.x, cz = o.z + d.z * t - p.z, y = o.y + d.y * t;
    if (Math.hypot(cx, cz) < rad && y > by - 0.2 && y < by + h) { bt = t; best = { p, t, head: y > by + h * 0.83 }; }
  }
  // walls between
  const w = ctx.R.world; let wall = null;
  for (let t = 1; t < Math.min(bt, range); t += 0.6) { const x = o.x + d.x * t, z = o.z + d.z * t, y = o.y + d.y * t; if (y < 0.05 || (w.blocked && w.blocked(x, z) && y < 30)) { wall = t; break; } }
  if (wall != null && (!best || wall < best.t)) return { wall, point: new THREE.Vector3(o.x + d.x * wall, o.y + d.y * wall, o.z + d.z * wall) };
  if (best) best.point = new THREE.Vector3(o.x + d.x * best.t, o.y + d.y * best.t, o.z + d.z * best.t);
  return best || { point: new THREE.Vector3(o.x + d.x * range, o.y + d.y * range, o.z + d.z * range) };
}
function fire() {
  const c = cb.ensureCombat(), W = cb.weapon(), pl = ctx.R.player;
  if (W.id === 'fists') return punch();
  if (!cb.useRound()) { if (!cb.reload()) { ctx.toast(cb.reserve() ? 'Reloading...' : 'Out of ammo. Buy more at Ammo & Arms.', 1500); S.fireCd = 0.8; return; } S.fireCd = 1.1; ctx.toast('Reloading...', 900); return; }
  S.fireCd = 1 / W.rate; S.lastShot = performance.now() / 1000;
  const mz = held && held.userData.muzzle; if (mz) mz.getWorldPosition(tmp); else tmp.set(pl.pos.x, pl.pos.y + 1.4, pl.pos.z);
  pl.avatar.userData.pose.recoil = W.id === 'shotgun' || W.id === 'revolver' ? 0.6 : 0.3;
  const { o, d } = aimRay();
  // start the ray at the player so you can't shoot people standing behind you
  const pd = Math.max(0, (pl.pos.x - o.x) * d.x + (pl.pos.z - o.z) * d.z); o.addScaledVector(d, pd);
  let hitSomeone = null, killed = false;
  const pellets = W.pellets || 1;
  for (let k = 0; k < pellets; k++) {
    const dd = d.clone(); dd.x += (Math.random() - 0.5) * W.spread * 2; dd.y += (Math.random() - 0.5) * W.spread * 2; dd.z += (Math.random() - 0.5) * W.spread * 2; dd.normalize();
    const h = castRay(o, dd, W.range);
    if (k === 0 || k % 3 === 0) tracer(tmp, h.point);
    if (h.p) { impact(h.point, 'body'); const r = damagePed(h.p, W.dmg * cb.PLAYER_DAMAGE_DEALT * (h.head ? 2 : 1)); hitSomeone = h.p; killed ||= r === 'dead'; }
    else impact(h.point, 'wall');
  }
  muzzleFlash(tmp, d); gunshotSound(W.id, 0);
  // crimes: one "discharge" per incident, plus shooting/murder for hits
  if (!hitSomeone || !hitSomeone.hostile) {
    if (performance.now() / 1000 - S.incident > 20) { S.incident = performance.now() / 1000; if (!hitSomeone) commit('discharge', pl.pos.x, pl.pos.z); }
  }
  panic(pl.pos.x, pl.pos.z);
  provokeGangs(pl.pos.x, pl.pos.z);
}
function punch() {
  const pl = ctx.R.player; S.fireCd = 1 / WEAPONS.fists.rate; pl.avatar.userData.pose.punch = 0.3;
  const fx = Math.sin(pl.rotY), fz = Math.cos(pl.rotY);
  let best = null, bd = 1.9;
  for (const p of peds()) { if (!alive(p)) continue; const dx = p.x - pl.pos.x, dz = p.z - pl.pos.z, d = Math.hypot(dx, dz); if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.4) { bd = d; best = p; } }
  gunshotSound('fists', 0);
  if (!best) return;
  const r = damagePed(best, WEAPONS.fists.dmg * (0.8 + Math.random() * 0.5), true);
  if (!best.hostile && !best.cop) { if (r !== 'down' && Math.random() < 0.35 && !best.celeb) { best.fightBack = 2; } else { best.from = { x: pl.pos.x, z: pl.pos.z }; best.fleeT = 8; if (alive(best)) best.ext = fleeAI; } }
}
function damagePed(p, dmg, melee = false) {
  const pl = ctx.R.player.pos, wasHostile = p.hostile, isCop = !!p.cop;
  p.hp = (p.hp ?? 100) - dmg;
  const victim = { ped: p, famous: !!p.celeb, name: p.c.name };
  if (p.hp > 0) {
    if (isCop) { S.shotCopT = 30; crime.raiseWanted(Math.max(3, crime.wanted() + 1)); }
    if (!wasHostile && !isCop) {
      if (p.guard || p.armed) { p.hostile = true; p.angry = true; p.mode = 'attack'; p.ext = hostileAI; p.keepD = 8; p.strafe = 1; p.cool = 0.6; if (!p.held) { p.gun = 'pistol'; p.held = holdGun(p.avatar, 'pistol'); } }
      else if (!melee) { p.from = { x: pl.x, z: pl.z }; p.fleeT = 10; p.ext = fleeAI; }
      if (!p.assaulted) { p.assaulted = true; commit(melee ? 'assault' : 'shooting', pl.x, pl.z, victim); }
    }
    if (p.celeb) { p.scared = true; p.from = { x: pl.x, z: pl.z }; p.fleeT = 20; for (const g of peds().filter((q) => q.boss === p)) { g.angry = true; g.hostile = true; g.mode = 'attack'; } }
    return 'hurt';
  }
  // down or dead
  if (melee && !p.hostile && !isCop) { p.state = 'down'; p.t = 18; p.ext = (dt, q) => lying(q, dt); commit('assault', pl.x, pl.z, victim); return 'down'; }
  p.state = 'dead'; p.ext = (dt, q) => lying(q, dt); p.hostile = false; p.keep = true;
  cb.ensureCombat().kills++;
  if (p.held) { p.held.removeFromParent(); p.held = null; }
  if (isCop) { commit('copkill', pl.x, pl.z, victim); crime.raiseWanted(5); S.shotCopT = 60; }
  else if (!wasHostile || p.guard) {
    commit('murder', pl.x, pl.z, victim);
    if (p.celeb && p.c.artistId != null) { ind.killArtist(p.c.artistId, 'a shooting'); ctx.toast(`${p.c.name} is dead. This will be national news.`, 5000); }
  } else crime.ensureCrime().cred += 1.5;   // self-defence against an attacker: no charge, street cred
  return 'dead';
}
function panic(x, z) {
  S.panicT = 1;
  for (const p of peds()) {
    if (!alive(p) || p.hostile || p.cop || p.ext === handsUpAI) continue;
    if (Math.hypot(p.x - x, p.z - z) < 42) { if (p.celeb) { p.scared = true; } p.from = { x, z }; p.fleeT = 8 + Math.random() * 6; p.jit = (Math.random() - 0.5) * 20; if (p.ext !== fleeAI) p.ext = fleeAI; }
  }
}
// Armed gang members in the hood shoot back when gunfire starts near them.
function armedCiv(p) { if (p.c.district !== 'hood' || typeof p.c.id !== 'number') return false; return new Rng(game.state.cityId + ':armed:' + p.c.id).next() < 0.12; }
function provokeGangs(x, z) {
  const myGang = crime.ensureCrime().gang;
  for (const p of peds()) {
    if (!alive(p) || p.hostile || p.cop || !armedCiv(p)) continue;
    if (Math.hypot(p.x - x, p.z - z) < 28 && los(p.x, p.z, x, z) && Math.random() < 0.6) {
      const gang = new Rng(game.state.cityId + ':gang:' + p.c.id).chance(0.5) ? 'a' : 'b';
      if (myGang && myGang.id === gang) continue;
      p.hostile = true; p.gang = gang; p.gun = 'pistol'; p.held = holdGun(p.avatar, 'pistol'); p.hp = 110; p.mode = 'attack'; p.keepD = 8 + Math.random() * 6; p.strafe = 1; p.cool = 0.8; p.ext = hostileAI; p.keep = true;
    }
  }
}

// ---------- robbing people at gunpoint ----------
export function focus(px, pz) {
  if (!gunOut() || ctx.inCar()) return null;
  const pl = ctx.R.player;
  for (const p of peds()) {
    if (!alive(p) || p.hostile || p.cop || p.robbed || p.ext === handsUpAI) continue;
    const d = Math.hypot(p.x - px, p.z - pz); if (d > 4.5) continue;
    return { type: 'rob', ped: p, label: `Rob ${p.celeb ? p.c.name : 'this person'} at gunpoint` };
  }
  return null;
}
export function rob(p) {
  if (!p || !alive(p)) return;
  p.robbed = true; p.ext = handsUpAI; p.t = 3.5;
  const take = Math.round((p.c.district === 'luxury' ? 300 : p.c.district === 'hood' ? 40 : 120) * (0.4 + Math.random() * 1.6) * (p.celeb ? 25 : 1));
  setTimeout(() => { if (!game.state || game.state.dead) return; transact(take, 'Street robbery'); ctx.toast(`They hand over ${money(take)}.`, 2500); }, 1200);
  const pl = ctx.R.player.pos; commit('robbery', pl.x, pl.z, { ped: p, famous: !!p.celeb, name: p.c.name });
  if (p.celeb) for (const g of peds().filter((q) => q.boss === p)) { g.angry = true; g.hostile = true; g.mode = 'attack'; }
}

// ---------- the player getting hurt ----------
function playerDowned() {
  if (S.downed) return; S.downed = true; S.downT = 0;
  const P = ctx.R.player.avatar.userData.pose; P.down = 0.01; P.aim = 0;
  cb.ensureCombat().drawn = false; refreshHeld(true);
  ctx.toast(cb.ensureCombat().bleed ? 'You\'re down and bleeding... hold on.' : 'You\'re knocked out.', 3000);
}
export const playerLocked = () => !!S.downed;
function updateDowned(dt) {
  if (!S.downed) return;
  ctx.R.player.avatar.userData.animate(dt, 0);
  S.downT += dt;
  const c = cb.ensureCombat();
  const res = c.bleed ? cb.bleedTick(dt) : (S.downT > 2.5 ? 'rescued' : 'wait');
  if (res === 'rescued') {
    S.downed = false; ctx.R.player.avatar.userData.pose.down = 0;
    for (const p of peds().filter((q) => q.hostile || (q.cop && q.mode !== 'post'))) ctx.R.peds.despawn(p);
    crime.clearWanted();
    ctx.onRescued();
  }
}

// ---------- random street events ----------
function events(dt) {
  S.eventCd -= dt; if (S.eventCd > 0 || ctx.inCar() || crime.wanted() || S.downed) return;
  S.eventCd = 20;   // check every ~20 real seconds (20 game minutes)
  const pl = ctx.R.player.pos, dist = district(pl.x, pl.z), h = cal.hour(cal.totalMinutes()), night = h >= 20 || h < 4;
  const gang = crime.ensureCrime().gang, drip = life.drip(), p20 = (perHour) => Math.random() < perHour / 3;
  if (dist === 'hood' && night && p20(0.025 + (gang ? 0.05 : 0))) return startShootout(gang ? (gang.id === 'a' ? 'b' : 'a') : (Math.random() < 0.5 ? 'a' : 'b'));
  if (dist === 'hood' && night && drip >= 8 && p20(0.06)) return startMugging();
  if (['entertainment', 'luxury', 'downtown'].includes(dist) && p20(0.1)) return celebSighting();
}
export function startShootout(gang = 'a', n = 2 + Math.floor(Math.random() * 2)) {
  for (let i = 0; i < n; i++) { const at = spawnAround(26, 40); if (at) spawnGang(at, gang); }
  S.eventCd = 60 * 60 * 2; // no new event for 2 game hours
  ctx.toast(`Shots fired! ${crime.GANGS[gang]} are rolling up on you. Fight (${key('Q', 'Gun')} for a gun) or run.`, 4500);
  panic(ctx.R.player.pos.x, ctx.R.player.pos.z);
}
export function startMugging() { const at = spawnAround(14, 22); if (!at) return; spawnGang(at, 'a', 'mug'); S.muggerWarned = false; S.eventCd = 60 * 60 * 3; }
export function celebSighting() {
  const r = new Rng('celebwalk' + cal.totalMinutes()); const ids = pickCelebs(r, 1, 'club'); if (!ids.length) return;
  const at = spawnAround(18, 34); if (!at) return;
  const c = celebCitizen(ids[0]); c.district = district(at.x, at.z);
  const boss = addNpc(c, at, { celeb: true, ext: celebAI, dirA: Math.random() * 6.28, t: 3, hp: 100 });
  for (const side of [-1.9, 1.9]) { const g = addNpc({ ...citizen(game.state.cityId, Math.floor(Math.random() * PER_DISTRICT)), id: 'bg' + (++seq), name: 'Bodyguard' }, { x: at.x + side, z: at.z - 1 }, { guard: true, boss, side, mode: 'guard', gun: 'pistol', hp: 160, ext: hostileAI, keepD: 7, strafe: 1, cool: 0.5 }); g.c.appearance.topColor = '#111111'; g.hostile = false; }
  S.eventCd = 60 * 60 * 3;
  ctx.toast(`That's ${c.name} walking with security. Go say hi?`, 4000);
}

// ---------- per frame ----------
export function update(dt, frozen) {
  if (!ctx || !ctx.R.player || !game.state || game.state.dead) return;
  const R = ctx.R, s = game.state, c = cb.ensureCombat(), inCar = ctx.inCar(), outside = !R.interior;
  updateGunFx(dt);
  S.shotCopT = (S.shotCopT || 0) - dt; S.panicT = (S.panicT || 0) - dt;
  // weapon controls
  if (!frozen && !S.downed) {
    if (consume('weapon')) { if (!c.guns.length && c.equipped === 'fists' && !c.drawn) { c.drawn = true; ctx.toast(touch() ? 'Fists up. Tap Gun to switch weapons.' : 'Fists up. Q switches weapons, G puts them away.', 2200); } else { const w = cb.cycle(); ctx.toast(WEAPONS[w].name, 900); } }
    if (consume('holster')) { const on = cb.holster(); ctx.toast(on ? `${cb.weapon().name} out` : 'Put it away', 900); }
    if (consume('reload')) { if (cb.reload()) { S.fireCd = 1.2; ctx.toast('Reloading...', 900); } }
    for (let i = 1; i <= 6; i++) if (consume('w' + i)) { const list = ['fists', 'pistol', 'revolver', 'smg', 'shotgun', 'rifle']; if (cb.select(list[i - 1])) ctx.toast(cb.weapon().name, 900); }
  }
  if (inCar || R.interior) { if (c.drawn && R.interior && !R.interiorKind?.startsWith('store')) { /* keep holstered indoors except for robberies */ } }
  refreshHeld();
  // aiming pose + camera
  const aimHeld = !frozen && !S.downed && armed() && !inCar && outside && (input.held.has('aim') || (ctx.isTouch() && gunOut()) || input.held.has('fire'));
  if (aimHeld && gunOut() && !S.wasAiming) { S.wasAiming = true; S.pitchEase = 0.4; }
  if (!aimHeld) S.wasAiming = false;
  if (S.pitchEase > 0) { S.pitchEase -= dt; R.cam.pitch += (0.1 - R.cam.pitch) * Math.min(1, dt * 10); }
  S.aimK += ((aimHeld && gunOut() ? 1 : 0) - S.aimK) * Math.min(1, dt * 12);
  const P = R.player.avatar.userData.pose; P.aim = S.aimK; P.twoHand = ['smg', 'shotgun', 'rifle'].includes(c.equipped); P.pitch = Math.max(-0.5, Math.min(0.6, -(R.cam.pitch - 0.25)));
  if (S.aimK > 0.3) { R.player.rotY = R.cam.yaw + Math.PI; R.player.sync(); }
  const xh = $('crosshair'); xh.classList.toggle('on', outside && gunOut() && !inCar && !S.downed);
  // crosshair target + mobile auto-fire (Fortnite style): fires when the crosshair is on someone shooting at you
  S.fireCd -= dt;
  let target = null;
  if (outside && gunOut() && !inCar) { const { o, d } = aimRay(); const pd = Math.max(0, (R.player.pos.x - o.x) * d.x + (R.player.pos.z - o.z) * d.z); o.addScaledVector(d, pd); const h = castRay(o, d, cb.weapon().range, ctx.isTouch() ? 1.0 : 0.42); target = h.p && alive(h.p) ? h.p : null; }
  xh.classList.toggle('target', !!target); S.targetPed = target;
  const auto = ctx.isTouch() && s.settings.autoFire !== false && target && (target.hostile || (target.cop && (crime.wanted() >= 3 || S.shotCopT > 0)));
  const wantFire = !frozen && !S.downed && !inCar && outside && armed() && (input.held.has('fire') || auto);
  if (wantFire && S.fireCd <= 0) { const W = cb.weapon(); if (W.auto || W.id === 'fists' || !S.fireLatch || auto) fire(); S.fireLatch = true; }
  if (!input.held.has('fire')) S.fireLatch = false;
  if (outside) {
    managePolice(dt); events(dt); updateRings(); checkArrest(dt);
    crime.tick(dt, S.copsSee);
    if (S.snitchNote && crime.ensureCrime().dispatch) { S.snitchNote = 0; }
  }
  updateDowned(dt);
  // a punched person who fights back
  for (const p of peds()) if (p.fightBack > 0 && alive(p)) { p.fightBack -= dt; const pl = R.player.pos, d = Math.hypot(p.x - pl.x, p.z - pl.z); if (d > 1.4) { p.ext = (dt2, q) => { const sp = moveNpc(q, pl.x - q.x, pl.z - q.z, 7, dt2); face(q, pl.x, pl.z, dt2); place(q); q.avatar.userData.animate(dt2, sp); }; } else if (Math.random() < dt * 1.5) { p.avatar.userData.pose.punch = 0.3; const r = cb.hurtPlayer(14, { source: 'fist' }); S.hurtFx = 0.6; if (r === 'downed') playerDowned(); } if (p.fightBack <= 0) { p.from = { x: pl.x, z: pl.z }; p.fleeT = 6; p.ext = fleeAI; } }
  cb.regen(dt);
  hud(dt);
}
function hud(dt) {
  const c = cb.ensureCombat(), mx = cb.maxHp(), show = c.drawn || c.hp < mx - 0.5 || crime.wanted() > 0 || c.armor > 0 || S.downed;
  $('combathud').classList.toggle('hidden', !show);
  document.body.classList.toggle('armedHud', !!show); if (show) document.body.style.setProperty('--chH', $('combathud').offsetHeight + 'px');
  if (show) {
    $('chHp').style.width = `${Math.max(0, c.hp / mx * 100)}%`; $('chArm').style.width = `${c.armor}%`; $('chArmWrap').style.display = c.armor > 0 ? '' : 'none';
    const W = cb.weapon(); $('chWep').innerHTML = c.drawn ? `${W.name}${W.mag ? ` <small>${cb.inMag()} / ${cb.reserve()}</small>` : ''}` : '<small>Holstered (G)</small>';
  }
  const w = crime.wanted(), el = $('wanted'); el.classList.toggle('hidden', !w && !crime.ensureCrime().dispatch);
  el.innerHTML = '★'.repeat(w) + `<span class="off">${'★'.repeat(5 - w)}</span>`; el.classList.toggle('flash', !S.copsSee && w > 0);
  S.hurtFx = Math.max(0, S.hurtFx - dt * 1.5); $('hurt').style.boxShadow = `inset 0 0 160px rgba(200,0,0,${Math.max(S.hurtFx * 0.6, c.hp < mx * 0.35 ? 0.35 : 0, S.downed ? 0.6 : 0)})`;
  document.body.classList.toggle('canyield', performance.now() < (S.yieldUntil || 0));
  const h = life.highNow(); const fx = $('highfx');
  if (h) { const [r, g, b] = (h && h.id) ? (DRUG_TINT[h.id] || [1, 1, 1]) : [1, 1, 1]; fx.style.background = `radial-gradient(circle, transparent 40%, rgba(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0},.35))`; fx.style.opacity = 1; } else fx.style.opacity = 0;
}
const DRUG_TINT = { weed: [0.25, 0.9, 0.35], lean: [0.6, 0.25, 0.9], perc: [0.9, 0.75, 0.4], xan: [0.4, 0.6, 0.9], molly: [1, 0.3, 0.75], coke: [0.95, 0.95, 1], crack: [1, 0.85, 0.5] };

// Car hits (from driving.js)
bus.on('pedHit', ({ ped, speed }) => {
  if (!ctx || !alive(ped)) return;
  const pl = ctx.R.player.pos, kill = speed > 11;
  if (ped.cop) S.shotCopT = 20;
  ped.state = kill ? 'dead' : 'down'; ped.t = 20; ped.ext = (dt, q) => lying(q, dt);
  commit(kill ? 'vehdeath' : 'hitrun', pl.x, pl.z, { ped, famous: !!ped.celeb, name: ped.c.name });
  if (kill && ped.celeb && ped.c.artistId != null) ind.killArtist(ped.c.artistId, 'a car crash');
  panic(pl.x, pl.z);
});
// minimap: police only show once they're after you
export function mapDots() {
  const out = [];
  for (const p of peds()) {
    if (!alive(p)) continue;
    if (p.cop) { if (crime.wanted() > 0) out.push({ x: p.x, z: p.z, color: '#5aa0ff', r: 5, ring: COP_SIGHT, ringColor: 'rgba(255,80,80,.9)', ringFill: 'rgba(255,80,80,.12)', edge: true }); }
    else if (p.hostile) out.push({ x: p.x, z: p.z, color: '#ff3b3b', r: 5, edge: true });
    else if (p.celeb) out.push({ x: p.x, z: p.z, color: '#ffd23f', r: 6, label: '★' });
  }
  return out;
}
export function clearStreet() { for (const p of peds().filter((q) => q.free)) ctx.R.peds.despawn(p); S.downed = false; }
export const debug = S;
export const _dbg = { aimRay, castRay };
