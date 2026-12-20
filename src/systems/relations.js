// Relationships: friends, dating, partners, marriage, children, breakups and divorce, for the
// people you meet in the city and for artists you get to know.
// Every contact has friendship, trust, loyalty, compatibility and romance. They grow slowly
// (each kind of interaction counts once per day per person), fade when you neglect people, and
// NPCs remember the important moments.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { Rng } from '../core/rng.js';
import { dayIndex, weekIndex, advance, formatDate } from './calendar.js';
import { transact, spend, money } from './economy.js';
import { restore } from './needs.js';
import { u01, strSeed } from '../industry/hash.js';

export const STATUS = { none: '', dating: 'Dating', partner: 'Partner', engaged: 'Engaged', married: 'Married', ex: 'Ex', divorced: 'Ex-spouse' };
const ROMANTIC = new Set(['dating', 'partner', 'engaged', 'married']);
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));

export function ensureSocial(s = game.state) {
  s.contacts ||= {};
  // Contacts used to be keyed by the citizen id alone; namespace them by city so travel can't mix people up.
  for (const k of Object.keys(s.contacts)) if (/^\d+$/.test(k)) { const c = s.contacts[k]; const nk = `${c.cityId || s.cityId}:${k}`; if (!s.contacts[nk]) s.contacts[nk] = { ...c, cityId: c.cityId || s.cityId, cid: +k }; delete s.contacts[k]; }
  for (const [key, k] of Object.entries(s.contacts)) normalize(key, k, s);
  s.children ||= [];
  s.family ||= { pregnancy: null, weddings: [] };
  if (!s.player.attraction) s.player.attraction = 'everyone';
  return s;
}
function normalize(key, k, s) {
  k.key = key;
  if (k.trust == null) k.trust = clamp(15 + k.friendship * 0.4);
  if (k.loyalty == null) k.loyalty = clamp(5 + k.friendship * 0.3);
  if (k.romance == null) k.romance = 0;
  if (k.status == null) k.status = 'none';
  if (k.compat == null) k.compat = compatibility(key, k, s);
  k.notes ||= []; k.last ||= {};
}
// Fixed per person: personalities that click, plus chemistry you can't control.
function compatibility(key, k, s = game.state) {
  const PAIR = { charismatic: { chatty: 12, hype: 10, shy: -2 }, introvert: { shy: 12, skeptical: 4, chatty: -8 }, hustler: { hype: 10, grumpy: 2 }, creative: { chatty: 6, skeptical: 4 }, wild: { hype: 12, grumpy: -10 }, calm: { shy: 8, friendly: 6, hype: -4 } };
  const base = 35 + 45 * u01(strSeed(String(s.worldSeed)), strSeed(String(key)), 7);
  return Math.round(clamp(base + ((PAIR[s.player.personality] || {})[k.personality] || 0)));
}
export const keyOf = (c, s = game.state) => (c.artistId != null ? `a${c.artistId}` : `${c.cityId || s.cityId}:${c.id}`);
export function contact(key) { const s = game.state; ensureSocial(s); return s.contacts[key] || null; }
// Create the contact record for a citizen (from dialogue) or an artist.
export function meet(c, extra = {}) {
  const s = game.state; ensureSocial(s); const key = keyOf(c, s);
  if (!s.contacts[key]) {
    s.contacts[key] = { name: c.name, district: c.district, job: c.job, personality: c.personality || 'friendly', gender: c.gender, age: c.age, cityId: c.cityId || s.cityId, cid: c.id, artistId: c.artistId ?? null,
      talks: 0, friendship: 0, firstMetDay: dayIndex(), lastTalkDay: dayIndex(), lastBondDay: -1, knowsYouRap: false, notes: [], ...extra };
    normalize(key, s.contacts[key], s);
  }
  return s.contacts[key];
}
export function remember(k, text) { k.notes.push(`Day ${dayIndex() + 1}: ${text}`); if (k.notes.length > 25) k.notes.shift(); }
// One gain per kind of interaction per person per day.
function once(k, what) { const d = dayIndex(); if (k.last[what] === d) return false; k.last[what] = d; return true; }
export function label(k) {
  if (k.status && STATUS[k.status]) return STATUS[k.status];
  const f = k.friendship; return f >= 80 ? 'Best friend' : f >= 60 ? 'Close friend' : f >= 35 ? 'Friend' : f >= 12 ? 'Acquaintance' : f <= -25 ? 'Enemy' : f <= -10 ? 'Dislikes you' : 'Met once';
}
export const isRomantic = (k) => ROMANTIC.has(k.status);
export function attracted(k) { const a = game.state.player.attraction; if (k.age != null && k.age < 18) return false; return a === 'everyone' || (a === 'women' && k.gender === 'female') || (a === 'men' && k.gender === 'male'); }
export const partner = () => Object.values(ensureSocial().contacts).find((k) => isRomantic(k)) || null;
const charm = () => ({ charismatic: 6, wild: 2, introvert: -4 }[game.state.player.personality] || 0);
const fame = () => Math.min(20, Math.log10(1 + game.state.career.fans) * 3);

// ---------- interactions ----------
// Returns { ok, text } for the UI. Most cost a little time and energy.
export function text(key) {
  const k = contact(key); if (!k) return no('Unknown contact.');
  if (!once(k, 'text')) return no(`You already texted ${first(k)} today.`);
  const r = rng(k, 'text'), ok = r.chance(0.35 + k.compat / 200 + k.friendship / 300);
  k.lastTalkDay = dayIndex();
  if (k.friendship <= -25) return { ok: false, text: `${first(k)} left you on read.` };
  if (ok) { bump(k, { friendship: 2, trust: 1 }); if (isRomantic(k)) bump(k, { romance: 2 }); }
  return { ok, text: ok ? r.pick([`${first(k)}: "haha for real 😂"`, `${first(k)}: "good to hear from you"`, `${first(k)}: "we gotta link soon"`]) : `${first(k)} replied a few hours later: "k".` };
}
export const HANGOUTS = {
  food:   { name: 'Grab food',            cost: 30,  hours: 1.5, friendship: 5, trust: 2, romance: 2, energy: -4 },
  chill:  { name: 'Chill at your place',  cost: 0,   hours: 2,   friendship: 4, trust: 3, romance: 2, energy: -3 },
  club:   { name: 'Hit the club',         cost: 120, hours: 4,   friendship: 7, trust: 1, romance: 4, energy: -18 },
  studio: { name: 'Bring them to the studio', cost: 0, hours: 3, friendship: 4, trust: 2, romance: 1, energy: -10, music: true },
};
export function hangOut(key, kind) {
  const k = contact(key), H = HANGOUTS[kind]; if (!k || !H) return no('Not possible.');
  if (!once(k, 'hang')) return no(`You already spent time with ${first(k)} today.`);
  if (k.friendship < 8 && !isRomantic(k)) return no(`${first(k)} doesn't know you well enough yet. Talk to them more first.`);
  if (game.state.needs.energy < -H.energy + 5) return no('You\'re too tired. Rest first.');
  const r = rng(k, 'hang'); if (r.chance(0.15 - k.friendship / 600)) return { ok: false, text: `${first(k)} couldn't make it today.` };
  if (H.cost && !spend(H.cost, `${H.name} with ${first(k)}`)) return no(`That costs ${money(H.cost)}.`);
  advance(H.hours * 60); restore('energy', H.energy);
  const m = 0.6 + k.compat / 100;
  bump(k, { friendship: H.friendship * m, trust: H.trust, loyalty: 1 });
  if (isRomantic(k) || (attracted(k) && k.romance > 10)) bump(k, { romance: H.romance * m });
  if (H.music) k.knowsYouRap = true;
  remember(k, `${H.name.toLowerCase()} together`);
  return { ok: true, text: `You and ${first(k)} had a good time (${H.name.toLowerCase()}).` };
}
export const GIFTS = [{ id: 'flowers', name: 'Flowers', cost: 40, f: 2, rom: 4 }, { id: 'sneakers', name: 'Sneakers', cost: 220, f: 6, rom: 3 }, { id: 'watch', name: 'Designer watch', cost: 2500, f: 10, rom: 8 }, { id: 'chain', name: 'Diamond chain', cost: 15000, f: 14, rom: 12 }];
export function gift(key, giftId) {
  const k = contact(key), G = GIFTS.find((g) => g.id === giftId); if (!k || !G) return no('Not possible.');
  if (!once(k, 'gift')) return no(`You already gave ${first(k)} something today.`);
  if (!spend(G.cost, `${G.name} for ${first(k)}`)) return no(`${G.name} costs ${money(G.cost)}.`);
  bump(k, { friendship: G.f, trust: 1 }); if (isRomantic(k) || attracted(k)) bump(k, { romance: G.rom });
  remember(k, `you gave them ${G.name.toLowerCase()}`);
  return { ok: true, text: `${first(k)} loved the ${G.name.toLowerCase()}.` };
}
export function flirt(key) {
  const k = contact(key); if (!k) return no('Unknown contact.');
  if (!attracted(k)) return no('Not an option with them.');
  if (partner() && partner() !== k) return cheatRisk(k);
  if (!once(k, 'flirt')) return no('Give it a day.');
  const r = rng(k, 'flirt'), p = 0.2 + k.compat / 160 + k.friendship / 250 + charm() / 100 + fame() / 200;
  if (r.chance(p)) { bump(k, { romance: 5 + charm() / 2, friendship: 1 }); return { ok: true, text: `${first(k)} smiled. There's something there.` }; }
  bump(k, { romance: -2, friendship: -1 }); return { ok: false, text: `${first(k)} laughed it off. Not today.` };
}
function cheatRisk(k) {
  const p = partner(); bump(p, { trust: -12, romance: -10 }); remember(p, 'heard you were flirting with someone else');
  return { ok: false, text: `Word gets around. ${first(p)} heard about it, and they're not happy.` };
}
export function askOut(key) {
  const k = contact(key); if (!k) return no('Unknown contact.');
  if (!attracted(k)) return no('Not an option with them.');
  if (partner()) return no(`You're already with ${first(partner())}.`);
  if (k.status === 'ex' || k.status === 'divorced') { if (k.romance < 50) return no(`${first(k)}: "We tried that already."`); }
  if (!once(k, 'ask')) return no('You already asked today.');
  const r = rng(k, 'ask'), p = (k.romance - 15) / 40 + k.compat / 300 + fame() / 120;
  if (k.romance >= 20 && k.friendship >= 15 && r.chance(Math.min(0.9, p))) { k.status = 'dating'; k.since = dayIndex(); remember(k, 'started dating you'); bus.emit('relationship', { key, status: 'dating' }); return { ok: true, text: `${first(k)} said yes. You're dating now.` }; }
  bump(k, { romance: -4 }); return { ok: false, text: `${first(k)}: "I like you, but I'm not there yet."` };
}
export const DATES = { dinner: { name: 'Dinner date', cost: 90, romance: 7, trust: 2, hours: 2 }, movie: { name: 'Movie night', cost: 40, romance: 5, trust: 2, hours: 2.5 }, lux: { name: 'Fancy night out', cost: 900, romance: 12, trust: 3, hours: 4 } };
export function date(key, kind) {
  const k = contact(key), D = DATES[kind]; if (!k || !D) return no('Not possible.');
  if (!isRomantic(k)) return no(`You're not dating ${first(k)}.`);
  if (!once(k, 'date')) return no('One date a day.');
  if (!spend(D.cost, `${D.name} with ${first(k)}`)) return no(`That costs ${money(D.cost)}.`);
  advance(D.hours * 60); restore('energy', -8);
  bump(k, { romance: D.romance * (0.7 + k.compat / 150), trust: D.trust, friendship: 2 }); k.lastDateDay = dayIndex();
  remember(k, D.name.toLowerCase());
  return { ok: true, text: `${D.name} with ${first(k)} went well.` };
}
export function makeOfficial(key) {
  const k = contact(key); if (!k || k.status !== 'dating') return no('You need to be dating first.');
  if (dayIndex() - k.since < 14 || k.romance < 55) return no(`${first(k)} wants to take it slow. Spend more time together.`);
  k.status = 'partner'; k.since = dayIndex(); remember(k, 'made it official'); bus.emit('relationship', { key, status: 'partner' });
  return { ok: true, text: `It's official: you and ${first(k)} are together.` };
}
export const RINGS = [{ id: 'simple', name: 'Simple ring', cost: 1500 }, { id: 'diamond', name: 'Diamond ring', cost: 12000 }, { id: 'huge', name: 'Huge rock', cost: 150000 }];
export function propose(key, ringId) {
  const k = contact(key), ring = RINGS.find((x) => x.id === ringId); if (!k || !ring) return no('Not possible.');
  if (k.status !== 'partner') return no('Be partners first.');
  if (dayIndex() - k.since < 60) return no('It\'s too soon. Give it a couple of months.');
  if (!spend(ring.cost, `${ring.name}`)) return no(`The ${ring.name.toLowerCase()} costs ${money(ring.cost)}.`);
  const r = rng(k, 'propose'), p = (k.romance - 55) / 35 + (k.trust - 50) / 100 + (ring.cost > 10000 ? 0.05 : 0);
  if (k.romance >= 70 && k.trust >= 55 && r.chance(Math.min(0.95, p))) { k.status = 'engaged'; k.since = dayIndex(); remember(k, 'said yes to your proposal'); bus.emit('relationship', { key, status: 'engaged' }); return { ok: true, text: `${first(k)} said YES! You're engaged. Plan the wedding from Contacts.` }; }
  bump(k, { romance: -6, trust: -4 }); remember(k, 'turned down your proposal');
  return { ok: false, text: `${first(k)} said they're not ready. (You keep the ring.)` };
}
export const WEDDINGS = [{ id: 'courthouse', name: 'Courthouse', cost: 500, rep: 0 }, { id: 'classic', name: 'Classic wedding', cost: 25000, rep: 1 }, { id: 'lavish', name: 'Lavish celebrity wedding', cost: 400000, rep: 4 }];
// Plan the wedding for a date: pay up front, invite guests; it happens that day (see attendWedding).
export const WEDDING_LEAD = { courthouse: 3, classic: 30, lavish: 90 };   // minimum days to plan
export function planWedding(key, kind, day, prenup, guests = []) {
  const s = game.state, k = contact(key), Wd = WEDDINGS.find((x) => x.id === kind); if (!k || !Wd) return no('Not possible.');
  if (k.status !== 'engaged') return no('You need to be engaged.');
  if (s.family.plannedWedding) return no('You already have a wedding planned.');
  const lead = WEDDING_LEAD[kind]; if (day < dayIndex() + lead) return no(`A ${Wd.name.toLowerCase()} needs at least ${lead} days to plan.`);
  const cost = Wd.cost + guests.length * (kind === 'courthouse' ? 0 : kind === 'classic' ? 150 : 1500);
  if (!spend(cost, `${Wd.name} (deposit and vendors)`)) return no(`That wedding costs ${money(cost)} with your guest list.`);
  if (prenup && k.trust < 40) bump(k, { trust: -8 });
  s.family.plannedWedding = { key, kind, day, prenup: !!prenup, guests: guests.filter((g) => contact(g)), cost };
  remember(k, `set your wedding date`); bump(k, { romance: 6, trust: 3 });
  for (const g of s.family.plannedWedding.guests) { const c = contact(g); bump(c, { friendship: 3 }); remember(c, 'got invited to your wedding'); }
  return { ok: true, text: `Wedding booked: ${Wd.name}. ${s.family.plannedWedding.guests.length} guest${s.family.plannedWedding.guests.length === 1 ? "" : "s"} invited.` };
}
export function cancelWedding() {
  const s = game.state, w = s.family.plannedWedding; if (!w) return no('No wedding planned.');
  const k = contact(w.key); transact(Math.round(w.cost * 0.4), 'Wedding refund (part)'); s.family.plannedWedding = null;
  if (k) { bump(k, { romance: -15, trust: -12 }); remember(k, 'had the wedding called off'); }
  return { ok: true, text: `Wedding called off. You got back ${money(Math.round(w.cost * 0.4))}. ${k ? first(k) + ' is hurt.' : ''}` };
}
export const weddingToday = () => { const w = game.state.family?.plannedWedding; return w && w.day === dayIndex() ? w : null; };
// The ceremony. vows: 'heartfelt' | 'funny' | 'short'.
export function attendWedding(vows = 'heartfelt') {
  const s = game.state, w = weddingToday(); if (!w) return no('Your wedding isn\'t today.');
  const k = contact(w.key), Wd = WEDDINGS.find((x) => x.id === w.kind); if (!k) { s.family.plannedWedding = null; return no('The wedding is off.'); }
  const r = rng(k, 'vows'), vv = { heartfelt: [8, 5], funny: [r.chance(0.6) ? 8 : -2, 2], short: [2, 1] }[vows] || [4, 2];
  s.family.plannedWedding = null; advance(5 * 60);
  return marry(k, Wd, w.prenup, { vows: vv, guests: w.guests });
}
function marry(k, Wd, prenup, { vows = [0, 0], guests = [] } = {}) {
  const s = game.state;
  k.status = 'married'; k.since = dayIndex(); k.prenup = !!prenup; bump(k, { romance: 10 + vows[0], trust: 6 + vows[1], loyalty: 10 });
  remember(k, `married you (${Wd.name.toLowerCase()})`);
  s.family.weddings.push({ key: k.key, day: dayIndex(), kind: Wd.id, guests: guests.length });
  for (const g of guests) { const c = contact(g); if (c) { bump(c, { friendship: 5, loyalty: 3 }); remember(c, 'came to your wedding'); } }
  const famous = guests.filter((g) => contact(g)?.artistId != null).length;
  s.career.followers += s.career.followers * 0.01 * Wd.rep + famous * 500 * Wd.rep;
  restore('energy', -20);
  bus.emit('relationship', { key: k.key, status: 'married', wedding: Wd.id });
  return { ok: true, text: `You and ${first(k)} got married${prenup ? ' (with a prenup)' : ''}${guests.length ? ` in front of ${guests.length} guest${guests.length === 1 ? "" : "s"}` : ''}. Congratulations!` };
}
// Missing your own wedding day.
function missedWedding(w) {
  const s = game.state, k = contact(w.key); s.family.plannedWedding = null;
  if (k) { bump(k, { romance: -35, trust: -30, loyalty: -20 }); remember(k, 'got left at the altar'); bus.emit('toast', `You missed your own wedding. ${first(k)} is devastated.`); if (k.romance < 25) { k.status = 'ex'; bus.emit('relationship', { key: k.key, status: 'ex' }); } }
}
// Courthouse right now still works (quick and cheap).
export function wed(key, kind, prenup) {
  const k = contact(key), Wd = WEDDINGS.find((x) => x.id === kind); if (!k || !Wd) return no('Not possible.');
  if (k.status !== 'engaged') return no('You need to be engaged.');
  if (kind !== 'courthouse') return no('Plan this wedding for a date first.');
  if (!spend(Wd.cost, `${Wd.name}`)) return no(`That wedding costs ${money(Wd.cost)}.`);
  if (prenup && k.trust < 40) bump(k, { trust: -8 });
  return marry(k, Wd, prenup);
}
export function breakUp(key) {
  const k = contact(key); if (!k || !isRomantic(k)) return no('Not together.');
  if (k.status === 'married') return no('You\'re married. That takes a divorce.');
  k.status = 'ex'; k.romance = clamp(k.romance * 0.3); bump(k, { friendship: -25, trust: -20 }); remember(k, 'you broke up with them');
  bus.emit('relationship', { key, status: 'ex' });
  return { ok: true, text: `You and ${first(k)} broke up.` };
}
export function divorceCost(k = partner()) { if (!k || k.status !== 'married') return 0; const cash = Math.max(0, game.state.finances.cash); return Math.round(8000 + (k.prenup ? cash * 0.05 : cash * 0.4)); }
export function divorce(key) {
  const k = contact(key); if (!k || k.status !== 'married') return no('You\'re not married.');
  const cost = divorceCost(k); transact(-cost, `Divorce settlement — ${k.name}`);
  k.status = 'divorced'; k.romance = 0; bump(k, { friendship: -40, trust: -40 }); remember(k, 'divorced you');
  bus.emit('relationship', { key, status: 'divorced' });
  return { ok: true, text: `The divorce is final. Lawyers and settlement: ${money(cost)}${k.prenup ? ' (the prenup helped)' : ''}.` };
}
// Children: partners or married couples can try; a pregnancy takes 39 weeks.
export function tryForBaby(key) {
  const k = contact(key), s = game.state; if (!k || !['partner', 'engaged', 'married'].includes(k.status)) return no('You need to be in a committed relationship.');
  if (s.family.pregnancy) return no('A baby is already on the way.');
  if (k.romance < 60) return no(`${first(k)} isn't sure it's the right time.`);
  if (!once(k, 'baby')) return no('Not today.');
  const r = rng(k, 'baby');
  if (r.chance(0.18)) { s.family.pregnancy = { key, dueDay: dayIndex() + 273, gender: r.chance(0.5) ? 'male' : 'female', names: {} }; remember(k, 'found out you\'re having a baby'); return { ok: true, text: `Big news: you and ${first(k)} are having a baby! Due ${dueText(s.family.pregnancy.dueDay)}.` }; }
  return { ok: true, text: 'Not this time. Keep trying.' };
}
export const CHILD_WEEKLY = 150;
const KID_M = ['Jayden', 'Malik', 'Elijah', 'Kai', 'Isaiah', 'Mason', 'Zion', 'Amir', 'Jalen', 'Micah'], KID_F = ['Aaliyah', 'Nova', 'Zuri', 'Maya', 'Amara', 'Skye', 'Jade', 'Imani', 'Laila', 'Nia'];

// ---------- helpers ----------
const first = (k) => k.name.split(' ')[0];
const no = (text) => ({ ok: false, text });
function rng(k, what) { return new Rng(`${game.state.worldSeed}:${k.key}:${what}:${dayIndex()}`); }
export function bump(k, d) {
  for (const [f, v] of Object.entries(d)) k[f] = clamp((k[f] || 0) + v, f === 'friendship' ? -100 : 0, 100);
  if (d.friendship) k.friendship = Math.round(k.friendship * 10) / 10;
}

// ---------- weekly: neglect, partners' patience, babies ----------
function weekly() {
  const s = game.state; if (!s) return; ensureSocial(s);
  const d = dayIndex();
  for (const k of Object.values(s.contacts)) {
    const quiet = d - (k.lastTalkDay ?? d);
    if (quiet > 14 && k.friendship > 5) bump(k, { friendship: -1 });
    if (isRomantic(k)) {
      const sinceDate = d - (k.lastDateDay ?? k.since ?? d);
      if (sinceDate > 10) bump(k, { romance: -3, trust: -1 });
      if (k.romance < 18 && k.status !== 'married') { k.status = 'ex'; bump(k, { friendship: -15 }); remember(k, 'broke up with you for not making time'); bus.emit('toast', `${first(k)} broke up with you. You hadn't been making time for them.`); bus.emit('relationship', { key: k.key, status: 'ex', byThem: true }); }
      else if (k.romance < 10 && k.status === 'married') { bus.emit('toast', `${first(k)} says your marriage is in trouble. Spend time together.`); }
    }
  }
  if (s.children.length) transact(-CHILD_WEEKLY * s.children.length, `Childcare (${s.children.length} kid${s.children.length > 1 ? 's' : ''})`);
}
export const childAge = (kid) => Math.floor((dayIndex() - kid.bornDay) / 365);
const dueText = (day) => formatDate(day * 1440);
// Pick names ahead of time (one for a boy, one for a girl); the baby takes the one that fits.
export function nameBaby(gender, name) { const P = game.state.family.pregnancy; if (!P) return no('No baby on the way.'); name = String(name || '').trim().slice(0, 24); if (!name) return no('Type a name.'); (P.names ||= {})[gender] = name; return { ok: true, text: `If it's a ${gender === 'male' ? 'boy' : 'girl'}: ${name}.` }; }
// Daily: babies arrive on their due date; weddings happen on their day (missed if the day ends without one).
function daily({ day } = {}) {
  const s = game.state; if (!s) return; ensureSocial(s); const d = day ?? dayIndex();
  const P = s.family.pregnancy;
  if (P && d >= P.dueDay) {
    const r = new Rng(`${s.worldSeed}:baby:${P.dueDay}`), g = P.gender || (r.chance(0.5) ? 'male' : 'female');
    const kid = { name: (P.names && P.names[g]) || r.pick(g === 'male' ? KID_M : KID_F), gender: g, bornDay: P.dueDay, parent: P.key };
    s.children.push(kid); s.family.pregnancy = null; s.family.bornToday = { day: d, name: kid.name };
    const k = s.contacts[P.key]; if (k) { remember(k, `had your baby, ${kid.name}`); bump(k, { loyalty: 10, trust: 5 }); }
    bus.emit('toast', `Your baby ${kid.name} was born today! It's a ${g === 'male' ? 'boy' : 'girl'}.`); bus.emit('relationship', { key: P.key, status: 'baby', child: kid.name });
  }
  const w = s.family.plannedWedding;
  if (w && d > w.day) { if (game.simming) { const k = contact(w.key), Wd = WEDDINGS.find((x) => x.id === w.kind); s.family.plannedWedding = null; if (k) marry(k, Wd, w.prenup, { vows: [3, 2], guests: w.guests }); } else missedWedding(w); }
}
bus.on('newDay', daily);
bus.on('newWeek', weekly);
