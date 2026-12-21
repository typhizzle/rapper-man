// Crime, police heat, investigations, court and prison (rules only; the street module does the
// physical side). Owner's rules:
//  - You only get caught if someone SEES the crime. Police who see it always act; a civilian witness
//    reports it only if they're a snitch (hood 0.5%, or 15% for murder; elsewhere 7%, or 83% for murder).
//  - Prison is playable, and your record follows you.
// Kept abstract and game-like: no real-world instructions for anything.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { willSnitch } from './witness.js';
import { dayIndex, totalMinutes, advance, formatDate } from './calendar.js';
import { spend, transact, money } from './economy.js';

export const CRIMES = {
  assault:  { name: 'Assault',                     sev: 1, murder: false, felony: false, days: 10,   fine: 1_000 },
  robbery:  { name: 'Armed robbery',               sev: 2, murder: false, felony: true,  days: 180,  fine: 0 },
  dealing:  { name: 'Drug dealing',                sev: 1, murder: false, felony: true,  days: 90,   fine: 5_000 },
  discharge:{ name: 'Firing a gun in public',      sev: 1, murder: false, felony: false, days: 20,   fine: 2_500 },
  shooting: { name: 'Assault with a deadly weapon', sev: 2, murder: false, felony: true,  days: 365,  fine: 0 },
  murder:   { name: 'Murder',                      sev: 4, murder: true,  felony: true,  days: 3650, fine: 0 },
  copkill:  { name: 'Killing a police officer',    sev: 5, murder: true,  felony: true,  days: 9125, fine: 0 },
  hitrun:   { name: 'Hit and run',                 sev: 1, murder: false, felony: false, days: 45,   fine: 3_000 },
  vehdeath: { name: 'Vehicular manslaughter',      sev: 3, murder: true,  felony: true,  days: 1460, fine: 0 },
  gun:      { name: 'Illegal gun possession',      sev: 1, murder: false, felony: true,  days: 60,   fine: 0 },
  drugs:    { name: 'Drug possession',             sev: 1, murder: false, felony: false, days: 14,   fine: 1_500 },
};
export const LAWYERS = {
  public:  { name: 'Public defender',        cost: 0,       convict: 0.85 },
  private: { name: 'Private attorney',       cost: 15_000,  convict: 0.6 },
  elite:   { name: 'Celebrity defense team', cost: 150_000, convict: 0.35 },
};
export const GANGS = { a: 'Southside Kings', b: 'Eastside Bloodline' };

export function ensureCrime(s = game.state) {
  const D = { wanted: 0, dispatch: null, cases: [], record: [], warrant: false, cred: 0, gang: null, prison: null, nextCase: 1, arrests: 0, court: null };
  if (!s.crime) s.crime = {};
  const c = s.crime; for (const k in D) if (c[k] === undefined) c[k] = Array.isArray(D[k]) ? [] : D[k];
  if (c.prison && c.prison.until == null) c.prison = null;   // old placeholder shape
  return c;
}
const CR = () => ensureCrime();
export const wanted = () => Math.ceil(CR().wanted);
export const inPrison = () => !!CR().prison;
export const felon = () => CR().record.some((r) => r.convicted && CRIMES[r.type]?.felony);

// A crime happened at (x,z). witnesses: [{ c: citizen, cop: bool }] who had a clear line of sight.
// Returns what happened so the street module can react (police coming, etc).
export function report(type, { witnesses = [], district = 'hood', victim = null, cityId = game.state.cityId } = {}) {
  const K = CRIMES[type]; if (!K) return null;
  const c = CR();
  const copSaw = witnesses.some((w) => w.cop);
  const snitches = witnesses.filter((w) => !w.cop && willSnitch({ ...w.c, district: w.c.district || district }, cityId, K.murder ? 'murder' : 'ordinary'));
  const evidence = (copSaw ? 3 : 0) + snitches.length;
  const kase = { id: c.nextCase++, type, day: dayIndex(), district, cityId, evidence, witnesses: witnesses.length, cop: copSaw, open: evidence > 0, victim };
  c.cases.push(kase); if (c.cases.length > 60) c.cases.splice(0, c.cases.length - 60);
  if (copSaw) c.wanted = Math.min(5, Math.max(c.wanted, K.sev + (c.wanted ? 0.5 : 0)));
  else if (snitches.length) c.dispatch = { t: 10 + Math.random() * 10, stars: Math.min(5, K.sev) };
  if (type === 'robbery' || type === 'shooting' || type === 'murder') c.cred += K.sev * 2;
  bus.emit('crime', { type, copSaw, snitches: snitches.length, witnesses: witnesses.length });
  return { copSaw, snitches: snitches.length, witnesses: witnesses.length, kase };
}
// Per-frame: a snitch's 911 call turns into police on the way.
export function tick(dt, copsSeeYou) {
  const c = CR();
  if (c.dispatch) { c.dispatch.t -= dt; if (c.dispatch.t <= 0) { c.wanted = Math.max(c.wanted, c.dispatch.stars); c.dispatch = null; bus.emit('dispatch', {}); } }
  if (c.wanted > 0) {
    c.lostT = copsSeeYou ? 0 : (c.lostT || 0) + dt;
    if (c.lostT > 22) { c.wanted = Math.max(0, c.wanted - dt / 12); if (c.wanted <= 0) bus.emit('lostCops', {}); }
  }
}
export function raiseWanted(n) { const c = CR(); c.wanted = Math.min(5, Math.max(c.wanted, n)); }
export function clearWanted() { const c = CR(); c.wanted = 0; c.dispatch = null; c.lostT = 0; }

// Weekly investigations: a case with evidence can turn into a warrant; cases with none go cold.
bus.on('newWeek', () => {
  const s = game.state; if (!s || !s.crime || s.dead) return; const c = s.crime;
  for (const k of c.cases) {
    if (!k.open) continue;
    const age = dayIndex() - k.day;
    if (k.evidence <= 0 || age > 120) { k.open = false; continue; }
    if (Math.random() < Math.min(0.8, 0.18 * k.evidence)) { c.warrant = true; k.warrant = true; }
  }
  c.cred = Math.max(0, c.cred - 0.3);
});

// ---------- arrest & court ----------
// The charges: every open case that has evidence (warrants and anything police just saw).
export function charges() { return CR().cases.filter((k) => k.open && k.evidence > 0); }
export function arrest() {
  const c = CR(); c.arrests++; clearWanted();
  const list = charges();
  c.court = { day: dayIndex(), caseIds: list.map((k) => k.id) };
  c.warrant = false;
  bus.emit('arrested', { charges: list.length });
  return list;
}
export function sentenceFor(list) {
  let days = 0, fine = 0; const prior = CR().record.filter((r) => r.convicted).length;
  for (const k of list) { const K = CRIMES[k.type]; days += K.days * (k.victim && k.victim.famous ? 1.5 : 1); fine += K.fine; }
  // first-time light offences: fine + probation instead of jail
  if (!prior && list.every((k) => !CRIMES[k.type].felony)) return { days: 0, fine: Math.max(fine, 500), probation: true };
  return { days: Math.round(days * (1 + Math.min(1, prior * 0.25))), fine, probation: false };
}
// lawyer: 'public' | 'private' | 'elite'; plea: guilty plea for half the time.
export function trial(lawyer = 'public', plea = false) {
  const c = CR(); const list = c.cases.filter((k) => (c.court?.caseIds || []).includes(k.id));
  const L = LAWYERS[lawyer];
  if (L.cost && !spend(L.cost, `${L.name}`)) return { ok: false, text: `${L.name} costs ${money(L.cost)}.` };
  const ev = list.reduce((a, k) => a + k.evidence, 0);
  const pConvict = plea ? 1 : Math.min(0.97, L.convict * Math.min(1.2, 0.55 + 0.12 * ev));
  const convicted = list.length > 0 && Math.random() < pConvict;
  for (const k of list) { k.open = false; c.record.push({ type: k.type, day: dayIndex(), convicted }); }
  c.court = null;
  if (!convicted) return { ok: true, convicted: false, text: list.length ? `Not guilty. ${L.name === 'Public defender' ? 'Your public defender came through.' : 'Money well spent.'} You walk out free.` : 'The charges didn\'t hold up. Case dismissed.' };
  const S = sentenceFor(list); if (plea) S.days = Math.round(S.days * 0.5);
  if (S.fine) transact(-S.fine, 'Court fines');
  if (!S.days) return { ok: true, convicted: true, days: 0, text: `Guilty. ${S.fine ? `Fined ${money(S.fine)}` : ''}${S.probation ? ' and a year of probation.' : '.'}` };
  startPrison(S.days);
  return { ok: true, convicted: true, days: S.days, text: `Guilty. Sentenced to ${fmtDays(S.days)} in state prison${S.fine ? ` and ${money(S.fine)} in fines` : ''}.` };
}
export function fmtDays(d) { return d >= 365 ? `${(d / 365).toFixed(d % 365 ? 1 : 0)} years` : d >= 30 ? `${Math.round(d / 30)} months` : `${d} days`; }

// ---------- prison ----------
// Time inside moves 8x faster while you play, and you can serve days/weeks at a time.
export const PRISON_SPEED = 8;
export function startPrison(days) {
  const c = CR(); c.prison = { start: dayIndex(), until: totalMinutes() + days * 1440, days, behavior: 50, respect: 10, workedDay: -1, yardDay: -1 };
  bus.emit('prison', { days });
}
export function prisonLeft() { const p = CR().prison; return p ? Math.max(0, p.until - totalMinutes()) : 0; }
export function releaseDue() { return inPrison() && prisonLeft() <= 0; }
export function release() { const c = CR(); const p = c.prison; c.prison = null; clearWanted(); bus.emit('prisonRelease', { served: p ? dayIndex() - p.start : 0 }); }
// Good behaviour knocks time off; fights add it.
export function behave(delta) { const p = CR().prison; if (!p) return; p.behavior = Math.max(0, Math.min(100, p.behavior + delta)); }
export function earlyRelease() { const p = CR().prison; if (!p) return 0; return p.behavior >= 80 ? 0.25 : p.behavior >= 60 ? 0.12 : 0; }
export function prisonStatus() {
  const p = CR().prison; if (!p) return null;
  const left = prisonLeft(), credit = Math.round(p.days * earlyRelease());
  return { leftDays: Math.max(0, Math.ceil(left / 1440) - credit), behavior: p.behavior, respect: p.respect, release: formatDate(p.until - credit * 1440) };
}
// Parole credit applied at release time.
export function servedEnough() { const p = CR().prison; if (!p) return false; return totalMinutes() >= p.until - Math.round(p.days * earlyRelease()) * 1440; }

// ---------- gangs & the corner ----------
export function joinGang(which = 'a') { const c = CR(); if (c.gang) return { ok: false, text: 'You\'re already affiliated.' }; if (c.cred < 6) return { ok: false, text: 'Nobody here vouches for you yet. Build some street credibility first.' }; c.gang = { id: which, name: GANGS[which], day: dayIndex(), rank: 1 }; bus.emit('gangJoin', {}); return { ok: true, text: `You're with ${GANGS[which]} now. They have your back, and their enemies are yours.` }; }
export function leaveGang() { const c = CR(); if (!c.gang) return { ok: false, text: 'You\'re not in a gang.' }; const n = c.gang.name; c.gang = null; c.cred = Math.max(0, c.cred - 5); return { ok: true, text: `You cut ties with ${n}. Some of them won't forget it.` }; }
export const rivalOf = () => { const g = CR().gang; return g ? GANGS[g.id === 'a' ? 'b' : 'a'] : null; };
// Two hours on the corner: money, street cred, and a chance a patrol sees you.
export function workCorner(stock = 0) {
  const c = CR(); advance(120);
  const pay = Math.round((120 + Math.random() * 420) * (c.gang ? 1.5 : 1) * (1 + Math.min(1, c.cred / 40)));
  transact(pay, 'Corner hustle');
  c.cred += 0.8;
  const seen = Math.random() < (c.gang ? 0.06 : 0.09);
  return { pay, seen };
}
