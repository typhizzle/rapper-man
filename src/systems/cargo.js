// Packages in the back of the delivery van, with simple stacking physics (no DOM, no three.js, so it runs in tests).
// Boxes sit on the floor or on each other. A box dropped so its middle hangs past what's under it tips over the edge
// and leans on whatever is lower (or slides off if it would lean too far). You can only lift a box nothing rests on.
//
// A box: { id, num, area, dims:[w,h,d], m:[9] (90°-step rotation matrix, row-major), label (face 0..5: +x -x +y -y +z -z),
//          p:[x,y,z] centre, tilt: null | { axis:'x'|'z', a } (radians, about that world axis through the centre), on:[ids] }

export const BAY = { x0: -0.88, x1: 0.88, z0: -1.65, z1: 1.55, h: 1.55 };
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

// The 24 rotations that map the box's axes onto the world axes.
const ROTS = (() => {
  const out = [], perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const p of perms) for (let sg = 0; sg < 8; sg++) {
    const m = [0, 0, 0, 0, 0, 0, 0, 0, 0], s = [sg & 1 ? -1 : 1, sg & 2 ? -1 : 1, sg & 4 ? -1 : 1];
    for (let r = 0; r < 3; r++) m[r * 3 + p[r]] = s[r];
    const det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    if (det > 0) out.push(m);
  }
  return out;
})();
const mul = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
// Half sizes along the world axes for an untilted box.
export function ext(b) { const h = mul(b.m, [b.dims[0] / 2, b.dims[1] / 2, b.dims[2] / 2]); return h.map(Math.abs); }
// Which way the label faces in the world (before any tilt).
export const labelDir = (b) => mul(b.m, FACES[b.label]);
// Rotations that put the label on top (the box turns this way when you lift it).
// Which way is "up" in the label's text on each face (three.js BoxGeometry UV layout).
const TEX_UP = [[0, 1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0]];
// The rotation that puts the label on top with its text reading toward the back doors (where you stand).
export function labelUp(b) { return ROTS.find((m) => mul(m, FACES[b.label])[1] === 1 && mul(m, TEX_UP[b.label])[2] === -1); }

// The box's footprint on the floor and its highest point, tilt included.
export function bounds(b) {
  const e = ext(b);
  if (!b.tilt) return { x0: b.p[0] - e[0], x1: b.p[0] + e[0], z0: b.p[2] - e[2], z1: b.p[2] + e[2], top: b.p[1] + e[1] };
  // rotate the 4 corners of the box's cross-section in the tilt plane
  const ia = b.tilt.axis === 'z' ? 0 : 2, half = e[ia], c = Math.cos(b.tilt.a), s = Math.sin(b.tilt.a);
  let lo = Infinity, hi = -Infinity, top = -Infinity;
  for (const [u, v] of [[-half, -e[1]], [half, -e[1]], [half, e[1]], [-half, e[1]]]) {
    // rotation about z: x' = x c - y s, y' = x s + y c ; about x (in the z-y plane): z' = z c + y s, y' = -z s + y c
    const du = b.tilt.axis === 'z' ? u * c - v * s : u * c + v * s, dv = b.tilt.axis === 'z' ? u * s + v * c : -u * s + v * c;
    lo = Math.min(lo, du); hi = Math.max(hi, du); top = Math.max(top, b.p[1] + dv);
  }
  const r = { x0: b.p[0] - e[0], x1: b.p[0] + e[0], z0: b.p[2] - e[2], z1: b.p[2] + e[2], top };
  if (ia === 0) { r.x0 = b.p[0] + lo; r.x1 = b.p[0] + hi; } else { r.z0 = b.p[2] + lo; r.z1 = b.p[2] + hi; }
  return r;
}
// What another box can rest on: the full top of a flat box, or just a strip at the high edge of a leaning one.
function supportRect(o) {
  const r = bounds(o); if (!o.tilt) return r;
  const k = 0.16;   // leaning boxes are only "flat" near their peak
  if (o.tilt.axis === 'z') { const hiSide = o.tilt.a > 0 ? 'x0' : 'x1'; return hiSide === 'x0' ? { ...r, x1: r.x0 + k } : { ...r, x0: r.x1 - k }; }
  const hiSide = o.tilt.a > 0 ? 'z1' : 'z0'; return hiSide === 'z1' ? { ...r, z0: r.z1 - k } : { ...r, z1: r.z0 + k };
}
const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);

// Settle box b dropped above (x, z) among the others. Sets b.p, b.tilt and b.on. Returns { tipped, slid }.
export function place(boxes, b, x, z, depth = 0) {
  const e = ext(b);
  x = Math.max(BAY.x0 + e[0], Math.min(BAY.x1 - e[0], x)); z = Math.max(BAY.z0 + e[2], Math.min(BAY.z1 - e[2], z));
  const fx0 = x - e[0], fx1 = x + e[0], fz0 = z - e[2], fz1 = z + e[2];
  const others = boxes.filter((o) => o !== b && !o.held && !o.gone);
  const under = others.map((o) => ({ o, r: supportRect(o) })).filter(({ r }) => overlap(fx0, fx1, r.x0, r.x1) > 0.01 && overlap(fz0, fz1, r.z0, r.z1) > 0.01);
  const H = under.reduce((m, u) => Math.max(m, u.r.top), 0);
  b.tilt = null;
  // Landing on a leaning box: it rests along that box's slope (friction holds it) instead of passing through it.
  const slope = others.filter((o) => o.tilt).map((o) => ({ o, r: bounds(o) })).filter(({ r }) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && r.top > H - 0.02).sort((p, q) => q.r.top - p.r.top)[0];
  if (slope && depth < 3) {
    const o = slope.o, eo = ext(o), a = o.tilt.a, c = Math.cos(a), sn = Math.sin(a);
    const alongX = o.tilt.axis === 'z';
    const halfO = alongX ? eo[0] : eo[2], halfB = alongX ? e[0] : e[2];
    // o's local "along the slope" and "up" directions in the tilt plane (horizontal, vertical)
    const U = alongX ? [c, sn] : [c, -sn], N = alongX ? [-sn, c] : [sn, c];
    const along = Math.max(-(halfO - halfB * 0.5), Math.min(halfO - halfB * 0.5, ((alongX ? x : z) - (alongX ? o.p[0] : o.p[2])) / U[0]));
    const up = eo[1] + e[1];
    const h = (alongX ? o.p[0] : o.p[2]) + U[0] * along + N[0] * up, v = o.p[1] + U[1] * along + N[1] * up;
    b.p = alongX ? [h, v, z] : [x, v, h]; b.tilt = { axis: o.tilt.axis, a }; b.on = [o.id];
    return { tipped: true, slid: false };
  }
  if (H <= 0.001) { b.p = [x, e[1], z]; b.on = []; return { tipped: false, slid: depth > 0 }; }
  const sup = under.filter((u) => u.r.top >= H - 0.02);
  const rx0 = Math.max(fx0, Math.min(...sup.map((u) => u.r.x0))), rx1 = Math.min(fx1, Math.max(...sup.map((u) => u.r.x1)));
  const rz0 = Math.max(fz0, Math.min(...sup.map((u) => u.r.z0))), rz1 = Math.min(fz1, Math.max(...sup.map((u) => u.r.z1)));
  const m = 0.02, inX = x >= rx0 - m && x <= rx1 + m, inZ = z >= rz0 - m && z <= rz1 + m;
  b.on = sup.map((u) => u.o.id);
  if (inX && inZ) { b.p = [x, H + e[1], z]; return { tipped: false, slid: depth > 0 }; }
  // The middle hangs past the edge: tip over it toward the side with the most overhang.
  const ox = inX ? 0 : (x > rx1 ? (x - rx1) / e[0] : (rx0 - x) / e[0]), oz = inZ ? 0 : (z > rz1 ? (z - rz1) / e[2] : (rz0 - z) / e[2]);
  const axisX = ox >= oz;                     // overhang along x → rotate about z
  const side = axisX ? (x > rx1 ? 1 : -1) : (z > rz1 ? 1 : -1);
  const c = axisX ? x : z, half = axisX ? e[0] : e[2], piv = side > 0 ? (axisX ? rx1 : rz1) : (axisX ? rx0 : rz0);
  const farEdge = c + side * half, L = Math.abs(farEdge - piv);
  // what's below the overhanging part (floor or lower boxes)
  const lo = others.filter((o) => !sup.some((u) => u.o === o)).map((o) => ({ o, r: bounds(o) })).filter(({ r }) => {
    const a0 = Math.min(piv, farEdge), a1 = Math.max(piv, farEdge);
    return (axisX ? overlap(a0, a1, r.x0, r.x1) > 0.01 && overlap(fz0, fz1, r.z0, r.z1) > 0.01 : overlap(a0, a1, r.z0, r.z1) > 0.01 && overlap(fx0, fx1, r.x0, r.x1) > 0.01) && r.top < H - 0.02;
  });
  const Lh = lo.reduce((mx, u) => Math.max(mx, u.r.top), 0), dh = H - Lh;
  const ang = Math.atan2(dh, L), past = Math.abs(c - piv) / half;
  // Too steep, or mostly off the edge: it slides off and lands below.
  if (depth < 3 && (ang > 0.9 || past > 0.75)) {
    const nc = piv + side * (half + 0.006);
    const r = axisX ? place(boxes, b, nc, z, depth + 1) : place(boxes, b, x, nc, depth + 1);
    return { tipped: r.tipped, slid: true };
  }
  if (ang < 0.04) { b.p = [x, H + e[1], z]; return { tipped: false, slid: depth > 0 }; }
  // Lean: rotate the flat box about the pivot edge (at height H) until its far bottom edge reaches the lower surface.
  const theta = Math.min(ang, 0.85) * side;   // + leans toward +x / +z
  const du = c - piv, dv = e[1];               // centre relative to the pivot, before tipping
  const cs = Math.cos(theta), sn = Math.sin(theta);
  const nu = du * cs + dv * sn, nv = -du * sn + dv * cs;  // tipping down toward the overhang side
  if (axisX) { b.p = [piv + nu, H + nv, z]; b.tilt = { axis: 'z', a: -theta }; }
  else { b.p = [x, H + nv, piv + nu]; b.tilt = { axis: 'x', a: theta }; }
  b.on = [...b.on, ...lo.filter((u) => u.r.top >= Lh - 0.02).map((u) => u.o.id)];
  return { tipped: true, slid: depth > 0 };
}

// Can it be lifted? Not while another box rests on it.
export function onTop(boxes, b) {
  const rb = bounds(b);
  return boxes.filter((o) => { if (o === b || o.gone || o.held || !(o.on || []).includes(b.id)) return false;
    const r = bounds(o); return overlap(r.x0, r.x1, rb.x0, rb.x1) > 0.005 && overlap(r.z0, r.z1, rb.z0, rb.z1) > 0.005 && r.top > rb.top; });
}

// A fresh load: boxes of mixed sizes dropped into the bay one at a time, labels facing every which way.
let nextId = 1;
export function newBox(num, area, rnd = Math.random) {
  const sz = () => Math.round((0.28 + rnd() * 0.32) * 100) / 100;
  const b = { id: `b${Date.now().toString(36)}${nextId++}`, num, area, dims: [sz(), Math.round((0.22 + rnd() * 0.26) * 100) / 100, sz()], m: ROTS[Math.floor(rnd() * ROTS.length)], label: Math.floor(rnd() * 6), p: [0, 0, 0], tilt: null, on: [] };
  return b;
}
export function load(boxes, count, nums, areas, rnd = Math.random) {
  for (let i = 0; i < count; i++) {
    const b = newBox(nums[i], areas[i % areas.length], rnd); boxes.push(b);
    // lean toward the back of the bay so the doors stay clear-ish, stacking two or three high
    place(boxes, b, BAY.x0 + rnd() * (BAY.x1 - BAY.x0), BAY.z0 + rnd() * (BAY.z1 - BAY.z0 - 0.5));
  }
  return boxes;
}
export function freshNums(boxes, n, rnd = Math.random) {
  const used = new Set(boxes.map((b) => b.num)), out = [];
  while (out.length < n) { const k = 10 + Math.floor(rnd() * 90); if (!used.has(k)) { used.add(k); out.push(k); } }
  return out;
}
