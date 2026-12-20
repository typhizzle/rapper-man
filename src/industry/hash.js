// Fast integer hashing for the artist population. No strings, no allocation: a 12.56M-artist
// scan calls these tens of millions of times, so they must stay cheap and deterministic.
export function h32(a, b = 0, c = 0, d = 0) {
  let h = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B);
  h = Math.imul(h ^ (h >>> 13) ^ b, 0xC2B2AE35);
  h = Math.imul(h ^ (h >>> 16) ^ c, 0x27D4EB2F);
  h = Math.imul(h ^ (h >>> 15) ^ d, 0x165667B1);
  h ^= h >>> 16;
  return h >>> 0;
}
// Uniform in [0, 1).
export const u01 = (a, b = 0, c = 0, d = 0) => h32(a, b, c, d) / 4294967296;
// Roughly standard normal (Irwin-Hall of 4 uniforms from one hash: cheap and smooth enough).
export function gauss(a, b = 0, c = 0, d = 0) {
  const h = h32(a, b, c, d), h2 = h32(h, 0x51ED27);
  const s = (h & 0xFFFF) + (h >>> 16) + (h2 & 0xFFFF) + (h2 >>> 16);
  return (s / 65535 - 2) * 1.7320508;   // variance of a sum of 4 U(0,1) is 1/3
}
export function strSeed(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
// Bijective scramble of [0, n): affine map with a multiplier coprime to n. Used so that
// consecutive ids don't get consecutive names, ranks or hometowns, while staying invertible.
export function coprimeMul(n, hint) {
  let m = (hint % n) || 1;
  const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
  while (gcd(m, n) !== 1) m++;
  return m;
}
export const scramble = (i, n, mul, add) => Number((BigInt(i) * BigInt(mul) + BigInt(add)) % BigInt(n));
// Same as scramble but safe in plain doubles while i*mul < 2^53.
export const scrambleFast = (i, n, mul, add) => (i * mul + add) % n;
