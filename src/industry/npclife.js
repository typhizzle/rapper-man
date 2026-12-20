// Artists' lives outside the studio, simulated weekly without the player:
// dating, engagements, weddings, babies, breakups and divorces; tours; and plaques (certifications)
// for their charted songs. Everything is seeded from the world seed and the week, so a save replays the same.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { u01 } from './hash.js';
import * as P from './population.js';
import * as ind from './industry.js';
import { CERTS } from '../systems/music.js';

const TOUR_NAMES = ['World Tour', 'Arena Tour', 'Summer Run', 'Homecoming Tour', 'Stadium Tour', 'Underground Tour', 'Takeover Tour', 'Victory Lap', 'Comeback Tour', 'No Days Off Tour'];
const STAGES = { dating: 'dating', engaged: 'engaged', married: 'married', split: 'split', divorced: 'divorced' };

export function ensureNpcLife(s = game.state) {
  const i = ind.ensureIndustry(s);
  i.couples ||= []; i.tours ||= []; i.certs ||= {};
  return i;
}
const alive = (id, w) => !ind.isDeadNow(id, w);
const big = (id, w) => ind.tierIdxOf(id, w) >= 4;
const busy = (i, id) => i.couples.some((c) => (c.a === id || c.b === id) && ['dating', 'engaged', 'married'].includes(c.status));

export function partnerOf(id) {
  const i = ensureNpcLife(), c = i.couples.find((x) => (x.a === id || x.b === id) && ['dating', 'engaged', 'married'].includes(x.status));
  return c ? { id: c.a === id ? c.b : c.a, status: c.status, kids: c.kids || 0, since: c.w0 } : null;
}
export function kidsOf(id) { return ensureNpcLife().couples.filter((c) => c.a === id || c.b === id).reduce((a, c) => a + (c.kids || 0), 0); }
export function tourOf(id, w = ind.week()) { return ensureNpcLife().tours.find((t) => t.id === id && w >= t.w0 && w <= t.w1) || null; }
export function certOf(k) { return ensureNpcLife().certs[k] || null; }

function weekly({ week: w }) {
  const s = game.state; if (!s || !s.industry) return;
  const i = ensureNpcLife(s), S = ind.world().seed, ids = ind.detailedIds();
  if (!ids.length) return;
  // New couples: two artists of similar stature meet (parties, features, tours).
  const tries = 3;
  for (let t = 0; t < tries; t++) {
    if (u01(S, w, 400, t) > 0.35) continue;
    const a = ids[Math.floor(u01(S, w, 401, t) * ids.length)];
    if (!alive(a, w) || busy(i, a) || P.typeOf(a) !== 'solo') continue;
    const sa = ind.scoreOf(a, w), pool = ids.filter((x) => x !== a && alive(x, w) && !busy(i, x) && P.typeOf(x) === 'solo' && Math.abs(ind.scoreOf(x, w) - sa) < 9);
    if (!pool.length) continue;
    const b = pool[Math.floor(u01(S, w, 402, t) * pool.length)];
    const c = { a, b, status: STAGES.dating, w0: w, kids: 0 };
    i.couples.push(c);
    if (big(a, w) || big(b, w)) ind.news(`Spotted: ${P.nameOf(a)} and ${P.nameOf(b)} are dating.`, [a, b], 'life');
  }
  // Existing couples move along (or fall apart).
  for (const c of i.couples) {
    if (!['dating', 'engaged', 'married'].includes(c.status)) continue;
    const u = u01(S, w, 410, c.a * 31 + c.b), names = `${P.nameOf(c.a)} and ${P.nameOf(c.b)}`, loud = big(c.a, w) || big(c.b, w);
    if (!alive(c.a, w) || !alive(c.b, w)) { c.status = 'widowed'; continue; }
    const age = w - c.w0;
    if (c.status === 'dating') {
      if (u < 0.025) { c.status = STAGES.split; c.w1 = w; if (loud) ind.news(`${names} have split up.`, [c.a, c.b], 'life'); }
      else if (age > 26 && u < 0.045) { c.status = STAGES.engaged; c.w1 = w; if (loud) ind.news(`${names} are engaged!`, [c.a, c.b], 'life'); }
    } else if (c.status === 'engaged') {
      if (u < 0.01) { c.status = STAGES.split; c.w1 = w; if (loud) ind.news(`${names} called off their engagement.`, [c.a, c.b], 'life'); }
      else if (age > 40 && u < 0.08) { c.status = STAGES.married; c.w1 = w; if (loud) ind.news(`${names} got married.`, [c.a, c.b], 'life'); ind.addBoost(c.a, 0.3, 4); ind.addBoost(c.b, 0.3, 4); }
    } else if (c.status === 'married') {
      if (u < 0.004) { c.status = STAGES.divorced; c.w1 = w; if (loud) ind.news(`${names} are getting divorced.`, [c.a, c.b], 'life'); }
      else if ((c.kids || 0) < 4 && u > 0.985) { c.kids = (c.kids || 0) + 1; if (loud) ind.news(`${names} welcomed a baby.`, [c.a, c.b], 'life'); }
    }
  }
  if (i.couples.length > 400) i.couples = i.couples.filter((c) => ['dating', 'engaged', 'married'].includes(c.status)).concat(i.couples.filter((c) => !['dating', 'engaged', 'married'].includes(c.status)).slice(-80));
  // Tours: bigger artists go on the road, usually after an album.
  const scan = ind.scanResult(), top = scan ? Array.from(scan.top.subarray(0, 600)) : ids.slice(0, 600);
  for (let t = 0; t < 4; t++) {
    if (u01(S, w, 420, t) > 0.6) continue;
    const id = top[Math.floor(u01(S, w, 421, t) * top.length)];
    if (id == null || !alive(id, w) || tourOf(id, w) || ind.tierIdxOf(id, w) < 3) continue;
    const len = 4 + Math.floor(u01(S, w, 422, id) * 14), shows = Math.round(len * (2 + u01(S, w, 423, id) * 3));
    const name = TOUR_NAMES[Math.floor(u01(S, w, 424, id) * TOUR_NAMES.length)];
    i.tours.push({ id, w0: w + 2, w1: w + 2 + len, name, shows });
    ind.addAch(id, 0.05);
    if (big(id, w)) ind.news(`${P.nameOf(id)} announced the ${name}: ${shows} shows over ${len} weeks.`, [id], 'tour');
  }
  i.tours = i.tours.filter((t) => t.w1 >= w - 52).slice(-200);
  // Plaques for NPC songs that have charted.
  for (const h of i.hall) {
    if (h.id < 0) continue;
    const units = h.total / 150, cert = CERTS.find(([u]) => units >= u);
    if (cert && i.certs[h.k] !== cert[1]) {
      const first = !i.certs[h.k]; i.certs[h.k] = cert[1];
      ind.addAch(h.id, /Diamond/.test(cert[1]) ? 1 : 0.2);
      if (!first || /Platinum|Diamond/.test(cert[1])) ind.news(`"${h.title}" by ${h.artist} is certified ${cert[1]}.`, [h.id], 'cert');
    }
  }
}
bus.on('industryWeek', weekly);
