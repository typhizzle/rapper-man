// Vehicle catalogue. Fictional models. Speeds in m/s (top), accel in m/s², handling = turn grip 0..1.
// body: shape used by the 3D model builder (world/vehicle.js).
export const CATEGORIES = {
  starter: 'Affordable starter', used: 'Used', sports: 'Sports', luxury: 'Luxury', suv: 'SUV', truck: 'Truck', super: 'Supercar',
};
export const MODELS = [
  // Starter
  { id: 'pebble',    name: 'Hatchling Pebble',   cat: 'starter', body: 'hatch',  price: 14_500,  top: 41, accel: 5.0, handling: 0.62, brake: 9,  tank: 40, burn: 6.5, weekly: 35,  seats: 4 },
  { id: 'civvy',     name: 'Meridian Civvy',     cat: 'starter', body: 'sedan',  price: 19_800,  top: 47, accel: 5.8, handling: 0.66, brake: 10, tank: 50, burn: 7,   weekly: 42,  seats: 5 },
  { id: 'boxer',     name: 'Lumen Boxer',        cat: 'starter', body: 'hatch',  price: 17_200,  top: 44, accel: 5.4, handling: 0.6,  brake: 9,  tank: 45, burn: 6.8, weekly: 38,  seats: 5 },
  // Sports
  { id: 'viper',     name: 'Strada Viper GT',    cat: 'sports',  body: 'sports', price: 68_000,  top: 72, accel: 10.5, handling: 0.82, brake: 14, tank: 60, burn: 11, weekly: 160, seats: 2 },
  { id: 'blaze',     name: 'Kinetic Blaze',      cat: 'sports',  body: 'sports', price: 54_000,  top: 66, accel: 9.4, handling: 0.8,  brake: 13, tank: 55, burn: 10, weekly: 130, seats: 2 },
  { id: 'muscle',    name: 'Ironclad Muscle 6.4', cat: 'sports', body: 'muscle', price: 46_000,  top: 68, accel: 9.8, handling: 0.64, brake: 11, tank: 70, burn: 14, weekly: 120, seats: 4 },
  // Luxury
  { id: 'regent',    name: 'Regent Sovereign',      cat: 'luxury',  body: 'sedan',  price: 118_000, top: 69, accel: 8.6, handling: 0.74, brake: 13, tank: 80, burn: 11, weekly: 260, seats: 5 },
  { id: 'monarch',   name: 'Monarch Regalia',    cat: 'luxury',  body: 'limo',   price: 465_000, top: 66, accel: 7.8, handling: 0.66, brake: 12, tank: 100, burn: 16, weekly: 900, seats: 5 },
  { id: 'cabrio',    name: 'Azure Cabriolet',    cat: 'luxury',  body: 'coupe',  price: 192_000, top: 72, accel: 9.2, handling: 0.78, brake: 13, tank: 75, burn: 12, weekly: 380, seats: 4 },
  // SUV
  { id: 'trailhawk', name: 'Summit Ridgeback',   cat: 'suv',     body: 'suv',    price: 41_000,  top: 52, accel: 6.4, handling: 0.58, brake: 10, tank: 70, burn: 11, weekly: 90,  seats: 7 },
  { id: 'escalade',  name: 'Bastion Grande',     cat: 'suv',     body: 'suv',    price: 98_000,  top: 58, accel: 7.2, handling: 0.6,  brake: 11, tank: 90, burn: 14, weekly: 210, seats: 7 },
  { id: 'gwagon',    name: 'Fortress Bunker',    cat: 'suv',     body: 'boxsuv', price: 152_000, top: 61, accel: 8.0, handling: 0.57, brake: 12, tank: 100, burn: 17, weekly: 320, seats: 5 },
  // Trucks
  { id: 'workvan',   name: 'Company delivery van', cat: 'work', body: 'van', price: 0, top: 40, accel: 4.6, handling: 0.5, brake: 9, tank: 80, burn: 11, weekly: 0, seats: 2 },   // lent for delivery shifts, never sold
  { id: 'hauler',    name: 'Workhorse Hauler',   cat: 'truck',   body: 'truck',  price: 38_000,  top: 50, accel: 6.0, handling: 0.52, brake: 10, tank: 90, burn: 14, weekly: 80,  seats: 3 },
  { id: 'raptor',    name: 'Desert Scorpion XL',  cat: 'truck',   body: 'truck',  price: 79_000,  top: 58, accel: 7.6, handling: 0.56, brake: 11, tank: 110, burn: 17, weekly: 170, seats: 5 },
  // Supercars
  { id: 'zenith',    name: 'Zenith Vortex',      cat: 'super',   body: 'super',  price: 340_000, top: 88, accel: 13.5, handling: 0.9, brake: 17, tank: 70, burn: 16, weekly: 800, seats: 2 },
  { id: 'aurum',     name: 'Aurum Spectre',      cat: 'super',   body: 'super',  price: 2_100_000, top: 98, accel: 15.5, handling: 0.93, brake: 19, tank: 80, burn: 20, weekly: 3400, seats: 2 },
  { id: 'tempest',   name: 'Tempest Furia',      cat: 'super',   body: 'super',  price: 520_000, top: 91, accel: 14.0, handling: 0.88, brake: 18, tank: 75, burn: 17, weekly: 1100, seats: 2 },
];
export const model = (id) => MODELS.find((m) => m.id === id);
// Which dealer sells what: the luxury district has the new-car showroom; the hood lot sells used.
export const DEALERS = {
  luxury: { name: 'Luxury Motors', cats: ['starter', 'sports', 'luxury', 'suv', 'truck', 'super'] },
  used: { name: 'Second Chance Auto', used: true, cats: ['starter', 'sports', 'luxury', 'suv', 'truck'] },
};
export const PAINTS = [
  ['#c8102e', 'Candy red'], ['#111111', 'Gloss black'], ['#f6efe6', 'Pearl white'], ['#2f5fd0', 'Royal blue'], ['#9aa3ad', 'Silver'],
  ['#2e8b57', 'Racing green'], ['#f2a20c', 'Sunburst'], ['#5b3b6b', 'Grape candy'], ['#ff3fa4', 'Hot pink'], ['#20c7c0', 'Teal'], ['#d4af37', 'Gold flake'],
];
// Custom shop: each mod has a price and what it does (performance mods change handling/speed).
export const MODS = {
  paint:    { name: 'Paint job', cost: 1_800 },
  rims:     { name: 'Custom rims', cost: 2_400, opts: [['#d9d9d9', 'Chrome'], ['#111111', 'Black'], ['#d4af37', 'Gold'], ['#c8102e', 'Red']] },
  swangas:  { name: 'Swangas (Houston elbows)', cost: 6_500, note: 'Poking wire wheels: slab culture. Slightly worse handling, big respect in Houston.' },
  tint:     { name: 'Window tint', cost: 450 },
  engine:   { name: 'Engine tune', cost: 7_500, note: '+8% top speed, +10% acceleration' },
  tires:    { name: 'Performance tires', cost: 3_200, note: '+10% grip' },
  neon:     { name: 'Underglow', cost: 1_200, opts: [['#ff3fa4', 'Pink'], ['#3ad1ff', 'Blue'], ['#7cff6b', 'Green'], ['#ffd23f', 'Gold']] },
  lowered:  { name: 'Lowered suspension', cost: 2_200, note: '+5% grip' },
};
export const FUEL_PRICE = 1.05;   // per litre
// Garage spots by home type: how many cars you can keep without paying for storage.
export const GARAGE = { apartment: 1, studioapt: 1, hoodhouse: 2, suburban: 2, condo: 1, house: 2, bighouse: 3, penthouse: 2, mansion: 6, estate: 10 };
export const STORAGE_WEEKLY = 60;   // per car over your garage space
