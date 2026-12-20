// Rapper Level (1-100): an overall rating that sums up a whole career: releases, how they
// performed, fans, concerts, videos and events. The player starts at level 1 and only the player
// can reach 100. NPC levels come from their career standing (industry.js -> npcLevel).
//
// Owner's pacing guide, for someone who ONLY records and releases average-performing songs:
//   1 -> 40: about 15 songs      40 -> 65: about 30 more    65 -> 80: about 40 more
//   80 -> 85: about 60 more      85 -> 90: about 70 more    90 -> 95: about 100 more
//   95 -> 96 (GOAT range): about 30 more, then 99 and the player-only 100 take steady greatness.
// An average song is worth about 1 XP; better-performing songs are worth more, flops less, and
// concerts, music videos and events add XP on top, so a well-rounded career levels faster.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';

export const MAX_LEVEL = 100, NPC_MAX = 99;
const ANCHORS = [[1, 0], [40, 15], [65, 45], [80, 85], [85, 145], [90, 215], [95, 315], [96, 345], [99, 420], [100, 520]];

export function levelFromXp(xp) {
  if (xp <= 0) return 1;
  for (let i = 1; i < ANCHORS.length; i++) {
    const [l1, x1] = ANCHORS[i], [l0, x0] = ANCHORS[i - 1];
    if (xp < x1) return Math.floor(l0 + (l1 - l0) * (xp - x0) / (x1 - x0));
  }
  return MAX_LEVEL;
}
export function xpForLevel(level) {
  if (level <= 1) return 0;
  for (let i = 1; i < ANCHORS.length; i++) {
    const [l1, x1] = ANCHORS[i], [l0, x0] = ANCHORS[i - 1];
    if (level <= l1) return x0 + (x1 - x0) * (level - l0) / (l1 - l0);
  }
  return ANCHORS[ANCHORS.length - 1][1];
}
export function ensureLevel(s = game.state) {
  const c = s.career;
  if (c.xp == null) c.xp = 0;
  if (c.level == null) c.level = levelFromXp(c.xp);
  if (!c.xpLog) c.xpLog = [];
  return c;
}
export const level = (s = game.state) => ensureLevel(s).level;
export function progress(s = game.state) {
  const c = ensureLevel(s); if (c.level >= MAX_LEVEL) return { level: c.level, pct: 1, toNext: 0 };
  const a = xpForLevel(c.level), b = xpForLevel(c.level + 1);
  return { level: c.level, pct: Math.max(0, Math.min(1, (c.xp - a) / (b - a))), toNext: Math.max(0, b - c.xp) };
}
// Add XP. Returns the number of levels gained.
export function addXp(amount, why, s = game.state) {
  const c = ensureLevel(s); if (!(amount > 0)) return 0;
  const before = c.level;
  c.xp += amount; c.level = levelFromXp(c.xp);
  c.xpLog.push({ why, xp: Math.round(amount * 100) / 100 }); if (c.xpLog.length > 30) c.xpLog.shift();
  if (c.level > before) bus.emit('toast', `Rapper Level up! You're now level ${c.level}.`);
  return c.level - before;
}
// Streams multiplier: a higher-rated artist gets taken more seriously by listeners and playlists.
export const levelReach = (s = game.state) => 1 + (level(s) - 1) / 400;

// A released song: a small part of its XP comes on release; the rest a month later, scaled by how
// it actually performed (its trajectory, quality and how it did against your previous songs).
export const SONG_XP_NOW = 0.35;
export function songPerformanceXp(x, priorAvg) {
  const st = x.stats; if (!st) return 0;
  const traj = { flop: -0.35, normal: 0, slowburn: 0.15, resurgence: 0.1, hit: 0.6, viral: 0.9 }[st.traj] || 0;
  const vsAvg = priorAvg > 0 ? Math.max(-0.3, Math.min(0.6, Math.log10(Math.max(1, st.month1) / priorAvg) * 0.5)) : 0;
  const perf = Math.max(0.25, Math.min(2.6, 0.35 + 1.15 * (x.quality || 0.5) + traj + vsAvg));
  return (1 - SONG_XP_NOW) * perf;
}
