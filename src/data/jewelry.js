// Prestige Jewelers stock. Buying jewelry adds to net worth (resale ~55%), boosts your image ("drip")
// and shows on your character. Expensive pieces draw attention in the hood (robbery risk).
export const JEWELRY = [
  { id: 'thin',     slot: 'chain', look: 'thin',    name: 'Gold rope chain',        price: 2_400,   drip: 3 },
  { id: 'silver',   slot: 'chain', look: 'silver',  name: 'Silver Cuban link',      price: 4_800,   drip: 4 },
  { id: 'cuban',    slot: 'chain', look: 'cuban',   name: '14k Miami Cuban link',   price: 18_000,  drip: 8 },
  { id: 'pendant',  slot: 'chain', look: 'pendant', name: 'Iced-out custom pendant', price: 85_000, drip: 16 },
  { id: 'watch1',   slot: 'watch', look: true,      name: 'Steel diver watch',      price: 6_500,   drip: 4 },
  { id: 'watch2',   slot: 'watch', look: true,      name: 'Iced presidential watch', price: 62_000, drip: 12 },
  { id: 'grill1',   slot: 'grill', look: 'gold',    name: 'Gold grill (bottom row)', price: 1_900,  drip: 3 },
  { id: 'grill2',   slot: 'grill', look: 'iced',    name: 'Diamond grill (full set)', price: 32_000, drip: 9 },
  { id: 'rings',    slot: 'rings', look: true,      name: 'Stacked gold rings',     price: 5_200,   drip: 3 },
  { id: 'studs',    slot: 'ears',  look: true,      name: 'Diamond studs',          price: 7_800,   drip: 3 },
];
export const RESALE = 0.55;
