// City residents: a deterministic pool per city, so the same person (id) always has the same name and look.
import { Rng } from '../core/rng.js';
import { FIRST_M, FIRST_F, LAST, JOBS } from '../data/names.js';
import { SKINS, HAIR_COLORS, CLOTH_COLORS, EYE_COLORS } from '../data/options.js';
import { defaultAppearance } from '../core/state.js';

export const DISTRICT_ORDER = ['hood', 'downtown', 'suburbs', 'industrial', 'entertainment', 'luxury'];
export const PER_DISTRICT = 400;
const PERS = ['friendly', 'grumpy', 'shy', 'chatty', 'skeptical', 'hype'];

export function citizen(cityId, id) {
  const r = new Rng(cityId + ':citizen:' + id);
  const district = DISTRICT_ORDER[Math.floor(id / PER_DISTRICT) % DISTRICT_ORDER.length];
  const g = r.chance(0.5) ? 'male' : 'female';
  const first = r.pick(g === 'male' ? FIRST_M : FIRST_F), last = r.pick(LAST);
  const a = defaultAppearance();
  Object.assign(a, {
    gender: g, skin: r.pick(SKINS), height: g === 'male' ? r.int(165, 195) : r.int(155, 182), build: r.pick(['slim', 'average', 'average', 'athletic', 'heavy']),
    faceWidth: r.next(), jaw: r.next(), eyeSize: r.next(), nose: r.next(), lips: r.next(), brows: r.next(), eyeColor: r.pick(EYE_COLORS),
    hair: r.pick(g === 'male' ? ['bald', 'buzz', 'fade', 'fade', 'afro', 'twists', 'dreads', 'braids'] : ['long', 'ponytail', 'bun', 'braids', 'afro', 'twists', 'long']),
    hairColor: r.chance(0.85) ? r.pick(HAIR_COLORS.slice(0, 6)) : r.pick(HAIR_COLORS),
    facialHair: g === 'male' ? r.pick(['none', 'none', 'stubble', 'mustache', 'goatee', 'beard']) : 'none',
    top: r.pick(['tee', 'tee', 'hoodie', 'jacket', 'tank', 'jersey']), topColor: r.pick(CLOTH_COLORS),
    bottom: r.pick(g === 'male' ? ['jeans', 'joggers', 'shorts', 'cargo'] : ['jeans', 'joggers', 'shorts', 'skirt']), bottomColor: r.pick(CLOTH_COLORS),
    shoes: r.pick(['sneakers', 'sneakers', 'hightops', 'boots', 'slides']), shoeColor: r.pick(['#ffffff', '#111111', '#c8102e', '#8b5a2b']),
    hat: r.chance(0.25) ? r.pick(['cap', 'backwards', 'beanie', 'bucket', 'durag']) : 'none', hatColor: r.pick(CLOTH_COLORS),
    glasses: r.chance(0.15) ? r.pick(['shades', 'clear']) : 'none',
    chain: district === 'luxury' && r.chance(0.4) ? r.pick(['thin', 'cuban', 'pendant']) : r.chance(0.1) ? 'thin' : 'none',
  });
  if (district === 'downtown' && r.chance(0.6)) Object.assign(a, { top: 'jacket', topColor: r.pick(['#111111', '#2f3f5c', '#555555']), bottom: 'jeans', bottomColor: '#222222', shoes: 'boots', shoeColor: '#111111' });
  return {
    id, district, name: `${first} ${last}`, firstName: first, gender: g, age: r.int(17, 68), job: r.pick(JOBS[district]),
    personality: r.pick(PERS), likesRap: r.next(), appearance: a,
  };
}
