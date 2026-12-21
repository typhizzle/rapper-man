// The single save-able game state. Every system reads/writes here so save/load captures everything.
export const SAVE_VERSION = 1;

export function defaultAppearance() {
  return {
    gender: 'male', skin: '#8d5524', height: 178, build: 'average',
    faceWidth: 0.5, jaw: 0.5, eyeSize: 0.5, eyeColor: '#3b2414', nose: 0.5, lips: 0.5, brows: 0.5,
    hair: 'fade', hairColor: '#1b1410', facialHair: 'none',
    top: 'tee', topColor: '#f6efe6', bottom: 'jeans', bottomColor: '#2f3f5c', shoes: 'sneakers', shoeColor: '#ffffff',
    tattooArms: 'none', tattooNeck: false, tattooFace: false,
    pierceEars: false, pierceNose: false, pierceBrow: false, pierceLip: false,
    chain: 'none', watch: false, rings: false, grill: false,
    hat: 'none', hatColor: '#111111', glasses: 'none',
  };
}

export function newGameState(profile) {
  return {
    version: SAVE_VERSION,
    createdAt: Date.now(),
    savedAt: 0,
    worldSeed: Math.floor(Math.random() * 2 ** 31), // fixes per-save things like the roster list order
    player: {
      artistName: profile.artistName,
      age: profile.age,
      personality: profile.personality,
      voice: profile.voice || 'buttery',
      voiceRate: Number(profile.voiceRate) || 1,
      voiceGender: profile.voiceGender || (profile.appearance && profile.appearance.gender === 'female' ? 'female' : 'male'),
      genre: profile.genre,
      appearance: profile.appearance,
      location: 'interior:home',       // 'city' or 'interior:<id>'
      pos: null,                        // filled in by world on first spawn
      rotY: 0,
      cityPos: null,                    // last outdoor position, used when leaving an interior
      health: 100,                      // shootouts (Phase 6). Player is very hard to kill; death is permanent for the slot
      alive: true,
      causeOfDeath: null,
    },
    cityId: profile.cityId,
    home: { type: profile.homeType },
    finances: { cash: profile.cash, ledger: [{ day: 0, label: 'Starting savings', amount: profile.cash }], rentPaidThroughWeek: 0 },
    needs: { energy: 100, hunger: 85 },
    calendar: { minutes: 9 * 60 },     // minutes since day 0 00:00; starts 9:00am
    contacts: {},                       // citizenId -> { name, district, talks, friendship, firstMetDay, lastTalkDay, notes[] }
    stats: { metersWalked: 0, taxiRides: 0 },
    inventory: { snacks: 0, meals: 0, drinks: 0 },
    crime: { record: [], heat: 0, prison: null }, // Phase 6. record: [{day, crime, district}]; prison: {sinceDay, releaseDay, facility}
    job: null,                          // { id, hiredDay, shifts, goodShifts, rating, level, lastShiftDay, earned, task? }
    settings: { quality: 'auto', invertY: false, sensitivity: 1 },
  };
}

// Keep old saves loading: add missing keys with safe defaults, never drop data.
export function migrate(s) {
  if (!s || typeof s !== 'object' || !s.player) return null;
  const base = newGameState({ artistName: s.player.artistName || 'Unknown', age: s.player.age || 18, personality: s.player.personality || 'hustler', genre: s.player.genre || 'trap', appearance: defaultAppearance(), cityId: s.cityId || 'houston', homeType: (s.home && s.home.type) || 'apartment', cash: 0 });
  const fill = (dst, src) => { for (const k in src) { if (dst[k] === undefined) dst[k] = src[k]; else if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) && dst[k] && typeof dst[k] === 'object') fill(dst[k], src[k]); } };
  fill(s, base);
  s.player.appearance = Object.assign(defaultAppearance(), s.player.appearance || {});
  s.version = SAVE_VERSION;
  return s;
}

export const game = { state: null };
