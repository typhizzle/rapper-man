// Fast travel: remembers which doors you've been through in each city (state.visited[cityId] = ['x,z', ...]).
import { game } from '../core/state.js';

const key = (it) => `${Math.round(it.x)},${Math.round(it.z)}`;
function list() {
  const s = game.state; if (!s.visited) s.visited = {};
  return s.visited[s.cityId] || (s.visited[s.cityId] = []);
}
export function markVisited(it) { const l = list(), k = key(it); if (!l.includes(k)) l.push(k); }
// Saves from before fast travel: places your career proves you've been to (your job, studios you recorded at).
export function seedVisited(doors) {
  const s = game.state; if (s.visited) return;
  const studios = new Set(((s.music && s.music.songs) || []).map((x) => x.recorded && x.recorded.studio).filter(Boolean));
  for (const it of doors) if ((it.target === 'studio' && studios.has(it.studio))) markVisited(it);
  list();
}
// Your own home and your current job always count; an old home stops counting once it isn't yours.
export function isVisited(it) {
  if (it.kind !== 'door') return false;
  if (it.target === 'home' || it.target === 'prop') { if (it.mine) return true; if (!it.owned) return false; }
  const j = game.state.job; if (it.target === 'work' && j && j.id === it.job) return true;
  return list().includes(key(it));
}
export const travelMinutes = (dist) => Math.max(2, Math.round(dist / 60));
