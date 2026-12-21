// Generates the reusable city: one fixed, seeded layout (same streets everywhere) dressed by a city theme.
import * as THREE from 'three';
import { Rng } from '../core/rng.js';
import { MeshBuilder } from './builder.js';
import { windowTextures, signTexture } from './textures.js';
import { GRID, CODE, BLOCK, ROAD, PITCH, N, SIZE, blockCenter, districtAt } from '../data/districts.js';

export const HALF = SIZE / 2;
export const SIDEWALK = 4;
export const CURB = 0.15;
export const roadLine = (i) => -HALF + ROAD / 2 + i * PITCH; // centreline of road i (0..N)

// Gameplay buildings live at fixed lots so every city has them in the same place.
// key: "bx,bz,li,lj" for 3x3-lot blocks.
const SPECIAL = {
  '1,4,0,1': { kind: 'home', homes: ['apartment', 'studioapt'], label: 'Your apartment' },
  '2,6,1,0': { kind: 'home', homes: ['hoodhouse'], label: 'Your house' },
  '5,0,1,2': { kind: 'home', homes: ['suburban'], label: 'Your house' },
  '1,3,1,2': { kind: 'store', id: 'store1' },
  '3,6,0,1': { kind: 'store', id: 'store2' },
  '6,1,1,0': { kind: 'store', id: 'store3' },
  '0,5,2,1': { kind: 'work', job: 'restaurant' },   // hood
  '6,0,1,2': { kind: 'work', job: 'retail' },       // suburbs
  '4,6,0,0': { kind: 'work', job: 'delivery' },     // industrial (2x2 lots)
};
// Recording studios sit on top of ordinary seeded buildings (so adding them doesn't move the rest of the city).
const STUDIO_LOTS = { '2,5,0,1': 'block', '6,3,0,0': 'pro', '6,4,1,0': 'pro' };
// Phase 4 places, also overlaid on existing buildings: venues, property doors, shops.
const PLACE_LOTS = {
  '5,2,1,1': { target: 'venue', venue: 'club' }, '7,3,0,1': { target: 'venue', venue: 'bar' }, '7,2,1,0': { target: 'venue', venue: 'stripclub' },
  '3,2,0,1': { target: 'venue', venue: 'restaurant' }, '3,7,2,1': { target: 'venue', venue: 'houseparty' }, '1,0,0,1': { target: 'venue', venue: 'celebparty' },
  '2,4,0,0': { target: 'realty' }, '6,2,1,1': { target: 'stage' }, '5,6,1,1': { target: 'battle' }, '4,2,1,1': { target: 'hotel' }, '4,3,0,1': { target: 'furniture' },
  '2,2,0,1': { target: 'prop', prop: 'condo' }, '4,4,1,0': { target: 'prop', prop: 'penthouse' }, '7,0,0,1': { target: 'prop', prop: 'house' },
  // Phase 6: cars, crime, lifestyle
  '0,1,1,1': { target: 'dealer', dealer: 'luxury' }, '1,3,2,1': { target: 'dealer', dealer: 'used' }, '1,6,2,1': { target: 'gas' }, '7,1,0,1': { target: 'gas' }, '5,3,0,1': { target: 'gas' },
  '5,7,0,1': { target: 'mechanic' }, '3,5,0,1': { target: 'gunstore' }, '1,0,1,1': { target: 'jeweler' }, '3,4,0,1': { target: 'police' }, '1,5,0,1': { target: 'trap' }, '2,3,1,0': { target: 'hospital' },
  '3,1,2,1': { target: 'prop', prop: 'bighouse' }, '0,0,1,1': { target: 'prop', prop: 'mansion' }, '2,1,0,0': { target: 'prop', prop: 'estate' },
};
const PLACE_SIGN = { dealer: ['#111111', '#ffd23f', false], gas: ['#c8102e', '#ffffff', false], mechanic: ['#2b2b2b', '#f2a20c', false], gunstore: ['#1b1b1b', '#e8322b', false], jeweler: ['#0e0e0e', '#d4af37', true], police: ['#1d3557', '#ffffff', false], hospital: ['#ffffff', '#c8102e', false], club: ['#120e18', '#ff3fa4', true], bar: ['#2a1a12', '#ffb36b', true], stripclub: ['#120e18', '#ff6ad5', true], restaurant: ['#1d1d1d', '#f6efe6', false], houseparty: null, celebparty: null, realty: ['#1d3557', '#ffffff', false], hotel: ['#1d1d1d', '#ffd23f', true], furniture: ['#2a2320', '#f6efe6', false], stage: ['#0e0a18', '#ffd23f', true], battle: ['#120e0e', '#ff4a4a', true] };
export const PLACE_NAMES = { dealer: 'Motors', gas: 'Gas & Go', mechanic: 'Torque Garage & Customs', gunstore: 'Ammo & Arms', jeweler: 'Prestige Jewelers', police: 'Police Department', hospital: 'General Hospital', trap: 'Corner house', club: 'Club Velvet', bar: 'Night Owl Bar', stripclub: 'Diamond Cabaret', restaurant: 'Skyline Grill', houseparty: 'House party', celebparty: 'Private mansion party', realty: 'Keystone Realty & Business Sales', hotel: 'Grand Hotel', furniture: 'Home & Studio Furnishings', stage: 'The Stage (live venue)', battle: 'The Basement — Battle Night' };
export const TAXI_STANDS = { hood: [1, 5], downtown: [3, 3], suburbs: [5, 1], industrial: [5, 6], entertainment: [6, 3], luxury: [1, 1] };
const GENERIC = {
  hood: ['Wing Spot', 'Fresh Cutz', 'Check Cashing', 'Laundromat', 'Soul Food Kitchen', 'Phone Repair', 'Beauty Supply', 'Fish Market', 'Block Studio', 'Tire Shop'],
  downtown: ['Platinum Tower', 'Meridian Bank', 'Skyline Grill', 'Apex Media', 'Crown Plaza Hotel', 'Metro Office', 'Vault Lounge', 'Pinnacle Law', 'Summit Records HQ', 'Gold Line Steakhouse'],
  suburbs: ['Family Dental', 'Pizza Palace', 'Hometown Hardware', 'Kids Gym', 'Pet World', 'Coffee Corner', 'Shoe Outlet', 'Craft Store', 'Burger Barn', 'Urgent Care'],
  industrial: ['Warehouse 9', 'Steel Works', 'Freight Depot', 'The Basement (venue)', 'Concrete Supply', 'Rehearsal Rooms', 'Auto Salvage', 'Cold Storage', 'Print Factory', 'Loading Dock 4'],
  entertainment: ['Club Velvet', 'Bassline', 'The Echo Room', 'Neon Palace', 'Night Owl Bar', 'Stage One', 'Hookah Lounge', 'Diamond Cabaret', 'Spin Studio', 'After Dark'],
  luxury: ['Luxury Motors', 'Maison Gold', 'Private Bank', 'Ivory Spa', 'Prestige Jewelers', 'Le Château Bistro', 'Elite Fitness', 'Yacht Club', 'Couture House', 'Wine Cellar'],
};

export function createCity(theme, opts = {}) {
  const rng = new Rng('rapperman-map-v1');       // layout seed: never changes between cities or saves
  const pal = theme.palette;
  const group = new THREE.Group(); group.name = 'city';
  const B = { res: new MeshBuilder(), glass: new MeshBuilder(4, 4), ware: new MeshBuilder(6, 5), plain: new MeshBuilder() };
  const colliders = [];
  const interactables = [];
  const signs = [];
  const footprints = [];   // for minimap
  const treePos = [], lampPos = [];
  const parks = [];
  const doors = [];        // every ordinary building's front door: delivery addresses
  let bizIdx = 0;
  const tint = (hex, v = 0.12) => { const c = new THREE.Color(hex); c.offsetHSL(rng.float(-0.02, 0.02), rng.float(-v, v) * 0.5, rng.float(-v, v)); return c; };
  const solid = (x0, z0, x1, z1, h) => { colliders.push({ x0, z0, x1, z1, h }); };

  // ---- ground: asphalt everywhere in the map, grass beyond ----
  B.plain.flat(-HALF - 400, -HALF - 400, HALF + 400, HALF + 400, -0.02, 0x4f6b3a);
  B.plain.flat(-HALF, -HALF, HALF, HALF, 0, 0x2b2c30);

  const businessName = (d) => {
    const own = theme.businesses; // themed names first so each city feels local
    const n = bizIdx++;
    return n < own.length ? own[n] : GENERIC[d][n % GENERIC[d].length];
  };

  const addSign = (text, x, y, z, ry, w = 6, h = 1.5, neon = false, bg = '#15121a', fg = theme.palette.sign) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTexture(text, bg, fg, neon), toneMapped: false }));
    m.position.set(x, y, z); m.rotation.y = ry; group.add(m); signs.push(m); return m;
  };
  // facing: unit vector from lot centre toward the street; ry: rotation so +z faces the street
  const faceRot = (fx, fz) => Math.atan2(fx, fz);

  // Generic building: footprint centred at (cx,cz) w x d, height h, door on the facing side.
  function building(kind, cx, cz, w, d, h, color, fx, fz, opts2 = {}) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    const b = kind === 'glass' ? B.glass : kind === 'ware' ? B.ware : B.res;
    b.box(x0, CURB, z0, x1, h, z1, color, { uvOffset: rng.int(0, 3) * 0.25 });
    B.plain.box(x0 - 0.2, h, z0 - 0.2, x1 + 0.2, h + 0.5, z1 + 0.2, opts2.roof || new THREE.Color(color).multiplyScalar(0.55), { tiled: false });
    if (opts2.gable) B.plain.gable(x0 - 0.6, h + 0.5, z0 - 0.6, x1 + 0.6, z1 + 0.6, Math.min(w, d) * 0.35, opts2.gable, Math.abs(fz) > 0);
    solid(x0, z0, x1, z1, h);
    footprints.push({ x0, z0, x1, z1, h });
    const door = { x: cx + fx * (d / 2) * Math.abs(fz) + fx * (w / 2) * Math.abs(fx), z: cz + fz * (d / 2) * Math.abs(fz) + fz * (w / 2) * Math.abs(fx) };
    // door slab
    const dw = 1.4, dt = 0.12, dx = door.x + fx * dt, dz = door.z + fz * dt;
    if (Math.abs(fx) > 0) B.plain.box(dx - dt, CURB, dz - dw / 2, dx + dt, 2.4, dz + dw / 2, opts2.doorColor || 0x2a1d18, { tiled: false });
    else B.plain.box(dx - dw / 2, CURB, dz - dt, dx + dw / 2, 2.4, dz + dt, opts2.doorColor || 0x2a1d18, { tiled: false });
    return { door, ry: faceRot(fx, fz), x0, z0, x1, z1 };
  }

  for (let bz = 0; bz < N; bz++) for (let bx = 0; bx < N; bx++) {
    const d = CODE[GRID[bz][bx]];
    const { x: cx, z: cz } = blockCenter(bx, bz);
    const half = BLOCK / 2, inner = half - SIDEWALK;
    // sidewalk slab + lot ground
    B.plain.box(cx - half, 0, cz - half, cx + half, CURB, cz + half, 0x9a968c, { tiled: false });
    const green = d === 'suburbs' || d === 'luxury';
    B.plain.flat(cx - inner, cz - inner, cx + inner, cz + inner, CURB + 0.01, green ? 0x5d8a43 : d === 'industrial' ? 0x6d6a63 : d === 'downtown' ? 0xa7a39a : 0x7d7a70);
    // street lamps at the four corners and mid-sides
    for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) lampPos.push([cx + ox * (half - 0.8), cz + oz * (half - 0.8)]);
    // trees along sidewalks in greener districts
    if (d !== 'downtown' && d !== 'industrial') for (let k = -2; k <= 2; k++) {
      if (k === 0) continue; const t = k * 13;
      for (const [x, z] of [[cx + t, cz - half + 1.6], [cx + t, cz + half - 1.6], [cx - half + 1.6, cz + t], [cx + half - 1.6, cz + t]]) if (rng.chance(d === 'hood' ? 0.35 : 0.8)) treePos.push([x, z, rng.float(0.8, 1.3)]);
    }

    const parkBlock = (d === 'suburbs' && (bx === 4 && bz === 1)) || (d === 'hood' && bx === 0 && bz === 6) || (d === 'downtown' && bx === 3 && bz === 3);
    if (parkBlock) {
      parks.push({ bx, bz, d });
      if (d === 'downtown') { // plaza
        B.plain.flat(cx - inner, cz - inner, cx + inner, cz + inner, CURB + 0.02, 0xc9c2b4);
        B.plain.box(cx - 5, CURB, cz - 5, cx + 5, 0.9, cz + 5, 0x8d8a83, { tiled: false });
        B.plain.flat(cx - 4.4, cz - 4.4, cx + 4.4, cz + 4.4, 0.75, 0x3d8fc4);
        solid(cx - 5, cz - 5, cx + 5, cz + 5, 0.9);
        addSign(theme.name + ' Plaza', cx, 3.2, cz + 5.3, 0, 7, 1.4);
        for (let k = 0; k < 10; k++) treePos.push([cx + rng.float(-26, 26), cz + rng.float(-26, 26), 1.1]);
      } else if (d === 'hood') { // community court
        B.plain.flat(cx - 15, cz - 9, cx + 15, cz + 9, CURB + 0.03, 0xb5562e);
        for (const s of [-1, 1]) { B.plain.box(cx + s * 13.5 - 0.15, CURB, cz - 0.15, cx + s * 13.5 + 0.15, 3.4, cz + 0.15, 0x333333, { tiled: false }); B.plain.box(cx + s * 13.2 - 0.05, 2.9, cz - 0.9, cx + s * 13.2 + 0.05, 3.9, cz + 0.9, 0xeeeeee, { tiled: false }); }
        addSign('Community Court', cx, 3, cz - 12, Math.PI, 6, 1.3);
        for (let k = 0; k < 8; k++) treePos.push([cx + rng.float(-28, 28), cz + (rng.chance(0.5) ? 1 : -1) * rng.float(14, 28), 1]);
      } else {
        B.plain.flat(cx - inner, cz - 1.5, cx + inner, cz + 1.5, CURB + 0.03, 0xc2b59b);
        B.plain.flat(cx - 1.5, cz - inner, cx + 1.5, cz + inner, CURB + 0.03, 0xc2b59b);
        addSign(theme.districts.suburbs + ' Park', cx, 2.6, cz - inner + 1, Math.PI, 6, 1.3);
        for (let k = 0; k < 26; k++) { const x = cx + rng.float(-28, 28), z = cz + rng.float(-28, 28); if (Math.abs(x - cx) > 3 && Math.abs(z - cz) > 3) treePos.push([x, z, rng.float(0.9, 1.5)]); }
      }
      continue;
    }
    if (d === 'entertainment' && bx === 6 && bz === 4) { // arena
      const arena = new THREE.Mesh(new THREE.CylinderGeometry(26, 28, 18, 32), new THREE.MeshLambertMaterial({ color: tint(pal.entertainment, 0.05) }));
      arena.position.set(cx, CURB + 9, cz); arena.castShadow = arena.receiveShadow = true; group.add(arena);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(22, 26.5, 3, 32), new THREE.MeshLambertMaterial({ color: 0xd9d9d9 })); roof.position.set(cx, CURB + 19.5, cz); group.add(roof);
      solid(cx - 25, cz - 25, cx + 25, cz + 25, 20); footprints.push({ x0: cx - 26, z0: cz - 26, x1: cx + 26, z1: cz + 26, h: 20 });
      addSign(theme.name + ' Arena', cx, 14, cz - 28.2, Math.PI, 18, 3.5, true, '#0d0b12', theme.palette.sign);
      continue;
    }

    const lots3 = d === 'hood' || d === 'suburbs';
    const n = lots3 ? 3 : 2, span = inner * 2 / n;
    for (let lj = 0; lj < n; lj++) for (let li = 0; li < n; li++) {
      const lx = cx - inner + span * (li + 0.5), lz = cz - inner + span * (lj + 0.5);
      const ox = lx - cx, oz = lz - cz;
      let fx = 0, fz = 0;
      if (Math.abs(ox) < 1 && Math.abs(oz) < 1) { // centre lot of a 3x3 block: courtyard/parking
        B.plain.flat(lx - span / 2 + 1, lz - span / 2 + 1, lx + span / 2 - 1, lz + span / 2 - 1, CURB + 0.02, d === 'hood' ? 0x5a5852 : 0x5d8a43);
        if (d !== 'hood') treePos.push([lx, lz, 1.2]);
        continue;
      }
      if (Math.abs(ox) >= Math.abs(oz)) fx = Math.sign(ox); else fz = Math.sign(oz);
      const sp = SPECIAL[`${bx},${bz},${li},${lj}`];
      const ry = faceRot(fx, fz);
      // place building toward the street: shift centre outward
      const place = (w, dd, push = 0) => ({ x: lx + fx * push, z: lz + fz * push, w: Math.abs(fx) ? dd : w, d: Math.abs(fx) ? w : dd });
      if (sp && sp.kind === 'home') {
        const apt = sp.homes.includes('apartment');
        const P = place(apt ? 16 : 10, apt ? 12 : 9, apt ? 1 : 2);
        const r = building('res', P.x, P.z, P.w, P.d, apt ? 11 : 4.2, apt ? tint(pal.hood) : tint(sp.homes[0] === 'suburban' ? pal.suburbs : pal.hood), fx, fz, { gable: apt ? null : 0x5b3b2e, doorColor: 0x6b2d1f });
        interactables.push({ kind: 'door', target: 'home', homes: sp.homes, x: r.door.x + fx * 1.2, z: r.door.z + fz * 1.2, ry: r.ry, label: 'Enter home' });
        if (apt) addSign('Apartments', r.door.x + fx * 0.3, 3.2, r.door.z + fz * 0.3, r.ry, 4, 0.9, false, '#2b2b2b', '#ffffff');
        continue;
      }
      if (sp && sp.kind === 'store') {
        const P = place(13, 11, 1.5);
        const r = building('res', P.x, P.z, P.w, P.d, 4.6, tint(0xd8d2c4), fx, fz, { doorColor: 0x2f6fd0 });
        addSign('24/7 Corner Store', r.door.x + fx * 0.25, 3.6, r.door.z + fz * 0.25, r.ry, 7, 1.3, false, '#c8102e', '#ffffff');
        interactables.push({ kind: 'door', target: 'store', storeId: sp.id, x: r.door.x + fx * 1.2, z: r.door.z + fz * 1.2, ry: r.ry, label: 'Enter 24/7 Corner Store' });
        continue;
      }
      if (sp && sp.kind === 'work') {
        const big = sp.job !== 'restaurant';
        const P = place(big ? 24 : 14, big ? 18 : 11, big ? 0 : 1.5);
        const col = { restaurant: 0xe9c46a, retail: 0x9fb8c8, delivery: 0x8a8478 }[sp.job];
        const r = building(sp.job === 'delivery' ? 'ware' : 'res', P.x, P.z, P.w, P.d, big ? 8 : 5, tint(col, 0.04), fx, fz, { doorColor: 0x1d3557 });
        const name = theme.work[sp.job];
        addSign(name, r.door.x + fx * 0.25, big ? 5.4 : 3.8, r.door.z + fz * 0.25, r.ry, Math.min(10, 2.5 + name.length * 0.38), 1.4, false, { restaurant: '#c8102e', retail: '#1d4ed8', delivery: '#f2a20c' }[sp.job], '#ffffff');
        interactables.push({ kind: 'door', target: 'work', job: sp.job, x: r.door.x + fx * 1.2, z: r.door.z + fz * 1.2, ry: r.ry, label: `${name} — job` });
        continue;
      }
      const isBiz = rng.chance(d === 'suburbs' ? 0.2 : d === 'hood' ? 0.3 : 0.55);
      let r;
      switch (d) {
        case 'hood': {
          if (rng.chance(0.4)) { const P = place(rng.float(12, 16), rng.float(10, 13), 1); r = building('res', P.x, P.z, P.w, P.d, rng.pick([7.5, 11, 14.5]), tint(pal.hood), fx, fz); }
          else { const P = place(rng.float(8, 11), rng.float(7, 9), 2.5); r = building('res', P.x, P.z, P.w, P.d, rng.float(3.6, 4.4), tint(pal.hood, 0.18), fx, fz, { gable: tint(0x5b4a3e) }); }
          break; }
        case 'suburbs': {
          const P = place(rng.float(9, 12), rng.float(8, 10), 1); r = building('res', P.x, P.z, P.w, P.d, rng.chance(0.5) ? 4.2 : 7.4, tint(pal.suburbs, 0.15), fx, fz, { gable: tint(rng.pick([0x6a3b2f, 0x3c4048, 0x5a4a3a])) });
          // backyard fence line
          break; }
        case 'downtown': {
          const h = rng.float(28, 120); const P = place(rng.float(22, 28), rng.float(22, 28), 0);
          r = building('glass', P.x, P.z, P.w, P.d, h, tint(pal.downtown, 0.08), fx, fz);
          if (rng.chance(0.5)) B.glass.box(P.x - P.w / 3, h + 0.5, P.z - P.d / 3, P.x + P.w / 3, h + rng.float(8, 20), P.z + P.d / 3, tint(pal.downtown, 0.08));
          break; }
        case 'industrial': {
          const P = place(rng.float(22, 28), rng.float(20, 26), 0); r = building('ware', P.x, P.z, P.w, P.d, rng.float(7, 12), tint(pal.industrial, 0.1), fx, fz, { roof: tint(0x6f7378) });
          for (let k = 0; k < 3; k++) { const x = lx + rng.float(-12, 12), z = lz + rng.float(-12, 12); if (x > P.x - P.w / 2 - 2.6 && x < P.x + P.w / 2 + 2.6 && z > P.z - P.d / 2 - 1.4 && z < P.z + P.d / 2 + 1.4) continue; if (Math.abs(x - cx) > inner - 3 || Math.abs(z - cz) > inner - 3) continue; B.plain.box(x - 2.4, CURB, z - 1.2, x + 2.4, 2.6, z + 1.2, rng.pick([0xb03a2e, 0x2e6fb0, 0xd0a020, 0x3a8a4a]), { tiled: false }); solid(x - 2.4, z - 1.2, x + 2.4, z + 1.2, 2.6); }
          break; }
        case 'entertainment': {
          const P = place(rng.float(20, 26), rng.float(16, 24), 1.5); r = building('res', P.x, P.z, P.w, P.d, rng.float(8, 22), tint(pal.entertainment, 0.1), fx, fz);
          break; }
        case 'luxury': {
          const P = place(rng.float(18, 22), rng.float(13, 16), -1); r = building('res', P.x, P.z, P.w, P.d, rng.chance(0.5) ? 7.5 : 10.5, tint(pal.luxury, 0.06), fx, fz, { gable: tint(0x3d3a38), doorColor: 0xf0e6d0 });
          // pool behind the mansion
          const bx2 = P.x - fx * (P.w / 2 + 4), bz2 = P.z - fz * (P.d / 2 + 4);
          if (Math.abs(bx2 - cx) < inner - 4 && Math.abs(bz2 - cz) < inner - 4) { B.plain.box(bx2 - 3.5, CURB, bz2 - 3.5, bx2 + 3.5, CURB + 0.12, bz2 + 3.5, 0xe8e2d6, { tiled: false }); B.plain.flat(bx2 - 3, bz2 - 3, bx2 + 3, bz2 + 3, CURB + 0.13, 0x3fb2d9); }
          break; }
      }
      const studio = r && STUDIO_LOTS[`${bx},${bz},${li},${lj}`];
      if (studio && !interactables.some((q) => q.target === 'studio' && q.studio === studio)) {
        if (isBiz) businessName(d);                       // keep the random sequence identical
        const name = theme.studios[studio];
        addSign(name, r.door.x + fx * 0.25, 3.8, r.door.z + fz * 0.25, r.ry, Math.min(9, 2.5 + name.length * 0.4), 1.3, true, '#120e18', studio === 'pro' ? '#ffd23f' : '#ff6ad5');
        interactables.push({ kind: 'door', target: 'studio', studio, x: r.door.x + fx * 1.2, z: r.door.z + fz * 1.2, ry: r.ry, label: `${name} — studio` });
        continue;
      }
      const plc = r && PLACE_LOTS[`${bx},${bz},${li},${lj}`];
      if (plc) {
        if (isBiz) businessName(d);                       // keep the random sequence identical
        const name = plc.target === 'dealer' ? (plc.dealer === 'luxury' ? 'Luxury Motors' : 'Second Chance Auto') : (theme.places && theme.places[plc.venue || plc.target]) || PLACE_NAMES[plc.venue || plc.target] || '';
        const sg = PLACE_SIGN[plc.venue || plc.target];
        if (sg && name) addSign(name, r.door.x + fx * 0.25, d === 'downtown' ? 5.5 : 3.8, r.door.z + fz * 0.25, r.ry, Math.min(9, 2.5 + name.length * 0.4), 1.3, sg[2], sg[0], sg[1]);
        interactables.push({ kind: 'door', ...plc, name, x: r.door.x + fx * 1.2, z: r.door.z + fz * 1.2, ry: r.ry, label: plc.target === 'prop' ? 'Your place' : name });
        continue;
      }
      if (r) doors.push({ x: r.door.x + fx * 1.3, z: r.door.z + fz * 1.3, d });
      if (r && isBiz) {
        const name = businessName(d);
        const neon = d === 'entertainment' || d === 'downtown';
        addSign(name, r.door.x + fx * 0.25, d === 'downtown' ? 5.5 : 3.6, r.door.z + fz * 0.25, r.ry, Math.min(8, 2 + name.length * 0.42), 1.3, neon, neon ? '#120e18' : '#2a2320', neon ? theme.palette.sign : '#f6efe6');
      }
    }
  }

  // ---- road markings ----
  for (let i = 0; i <= N; i++) {
    const c = roadLine(i);
    for (let j = 0; j < N; j++) {
      const a = roadLine(j) + ROAD / 2 + 1, b = roadLine(j + 1) - ROAD / 2 - 1;
      for (let t = a; t < b - 2; t += 6) {
        B.plain.flat(c - 0.12, t, c + 0.12, t + 3, 0.015, 0xe3b72e);  // along z
        B.plain.flat(t, c - 0.12, t + 3, c + 0.12, 0.015, 0xe3b72e);  // along x
      }
      // crosswalk stripes at each end
      for (const e of [a - 1, b + 1 - 3]) for (let s = -ROAD / 2 + 1; s < ROAD / 2 - 1; s += 1.6) {
        B.plain.flat(c + s, e, c + s + 0.8, e + 3, 0.016, 0xdedede);
        B.plain.flat(e, c + s, e + 3, c + s + 0.8, 0.016, 0xdedede);
      }
    }
  }
  // ---- taxi stands ----
  for (const [d, [bx, bz]] of Object.entries(TAXI_STANDS)) {
    const { x: cx, z: cz } = blockCenter(bx, bz);
    const x = cx + BLOCK / 2 - 2, z = cz + BLOCK / 2 - 6;
    B.plain.box(x - 0.08, CURB, z - 0.08, x + 0.08, 3, z + 0.08, 0x333333, { tiled: false });
    const s = addSign('Taxi', x, 2.6, z, Math.PI / 2, 1.6, 0.6, false, '#ffd23f', '#111111');
    const s2 = s.clone(); s2.rotation.y = -Math.PI / 2; group.add(s2);
    interactables.push({ kind: 'taxi', district: d, x: x + 1.5, z, label: 'Call a taxi' });
  }

  // ---- materials & meshes ----
  const mats = {};
  for (const k of ['res', 'glass', 'ware']) {
    const tx = windowTextures(k);
    mats[k] = new THREE.MeshLambertMaterial({ map: tx.map, emissiveMap: tx.emissive, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true });
  }
  mats.plain = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const k of ['plain', 'res', 'glass', 'ware']) {
    if (B[k].empty) continue;
    const m = new THREE.Mesh(B[k].build(), mats[k]); m.receiveShadow = true; m.castShadow = k !== 'plain'; m.name = 'city-' + k; group.add(m);
  }
  // instanced trees
  const trunkG = new THREE.CylinderGeometry(0.18, 0.25, 2.4, 6); trunkG.translate(0, 1.2, 0);
  const crownG = new THREE.IcosahedronGeometry(1.8, 0); crownG.translate(0, 3.6, 0);
  const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: 0x5a4030 }), treePos.length);
  const crowns = new THREE.InstancedMesh(crownG, new THREE.MeshLambertMaterial({ color: 0x3f7a35, flatShading: true }), treePos.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  treePos.forEach(([x, z, s], i) => { P.set(x, CURB, z); S.setScalar(s); Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i); M.compose(P, Q, S); trunks.setMatrixAt(i, M); crowns.setMatrixAt(i, M); colliders.push({ x0: x - 0.3, z0: z - 0.3, x1: x + 0.3, z1: z + 0.3, h: 3 }); });
  trunks.castShadow = crowns.castShadow = true; group.add(trunks, crowns);
  // instanced street lamps
  const poleG = new THREE.CylinderGeometry(0.07, 0.1, 5.5, 6); poleG.translate(0, 2.75, 0);
  const headG = new THREE.BoxGeometry(0.5, 0.2, 0.5); headG.translate(0, 5.5, 0);
  const poles = new THREE.InstancedMesh(poleG, new THREE.MeshLambertMaterial({ color: 0x2c2f33 }), lampPos.length);
  const lampMat = new THREE.MeshLambertMaterial({ color: 0xfff1c4, emissive: 0xffd889, emissiveIntensity: 0 });
  const heads = new THREE.InstancedMesh(headG, lampMat, lampPos.length);
  lampPos.forEach(([x, z], i) => { M.makeTranslation(x, CURB, z); poles.setMatrixAt(i, M); heads.setMatrixAt(i, M); colliders.push({ x0: x - 0.15, z0: z - 0.15, x1: x + 0.15, z1: z + 0.15, h: 5 }); });
  group.add(poles, heads);
  // door markers for enterable buildings
  const ringG = new THREE.RingGeometry(0.55, 0.75, 24); ringG.rotateX(-Math.PI / 2);
  const ringM = new THREE.MeshBasicMaterial({ color: theme.palette.accent, transparent: true, opacity: 0.85 });
  for (const it of interactables) { const ring = new THREE.Mesh(ringG, ringM); ring.position.set(it.x, CURB + 0.03, it.z); group.add(ring); it.marker = ring; }

  // ---- collision lookup ----
  const CELL = 16, grid = new Map();
  colliders.forEach((c, idx) => {
    for (let gx = Math.floor(c.x0 / CELL); gx <= Math.floor(c.x1 / CELL); gx++) for (let gz = Math.floor(c.z0 / CELL); gz <= Math.floor(c.z1 / CELL); gz++) {
      const k = gx + ',' + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(idx);
    }
  });
  function nearby(x, z) { const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); return (grid.get(k) || []).map((i) => colliders[i]); }
  // Push a circle (x,z,r) out of any boxes. Returns corrected position.
  function resolve(x, z, r) {
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const dx of [-r, 0, r]) for (const dz of [-r, 0, r]) for (const c of nearby(x + dx, z + dz)) {
        const px = Math.max(c.x0, Math.min(x, c.x1)), pz = Math.max(c.z0, Math.min(z, c.z1));
        const ddx = x - px, ddz = z - pz, dist2 = ddx * ddx + ddz * ddz;
        if (dist2 < r * r) {
          if (dist2 > 1e-8) { const dist = Math.sqrt(dist2), push = r - dist; x += (ddx / dist) * push; z += (ddz / dist) * push; }
          else { // centre inside the box: push out the shortest way
            const l = x - c.x0, ri = c.x1 - x, t = z - c.z0, b = c.z1 - z, m = Math.min(l, ri, t, b);
            if (m === l) x = c.x0 - r; else if (m === ri) x = c.x1 + r; else if (m === t) z = c.z0 - r; else z = c.z1 + r;
          }
          moved = true;
        }
      }
      if (!moved) break;
    }
    const lim = HALF - 1; x = Math.max(-lim, Math.min(lim, x)); z = Math.max(-lim, Math.min(lim, z));
    return { x, z };
  }
  function groundY(x, z) {
    // on a block (sidewalk/lot) the ground is raised by the kerb height
    const o = -HALF + ROAD;
    const fx = ((x - o) % PITCH + PITCH) % PITCH, fz = ((z - o) % PITCH + PITCH) % PITCH;
    const inMap = Math.abs(x) < HALF - ROAD && Math.abs(z) < HALF - ROAD;
    return inMap && fx < BLOCK && fz < BLOCK ? CURB : 0;
  }
  // Is there a solid between two points? (cheap 2D test used by the camera)
  function blocked(x, z) { return nearby(x, z).some((c) => c.h > 2 && x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1); }

  // ---- minimap image ----
  const mapCanvas = document.createElement('canvas'); mapCanvas.width = mapCanvas.height = 512;
  {
    const g = mapCanvas.getContext('2d'), s = 512 / SIZE;
    g.fillStyle = '#26272b'; g.fillRect(0, 0, 512, 512);
    const dc = { hood: pal.hood, downtown: pal.downtown, suburbs: 0x7fa56a, industrial: pal.industrial, entertainment: pal.entertainment, luxury: 0x9cc48a };
    for (let bz = 0; bz < N; bz++) for (let bx = 0; bx < N; bx++) {
      const d = CODE[GRID[bz][bx]]; const { x, z } = blockCenter(bx, bz);
      g.fillStyle = '#' + new THREE.Color(dc[d]).multiplyScalar(0.8).getHexString();
      g.fillRect((x - BLOCK / 2 + HALF) * s, (z - BLOCK / 2 + HALF) * s, BLOCK * s, BLOCK * s);
    }
    g.fillStyle = 'rgba(20,18,24,0.55)';
    for (const f of footprints) g.fillRect((f.x0 + HALF) * s, (f.z0 + HALF) * s, (f.x1 - f.x0) * s, (f.z1 - f.z0) * s);
  }
  const toMap = (x, z, size) => [((x + HALF) / SIZE) * size, ((z + HALF) / SIZE) * size];

  // ---- day / night dressing ----
  function setNight(n) {
    for (const k of ['res', 'glass', 'ware']) mats[k].emissiveIntensity = n * 0.75;
    lampMat.emissiveIntensity = n * 1.6;
  }

  return { half: HALF, group, colliders, interactables, doors, signs, resolve, groundY, blocked, mapCanvas, toMap, setNight, districtAt, parks };
}
