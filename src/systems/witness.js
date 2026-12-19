// Witnesses and snitches (owner's rules). Used by the crime system (Phase 6).
// You only get caught if someone SEES the crime: every NPC with a clear line of sight is a witness,
// and police who see it always report. Whether a witness snitches is a fixed trait of that person
// (some people are snitches, some aren't), so the same person always behaves the same way.
import { Rng } from '../core/rng.js';

export const SNITCH_ODDS = {
  hood:  { ordinary: 0.005, murder: 0.15 },  // 0.5% of people / 15% for murder
  other: { ordinary: 0.07,  murder: 0.83 },  // everywhere else: 7% of people / 83% for murder
};

// A stable 0..1 number per person, from its own random stream (doesn't change anyone's looks).
export function snitchScore(cityId, citizenId) { return new Rng(cityId + ':snitch:' + citizenId).next(); }

// crime: 'ordinary' (fight, robbery, illegal deal...) or 'murder'.
// Anyone who would snitch on an ordinary crime would also snitch on a murder.
export function willSnitch(citizen, cityId, crime) {
  const odds = SNITCH_ODDS[citizen.district === 'hood' ? 'hood' : 'other'];
  return snitchScore(cityId, citizen.id) < (crime === 'murder' ? odds.murder : odds.ordinary);
}
