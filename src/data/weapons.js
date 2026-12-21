// Weapons (fictional makes). dmg = damage per hit to a normal person (100 hp). Player shots are
// stronger than enemy shots and enemies miss more: owner's rule, "very hard to kill your person,
// easier for you to kill them".
export const WEAPONS = {
  fists:    { id: 'fists',    name: 'Fists',               kind: 'melee',   price: 0,     dmg: 22, rate: 2.2, range: 1.7, mag: 0,  spread: 0,     auto: false },
  pistol:   { id: 'pistol',   name: 'Kestrel 9 pistol',    kind: 'pistol',  price: 650,   dmg: 34, rate: 4.0, range: 45,  mag: 15, spread: 0.018, auto: false, ammoPrice: 28, ammoPack: 50 },
  revolver: { id: 'revolver', name: 'Bulldog .44 revolver', kind: 'pistol', price: 1100,  dmg: 62, rate: 1.6, range: 50,  mag: 6,  spread: 0.012, auto: false, ammoPrice: 35, ammoPack: 36 },
  smg:      { id: 'smg',      name: 'Viper compact SMG',   kind: 'smg',     price: 2400,  dmg: 21, rate: 11,  range: 35,  mag: 30, spread: 0.045, auto: true,  ammoPrice: 40, ammoPack: 90 },
  shotgun:  { id: 'shotgun',  name: 'Breaker pump shotgun', kind: 'shotgun', price: 1500, dmg: 16, pellets: 8, rate: 1.1, range: 22, mag: 6, spread: 0.09, auto: false, ammoPrice: 30, ammoPack: 24 },
  rifle:    { id: 'rifle',    name: 'Ranger AR rifle',     kind: 'rifle',   price: 3900,  dmg: 40, rate: 7.5, range: 80,  mag: 30, spread: 0.014, auto: true,  ammoPrice: 55, ammoPack: 90 },
};
export const ARMOR = { id: 'vest', name: 'Body armor vest', price: 900, points: 100 };
export const GUN_ORDER = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle'];
// Legal purchase: 21+, no felony. The back-room seller in the hood skips the check (illegal, +40% price).
export const STREET_MARKUP = 1.4;
