// Fictional record labels. Majors offer big advances and promotion but take most of the money and
// often own your masters; independents give better splits and control with smaller budgets.
//   size: 'major' | 'mid' | 'indie'
//   minListeners: monthly listeners an artist needs before this label pays attention
//   royalty: [low, high] artist share of streaming income the label usually offers
//   promo: how much the label multiplies a release's promotion
//   genres: which genres the label signs (empty = all)
export const LABELS = [
  { id: 'monolith', name: 'Monolith Music Group', size: 'major', minListeners: 150_000, royalty: [0.14, 0.2], promo: 2.6, masters: 'label', genres: [] },
  { id: 'paragon', name: 'Paragon Records', size: 'major', minListeners: 150_000, royalty: [0.15, 0.22], promo: 2.4, masters: 'label', genres: [] },
  { id: 'northstar', name: 'Northstar Entertainment', size: 'major', minListeners: 200_000, royalty: [0.16, 0.22], promo: 2.5, masters: 'label', genres: [] },
  { id: 'basementgold', name: 'Basement Gold Records', size: 'mid', minListeners: 20_000, royalty: [0.25, 0.35], promo: 1.7, masters: 'shared', genres: ['trap', 'drill', 'mumble', 'melodic', 'southern'] },
  { id: 'syrup', name: 'Third Coast Syrup Records', size: 'mid', minListeners: 15_000, royalty: [0.28, 0.38], promo: 1.6, masters: 'shared', genres: ['slab', 'southern', 'trap'] },
  { id: 'peachstate', name: 'Peach State Sound', size: 'mid', minListeners: 20_000, royalty: [0.25, 0.35], promo: 1.7, masters: 'shared', genres: ['trap', 'twerk', 'southern', 'melodic', 'pop'] },
  { id: 'bricktown', name: 'Bricktown Records', size: 'mid', minListeners: 20_000, royalty: [0.25, 0.34], promo: 1.65, masters: 'shared', genres: ['drill', 'oldschool', 'lyricist'] },
  { id: 'sunsetledger', name: 'Sunset Ledger', size: 'mid', minListeners: 25_000, royalty: [0.24, 0.33], promo: 1.75, masters: 'shared', genres: ['melodic', 'pop', 'emo', 'pop_music', 'rnb'] },
  { id: 'velvetrope', name: 'Velvet Rope Recordings', size: 'mid', minListeners: 30_000, royalty: [0.24, 0.32], promo: 1.8, masters: 'shared', genres: ['rnb', 'pop_music', 'twerk', 'melodic'] },
  { id: 'gravelroad', name: 'Gravel Road Music', size: 'mid', minListeners: 20_000, royalty: [0.26, 0.35], promo: 1.7, masters: 'shared', genres: ['country', 'rock'] },
  { id: 'pulsetheory', name: 'Pulse Theory', size: 'mid', minListeners: 20_000, royalty: [0.27, 0.36], promo: 1.6, masters: 'shared', genres: ['electronic', 'pop_music'] },
  { id: 'higherground', name: 'Higher Ground Gospel', size: 'mid', minListeners: 10_000, royalty: [0.3, 0.4], promo: 1.5, masters: 'shared', genres: ['gospel', 'christian'] },
  { id: 'corneroffice', name: 'Corner Office Indie', size: 'indie', minListeners: 2_000, royalty: [0.45, 0.6], promo: 1.3, masters: 'artist', genres: [] },
  { id: 'lofiloft', name: 'Lo-Fi Loft', size: 'indie', minListeners: 2_000, royalty: [0.5, 0.6], promo: 1.25, masters: 'artist', genres: ['lyricist', 'oldschool', 'emo', 'melodic'] },
  { id: 'memeteam', name: 'Meme Team Records', size: 'indie', minListeners: 1_500, royalty: [0.45, 0.6], promo: 1.3, masters: 'artist', genres: ['meme', 'pop', 'twerk'] },
  { id: 'garagestatic', name: 'Garage Static', size: 'indie', minListeners: 2_000, royalty: [0.5, 0.6], promo: 1.25, masters: 'artist', genres: ['rock', 'electronic'] },
];
export const label = (id) => LABELS.find((l) => l.id === id);
export const MASTERS = { label: 'Label owns your masters', shared: 'Masters split 50/50', artist: 'You keep your masters' };
