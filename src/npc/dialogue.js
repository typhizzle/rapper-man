// Pedestrian conversations. Reactions depend on the citizen's personality and on what they remember about you.
import { game } from '../core/state.js';
import { dayIndex } from '../systems/calendar.js';
import { DISTRICT_INFO } from '../data/districts.js';
import { CITIES } from '../data/cities.js';
import { GENRES } from '../data/options.js';
import { Rng } from '../core/rng.js';
import * as rel from '../systems/relations.js';

const GREET = {
  friendly: ['Hey there! Nice day, huh?', 'Hi! You look like you\'re on a mission.'],
  grumpy: ['What do you want?', 'Make it quick.'],
  shy: ['Oh — um, hi.', '...Hello?'],
  chatty: ['Hey! You won\'t BELIEVE the day I\'m having.', 'Oh hi! I talk to everybody, don\'t worry.'],
  skeptical: ['Do I know you?', 'You selling something?'],
  hype: ['Yo yo yo! What\'s good?', 'Ayy, what\'s up!'],
};
export function contactOf(c) { return rel.contact(rel.keyOf(c)); }
export function relationshipLabel(f) { return f >= 60 ? 'Friend' : f >= 30 ? 'Friendly' : f >= 10 ? 'Acquaintance' : f <= -10 ? 'Dislikes you' : 'Met once'; }
export const contactLabel = (k) => rel.label(k);

export function greeting(c) {
  const k = contactOf(c);
  const p = game.state.player;
  if (k) {
    const since = dayIndex() - k.lastTalkDay;
    if (k.friendship <= -10) return `Oh. It's you again, ${p.artistName}.`;
    if (since === 0) return `${p.artistName}! Back again already?`;
    return k.knowsYouRap ? `${p.artistName}! How's the music coming along? ${since > 3 ? 'Haven\'t seen you in a minute.' : ''}` : `Hey, ${p.artistName}. Good to see you again.`;
  }
  const r = new Rng(c.id + ':' + dayIndex());
  return r.pick(GREET[c.personality]);
}

function ensure(c) { return rel.meet(c); }
// Friendship can only grow once per in-game day per person, so relationships develop over time.
function bond(k, amt) {
  if (amt > 0 && k.lastBondDay === dayIndex()) return 0;
  k.friendship = Math.max(-100, Math.min(100, k.friendship + amt)); if (amt > 0) k.lastBondDay = dayIndex();
  return amt;
}

export function options(c) {
  const k = contactOf(c);
  const o = [];
  if (!k) o.push({ id: 'intro', text: 'Introduce yourself' });
  else o.push({ id: 'chat', text: 'Catch up' });
  if (!k || !k.knowsYouRap) o.push({ id: 'rap', text: 'Tell them you\'re a rapper' });
  if (k && rel.attracted(k) && !rel.isRomantic(k) && c.age >= 18) o.push({ id: 'flirt', text: 'Flirt' });
  if (k && rel.attracted(k) && !rel.isRomantic(k) && k.romance >= 20 && !rel.partner()) o.push({ id: 'askout', text: 'Ask them out' });
  if (k && rel.isRomantic(k)) o.push({ id: 'sweet', text: 'Tell them you missed them' });
  o.push({ id: 'area', text: 'Ask about this neighborhood' });
  o.push({ id: 'bye', text: 'Goodbye' });
  return o;
}

export function respond(c, opt) {
  const s = game.state, p = s.player, r = new Rng(c.id + ':' + opt + ':' + s.calendar.minutes);
  const nice = { friendly: 2, chatty: 2, hype: 2, shy: 1, skeptical: 0, grumpy: -1 }[c.personality];
  const charm = p.personality === 'charismatic' ? 1 : p.personality === 'introvert' ? -1 : 0;
  if (opt === 'intro') {
    const k = ensure(c); k.talks++; k.lastTalkDay = dayIndex();
    const g = bond(k, Math.max(1, 3 + nice * 2 + charm * 2));
    k.notes.push(`Day ${dayIndex()}: you introduced yourself`);
    return { text: nice >= 1 ? `Nice to meet you, ${p.artistName}. I'm ${c.firstName}. I work as a ${c.job}.` : `${c.firstName}. I'm a ${c.job}. ...Okay.`, delta: g };
  }
  if (opt === 'chat') {
    const k = ensure(c); k.talks++; k.lastTalkDay = dayIndex();
    const g = bond(k, nice >= 1 ? 4 + charm : r.chance(0.5) ? 2 : -1);
    const lines = [`Work as a ${c.job} has been a lot lately.`, 'Same old, same old.', 'You hear about that new spot that opened up?', 'Honestly? Could be better. Thanks for asking though.'];
    return { text: g === 0 ? `${r.pick(lines)} (You already caught up today.)` : r.pick(lines), delta: g };
  }
  if (opt === 'rap') {
    const k = ensure(c); k.talks++; k.lastTalkDay = dayIndex(); k.knowsYouRap = true;
    const genre = (GENRES.find((g) => g[0] === p.genre) || [0, 'rap'])[1];
    const likes = c.likesRap + nice * 0.1 + charm * 0.08;
    k.notes.push(`Day ${dayIndex()}: learned you make ${genre}`);
    if (likes > 0.6) { const g = bond(k, 5); return { text: `For real? ${genre}? That's hard. Let me know when you drop something — I'll stream it.`, delta: g }; }
    if (likes > 0.3) { const g = bond(k, 1); return { text: `Oh, everybody's a rapper these days. But hey, good luck with it.`, delta: g }; }
    const g = bond(k, -3); return { text: c.personality === 'grumpy' ? 'Another one. Great.' : `Hm. Not really my thing, ${genre}.`, delta: g };
  }
  if (opt === 'flirt') { const k = ensure(c); k.talks++; k.lastTalkDay = dayIndex(); const r2 = rel.flirt(k.key); return { text: r2.text, delta: 0 }; }
  if (opt === 'askout') { const k = ensure(c); const r2 = rel.askOut(k.key); return { text: r2.text, delta: 0 }; }
  if (opt === 'sweet') { const k = ensure(c); k.lastTalkDay = dayIndex(); const g = bond(k, 2); rel.bump(k, { romance: g ? 3 : 0 }); return { text: g ? 'Aww. I missed you too.' : 'You already said that today, silly.', delta: g }; }
  if (opt === 'area') {
    const city = CITIES[s.cityId];
    return { text: `This is ${city.districts[c.district]}. ${DISTRICT_INFO[c.district].blurb}`, delta: 0 };
  }
  return { text: r.pick(['Later.', 'See you around.', 'Take care.']), delta: 0, end: true };
}
