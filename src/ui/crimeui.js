// Screens for Phase 6 places: Ammo & Arms, Prestige Jewelers, General Hospital, the Police
// Department, the trap house, court, prison activities, your stash, and the death screen.
import { game } from '../core/state.js';
import { money, spend, transact } from '../systems/economy.js';
import { WEAPONS, ARMOR, GUN_ORDER, STREET_MARKUP } from '../data/weapons.js';
import { DRUGS, DRUG_ORDER, REHAB } from '../data/drugs.js';
import { JEWELRY } from '../data/jewelry.js';
import * as cb from '../systems/combat.js';
import * as crime from '../systems/crime.js';
import * as life from '../systems/lifestyle.js';
import * as cal from '../systems/calendar.js';
import { restore } from '../systems/needs.js';
import * as rel from '../systems/relations.js';
import { openPanel, closePanel, esc } from './panels.js';

let ctx = null;   // { toast, save, relook, refreshHeld, inCity, toHospital, release, openLyrics, simDays }
export function initCrimeUi(c) { ctx = c; }
const toast = (t, ms = 3500) => ctx.toast(t, ms);
const save = () => ctx.save && ctx.save();
const bar = (v, max, col = '#ffd23f') => `<span class="mbar"><i style="width:${Math.round(Math.max(0, Math.min(1, v / max)) * 100)}%;background:${col}"></i></span>`;
const age = () => cal.playerAge();

// ---------- Ammo & Arms ----------
export function openGunStore() {
  const c = cb.ensureCombat(), legal = age() >= 21 && !crime.felon();
  openPanel(`<h2>🔫 Ammo & Arms</h2><p class="muted">Licensed dealer. Background check required: 21+, no felony convictions. Cash ${money(game.state.finances.cash)}.</p>
    ${legal ? '' : `<p class="warn">${age() < 21 ? 'You have to be 21 to buy a gun here.' : 'Your felony record fails the background check.'} You can still buy ammo for guns you own and armor.</p>`}
    <div class="list">${GUN_ORDER.map((id) => { const W = WEAPONS[id], own = c.guns.includes(id);
      return `<div class="item"><div><b>${esc(W.name)}</b>${own ? ' <span class="tag">owned</span>' : ''}<small>${W.pellets ? `${W.pellets} pellets × ${W.dmg}` : `damage ${W.dmg}`} · ${W.auto ? 'full auto' : 'semi'} · mag ${W.mag} · range ${W.range} m</small></div>
        ${own ? `<button data-action="ammo" data-id="${id}">${W.ammoPack} rounds (${money(W.ammoPrice)})</button>` : `<button data-action="gun" data-id="${id}" ${legal ? '' : 'disabled'}>${money(W.price)}</button>`}</div>`; }).join('')}
      <div class="item"><div><b>${ARMOR.name}</b><small>Soaks most of the damage from a few hits. Condition ${Math.round(c.armor)}%</small></div><button data-action="armor">${money(ARMOR.price)}</button></div></div>
    <p class="muted">Q switches weapons · G draws/holsters · right mouse aims · left mouse fires · R reloads. Controller: LT/RT, D-pad. Phone: the Gun/Aim/Fire buttons (auto-fire is in Settings).</p>
    <div class="row"><button class="ghost" data-action="close">Leave</button></div>`, (a, ds) => {
    if (a === 'gun') { const W = WEAPONS[ds.id]; if (!spend(W.price, W.name)) return toast(`That's ${money(W.price)}.`); cb.addGun(ds.id); c.ammo[ds.id] = (c.ammo[ds.id] || 0) + W.mag * 2; cb.select(ds.id); c.drawn = false; ctx.refreshHeld(); toast(`You bought the ${W.name} with two magazines. Press G to draw it.`); }
    if (a === 'ammo') { const W = WEAPONS[ds.id]; if (!spend(W.ammoPrice, `${W.name} ammo`)) return toast('Not enough cash.'); c.ammo[ds.id] = (c.ammo[ds.id] || 0) + W.ammoPack; toast(`+${W.ammoPack} rounds.`); }
    if (a === 'armor') toast(cb.buyArmor().text);
    save(); openGunStore();
  }, null, { wide: true, plain: true });
}

// ---------- Prestige Jewelers ----------
export function openJeweler() {
  const J = game.state.jewelry || (life.ensureBody(), game.state.jewelry);
  openPanel(`<h2>💎 Prestige Jewelers</h2><p class="muted">Drip ${life.drip()} · collection worth ${money(life.jewelryValue())} resale · cash ${money(game.state.finances.cash)}. Iced-out pieces look great on camera and draw attention in the hood.</p>
    <div class="list">${JEWELRY.map((j) => { const own = J.owned.includes(j.id), worn = J.worn[j.slot] === j.id;
      return `<div class="item"><div><b>${esc(j.name)}</b>${worn ? ' <span class="tag">wearing</span>' : own ? ' <span class="tag">owned</span>' : ''}<small>${j.slot} · drip +${j.drip}</small></div>
        ${own ? `<button data-action="wear" data-id="${j.id}">${worn ? 'Take off' : 'Wear'}</button><button class="ghost" data-action="sell" data-id="${j.id}">Sell</button>` : `<button data-action="buy" data-id="${j.id}">${money(j.price)}</button>`}</div>`; }).join('')}</div>
    <div class="row"><button class="ghost" data-action="close">Leave</button></div>`, (a, ds) => {
    let r = null;
    if (a === 'buy') r = life.buyJewel(ds.id);
    if (a === 'sell') { if (!confirm('Sell this piece?')) return; r = life.sellJewel(ds.id); }
    if (a === 'wear') { life.wear(ds.id); r = { text: 'Done.' }; }
    if (r) toast(r.text); ctx.relook(); save(); openJeweler();
  }, null, { wide: true, plain: true });
}

// ---------- General Hospital ----------
export function openHospital() {
  const c = cb.ensureCombat(), b = life.ensureBody(), add = life.totalAddiction();
  openPanel(`<h2>🏥 General Hospital</h2>
    <p>Wounds ${Math.round(c.hp)}/${cb.maxHp()} ${bar(c.hp, cb.maxHp(), '#c8102e')} · Health ${Math.round(b.health)}/100 ${bar(b.health, 100, '#2ad17a')}${add > 5 ? ` · Addiction ${Math.round(add)} ${bar(add, 100, '#a04ad8')}` : ''}</p>
    ${life.withdrawal() > 0.1 ? '<p class="warn">You\'re going through withdrawal: tired, shaky, and it shows on stage and in the booth.</p>' : ''}
    <div class="row"><button class="gold" data-action="heal" ${c.hp >= cb.maxHp() - 0.5 ? 'disabled' : ''}>Treat wounds</button>
    <button data-action="rehab" ${add < 15 ? 'disabled' : ''}>Rehab: ${REHAB.days} days (${money(REHAB.cost)})</button>
    <button data-action="checkup">Checkup ($250)</button><button class="ghost" data-action="close">Leave</button></div>`, (a) => {
    if (a === 'heal') toast(cb.healAtHospital().text);
    if (a === 'rehab') { const r = life.rehab(); toast(r.text, 5000); }
    if (a === 'checkup') { if (!spend(250, 'Checkup')) return toast('A checkup is $250.'); b.health = Math.min(100, b.health + 4); toast(b.health > 80 ? 'Doctor says you\'re in good shape.' : b.health > 50 ? 'Doctor says ease up on yourself.' : 'Doctor is worried about you. Your body is wearing down.', 4500); }
    save(); openHospital();
  });
}

// ---------- Police Department ----------
export function openPolice() {
  const C = crime.ensureCrime(), ch = crime.charges();
  const rec = C.record.slice(-8).reverse();
  openPanel(`<h2>🚓 Police Department</h2>
    <p>${C.warrant ? '<b class="warn">There is a warrant out for your arrest.</b>' : ch.length ? `Detectives have ${ch.length} open case${ch.length > 1 ? 's' : ''} that could lead back to you.` : 'Nobody is looking for you.'}</p>
    <p class="muted">Street credibility ${Math.round(C.cred)} · arrests ${C.arrests}${C.gang ? ` · affiliated with ${esc(C.gang.name)}` : ''}</p>
    ${rec.length ? `<h3>Your record</h3><div class="list">${rec.map((r) => `<div class="item"><div><b>${esc(crime.CRIMES[r.type]?.name || r.type)}</b><small>${r.convicted ? 'Convicted' : 'Not guilty / dismissed'} · day ${r.day}</small></div></div>`).join('')}</div>` : ''}
    <div class="row">${ch.length ? '<button class="gold" data-action="turnin">Turn yourself in</button>' : ''}<button class="ghost" data-action="close">Leave</button></div>
    <p class="muted">You only get caught if someone sees you. Police see everything inside their circle; most people in the hood won't talk.</p>`, (a) => {
    if (a === 'turnin') { closePanel(); ctx.turnIn(); }
  });
}

// ---------- the trap house (hood) ----------
export function openTrap() {
  const C = crime.ensureCrime(), s = game.state, h = cal.hour(cal.totalMinutes());
  const open = h >= 18 || h < 5;
  if (!open) return openPanel('<h2>🏚️ The trap</h2><p>Nobody answers the door. Come back after dark.</p><div class="row"><button class="ghost" data-action="close">Leave</button></div>', () => {});
  life.ensureBody();
  openPanel(`<h2>🏚️ The trap</h2><p class="muted">Cash ${money(s.finances.cash)} · street cred ${Math.round(C.cred)}${C.gang ? ` · ${esc(C.gang.name)}` : ''}. Everything here is illegal: if a cop or a snitch sees, it can follow you.</p>
    <h3>Buy</h3><div class="list">${DRUG_ORDER.map((id) => { const D = DRUGS[id]; return `<div class="item"><div><b>${D.name}</b><small>you have ${s.drugs[id] || 0}</small></div><button data-action="drug" data-id="${id}">${money(D.price)}</button></div>`; }).join('')}
      ${GUN_ORDER.slice(0, 3).map((id) => { const W = WEAPONS[id], own = cb.owns(id); return `<div class="item"><div><b>${esc(W.name)} (no paperwork)</b><small>No background check. Illegal to carry.</small></div><button data-action="sgun" data-id="${id}" ${own ? 'disabled' : ''}>${own ? 'Owned' : money(W.price * STREET_MARKUP)}</button></div>`; }).join('')}</div>
    <h3>Hustle</h3><div class="row"><button data-action="corner">Work the corner (2 hours)</button>
      ${C.gang ? '<button class="ghost" data-action="leave">Leave the gang</button>' : `<button data-action="join" ${C.cred < 6 ? 'disabled' : ''}>Get put on with ${crime.GANGS.a}${C.cred < 6 ? ' (need cred 6)' : ''}</button>`}
      <button class="ghost" data-action="close">Leave</button></div>`, (a, ds) => {
    if (a === 'drug') toast(life.buyDrug(ds.id).text);
    if (a === 'sgun') { const W = WEAPONS[ds.id], p = Math.round(W.price * STREET_MARKUP); if (!spend(p, 'Gun (street)')) return toast(`It's ${money(p)}.`); cb.addGun(ds.id); const c = cb.ensureCombat(); c.street = [...(c.street || []), ds.id]; c.ammo[ds.id] = (c.ammo[ds.id] || 0) + W.mag; ctx.refreshHeld(); toast(`${W.name}, one magazine. Don't get caught with it.`); }
    if (a === 'corner') { const r = crime.workCorner(); toast(`You made ${money(r.pay)} on the corner.${r.seen ? ' A patrol car rolled by and saw everything...' : ''}`, 4500); if (r.seen) { crime.report('dealing', { witnesses: [{ c: { id: 'patrol', district: 'hood' }, cop: true }] }); closePanel(); save(); return; } }
    if (a === 'join') toast(crime.joinGang('a').text, 5000);
    if (a === 'leave') { if (!confirm('Cut ties with the gang?')) return; toast(crime.leaveGang().text); }
    save(); openTrap();
  }, null, { wide: true, plain: true });
}

// ---------- your stash (from the Bag) ----------
export function stashHtml() {
  const s = game.state; life.ensureBody(); const have = DRUG_ORDER.filter((id) => s.drugs[id] > 0);
  if (!have.length) return '';
  return `<h3>Stash</h3><div class="list">${have.map((id) => `<div class="item"><div><b>${DRUGS[id].name}</b><small>× ${s.drugs[id]}</small></div><button data-action="usedrug" data-id="${id}">Use</button><button class="ghost" data-action="tossdrug" data-id="${id}">Toss</button></div>`).join('')}</div>`;
}
export function stashAction(a, ds, publicPlace) {
  if (a === 'usedrug') { const r = life.use(ds.id, { publicPlace }); if (r.fatal) return ctx.die('overdosed'); toast(r.text, 5000); save(); return true; }
  if (a === 'tossdrug') { game.state.drugs[ds.id] = 0; toast('Gone.'); save(); return true; }
  return false;
}

// ---------- court ----------
export function openCourt(list, done) {
  const sent = crime.sentenceFor(list);
  openPanel(`<h2>⚖️ County Court</h2>
    ${list.length ? `<p>You're charged with:</p><div class="list">${list.map((k) => `<div class="item"><div><b>${esc(crime.CRIMES[k.type].name)}</b><small>${k.cop ? 'police witness' : `${k.evidence || 0} witness statement${k.evidence === 1 ? '' : 's'}`}${k.victim && k.victim.famous ? ' · high-profile victim' : ''}</small></div></div>`).join('')}</div>
      <p class="muted">If convicted: ${sent.days ? `about ${crime.fmtDays(sent.days)} in prison` : 'a fine and probation'}${sent.fine ? ` + ${money(sent.fine)} in fines` : ''}. A guilty plea halves the time.</p>
      <div class="list">${Object.entries(crime.LAWYERS).map(([id, L]) => `<div class="item"><div><b>${L.name}</b><small>${L.cost ? money(L.cost) : 'free'} · ${Math.round((1 - L.convict) * 100)}% base chance to beat it</small></div><button data-action="trial" data-l="${id}">Go to trial</button></div>`).join('')}</div>
      <div class="row"><button data-action="plea">Plead guilty (half the time)</button></div>`
    : '<p>The prosecutor has no case. You\'re released.</p><div class="row"><button class="gold" data-action="free">Walk out</button></div>'}`, (a, ds) => {
    let r = null;
    if (a === 'free') { closePanel(); return done({ convicted: false, days: 0 }); }
    if (a === 'trial') r = crime.trial(ds.l, false);
    if (a === 'plea') r = crime.trial('public', true);
    if (!r) return; if (!r.ok) return toast(r.text);
    save();
    openPanel(`<h2>⚖️ Verdict</h2><p style="font-size:18px">${esc(r.text)}</p><div class="row"><button class="gold" data-action="ok">${r.days ? 'Go to prison' : 'Leave court'}</button></div>`, () => { closePanel(); done(r); });
  });
}

// ---------- prison ----------
export function prisonPoint(kind) {
  const C = crime.ensureCrime(), P = C.prison, st = crime.prisonStatus(); if (!P) return;
  const d = cal.dayIndex();
  if (kind === 'p_release') {
    if (crime.servedEnough()) { closePanel(); return ctx.release(); }
    return openPanel(`<h2>Release desk</h2><p>${st.leftDays} day${st.leftDays === 1 ? '' : 's'} left (release ${esc(st.release)}). Behavior ${Math.round(st.behavior)}/100: ${st.behavior >= 80 ? 'you\'re getting 25% off for good behavior' : st.behavior >= 60 ? '12% off for good behavior' : 'keep your head down to earn early release'}.</p><div class="row"><button class="ghost" data-action="close">OK</button></div>`, () => {});
  }
  if (kind === 'p_sleep') { cal.advance(Math.max(60, ((8 * 60 - cal.minuteOfDay()) + 1440) % 1440)); restore('energy', 100); toast('You sleep on the thin mattress until morning.'); }
  if (kind === 'p_write') { closePanel(); return ctx.openLyrics(); }
  if (kind === 'p_phone') {
    const p = rel.partner();
    if (!p) return toast('You call a few people. Nobody picks up.');
    if (!spend(5, 'Prison phone call')) return toast('Calls cost $5 from your commissary.');
    rel.bump(p, { trust: 3, romance: 2, loyalty: 2 }); cal.advance(20); toast(`You talk with ${p.name} for 15 minutes. It helps, for both of you.`);
  }
  if (kind === 'p_work') {
    if (P.workedDay === d) return toast('You already worked a shift today.');
    P.workedDay = d; cal.advance(6 * 60); restore('energy', -20); transact(9, 'Prison kitchen job'); crime.behave(3);
    toast('Six hours in the kitchen. $9 to your commissary and the guards notice you\'re putting in work.');
  }
  if (kind === 'p_yard') {
    if (P.yardDay === d) return toast('Yard time is over for today.');
    P.yardDay = d; cal.advance(90);
    const roll = Math.random();
    if (roll < 0.15) { P.respect -= 4; crime.behave(-12); toast('Someone tests you on the weight bench. A fight breaks out and the guards write you up. (−behavior)', 5000); }
    else if (roll < 0.3) { P.respect += 6; toast('You get respect from the yard for holding your own on the bench.'); }
    else { P.respect += 1; crime.behave(1); toast('You lift and keep to yourself.'); }
  }
  if (kind === 'p_serve') {
    return openPanel(`<h2>Do your time</h2><p>${st.leftDays} days left. Time inside already moves faster; you can also skip ahead. The music world keeps going without you, and people outside will notice how long you're gone.</p>
      <div class="row"><button data-action="d1">1 day</button><button data-action="d7">1 week</button><button data-action="d30">1 month</button><button data-action="all">Until release</button><button class="ghost" data-action="close">Back</button></div>`, (a) => {
      const n = a === 'd1' ? 1 : a === 'd7' ? 7 : a === 'd30' ? 30 : a === 'all' ? Math.max(1, st.leftDays) : 0; if (!n) return;
      closePanel(); ctx.simPrison(Math.min(n, Math.max(1, st.leftDays)));
    });
  }
  save();
}

// ---------- death ----------
export function showDeath(s, onNew) {
  const el = document.getElementById('deathscreen') || Object.assign(document.createElement('div'), { id: 'deathscreen' });
  const c = s.career || {}, d = s.dead || {};
  el.innerHTML = `<div><h1>R.I.P.</h1><h2>${esc(s.player.artistName)}</h2><p>${esc(s.player.artistName)} ${esc(d.cause || 'died')} at ${cal.playerAge()}.</p>
    <p class="muted">${(c.fans || 0).toLocaleString('en-US')} fans · ${(c.monthlyListeners || 0).toLocaleString('en-US')} monthly listeners · ${(s.music?.songs || []).filter((x) => x.released).length} songs released</p>
    <p class="muted">Death is permanent. This save is now a memorial.</p><div class="row" style="justify-content:center"><button class="gold" id="deathNew">Back to the title screen</button></div></div>`;
  document.body.appendChild(el); el.classList.remove('hidden');
  el.querySelector('#deathNew').onclick = () => { el.remove(); onNew(); };
}
