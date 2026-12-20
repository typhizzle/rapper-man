// Producers: fictional beat makers with reputations, specialties, prices and fame requirements.
// The roster is fixed (same in every save, like the artists). Each producer offers a few new
// beats every game week, plus custom beats made to your genre, mood and tempo.
import { Rng } from '../core/rng.js';
import { STYLES } from './beats.js';
import { GENRES } from '../data/options.js';

const A = ['Kidd', 'Wav', 'Smoke', 'Velvet', 'Cash', 'Nova', 'Echo', 'Blaze', 'Sonny', 'Haze', 'Tone', 'Bricks', 'Ghost', 'Jet', 'Pharaoh', 'Saint', 'Nyx', 'Rome', 'Zay', 'Mello', 'Chop', 'Static', 'Ozzy', 'Remy', 'Juno', 'Tre', 'Biscuit', 'Grizz', 'Lux', 'Dusty'];
const B = ['Beats', 'On The Track', 'Made It', 'Got Keys', 'Productions', 'Sound', '808s', 'Bangz', 'Music', 'Wavez', 'Labs', 'Cooks', 'Did It'];
export const TIERS = [
  { id: 'free',   name: 'Free type beats', price: [0, 0],         quality: [0.22, 0.42], minFans: 0 },
  { id: 'local',  name: 'Local',           price: [40, 220],      quality: [0.45, 0.68], minFans: 0 },
  { id: 'rising', name: 'Rising',          price: [400, 1500],    quality: [0.62, 0.8],  minFans: 2_000 },
  { id: 'big',    name: 'Established',     price: [3000, 15000],  quality: [0.78, 0.9],  minFans: 50_000 },
  { id: 'star',   name: 'Superstar',       price: [25000, 150000], quality: [0.88, 0.98], minFans: 1_000_000 },
];
const RAP = GENRES.map((g) => g[0]);

export function producerRoster(cityId) {
  const r = new Rng('rapperman-world-v1:producers:' + cityId);
  const used = new Set(), list = [];
  const plan = ['local', 'local', 'local', 'local', 'rising', 'rising', 'rising', 'big', 'big', 'star', 'star'];
  plan.forEach((tier, i) => {
    let name; do { name = r.chance(0.3) ? `${r.pick(A)} ${r.pick(A)}` : `${r.pick(A)} ${r.pick(B)}`; } while (used.has(name)); used.add(name);
    const T = TIERS.find((t) => t.id === tier);
    const spec = [r.pick(RAP)]; if (r.chance(0.7)) { let g; do g = r.pick(RAP); while (g === spec[0]); spec.push(g); }
    list.push({ id: `${cityId}:p${i}`, name, tier, specialties: spec, price: Math.round(r.float(...T.price) / 10) * 10, quality: r.float(...T.quality), minFans: T.minFans, rep: Math.round(r.float(30, 70) + TIERS.indexOf(T) * 8) });
  });
  return list;
}
function beatTitle(r) { return `${r.pick(['Midnight', 'Cold', 'Gold', 'Purple', 'Velvet', 'Glass', 'Smoke', 'Neon', 'Concrete', 'Candy', 'Holy', 'Lost', 'Heavy', 'Sweet', 'Wild', 'Blue'])} ${r.pick(['Rain', 'Drive', 'Season', 'Paint', 'Dreams', 'Block', 'Hour', 'Prayer', 'Wave', 'Engine', 'Mirror', 'Riot', 'Bounce', 'Static', 'Ride', 'Lights'])}`; }
export function makeBeat(r, producer, genre, mood, bpm, quality, price) {
  const st = STYLES[genre]; bpm = bpm || r.int(st.bpm[0], st.bpm[1]);
  return { id: `b${Math.floor(r.next() * 1e9).toString(36)}`, seed: Math.floor(r.next() * 1e9), name: beatTitle(r), producerId: producer.id, producer: producer.name, genre, mood: mood || r.pick(['dark', 'hype', 'chill', 'sad', 'happy', 'aggressive']), bpm, quality: Math.round(quality * 100) / 100, price };
}
// This week's beats from a producer (stable for the week).
export function weeklyBeats(producer, week, discount = 0) {
  const r = new Rng(`${producer.id}:w${week}`);
  return Array.from({ length: 3 }, () => makeBeat(r, producer, r.chance(0.75) ? r.pick(producer.specialties) : r.pick(RAP), null, null, Math.min(0.99, producer.quality + r.float(-0.06, 0.05)), Math.round(producer.price * r.float(0.85, 1.2) * (1 - discount) / 5) * 5));
}
// Free type beats: anyone can use them, so they're lower quality and reach a bit fewer people.
export function freeBeats(week, genre) {
  const p = { id: 'free', name: 'Free type beat', quality: 0.32 }, r = new Rng('free:w' + week);
  return Array.from({ length: 6 }, (_, i) => makeBeat(r, p, i < 3 && genre ? genre : r.pick(RAP), null, null, r.float(0.22, 0.42), 0));
}
// A custom beat in your genre/mood/tempo costs 60% more and is slightly better (made for you).
export function customBeat(producer, genre, mood, bpm, n, discount = 0) {
  const r = new Rng(`${producer.id}:custom:${genre}:${mood}:${bpm}:${n}`);
  const spec = producer.specialties.includes(genre) ? 0.04 : -0.05;
  return makeBeat(r, producer, genre, mood, bpm, Math.min(0.99, producer.quality + 0.03 + spec + r.float(-0.03, 0.03)), Math.round(producer.price * 1.6 * (1 - discount) / 5) * 5);
}
