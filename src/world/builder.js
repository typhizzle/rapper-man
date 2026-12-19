// Merges thousands of axis-aligned boxes/prisms into one geometry per material (few draw calls, mobile friendly).
// Side faces get UVs in metres / cell size so a window texture tiles at real scale.
import * as THREE from 'three';

export class MeshBuilder {
  constructor(cellW = 4, cellH = 3.5) { this.p = []; this.n = []; this.uv = []; this.c = []; this.cw = cellW; this.ch = cellH; }
  quad(a, b, c, d, nrm, col, uvs) {
    const P = this.p, N = this.n, U = this.uv, C = this.c;
    for (const [v, t] of [[a, uvs[0]], [b, uvs[1]], [c, uvs[2]], [a, uvs[0]], [c, uvs[2]], [d, uvs[3]]]) {
      P.push(v[0], v[1], v[2]); N.push(nrm[0], nrm[1], nrm[2]); U.push(t[0], t[1]); C.push(col.r, col.g, col.b);
    }
  }
  // Box from (x0,y0,z0) to (x1,y1,z1). sides: which side faces get the tiled texture UVs; top/bottom use a flat corner UV.
  box(x0, y0, z0, x1, y1, z1, color, { tiled = true, noBottom = true, uvOffset = 0 } = {}) {
    const col = color instanceof THREE.Color ? color : new THREE.Color(color);
    const cw = this.cw, ch = this.ch, flat = [[0.01, 0.99], [0.01, 0.99], [0.01, 0.99], [0.01, 0.99]];
    const side = (len, h) => tiled ? [[uvOffset, y0 / ch], [uvOffset + len / cw, y0 / ch], [uvOffset + len / cw, (y0 + h) / ch], [uvOffset, (y0 + h) / ch]] : flat;
    const h = y1 - y0, w = x1 - x0, d = z1 - z0;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, side(w, h));   // +z
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, side(w, h));  // -z
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, side(d, h));   // +x
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, side(d, h));  // -x
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col, flat);          // top
    if (!noBottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, flat);
  }
  // Gable roof along x (ridge parallel to x) or along z.
  gable(x0, y0, z0, x1, z1, rise, color, alongX = true) {
    const col = new THREE.Color(color), flat = [[0.01, 0.99], [0.01, 0.99], [0.01, 0.99], [0.01, 0.99]];
    const y1 = y0 + rise;
    if (alongX) {
      const zm = (z0 + z1) / 2, sl = Math.hypot(rise, (z1 - z0) / 2);
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, zm], [x0, y1, zm], [0, (z1 - z0) / 2 / sl, rise / sl], col, flat);
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, zm], [x1, y1, zm], [0, (z1 - z0) / 2 / sl, -rise / sl], col, flat);
      this.tri([x1, y0, z1], [x1, y0, z0], [x1, y1, zm], [1, 0, 0], col);
      this.tri([x0, y0, z0], [x0, y0, z1], [x0, y1, zm], [-1, 0, 0], col);
    } else {
      const xm = (x0 + x1) / 2, sl = Math.hypot(rise, (x1 - x0) / 2);
      this.quad([x1, y0, z1], [x1, y0, z0], [xm, y1, z0], [xm, y1, z1], [rise / sl, (x1 - x0) / 2 / sl, 0], col, flat);
      this.quad([x0, y0, z0], [x0, y0, z1], [xm, y1, z1], [xm, y1, z0], [-rise / sl, (x1 - x0) / 2 / sl, 0], col, flat);
      this.tri([x0, y0, z1], [x1, y0, z1], [xm, y1, z1], [0, 0, 1], col);
      this.tri([x1, y0, z0], [x0, y0, z0], [xm, y1, z0], [0, 0, -1], col);
    }
  }
  tri(a, b, c, nrm, col) {
    for (const v of [a, b, c]) { this.p.push(...v); this.n.push(...nrm); this.uv.push(0.01, 0.99); this.c.push(col.r, col.g, col.b); }
  }
  // Flat horizontal rectangle at height y.
  flat(x0, z0, x1, z1, y, color, uvScale = 0) {
    const col = new THREE.Color(color);
    const uv = uvScale ? [[x0 / uvScale, z1 / uvScale], [x1 / uvScale, z1 / uvScale], [x1 / uvScale, z0 / uvScale], [x0 / uvScale, z0 / uvScale]] : [[0.01, 0.99], [0.01, 0.99], [0.01, 0.99], [0.01, 0.99]];
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], col, uv);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
  get empty() { return this.p.length === 0; }
}
