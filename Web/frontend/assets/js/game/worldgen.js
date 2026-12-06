// Archipelago layout. The main island (8 × 8 cells of 16 m) holds the member city: street grid, plaza, parks,
// member lots, free plots and civic buildings. Around it: Review Hall, the Harbour, Lighthouse Point and
// (islands.js) Sunset Beach, Tribe Skyport, Festival Isle, Pine Ridge and Windmill Farm.
// Produces the static scene graph and the gameplay data (ground heights, platforms, colliders, districts,
// doors, travel stations, NPC spots, coins).
import * as THREE from 'three';
import { M, G, mesh, boxB, cyl, hash, rng, INK, Instancer } from './toon.js';
import * as P from './props.js';
import { C } from './props.js';
import { makeBuilding, nameBoard } from './buildings.js';
import { buildIslands, makeCivic, CIVIC_KINDS, rotXZ, T } from './islands.js';
import { buildExpansion } from './expansion.js';
import { buildFill } from './fill.js';
import * as V from './vehicles.js';

export const CELL = 16, LOT = 12, MIN = -3, MAX = 4, HALF = 66;
export const cellCenter = (gx, gy) => ({ x: gx * CELL - 8, z: gy * CELL - 8 });
export const WATER_Y = -0.8;

export const LANDS = [
  { id: 'main', x: 0, z: 0, hx: HALF, hz: HALF, r: 18, name: 'VIBE TRIBE CITY' },
  { id: 'review', x: 0, z: -112, hx: 22, hz: 22, r: 22, name: 'REVIEW HALL', sub: 'WHERE NEW ROOMS GET THEIR KEYS' },
  { id: 'adminhq', x: 0, z: -184, hx: 28, hz: 24, r: 20, name: 'ADMIN COMMAND ISLE', sub: 'TOMMY & JUDGE OPS · WINDOWS CONTROL CENTER' },
  { id: 'dock', x: 114, z: 0, hx: 24, hz: 24, r: 14, name: 'HARBOUR', sub: 'FERRIES OUT, ROCKETS UP' },
  { id: 'light', x: -104, z: 32, hx: 18, hz: 18, r: 18, name: 'LIGHTHOUSE POINT', sub: 'CLIMB TO THE LAMP' },
  { id: 'beach', x: 0, z: 166, hx: 52, hz: 24, r: 20, sand: true, name: 'SUNSET BEACH', sub: 'SAND, SURF AND SLOW AFTERNOONS' },
  { id: 'airport', x: 330, z: 62, hx: 100, hz: 42, r: 14, name: 'TRIBE SKYPORT', sub: 'SCENIC FLIGHTS ALL DAY' },
  { id: 'festival', x: -250, z: 190, hx: 54, hz: 42, r: 26, name: 'FESTIVAL ISLE', sub: 'MUSIC, RIDES AND LATE NIGHTS' },
  { id: 'forest', x: -270, z: -170, hx: 58, hz: 50, r: 32, name: 'PINE RIDGE', sub: 'TRAILS UP TO THE LOOKOUT' },
  { id: 'farm', x: 250, z: -190, hx: 58, hz: 44, r: 20, name: 'WINDMILL FARM', sub: 'FIELDS, BALLOONS AND FRESH AIR' },
  { id: 'cape', x: 60, z: -340, hx: 70, hz: 46, r: 20, name: 'LAUNCH CAPE', sub: 'ROCKETS, MISSION CONTROL, AND THE WAY UP' },
  { id: 'cove', x: -130, z: -330, hx: 56, hz: 46, r: 26, name: 'CASCADE COVE', sub: 'CORAL BAY TOWN AND THE GREAT FALLS' },
  { id: 'maker', x: -460, z: 30, hx: 56, hz: 52, r: 22, custom: true, name: 'MAKER ISLE', sub: 'BUILD ANYTHING · PRESS B FOR THE TOOLKIT' },
  { id: 'prison', x: 265, z: 270, hx: 68, hz: 54, r: 16, name: 'IRONROCK PRISON', sub: 'HIGH-SECURITY ISLAND · CELLBLOCKS & COURTYARD' },
  { id: 'marina', x: -260, z: -15, hx: 48, hz: 36, r: 16, name: 'PALM MARINA', sub: 'YACHT CLUB, JET SKIS & COASTAL BOARDWALK' },
  { id: 'ember', x: 450, z: -340, hx: 50, hz: 42, r: 30, name: 'EMBER PEAK', sub: 'A SLEEPING VOLCANO AND HOT SPRINGS' },
  { id: 'lotus', x: -480, z: -300, hx: 46, hz: 40, r: 26, name: 'LOTUS GARDENS', sub: 'GLASSHOUSES, KOI POND AND A HEDGE MAZE' },
];
export const BRIDGES = [
  { a: [0, -65], b: [0, -90.2], to: 'review', w: 3.2, rise: 1.1 },
  { a: [0, -133.8], b: [0, -160.2], to: 'adminhq', w: 4.2, rise: 1.6, name: 'COMMAND BRIDGE' },
  { a: [65, 0], b: [90.2, 0], to: 'dock', w: 3.2, rise: 1.1 },
  { a: [-65, 32], b: [-86.2, 32], to: 'light', w: 3.2, rise: 1.1 },
  { a: [137.8, 12], b: [230.2, 42], to: 'airport', w: 5, rise: 3.2, name: 'SKYPORT CAUSEWAY' },
];
export const PIER = { x: 0, z0: 65, z1: 143, w: 4, gz: 103 };
const HILL = { x: -270, z: -170, rx: 46, rz: 40, h: 16 };
function hillRaw(x, z) {
  const d = Math.hypot((x - HILL.x) / HILL.rx, (z - HILL.z) / HILL.rz); if (d >= 1) return 0;
  return HILL.h * (0.5 + 0.5 * Math.cos(Math.PI * d)) * (1 + 0.04 * Math.sin(x * 0.21) * Math.sin(z * 0.17) * d);
}
// Level pads on Pine Ridge so the Ranger Cabin, campfire and portal sit flat without hill clipping.
const HILL_PADS = [
  { x: -270 + 34, z: -170 + 8, r: 8.5, b: 5.5 },
  { x: -270 + 30, z: -170 + 20, r: 4.5, b: 3.5 },
  { x: -270 + 14, z: -170 + 34, r: 5.5, b: 3.5 },
].map(p => ({ ...p, y: hillRaw(p.x, p.z) }));
export function hillAt(x, z) {
  let h = hillRaw(x, z);
  for (const p of HILL_PADS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r) return p.y;
    if (d < p.r + p.b) { const t = (d - p.r) / p.b, k = t * t * (3 - 2 * t); h = p.y * (1 - k) + h * k; }
  }
  return h;
}

export function sdRR(x, z, hx, hz, r) { const qx = Math.abs(x) - (hx - r), qz = Math.abs(z) - (hz - r); return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r; }
export function sdLand(x, z) { let d = Infinity; for (const l of LANDS) d = Math.min(d, sdRR(x - l.x, z - l.z, l.hx, l.hz, l.r)); return d; }

// rounded-rect outline with a fixed number of points (so offset rings line up)
function rrPoints(hx, hz, r, side = 6, corner = 8) {
  const pts = [], sx = hx - r, sz = hz - r;
  const corners = [[sx, sz, 0], [-sx, sz, Math.PI / 2], [-sx, -sz, Math.PI], [sx, -sz, Math.PI * 1.5]];
  corners.forEach(([cx, cz, a0], i) => {
    for (let k = 0; k < corner; k++) { const a = a0 + (k / corner) * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
    const [nx, nz] = corners[(i + 1) % 4]; const a1 = a0 + Math.PI / 2;
    const p0 = [cx + Math.cos(a1) * r, cz + Math.sin(a1) * r], p1 = [nx + Math.cos(a1) * r, nz + Math.sin(a1) * r];
    for (let k = 0; k < side; k++) { const t = k / side; pts.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]); }
  });
  return pts;
}
const off = (l, o) => [l.hx + o, l.hz + o, Math.max(0.5, l.r + o)];
function ring(l, o0, y0, o1, y1) {
  const side = Math.max(6, Math.round(Math.max(l.hx, l.hz) / 6));
  const a = rrPoints(...off(l, o0), side), b = rrPoints(...off(l, o1), side);
  const pos = [];
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length;
    const A = [a[i][0] + l.x, y0, a[i][1] + l.z], B = [a[j][0] + l.x, y0, a[j][1] + l.z], Cc = [b[i][0] + l.x, y1, b[i][1] + l.z], D = [b[j][0] + l.x, y1, b[j][1] + l.z];
    pos.push(...A, ...Cc, ...B, ...B, ...Cc, ...D);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
function cap(l, o, y) {
  const pts = rrPoints(...off(l, o), 10, 12).map(([x, z]) => new THREE.Vector2(x, -z));
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts)); g.rotateX(-Math.PI / 2); g.translate(l.x, y, l.z); return g;
}
function hillGeometry() {
  const rings = 22, segs = 72, pos = [], idx = [];
  pos.push(HILL.x, hillAt(HILL.x, HILL.z), HILL.z);
  for (let i = 1; i <= rings; i++) { const d = i / rings; for (let j = 0; j < segs; j++) { const a = j / segs * Math.PI * 2, x = HILL.x + Math.cos(a) * HILL.rx * d, z = HILL.z + Math.sin(a) * HILL.rz * d; pos.push(x, i === rings ? 0.01 : hillAt(x, z) + 0.01, z); } }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + (j + 1) % segs, 1 + j);
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < segs; j++) { const a = 1 + i * segs + j, b = 1 + i * segs + (j + 1) % segs, c = a + segs, d = b + segs; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** Deck height on a bridge, or null when (x,z) is off it. */
function onBridge(br, x, z) {
  const [ax, az] = br.a, [bx, bz] = br.b, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  const t = ((x - ax) * dx + (z - az) * dz) / L2; if (t < -0.02 || t > 1.02) return null;
  const px = ax + dx * t, pz = az + dz * t; if (Math.hypot(x - px, z - pz) > br.w / 2 - 0.15) return null;
  return 0.12 + Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * br.rise;
}
function onSeg(j, x, z) {
  const dx = j.x1 - j.x0, dz = j.z1 - j.z0, L2 = dx * dx + dz * dz, t = ((x - j.x0) * dx + (z - j.z0) * dz) / L2;
  if (t < -0.02 || t > 1.01) return false; return Math.hypot(x - (j.x0 + dx * t), z - (j.z0 + dz * t)) < j.w / 2 - 0.15;
}

export function generate(world) {
  const root = new THREE.Group(), inst = new Instancer(480);
  const colliders = [], plats = []; // colliders: {x,z,r,top?} circles or {x0,z0,x1,z1,top?}; plats: {x0,z0,x1,z1,y,circle?,under?}
  const addC = (x, z, r, top) => colliders.push({ x, z, r, top });
  const addBox = (x0, z0, x1, z1, top) => colliders.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), top });
  const addPlat = (x0, z0, x1, z1, y, o = {}) => plats.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), y, ...o });
  const at = (o, x, z, ry = 0, y = 0) => { o.position.set(x, y, z); o.rotation.y = ry; root.add(o); return o; };
  const anim = { jets: [], flags: [], socks: [], blinks: [], bobs: [], spins: [], boats: [], markers: [], portals: [], bobbers: [], fires: [], tethered: [] };
  const labels = [], doors = [], stations = [], npcs = [], coins = [], seats = [], critters = [], pickups = [], steps = [], buoys = [], jetties = [];

  // ---------- land masses ----------
  for (const l of LANDS) {
    const top = l.sand ? '#F1E2B8' : C.grass;
    const grass = new THREE.Mesh(cap(l, 0, 0), M(top)); grass.receiveShadow = true; grass.userData.noOutline = true; if (!l.custom) root.add(grass);
    const edge = new THREE.Mesh(ring(l, 0, 0, 0.5, -0.45), M(l.sand ? '#E9D6A4' : '#7FB866')); edge.userData.noOutline = true; edge.receiveShadow = true; root.add(edge);
    const sand = new THREE.Mesh(ring(l, 0.5, -0.45, 5, -0.6), M('#F1E2B8')); sand.userData.noOutline = true; sand.receiveShadow = true; root.add(sand);
    const slope = new THREE.Mesh(ring(l, 5, -0.6, 13, -5), M('#E3CD98')); slope.userData.noOutline = true; root.add(slope);
    const r = rng(hash(l.id)), n = Math.round((l.hx + l.hz) * 0.25);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2; let px = Math.cos(a) * (l.hx + 3), pz = Math.sin(a) * (l.hz + 3);
      if (Math.abs(px) > Math.abs(pz) * (l.hx / l.hz)) { px = Math.sign(px) * (l.hx + 2.5 + r() * 2); pz = (r() - 0.5) * 2 * (l.hz - l.r); } else { pz = Math.sign(pz) * (l.hz + 2.5 + r() * 2); px = (r() - 0.5) * 2 * (l.hx - l.r); }
      const wx = px + l.x, wz = pz + l.z;
      if (l.sand && pz > 0) continue;
      if (BRIDGES.some(b => Math.hypot(wx - b.a[0], wz - b.a[1]) < 9 || Math.hypot(wx - b.b[0], wz - b.b[1]) < 9) || (Math.abs(wx) < 6 && wz > 60 && wz < 146)) continue;
      inst.place('shoreRock', () => P.rock(0.3, 1), wx, -0.7, wz, r() * 6, 0.6 + r() * 1.2);
    }
  }
  { const hm = new THREE.Mesh(hillGeometry(), M('#8FC977')); hm.receiveShadow = true; hm.userData.noOutline = true; root.add(hm); }
  // promenade ring around the main island edge
  const main = LANDS[0];
  root.add(Object.assign(new THREE.Mesh(ring(main, -4.2, 0.03, -0.6, 0.03), M(C.path)), { receiveShadow: true, userData: { noOutline: true } }));
  { const pts = rrPoints(HALF - 2.4, HALF - 2.4, 16.4, 6, 8); let acc = 0, k = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i], [nx, nz] = pts[(i + 1) % pts.length]; acc += Math.hypot(nx - x, nz - z);
      if (acc > 15) { acc = 0; k++; if (BRIDGES.some(b => Math.hypot(x - b.a[0], z - b.a[1]) < 6) || (Math.abs(x) < 5 && z > 55)) continue; at(P.lamp(), x, z); addC(x, z, 0.35);
        const out = Math.atan2(x, z); const bx = x + Math.cos(out) * 3, bz = z - Math.sin(out) * 3;
        if (k % 2 === 0) { inst.place('bench', T.bench, bx, 0, bz, out); seats.push({ x: bx + Math.sin(out) * 0.12, z: bz + Math.cos(out) * 0.12, ry: out, y: 0 }); addC(bx, bz, 0.8, 0.6); }
        else if (k % 3 === 0) { inst.place('bike', T.bike, bx, 0, bz, out + Math.PI / 2); inst.place('bike', T.bike, bx + Math.cos(out) * 0.8, 0, bz - Math.sin(out) * 0.8, out + Math.PI / 2); addC(bx, bz, 0.7, 1); }
        else { inst.place('flowers', () => T.flowers(0.7), bx, 0, bz, out); }
      }
    } }

  // ---------- streets ----------
  const lines = []; for (let k = -3; k <= 3; k++) lines.push(k * CELL);
  const ASPH = M(C.asphalt);
  for (const x of lines) for (const axis of ['x', 'z']) {
    const segs = x === 0 ? [[-HALF + 2, -16], [16, HALF - 2]] : [[-HALF + 2, HALF - 2]];
    for (const [s0, s1] of segs) {
      const len = s1 - s0, mid = (s0 + s1) / 2;
      root.add(axis === 'x' ? mesh(G.box(4, 0.06, len), ASPH, x, 0.03, mid, { noOutline: true, noShadow: true }) : mesh(G.box(len, 0.06, 4), ASPH, mid, 0.03, x, { noOutline: true, noShadow: true }));
      for (let s = s0 + 1; s < s1 - 1; s += 2.6) {
        if (lines.some(l => Math.abs(s - l) < 3.2)) continue;
        root.add(axis === 'x' ? mesh(G.box(0.16, 0.02, 1.3), C.white, x, 0.07, s, { noOutline: true, noShadow: true }) : mesh(G.box(1.3, 0.02, 0.16), C.white, s, 0.07, x, { noOutline: true, noShadow: true }));
      }
    }
  }
  for (const x of lines) for (const z of lines) {
    if (Math.abs(x) < 16 && Math.abs(z) < 16) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const cx = x + dx * 3.2, cz = z + dz * 3.2;
      if (Math.abs(cx) > HALF - 4 || Math.abs(cz) > HALF - 4 || (Math.abs(cx) < 14 && Math.abs(cz) < 14)) continue;
      at(P.crosswalk(3.6, dx ? 0 : Math.PI / 2), cx, cz, 0);
    }
    if (Math.abs(x) < HALF - 6 && Math.abs(z) < HALF - 6 && (x + z) % 32 === 0 && !(Math.abs(x) <= 16 && Math.abs(z) <= 16)) { at(P.lamp(), x + 2.6, z + 2.6); addC(x + 2.6, z + 2.6, 0.35); }
  }

  // ---------- cells ----------
  const rooms = new Map(world.rooms.map(r => [`${r.gx},${r.gy}`, r]));
  const free = new Set((world.free_cells || []).map(c => `${c.gx},${c.gy}`));
  const plaza = new Set((world.plaza || []).map(c => `${c.gx},${c.gy}`));
  const buildings = [], plots = [];
  const sidewalk = (cx, cz, full) => {
    if (full) root.add(mesh(G.box(LOT, 0.1, LOT), C.path, cx, 0.05, cz, { noOutline: true, noShadow: true }));
    else for (const [dx, dz, w, d] of [[0, -5.5, 12, 1], [0, 5.5, 12, 1], [-5.5, 0, 1, 10], [5.5, 0, 1, 10]]) root.add(mesh(G.box(w, 0.1, d), C.path, cx + dx, 0.05, cz + dz, { noOutline: true, noShadow: true }));
    root.add(mesh(G.box(LOT + 0.3, 0.14, LOT + 0.3), C.curb, cx, 0.02, cz, { noOutline: true, noShadow: true }));
  };
  const facing = (cx, cz) => Math.abs(cx) > Math.abs(cz) ? (cx > 0 ? -Math.PI / 2 : Math.PI / 2) : (cz > 0 ? Math.PI : 0);
  // civic buildings take the first free park cells of this list
  const CIVIC_CELLS = [[-3, 0], [4, 1], [0, -3], [1, 4], [-3, 2], [4, -1], [-1, -3], [2, 4], [-3, -2], [4, 3], [3, -3], [-2, 4], [2, -3], [-3, 1], [4, -2]];
  const CIVIC_ORDER = ['mart', 'cafe', 'townhall', 'cinema', 'library', 'arcade', 'bakery', 'post', 'police', 'hospital'];
  const civicAt = new Map(); { let k = 0; for (const [gx, gy] of CIVIC_CELLS) { const key = `${gx},${gy}`; if (k >= CIVIC_ORDER.length) break; if (plaza.has(key) || rooms.has(key) || free.has(key) || BILLBOARDS.some(b => b.gx === gx && b.gy === gy)) continue; civicAt.set(key, CIVIC_ORDER[k++]); } }

  for (let gx = MIN; gx <= MAX; gx++) for (let gy = MIN; gy <= MAX; gy++) {
    const key = `${gx},${gy}`, { x: cx, z: cz } = cellCenter(gx, gy), seed = hash(key);
    if (plaza.has(key)) continue;
    const room = rooms.get(key), civ = civicAt.get(key);
    if (room || civ) {
      sidewalk(cx, cz, true);
      const b = room ? makeBuilding(room) : makeCivic(civ), ry = facing(cx, cz);
      const [ddx, ddz] = rotXZ(0, b.doorZ + 0.9, ry), [nx, nz] = rotXZ(2.3, b.doorZ + 1.1, ry);
      const hw = Math.min(5.6, b.w / 2), z0 = b.dz - b.d / 2, z1 = Math.min(b.dz + b.d / 2, b.doorZ);
      const c1 = rotXZ(-hw, z0, ry), c2 = rotXZ(hw, z1, ry);
      addBox(cx + Math.min(c1[0], c2[0]), cz + Math.min(c1[1], c2[1]), cx + Math.max(c1[0], c2[0]), cz + Math.max(c1[1], c2[1]));
      if (room) {
        buildings.push({ room, built: b, x: cx, y: 0.1, z: cz, ry, gx, gy, door: { x: cx + ddx, z: cz + ddz, y: 0.1 }, npc: { x: cx + nx, z: cz + nz, ry, y: 0.1 }, box: { x0: cx + Math.min(c1[0], c2[0]), z0: cz + Math.min(c1[1], c2[1]), x1: cx + Math.max(c1[0], c2[0]), z1: cz + Math.max(c1[1], c2[1]) } });
        addC(cx + nx, cz + nz, 0.45);
      } else {
        at(b.group, cx, cz, ry, 0.1);
        doors.push({ id: `civic-${civ}`, kind: civ, name: CIVIC_KINDS[civ].name, x: cx + ddx, z: cz + ddz, ry, accent: CIVIC_KINDS[civ].accent, y: 0.1 });
        labels.push({ id: `civic-${civ}`, text: CIVIC_KINDS[civ].name, x: cx, y: b.h + 2.6, z: cz, civic: civ });
        if (civ === 'townhall') { npcs.push({ id: 'mayor', role: 'mayor', name: 'THE MAYOR', x: cx + nx, z: cz + nz, y: 0.1, ry, mode: 'stand', quest: 'tour' }); addC(cx + nx, cz + nz, 0.45); }
        if (civ === 'police') {
          const [px, pz] = rotXZ(3.2, b.doorZ + 2.2, ry);
          npcs.push({ id: 'chief', role: 'police', name: 'OFFICER KATE', x: cx + px, z: cz + pz, y: 0.1, ry, mode: 'stand', quest: 'patrol' }); addC(cx + px, cz + pz, 0.45);
          const [vx, vz] = rotXZ(-4.2, b.doorZ + 2.8, ry);
          const pc = V.policeCruiser(); at(pc, cx + vx, cz + vz, ry + Math.PI / 2, 0.08); addC(cx + vx, cz + vz, 2.1, 1.8);
          const pl = mesh(G.sph(0.26, 0), M('#3D7FD9', { emissive: '#3D7FD9', emissiveIntensity: 1.0 }), 0, b.h + 0.3, 0, { noOutline: true });
          const pr = mesh(G.sph(0.26, 0), M('#FF3B30', { emissive: '#FF3B30', emissiveIntensity: 1.0 }), 0.65, b.h + 0.3, 0, { noOutline: true });
          pl.userData.blink = true; pr.userData.blink = true; b.group.add(pl, pr);
        }
        if (civ === 'hospital') {
          const [hx2, hz2] = rotXZ(3.2, b.doorZ + 2.2, ry);
          npcs.push({ id: 'drmaya', role: 'medic', name: 'DR. MAYA', x: cx + hx2, z: cz + hz2, y: 0.1, ry, mode: 'stand', quest: 'medic' }); addC(cx + hx2, cz + hz2, 0.45);
          const [vx, vz] = rotXZ(-4.2, b.doorZ + 2.9, ry);
          const am = V.ambulance(); at(am, cx + vx, cz + vz, ry + Math.PI / 2, 0.08); addC(cx + vx, cz + vz, 2.3, 2.3);
          const cr1 = boxB(1.6, 0.45, 0.2, '#E2574C', 0, b.h + 0.5, b.dz + b.d / 2 + 0.15, { noOutline: true });
          const cr2 = boxB(0.45, 1.6, 0.2, '#E2574C', 0, b.h - 0.08, b.dz + b.d / 2 + 0.15, { noOutline: true });
          b.group.add(cr1, cr2);
        }
        if (civ === 'cafe') { for (let i = 0; i < 2; i++) { const [tx, tz] = rotXZ(-3.6 + i * 7.2, b.doorZ + 2.6, ry); at(P.umbrellaTable(i ? C.orange : C.teal), cx + tx, cz + tz, ry, 0.1); addC(cx + tx, cz + tz, 1.1); } }
      }
      continue;
    }
    if (free.has(key)) {
      sidewalk(cx, cz, false);
      const g = new THREE.Group();
      g.add(mesh(G.box(10, 0.12, 10), '#8FD16F', 0, 0.06, 0, { noOutline: true }));
      for (const s of [-1, 1]) g.add(mesh(G.box(0.5, 0.04, 9), '#F7F3EA', 0, 0.14, 0, { ry: s * Math.PI / 4, noOutline: true, noShadow: true }));
      for (const [px, pz] of [[-4.6, -4.6], [4.6, -4.6], [-4.6, 4.6], [4.6, 4.6]]) { g.add(boxB(0.16, 1.0, 0.16, C.wood, px, 0, pz)); g.add(boxB(0.3, 0.2, 0.3, C.orange, px, 1.0, pz)); }
      for (const [x, z, w, d] of [[0, -4.6, 9.2, 0.05], [0, 4.6, 9.2, 0.05], [-4.6, 0, 0.05, 9.2], [4.6, 0, 0.05, 9.2]]) g.add(mesh(G.box(w, 0.05, d), '#F7F3EA', x, 0.8, z, { noOutline: true, noShadow: true }));
      const ry = facing(cx, cz);
      const board = nameBoard('OPEN A ROOM HERE', { accent: C.lime, w: 3.6, h: 0.9 }); board.position.set(0, 1.5, 4.9); g.add(board, boxB(0.12, 1.2, 0.12, C.wood2, -1.4, 0, 4.85), boxB(0.12, 1.2, 0.12, C.wood2, 1.4, 0, 4.85));
      const marker = new THREE.Group(); marker.add(mesh(G.sph(0.7, 0), M(C.lime, { emissive: C.lime, emissiveIntensity: 0.35 }), 0, 0, 0, { s: [0.7, 1.2, 0.7] })); marker.position.y = 4; marker.userData.dynamic = true; g.add(marker); anim.markers.push(marker);
      at(g, cx, cz, ry);
      plots.push({ gx, gy, x: cx, z: cz, marker });
      continue;
    }
    const edgeCell = gx === MIN || gx === MAX || gy === MIN || gy === MAX;
    sidewalk(cx, cz, false);
    let kind;
    if (gy === MAX && gx >= -1 && gx <= 2) kind = 'market';
    else if (edgeCell && (gx === MIN || gx === MAX) && (gy === MIN || gy === MAX)) kind = 'pond';
    else if (edgeCell) kind = seed < 0.45 ? 'grove' : seed < 0.7 ? 'garden' : 'picnic';
    else kind = seed < 0.4 ? 'court' : seed < 0.7 ? 'garden' : 'grove';
    park(kind, cx, cz, seed, BILLBOARDS.find(b => b.gx === gx && b.gy === gy));
  }

  function park(kind, cx, cz, seed, bb) {
    const r = rng(seed + 0.3);
    for (let i = 0; i < 5; i++) inst.place('grass', () => T.grass(0.4), cx + (r() - 0.5) * 9, 0, cz + (r() - 0.5) * 9, r() * 6);
    if (bb) {
      const b = P.billboard(bb); at(b, cx + (bb.dx || 0), cz + (bb.dz || 0), bb.ry); addBox(cx - 3, cz - 0.6, cx + 3, cz + 0.6);
      for (let i = 0; i < 3; i++) { const t = P.tree(r(), 0.8); at(t, cx + (r() - 0.5) * 8, cz + (r() > 0.5 ? 3.5 : -3.5)); }
      return;
    }
    if (kind === 'grove') {
      for (let i = 0; i < 6; i++) { const x = cx + (r() - 0.5) * 8, z = cz + (r() - 0.5) * 8; at(r() > 0.3 ? P.tree(r(), 0.9 + r() * 0.5) : P.pine(r()), x, z, r() * 6); addC(x, z, 0.5); }
      for (let i = 0; i < 3; i++) at(P.bush(r()), cx + (r() - 0.5) * 9, cz + (r() - 0.5) * 9, r() * 6);
      for (let i = 0; i < 3; i++) inst.place('flowers', () => T.flowers(0.2), cx + (r() - 0.5) * 8, 0, cz + (r() - 0.5) * 8, r() * 6);
      at(P.rock(r(), 0.5), cx + (r() - 0.5) * 6, cz + (r() - 0.5) * 6);
    } else if (kind === 'garden') {
      root.add(mesh(G.box(1.4, 0.06, 10), C.path, cx, 0.06, cz, { noOutline: true, noShadow: true }));
      for (const s of [-1, 1]) { at(P.flowerBed(3, 1.6, r()), cx + s * 3, cz - 2.5); at(P.flowerBed(3, 1.6, r()), cx + s * 3, cz + 2.5); }
      at(P.bench(0), cx - 2.6, cz, Math.PI / 2); at(P.bench(0), cx + 2.6, cz, -Math.PI / 2); addBox(cx - 3, cz - 1, cx - 2.2, cz + 1, 0.6); addBox(cx + 2.2, cz - 1, cx + 3, cz + 1, 0.6);
      seats.push({ x: cx - 2.48, z: cz, ry: Math.PI / 2, y: 0 }, { x: cx + 2.48, z: cz, ry: -Math.PI / 2, y: 0 });
      at(P.tree(r(), 1.1), cx - 4, cz - 4.2); at(P.tree(r(), 1.1), cx + 4, cz + 4.2); addC(cx - 4, cz - 4.2, 0.5); addC(cx + 4, cz + 4.2, 0.5);
    } else if (kind === 'court') {
      root.add(mesh(G.box(9, 0.08, 9.6), '#E07B54', cx, 0.06, cz, { noOutline: true }));
      for (const [x, z, w, d] of [[0, 0, 8.4, 0.08], [0, -4.4, 8.4, 0.08], [0, 4.4, 8.4, 0.08], [-4.2, 0, 0.08, 8.8], [4.2, 0, 0.08, 8.8]]) root.add(mesh(G.box(w, 0.02, d), C.white, cx + x, 0.11, cz + z, { noOutline: true, noShadow: true }));
      root.add(mesh(G.torus(1.2, 0.06, 4, 24), C.white, cx, 0.11, cz, { rx: Math.PI / 2, noOutline: true, noShadow: true }));
      for (const s of [-1, 1]) { const h = new THREE.Group(); h.add(cyl(0.1, 0.1, 3.1, C.dark, 0, 0, 0, { seg: 6 }), boxB(1.4, 1, 0.08, C.white, 0, 2.9, 0.3 * -s), mesh(G.torus(0.3, 0.04, 4, 12), C.orange, 0, 3.0, 0.75 * -s, { rx: Math.PI / 2 })); at(h, cx, cz + s * 4.9); addC(cx, cz + s * 4.9, 0.3); }
      at(P.bench(0), cx - 5.2, cz, Math.PI / 2); seats.push({ x: cx - 5.08, z: cz, ry: Math.PI / 2, y: 0 });
      npcs.push({ id: `court-${cx}-${cz}`, role: 'kid', name: null, x: cx + 1, z: cz + 1, ry: 0, mode: 'hop', home: { x: cx, z: cz, r: 3 }, crowd: true });
    } else if (kind === 'picnic') {
      for (let i = 0; i < 2; i++) { const x = cx + (i ? 2.4 : -2.4), z = cz + (r() - 0.5) * 3; at(P.umbrellaTable([C.red, C.blue, C.gold][Math.floor(r() * 3)]), x, z, r()); addC(x, z, 1.1); }
      for (let i = 0; i < 3; i++) { const x = cx + (r() - 0.5) * 9, z = cz + (r() > 0.5 ? 4 : -4); at(P.tree(r(), 0.9), x, z); addC(x, z, 0.5); }
      at(P.bin(), cx + 4.5, cz + 4.5); inst.place('bike', T.bike, cx - 4, 0, cz + 1, 0.4);
    } else if (kind === 'pond') {
      root.add(cyl(4.6, 4.6, 0.25, C.stone, cx, 0, cz, { seg: 24 }));
      root.add(mesh(G.cyl(4.1, 4.1, 0.06, 24), M('#7ED9CB', { emissive: '#2FA394', emissiveIntensity: 0.12 }), cx, 0.24, cz, { noOutline: true }));
      for (let i = 0; i < 5; i++) { const a = r() * 6.28, d = 1 + r() * 2.5; root.add(mesh(G.cyl(0.4, 0.4, 0.03, 8), C.leaf, cx + Math.cos(a) * d, 0.3, cz + Math.sin(a) * d, { noOutline: true, noShadow: true })); }
      addC(cx, cz, 4.7);
      at(P.bench(0), cx, cz + 5.4, Math.PI); seats.push({ x: cx, z: cz + 5.28, ry: Math.PI, y: 0 }); at(P.tree(r(), 1.2), cx + 4.6, cz - 4.6); at(P.pine(r()), cx - 4.8, cz - 4.2);
      critters.push({ kind: 'duck', x: cx + 1, z: cz, home: { x: cx, z: cz, r: 3 }, y: 0.28 }, { kind: 'duck', x: cx - 1, z: cz + 1, home: { x: cx, z: cz, r: 3 }, y: 0.28 });
    } else if (kind === 'market') {
      const cols = [C.red, C.blue, C.gold, C.teal, C.orange];
      for (let i = 0; i < 3; i++) { const s = stall(cols[Math.floor(r() * cols.length)], r); const x = cx - 3.6 + i * 3.6; at(s, x, cz - 1.5, 0); addBox(x - 1.4, cz - 2.3, x + 1.4, cz - 0.7); }
      at(P.bench(0), cx, cz + 3.2, Math.PI); seats.push({ x: cx, z: cz + 3.08, ry: Math.PI, y: 0 }); at(P.bin(), cx + 4.6, cz + 3.6); at(P.tree(r(), 0.8), cx - 4.6, cz + 4); addC(cx - 4.6, cz + 4, 0.5);
    }
  }
  function stall(color, r) {
    const g = new THREE.Group();
    g.add(boxB(2.6, 1, 1.4, C.wood, 0, 0, 0), boxB(2.7, 0.1, 1.5, C.wood2, 0, 1, 0));
    for (const [x, z] of [[-1.25, -0.65], [1.25, -0.65], [-1.25, 0.65], [1.25, 0.65]]) g.add(boxB(0.1, 2.4, 0.1, C.wood2, x, 0, z));
    for (let i = 0; i < 5; i++) g.add(mesh(G.box(0.56, 0.08, 1.9), i % 2 ? '#F7F3EA' : color, -1.12 + i * 0.56, 2.55, 0.1, { rx: 0.25 }));
    const fruit = [C.red, C.orange, C.gold, C.leaf]; for (let i = 0; i < 9; i++) g.add(mesh(G.sph(0.14, 0), fruit[Math.floor(r() * 4)], -0.9 + (i % 5) * 0.42, 1.2, 0.35 - Math.floor(i / 5) * 0.3, { noOutline: true }));
    g.add(boxB(0.6, 0.4, 0.4, C.wood, 1.0, 1.1, -0.3));
    return g;
  }

  // ---------- plaza ----------
  root.add(mesh(G.box(28, 0.1, 28), '#E6DFCF', 0, 0.05, 0, { noOutline: true, noShadow: true }));
  for (const [rad, col] of [[12.5, '#D8CFBC'], [11.7, '#E9E2D3'], [8.8, '#D8CFBC'], [8.2, '#EDE7DA']]) root.add(mesh(G.cyl(rad, rad, 0.05, 48), col, 0, 0.12 + (12.5 - rad) * 0.002, 0, { noOutline: true, noShadow: true }));
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; root.add(mesh(G.box(0.18, 0.02, 3.4), '#CFC5B0', Math.cos(a) * 10.1, 0.16, Math.sin(a) * 10.1, { ry: -a + Math.PI / 2, noOutline: true, noShadow: true })); }
  // Fountain moved north (0, -9.2) so (0, 0) center plaza hosts THE ATLAS cleanly with zero overlaps
  const fountain = P.fountain(); at(fountain, 0, -9.2, 0, 0.14); addC(0, -9.2, 2.9);
  fountain.traverse(o => { if (o.userData.jet) anim.jets.push(o); });
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2, x = Math.cos(a) * 12.6, z = Math.sin(a) * 12.6; at(P.lamp(), x, z, 0, 0.14); addC(x, z, 0.35); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * 6.8, z = Math.sin(a) * 6.8; at(P.bench(0), x, z, -a - Math.PI / 2, 0.14); addBox(x - 0.9, z - 0.9, x + 0.9, z + 0.9, 0.74); seats.push({ x, z, ry: -a - Math.PI / 2, y: 0.14 }); }
  for (const [x, z] of [[-11.5, -11.5], [11.5, -11.5], [-11.5, 11.5], [11.5, 11.5]]) { at(P.tree(hash(`${x}${z}`), 1.25), x, z, 0, 0.14); at(P.planter(3, 3, hash(`p${x}`)), x, z, 0, 0.14); addC(x, z, 1.6); }
  for (const [x, z, ry] of [[-6.5, -12.6, 0], [6.5, -12.6, 0], [-12.6, 6.5, Math.PI / 2], [12.6, -6.5, Math.PI / 2]]) at(P.planter(3.2, 1, hash(`q${x}${z}`)), x, z, ry, 0.14);
  for (let i = 0; i < 5; i++) inst.place('bike', T.bike, -9 + i * 0.9, 0.1, -13.6, Math.PI / 2);
  const arch = P.arch('VIBE TRIBE', C.lime); at(arch, 0, 12.6, 0, 0.1); addBox(-5.4, 11.6, -3.0, 13.6); addBox(3.0, 11.6, 5.4, 13.6);
  const portal = P.portalRing(C.lime); portal.position.set(0, 5.0, 12.6); portal.visible = false; root.add(portal);
  stations.push({ id: 'portal-main', type: 'portal', name: 'TRIBE SQUARE', x: 0, z: 12.6, face: 0, accent: C.lime, arch: true });
  npcs.push({ id: 'guide', role: 'guide', name: 'TOUR GUIDE', x: 5, z: 16.5, y: 0.1, ry: -0.6, mode: 'stand', quest: 'welcome' }); addC(5, 16.5, 0.45);
  const SP = [
    [-15, -15, [{ text: 'REVIEW HALL', dir: 1, ry: Math.PI / 2 }, { text: 'PINE RIDGE', dir: -1, ry: 0 }]],
    [15, -15, [{ text: 'MAKERS ROW', dir: 1, ry: Math.PI / 2 }, { text: 'HARBOUR', dir: 1, ry: 0 }]],
    [15, 15, [{ text: 'SKYPORT', dir: 1, ry: 0 }, { text: 'SUNSET BEACH', dir: 1, ry: -Math.PI / 2 }]],
    [-15, 15, [{ text: 'LIGHTHOUSE', dir: -1, ry: 0 }, { text: 'SUNSET PIER', dir: 1, ry: -Math.PI / 2 }]],
  ];
  for (const [x, z, blades] of SP) { at(P.signpost(blades), x, z); addC(x, z, 0.3); }
  { const r = rng(0.77); for (let i = 0; i < 30; i++) { const gx = MIN + Math.floor(r() * 8), gy = MIN + Math.floor(r() * 8), k = `${gx},${gy}`; if (plaza.has(k) || rooms.has(k) || free.has(k) || civicAt.has(k)) continue; const { x, z } = cellCenter(gx, gy); const side = Math.floor(r() * 4), o = (r() - 0.5) * 8; const px = x + (side === 0 ? 5.6 : side === 1 ? -5.6 : o), pz = z + (side === 2 ? 5.6 : side === 3 ? -5.6 : o); const pick = r(); at(pick < 0.3 ? P.hydrant() : pick < 0.55 ? P.bin() : pick < 0.75 ? P.mailbox() : P.cone(), px, pz, r() * 6); addC(px, pz, 0.3); } }
  // city crowds + coins on the main island
  { const r = rng(0.33); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const d = 30 + r() * 26; npcs.push({ id: `city-${i}`, role: null, name: null, x: Math.cos(a) * d, z: Math.sin(a) * d, ry: r() * 6, mode: 'street', crowd: true }); }
    for (let i = 0; i < 6; i++) { const a = r() * 6.28; npcs.push({ id: `plaza-${i}`, role: null, name: null, x: Math.cos(a) * 9, z: Math.sin(a) * 9, ry: a, mode: 'walk', home: { x: 0, z: 0, r: 11 }, crowd: true }); }
    for (const l of lines) for (let s = -56; s <= 56; s += 8) { if (Math.abs(s) < 18 && Math.abs(l) < 18) continue; if (r() < 0.35) coins.push({ x: l + (r() - 0.5) * 2, y: 1, z: s }); if (r() < 0.35) coins.push({ x: s, y: 1, z: l + (r() - 0.5) * 2 }); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; coins.push({ x: Math.cos(a) * 10.1, y: 1, z: Math.sin(a) * 10.1 }); }
  }

  // ---------- bridges, pier, islets ----------
  for (const b of BRIDGES) root.add(P.bridge(b.a[0], b.a[1], b.b[0], b.b[1], { width: b.w, h: 0.12, rise: b.rise }));
  { const b = BRIDGES[3]; for (let i = 1; i < 12; i++) { const t = i / 12, x = b.a[0] + (b.b[0] - b.a[0]) * t, z = b.a[1] + (b.b[1] - b.a[1]) * t; coins.push({ x, y: 0.12 + Math.sin(t * Math.PI) * b.rise + 1, z }); } }
  { // sunset pier: deck on posts all the way to the beach, gazebo halfway
    const g = new THREE.Group();
    for (let z = PIER.z0; z < PIER.z1; z += 0.55) g.add(mesh(G.box(PIER.w, 0.14, 0.48), Math.round(z * 2) % 3 ? C.wood : C.wood2, 0, 0.12, z));
    for (let z = PIER.z0; z <= PIER.z1; z += 4) for (const s of [-1, 1]) g.add(boxB(0.24, 3.4, 0.24, C.wood2, s * PIER.w / 2, -2.4, z));
    for (const s of [-1, 1]) g.add(mesh(G.box(0.1, 0.1, PIER.z1 - PIER.z0), C.wood, s * PIER.w / 2, 1.0, (PIER.z0 + PIER.z1) / 2));
    const gz = PIER.gz; g.add(cyl(4.2, 4.2, 0.3, C.wood, 0, -0.1, gz, { seg: 8 }));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; if (i === 2 || i === 6) continue; g.add(boxB(0.2, 2.6, 0.2, '#F7F3EA', Math.cos(a) * 3.7, 0.2, gz + Math.sin(a) * 3.7)); }
    g.add(mesh(G.cone(4.8, 1.8, 8), C.red, 0, 3.7, gz), mesh(G.sph(0.25, 0), C.gold, 0, 4.7, gz));
    root.add(g); seats.push({ x: 2.6, z: gz, ry: -Math.PI / 2, y: 0.2 });
    at(P.bench(0), 2.7, gz, -Math.PI / 2, 0.05);
    for (let z = 70; z < 140; z += 6) coins.push({ x: 0, y: 1.2, z });
  }
  const islets = { review: LANDS[1], dock: LANDS[2] };
  { // Review Hall
    const { x, z } = islets.review, g = new THREE.Group();
    g.add(mesh(G.cyl(12, 12, 0.08, 40), '#E6DFCF', 0, 0.05, 0, { noOutline: true, noShadow: true }));
    g.add(boxB(16, 0.6, 10, C.stone, 0, 0, -5), boxB(14, 6, 8, '#F4EFE4', 0, 0.6, -5.5));
    for (let i = 0; i < 6; i++) g.add(cyl(0.4, 0.45, 5.4, '#FFFFFF', -6 + i * 2.4, 0.6, -0.8, { seg: 10 }));
    g.add(boxB(15, 0.7, 2.6, '#F4EFE4', 0, 6.0, -1.2), mesh(G.roof(15.4, 2.6, 10), '#3D7FD9', 0, 6.6, -4.6));
    g.add(cyl(2.4, 2.4, 1.2, '#F4EFE4', 0, 9.0, -5.5, { seg: 16 }), mesh(G.sph(2.4, 2), C.lime, 0, 10.2, -5.5, { s: [1, 0.8, 1] }));
    g.add(boxB(2.4, 3.4, 0.2, '#6B4A2E', 0, 0.6, -1.5));
    const stamp = new THREE.Group(); stamp.add(cyl(1.4, 1.4, 0.6, C.red, 0, 1.6, 0, { seg: 20 }), cyl(0.35, 0.5, 1.6, C.wood2, 0, 2.2, 0, { seg: 10 }), mesh(G.sph(0.7, 1), C.wood2, 0, 4.0, 0), cyl(1.8, 2.0, 1.6, C.stone, 0, 0, 0, { seg: 16 }));
    g.add(stamp.translateZ(6));
    for (const s of [-1, 1]) { g.add(P.lamp().translateX(s * 4).translateZ(3)); g.add(P.tree(0.3 + s, 1.2).translateX(s * 9).translateZ(4)); g.add(P.bench(0).translateX(s * 6).translateZ(7.5).rotateY(Math.PI)); seats.push({ x: x + s * 6, z: z + 7.38, ry: Math.PI, y: 0 }); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; inst.place('flowers', () => T.flowers(0.2 + i * 0.08), x + Math.cos(a) * 14, 0, z + Math.sin(a) * 14, a); }
    inst.place('bike', T.bike, x - 9, 0, z - 2, Math.PI / 2); inst.place('bike', T.bike, x + 9, 0, z - 2, -Math.PI / 2);
    npcs.push({ id: 'review-visitor-0', role: 'tourist', name: 'VISITOR LILY', x: x - 6, z: z + 4, y: 0, ry: 0.7, mode: 'walk', home: { x, z, r: 9 }, crowd: false });
    npcs.push({ id: 'review-visitor-1', role: 'builder', name: 'BUILDER SAM', x: x + 6, z: z + 4, y: 0, ry: -0.7, mode: 'walk', home: { x, z, r: 9 }, crowd: false });
    const nb = nameBoard('REVIEW HALL', { accent: C.lime, w: 7, h: 1.3 }); nb.position.set(0, 6.35, 0.15); g.add(nb);
    g.position.set(x, 0, z); root.add(g);
    addBox(x - 8, z - 10, x + 8, z - 0.3); addPlat(x - 8, z - 10, x + 8, z - 0.3, 0.6); addC(x, z + 6, 2.1); addC(x - 9, z + 4, 0.6); addC(x + 9, z + 4, 0.6);
    labels.push({ id: 'review', text: 'REVIEW HALL', x, y: 14, z: z - 3 });
  }
  { // Admin Command Isle (north of Review Hall)
    const ax = 0, az = -184, ag = new THREE.Group();
    ag.add(mesh(G.cyl(17, 17, 0.12, 40), '#243044', 0, 0.06, 0, { noOutline: true, noShadow: true }));
    ag.add(boxB(20, 0.6, 13, '#3A465C', 0, 0, -4), boxB(18, 7.2, 11, '#1E2738', 0, 0.6, -4.5));
    // Glowing cyan architectural ribs & upper glass command deck
    ag.add(boxB(18.6, 0.25, 11.6, '#5CE1E6', 0, 7.8, -4.5));
    ag.add(boxB(14, 3.2, 8, '#29364E', 0, 8.0, -5), mesh(G.box(13.2, 2.4, 8.1), M('#5CE1E6', { emissive: '#38B6FF', emissiveIntensity: 0.35 }), 0, 9.4, -5, { noOutline: true }));
    // Twin glowing front security screens & arched command portal door
    for (const sx of [-5.2, 5.2]) {
      ag.add(boxB(3.8, 2.4, 0.2, '#10151D', sx, 2.2, 1.15), mesh(G.box(3.4, 2.0, 0.06), M('#5CE1E6', { emissive: '#5CE1E6', emissiveIntensity: 0.75 }), sx, 3.4, 1.25, { noOutline: true }));
    }
    ag.add(boxB(3.2, 3.6, 0.25, '#5CE1E6', 0, 0.6, 1.05), mesh(G.box(2.6, 3.1, 0.3), M('#101824', { emissive: '#2B5B84', emissiveIntensity: 0.5 }), 0, 2.2, 1.06, { noOutline: true }));
    // Command rooftop dish & blinking beacon
    ag.add(cyl(0.18, 0.24, 3.4, '#8A939C', 0, 11.2, -5, { seg: 8 }));
    const ab = mesh(G.sph(0.36, 0), M('#5CE1E6', { emissive: '#5CE1E6', emissiveIntensity: 1.2 }), 0, 14.8, -5, { noOutline: true }); ab.userData.dynamic = true; ab.userData.blink = true; ag.add(ab);
    const anb = nameBoard('ADMIN COMMAND HQ', { bg: '#10151D', fg: '#5CE1E6', accent: '#F2C06B', w: 9.2, h: 1.5 }); anb.position.set(0, 6.4, 1.28); ag.add(anb);
    for (const s of [-1, 1]) {
      ag.add(P.lamp().translateX(s * 6).translateZ(5.5));
      ag.add(T.palm(0.45).translateX(s * 12.5).translateZ(2));
      ag.add(P.bench(0).translateX(s * 8).translateZ(8).rotateY(Math.PI));
      seats.push({ x: ax + s * 8, z: az + 7.88, ry: Math.PI, y: 0 });
    }
    ag.position.set(ax, 0, az); root.add(ag);
    addBox(ax - 9.5, az - 10.5, ax + 9.5, az + 1.1); addPlat(ax - 10, az - 10.5, ax + 10, az + 2.5, 0.6);
    doors.push({ id: 'adminhq-door', kind: 'adminhq', name: 'ADMIN COMMAND HQ', x: ax, z: az + 2.4, ry: 0, accent: '#5CE1E6', y: 0.6, interactR: 3.4 });
    stations.push({ id: 'portal-adminhq', type: 'portal', name: 'ADMIN COMMAND ISLE', x: ax, z: az + 13.5, face: 0, accent: '#5CE1E6' });
    npcs.push({ id: 'admin-guard', role: 'mayor', name: 'COMMANDER TOMMY', x: ax + 3.4, z: az + 3.4, y: 0.6, ry: -0.4, mode: 'stand' });
    addC(ax + 3.4, az + 3.4, 0.45);
    labels.push({ id: 'adminhq', text: 'ADMIN COMMAND HQ', x: ax, y: 16, z: az - 4 });
  }
  { // Harbour: piers, crane, containers, a launch pad
    const { x, z } = islets.dock, g = new THREE.Group();
    g.add(mesh(G.box(36, 0.08, 20), '#C9C3B5', 0, 0.05, 0, { noOutline: true, noShadow: true }));
    for (const pz of [-14]) { for (let px = 4; px < 34; px += 0.55) g.add(mesh(G.box(0.48, 0.14, 3.2), C.wood, px, 0.12, pz)); for (let px = 4; px < 34; px += 5) for (const s of [-1, 1]) g.add(boxB(0.24, 3, 0.24, C.wood2, px, -2.4, pz + s * 1.6)); jetties.push({ x0: x + 4, z0: z + pz, x1: x + 34, z1: z + pz, w: 3.2 }); }
    const cont = ['#E2574C', '#3D7FD9', '#F2C06B', '#4C9A4A'];
    for (let i = 0; i < 6; i++) g.add(boxB(5, 2.4, 2.4, cont[i % 4], -12 + (i % 3) * 5.4, i > 2 ? 2.4 : 0, -6));
    const crane = new THREE.Group(); crane.add(boxB(1, 12, 1, C.gold, 0, 0, 0), boxB(14, 0.8, 0.8, C.gold, 4, 12, 0), boxB(3, 2, 2, C.dark, -2.5, 11.4, 0), boxB(0.06, 6, 0.06, C.dark, 9.5, 6.2, 0), boxB(1.6, 0.4, 1.6, C.dark, 9.5, 5.8, 0));
    crane.position.set(6, 0, -6); g.add(crane);
    const pad = new THREE.Group(); pad.add(cyl(4.5, 4.8, 0.6, C.stone2, 0, 0, 0, { seg: 16 }), cyl(3.4, 3.4, 0.05, '#F2C06B', 0, 0.6, 0, { seg: 16, noOutline: true }));
    const rk = new THREE.Group(); rk.add(cyl(1.4, 1.4, 10, '#F4F1EA', 0, 0.6, 0, { seg: 14 }), cyl(1.42, 1.42, 1, C.red, 0, 6, 0, { seg: 14 }), mesh(G.cone(1.4, 3.6, 14), C.red, 0, 12.4, 0));
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; rk.add(mesh(G.box(0.2, 3, 1.8), C.red, Math.sin(a) * 1.8, 2.2, Math.cos(a) * 1.8, { ry: a })); }
    rk.add(mesh(G.cyl(0.5, 0.5, 0.15, 14), M('#A9DCEB'), 0, 8.4, 1.4, { rx: Math.PI / 2, noOutline: true }));
    pad.add(rk, boxB(1, 13, 1, '#C64B3E', 3.6, 0.6, 0), boxB(2.6, 0.3, 0.3, '#C64B3E', 2.4, 9, 0));
    pad.position.set(-13, 0, -17); g.add(pad);
    const nb = nameBoard('HARBOUR', { accent: C.orange, w: 6, h: 1.2 }); nb.position.set(-20, 2.4, 0); nb.rotation.y = -Math.PI / 2;
    g.add(nb, boxB(0.2, 2, 0.2, C.dark, -20, 0, -2.4), boxB(0.2, 2, 0.2, C.dark, -20, 0, 2.4));
    g.position.set(x, 0, z); root.add(g);
    addC(x - 13, z - 17, 4.9, 0.6); addPlat(x - 17.4, z - 21.4, x - 8.6, z - 12.6, 0.62, { circle: { x: x - 13, z: z - 17, r: 4.6 } }); addC(x - 13, z - 17, 1.5); addC(x + 6, z - 6, 0.8);
    for (const [bx, bz, c, ry] of [[x + 20, z - 19, C.red, Math.PI / 2], [x + 26, z - 9.5, C.blue, Math.PI / 2]]) { const bt = P.boat(c); bt.position.set(bx, WATER_Y + 0.1, bz); bt.rotation.y = ry; root.add(bt); anim.boats.push({ obj: bt, moored: true, y: WATER_Y + 0.1, ph: bx }); }
    labels.push({ id: 'dock', text: 'HARBOUR', x, y: 16, z });
  }

  // ---------- outer archipelago ----------
  const ctx = { root, inst, at, addC, addBox, addPlat, labels, anim, doors, stations, npcs, coins, seats, lands: LANDS, hill: hillAt, critters, jetties, pickups, steps, buoys, colliders, plats };
  buildIslands(ctx);
  buildExpansion(ctx);
  (ctx.extra ||= {}).fill = buildFill(ctx); // detail scenes + their people on bare patches of the outer islands

  // far scenery islets (kept clear of outer shipping lanes)
  const farIslets = [];
  { const r = rng(0.913); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + r() * 0.3, d = 560 + r() * 140, x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d, s = 6 + r() * 12;
      if (sdLand(x, z) < s + 35) continue;
      farIslets.push({ x, z, r: s + 4 });
      root.add(cyl(s, s + 4, 1.2, '#F1E2B8', x, -1.4, z, { seg: 14, noOutline: true }), cyl(s - 1, s, 0.8, C.grass, x, -0.4, z, { seg: 14, noOutline: true }));
      for (let k = 0; k < Math.round(s / 2.5); k++) inst.place(r() > 0.5 ? 'pine' : 'palm', r() > 0.5 ? () => T.pine(0.3) : () => T.palm(0.4), x + (r() - 0.5) * s, 0.2, z + (r() - 0.5) * s, r() * 6, 1 + r()); } }

  for (const b of buildings) labels.push({ id: b.room.slug, text: b.room.name, x: b.x, y: b.built.h + 2.5, z: b.z, room: b.room });
  const instanced = inst.build({ hull: 0.045 });

  // ---------- gameplay data ----------
  const GS = 8;
  const gridOf = (list, box, pad = 0.75) => { const g = new Map(); list.forEach(c => { const [x0, z0, x1, z1] = box(c); for (let gx = Math.floor((x0 - pad) / GS); gx <= Math.floor((x1 + pad) / GS); gx++) for (let gz = Math.floor((z0 - pad) / GS); gz <= Math.floor((z1 + pad) / GS); gz++) { const k = `${gx},${gz}`; if (!g.has(k)) g.set(k, []); g.get(k).push(c); } }); return g; };
  const cGrid = gridOf(colliders, c => c.r != null ? [c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r] : [c.x0, c.z0, c.x1, c.z1]);
  const pGrid = gridOf(plats, p => [p.x0, p.z0, p.x1, p.z1]);
  const sGrid = gridOf(steps, s => [s.x - s.r, s.z - s.r, s.x + s.r, s.z + s.r]);
  const cell = (g, x, z) => g.get(`${Math.floor(x / GS)},${Math.floor(z / GS)}`) || [];
  const inPlat = (p, x, z) => p.circle ? Math.hypot(x - p.circle.x, z - p.circle.z) <= p.circle.r : x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1;
  const gal = ctx.gallery;

  /** Highest walkable surface under (x,z) reachable from height y (default: the highest of all). null = water. */
  function groundAt(x, z, y = Infinity) {
    let best = null;
    for (const l of LANDS) { const d = sdRR(x - l.x, z - l.z, l.hx, l.hz, l.r); if (d <= 0.5) { if (!l.custom) best = Math.max(best ?? -9, l.id === 'forest' ? hillAt(x, z) : 0); } else if (d < 4.6) best = Math.max(best ?? -9, -0.5); }
    if (Math.abs(x) <= 14 && Math.abs(z) <= 14) best = Math.max(best ?? -9, Math.hypot(x, z) <= 12.5 ? 0.14 : 0.1);
    else if (Math.abs(x) <= HALF - 2 && Math.abs(z) <= HALF - 2) {
      const gx = Math.round((x + 8) / CELL), gy = Math.round((z + 8) / CELL);
      if (gx >= MIN && gx <= MAX && gy >= MIN && gy <= MAX && Math.abs(x - (gx * CELL - 8)) <= LOT / 2 && Math.abs(z - (gy * CELL - 8)) <= LOT / 2 && (rooms.has(`${gx},${gy}`) || civicAt.has(`${gx},${gy}`))) best = Math.max(best ?? -9, 0.1);
    }
    if (Math.hypot(x - islets.review.x, z - islets.review.z) <= 12) best = Math.max(best ?? -9, 0.09);
    if (Math.hypot(x - 0, z - (-184)) <= 17) best = Math.max(best ?? -9, 0.12);
    if (Math.abs(x - islets.dock.x) <= 18 && Math.abs(z - islets.dock.z) <= 10) best = Math.max(best ?? -9, 0.09);
    for (const b of BRIDGES) { const h = onBridge(b, x, z); if (h != null) best = Math.max(best ?? -9, h); }
    if (Math.abs(x) <= PIER.w / 2 - 0.2 && z >= PIER.z0 - 1 && z <= PIER.z1 + 0.5) best = Math.max(best ?? -9, 0.19);
    if (Math.hypot(x, z - PIER.gz) < 3.9) best = Math.max(best ?? -9, 0.2);
    for (const j of jetties) if (onSeg(j, x, z)) best = Math.max(best ?? -9, 0.19);
    for (const p of cell(pGrid, x, z)) if (inPlat(p, x, z) && p.y <= y + 0.75) best = Math.max(best ?? -9, p.y);
    for (const s of cell(sGrid, x, z)) if (Math.hypot(x - s.x, z - s.z) < s.r && s.y <= y + 0.75) best = Math.max(best ?? -9, s.y);
    if (gal && y > gal.y - 2) { const d = Math.hypot(x - gal.x, z - gal.z); if (d > gal.r0 - 0.3 && d < gal.r1 + 0.4) best = Math.max(best ?? -9, gal.y); }
    return best;
  }
  /** Solid raised surfaces you cannot step onto from height y (walls of containers, the stage, etc.). */
  function blockedAt(x, z, y) { for (const p of cell(pGrid, x, z)) if (!p.under && inPlat(p, x, z) && p.y > y + 0.75) return true; return false; }
  /** Resolve a circle of radius r at (x,z), feet at height y, against colliders. Returns corrected [x,z]. */
  function collide(x, z, r = 0.4, y = 0) {
    for (let pass = 0; pass < 3; pass++) for (const c of cell(cGrid, x, z)) {
      if (c.top != null && y >= c.top - 0.05) continue;
      if (c.r != null) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-4) { x = c.x + dx / d * m; z = c.z + dz / d * m; } }
      else { const px = Math.max(c.x0, Math.min(x, c.x1)), pz = Math.max(c.z0, Math.min(z, c.z1)), dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
        if (d < r) { if (d > 1e-4) { x = px + dx / d * r; z = pz + dz / d * r; } else { const l = x - c.x0, ri = c.x1 - x, t = z - c.z0, bo = c.z1 - z, m = Math.min(l, ri, t, bo); if (m === l) x = c.x0 - r; else if (m === ri) x = c.x1 + r; else if (m === t) z = c.z0 - r; else z = c.z1 + r; } } }
    }
    if (gal && y > gal.y - 1) { const dx = x - gal.x, dz = z - gal.z, d = Math.hypot(dx, dz); if (d < 5) { const k = Math.max(gal.r0, Math.min(gal.r1, d)) / Math.max(1e-4, d); x = gal.x + dx * k; z = gal.z + dz * k; } }
    return [x, z];
  }
  function districtAt(x, z) {
    for (const l of LANDS.slice(1)) if (sdRR(x - l.x, z - l.z, l.hx, l.hz, l.r) < 6) return { id: l.id, name: l.name, sub: l.sub };
    for (const b of BRIDGES) if (onBridge(b, x, z) != null) return { id: 'bridge-' + b.to, name: b.name || 'FOOTBRIDGE', sub: `TO ${LANDS.find(l => l.id === b.to).name}` };
    if (z > HALF - 1 && Math.abs(x) < 6) return { id: 'pier', name: 'SUNSET PIER', sub: 'THE LONG WALK TO THE BEACH' };
    if (Math.abs(x) < 17 && Math.abs(z) < 17) return { id: 'plaza', name: 'TRIBE SQUARE', sub: 'WHERE EVERY STREET BEGINS' };
    if (sdLand(x, z) > 0) return { id: 'sea', name: 'OPEN WATER', sub: 'SWIM, OR TAKE A FERRY' };
    if (Math.abs(x) >= Math.abs(z)) return x > 0 ? { id: 'east', name: 'SIGNAL STREET', sub: 'LOUD IDEAS, BRIGHT SIGNS' } : { id: 'west', name: 'GARDEN WALK', sub: 'SLOW STREETS FOR DEEP WORK' };
    return z < 0 ? { id: 'north', name: 'MAKERS ROW', sub: 'BUILT AT NIGHT, SHIPPED BY MORNING' } : { id: 'south', name: 'MARKET LANE', sub: 'STALLS, SNACKS AND SIDE PROJECTS' };
  }
  function surfaceAt(x, z, y = 0) { // for footstep sounds
    if (gal && y > gal.y - 1) return 'metal';
    if (Math.abs(x) <= PIER.w / 2 && z >= PIER.z0 && z <= PIER.z1) return 'wood';
    for (const b of BRIDGES) if (onBridge(b, x, z) != null) return 'wood';
    for (const j of jetties) if (onSeg(j, x, z)) return 'wood';
    for (const l of LANDS) { const d = sdRR(x - l.x, z - l.z, l.hx, l.hz, l.r); if (d <= 0.5) { if (l.sand) return 'sand'; if (l.id === 'main') { const onStreet = lines.some(k => Math.abs(x - k) < 2.2 || Math.abs(z - k) < 2.2); if (onStreet || (Math.abs(x) < 14 && Math.abs(z) < 14)) return 'stone'; } return 'grass'; } if (d < 4.6) return 'sand'; }
    return 'water';
  }

  root.traverse(o => { if (o.userData.flag) anim.flags.push(o); if (o.userData.sock) anim.socks.push(o); if (o.userData.blink) anim.blinks.push(o); if (o.userData.bob) anim.bobs.push(o); });
  return { root, instanced, buildings, plots, portal, arch, anim, labels, colliders, doors, stations, npcs, coins, seats, critters, pickups, buoys, farIslets, lighthouse: ctx.lighthouse, gallery: gal, runway: ctx.runway, extra: ctx.extra || {},
    groundAt, blockedAt, collide, districtAt, surfaceAt, hill: hillAt, spawn: { x: 0, z: 8.5 } };
}

// billboards: our own copy, placed in park cells next to the plaza approaches
const BILLBOARDS = [
  { gx: -2, gy: 2, letter: 'V', title: 'Every member gets a building', sub: 'join, build your room, get approved', tile: C.lime, ry: Math.PI / 4 },
  { gx: 3, gy: -2, letter: '$', title: 'A plot costs $10', sub: 'simulated checkout, no real money', tile: C.gold, ry: -Math.PI / 4 },
  { gx: -2, gy: -2, letter: 'F', title: 'Ferries run all day', sub: 'from the harbour to every island', tile: C.blue, ry: Math.PI * 0.75 },
  { gx: 3, gy: 3, letter: 'P', title: 'Portals link the islands', sub: 'step through the gate in Tribe Square', tile: C.orange, ry: -Math.PI * 0.75 },
];
