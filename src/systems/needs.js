// Energy and hunger. They drain with game time; sleep and food restore them.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';

const clamp = (v) => Math.max(0, Math.min(100, v));
bus.on('minutes', ({ minutes }) => {
  const n = game.state.needs;
  n.hunger = clamp(n.hunger - minutes * (100 / (14 * 60)));            // empty after ~14 game hours
  n.energy = clamp(n.energy - minutes * (100 / (18 * 60)) * (n.hunger <= 0 ? 2 : 1));
  // locked up: the state serves meals and lights-out keeps you rested enough
  if (game.state.crime?.prison) { n.hunger = Math.max(n.hunger, 45); n.energy = Math.max(n.energy, 30); }
});
export function restore(kind, amt) { const n = game.state.needs; n[kind] = clamp(n[kind] + amt); }
export function sprintAllowed() { return game.state.needs.energy > 5; }
