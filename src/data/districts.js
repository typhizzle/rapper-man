// District layout of the reusable map: an 8x8 grid of city blocks.
// H = hood, D = downtown, S = suburbs, I = industrial, E = entertainment, L = luxury
export const GRID = [
  'LLLSSSSS',
  'LLLSSSSS',
  'LLDDDEEE',
  'HHDDDEEE',
  'HHDDDEEE',
  'HHHHIIEE',
  'HHHHIIII',
  'HHHHIIII',
];
export const CODE = { H: 'hood', D: 'downtown', S: 'suburbs', I: 'industrial', E: 'entertainment', L: 'luxury' };
export const DISTRICT_INFO = {
  hood:          { label: 'The Hood',               blurb: 'Affordable apartments, corner stores, small studios, local venues.' },
  downtown:      { label: 'Downtown',               blurb: 'Skyscrapers, offices, record-label towers, restaurants, clubs.' },
  suburbs:       { label: 'Suburbs',                blurb: 'Family homes, parks, shopping, small businesses.' },
  industrial:    { label: 'Industrial District',    blurb: 'Warehouses, underground venues, cheap recording spaces.' },
  entertainment: { label: 'Entertainment District', blurb: 'Nightclubs, concert venues, studios, bars, restaurants.' },
  luxury:        { label: 'Luxury District',        blurb: 'Mansions, celebrity homes, luxury stores and dealerships.' },
};
export const BLOCK = 72;   // block size in metres
export const ROAD = 16;    // road width
export const PITCH = BLOCK + ROAD;
export const N = 8;
export const SIZE = N * PITCH + ROAD; // total map size
// Centre of block (bx, bz) in world coordinates. The map is centred on the origin.
export function blockCenter(bx, bz) { const o = -SIZE / 2 + ROAD + BLOCK / 2; return { x: o + bx * PITCH, z: o + bz * PITCH }; }
export function districtAt(x, z) {
  const o = -SIZE / 2 + ROAD / 2;
  const bx = Math.max(0, Math.min(N - 1, Math.floor((x - o) / PITCH)));
  const bz = Math.max(0, Math.min(N - 1, Math.floor((z - o) / PITCH)));
  return CODE[GRID[bz][bx]];
}
