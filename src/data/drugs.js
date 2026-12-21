// Fictional substance mechanics (owner's spec). Numbers are game balance, not real-world effects or dosing.
// high: minutes the effect lasts · addict: addiction gained per use (0..100) · health: health lost per use
// · od: overdose chance per use when tolerance is low (scaled by use in the last day)
// · energy/hunger: immediate need changes · creativity: lyric-writing bonus while high (can be negative)
// · stage: performance bonus/penalty while high · price: street price
export const DRUGS = {
  weed:    { id: 'weed',    name: 'Marijuana', price: 25,  high: 180, addict: 1.5, health: 0.3, od: 0,     energy: -6,  hunger: -18, creativity: 4,  stage: -2,  tint: [0.25, 0.9, 0.35], label: 'relaxed' },
  lean:    { id: 'lean',    name: 'Lean',      price: 60,  high: 240, addict: 6,   health: 1.5, od: 0.004, energy: -15, hunger: 0,   creativity: 2,  stage: -6,  tint: [0.6, 0.25, 0.9],  label: 'slowed down' },
  perc:    { id: 'perc',    name: 'Percocet',  price: 30,  high: 240, addict: 8,   health: 1.2, od: 0.006, energy: -8,  hunger: 0,   creativity: 0,  stage: -4,  tint: [0.9, 0.75, 0.4],  label: 'numb' },
  xan:     { id: 'xan',     name: 'Xanax',     price: 15,  high: 300, addict: 7,   health: 1.0, od: 0.004, energy: -20, hunger: 0,   creativity: -4, stage: -8,  tint: [0.4, 0.6, 0.9],   label: 'zoned out' },
  molly:   { id: 'molly',   name: 'Ecstasy',   price: 40,  high: 240, addict: 4,   health: 2.0, od: 0.003, energy: 25,  hunger: 0,   creativity: 3,  stage: 6,   tint: [1.0, 0.3, 0.75],  label: 'euphoric' },
  coke:    { id: 'coke',    name: 'Cocaine',   price: 90,  high: 60,  addict: 10,  health: 2.5, od: 0.008, energy: 30,  hunger: 10,  creativity: 1,  stage: 4,   tint: [0.95, 0.95, 1.0], label: 'wired' },
  crack:   { id: 'crack',   name: 'Crack',     price: 20,  high: 25,  addict: 18,  health: 4.5, od: 0.012, energy: 30,  hunger: 15,  creativity: -2, stage: -4,  tint: [1.0, 0.85, 0.5],  label: 'jittery' },
};
export const DRUG_ORDER = ['weed', 'lean', 'perc', 'xan', 'molly', 'coke', 'crack'];
export const REHAB = { cost: 18_000, days: 28 };
