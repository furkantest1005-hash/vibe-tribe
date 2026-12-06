// The outer archipelago: Sunset Beach, Tribe Skyport, Festival Isle, Pine Ridge, Windmill Farm, plus
// the rebuilt Lighthouse Point and the harbour's ferry terminal. Also civic buildings, decor templates,
// ferry jetties, portals, quest-giver spots, wandering crowds, critters and coins.
// Everything here is fictional: role-named NPCs and invented businesses, no real people or brands.
import * as THREE from 'three';
import { M, G, mesh, boxB, cyl, INK, hash, rng, shade } from './toon.js';
import * as P from './props.js';
import * as F from './flora.js';
import { C } from './props.js';
import * as L from './landmarks.js';
import * as V from './vehicles.js';
import { makeBuilding, nameBoard } from './buildings.js';

// ---------- decor templates (instanced) ----------
export const T = {
  palm: (s = 0.4) => F.palm(s, 1),
  tree: (s) => F.broadleaf(s, 1.05, 'green'), pine: (s) => F.conifer(s, 5, 0.9), bush: (s) => F.shrub(s, true),
  tallPine: (s = 0.3) => F.conifer(s, 7, 1.15), birch: (s = 0.2) => F.birch(s, 1),
  oak: (s = 0.5) => F.broadleaf(s, 1.35, 'deep'), blossom: (s = 0.5) => F.broadleaf(s, 1, 'blossom'), autumn: (s = 0.5) => F.broadleaf(s, 1.1, 'autumn'),
  cypress: (s = 0.6) => F.cypress(s, 1), shrub: (s = 0.3) => F.shrub(s, false),
  flowers: (s = 0.5) => { const r = rng(s), g = new THREE.Group(), cols = ['#E2574C', '#F2C06B', '#F4F1EA', '#B07BE0', '#E86AA6', '#3D7FD9']; for (let i = 0; i < 7; i++) { const x = (r() - 0.5) * 1.4, z = (r() - 0.5) * 1.4; g.add(mesh(G.cyl(0.02, 0.02, 0.35, 3), '#4C9A4A', x, 0.17, z, { noOutline: true, noShadow: true }), mesh(G.sph(0.09, 0), cols[Math.floor(r() * cols.length)], x, 0.37, z, { noOutline: true, noShadow: true })); } return g; },
  grass: (s = 0.5) => { const r = rng(s), g = new THREE.Group(); for (let i = 0; i < 6; i++) g.add(mesh(G.cone(0.07, 0.5 + r() * 0.3, 3), i % 2 ? '#7FB866' : '#6AA857', (r() - 0.5) * 0.6, 0.25, (r() - 0.5) * 0.6, { rz: (r() - 0.5) * 0.5, noOutline: true, noShadow: true })); return g; },
  rock: (s = 0.2) => P.rock(s, 1),
  bench: () => P.bench(0), lamp: () => P.lamp(), bin: () => P.bin(), bike: () => P.bike(0),
  umbrella: (s = 0.3) => { const r = rng(s), cols = ['#E2574C', '#3D7FD9', '#F2C06B', '#2FA394', '#E86AA6'], c = cols[Math.floor(r() * 5)], g = new THREE.Group(); g.add(cyl(0.04, 0.04, 2.5, '#F4F1EA', 0, 0, 0, { seg: 5 })); g.add(mesh(G.cone(1.6, 0.7, 8), c, 0, 2.5, 0), mesh(G.sph(0.12, 0), '#F4F1EA', 0, 2.9, 0)); g.add(mesh(G.box(0.9, 0.04, 1.9), cols[(Math.floor(r() * 5) + 2) % 5], 1.2, 0.03, 0.4, { noOutline: true }), boxB(0.6, 0.3, 1.5, '#F4F1EA', -1.1, 0, 0.3, { rx: -0.1 })); return g; },
  wheat: () => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) g.add(mesh(G.cone(0.12, 0.9, 4), '#E8C97A', (i - 2) * 0.5, 0.45, 0, { noOutline: true, noShadow: true })); return g; },
  cabbage: () => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) g.add(mesh(G.sph(0.28, 0), i % 2 ? '#7FB866' : '#5FAE57', (i - 1.5) * 0.7, 0.2, 0, { noShadow: true })); return g; },
  pumpkin: () => { const g = new THREE.Group(); g.add(mesh(G.sph(0.42, 1), '#F29A4A', 0, 0.32, 0, { s: [1.2, 0.85, 1.2], noShadow: true }), cyl(0.05, 0.06, 0.2, '#5B4330', 0, 0.62, 0, { seg: 5, noShadow: true })); return g; },
  sunflower: () => { const g = new THREE.Group(); g.add(cyl(0.05, 0.06, 2, '#4C9A4A', 0, 0, 0, { seg: 5, noShadow: true }), mesh(G.cyl(0.42, 0.42, 0.08, 10), '#F2C06B', 0, 2.1, 0.05, { rx: Math.PI / 2 - 0.3, noShadow: true }), mesh(G.cyl(0.2, 0.2, 0.1, 8), '#6B4A2E', 0, 2.12, 0.1, { rx: Math.PI / 2 - 0.3, noOutline: true, noShadow: true })); return g; },
  hay: () => cyl(0.7, 0.7, 1.2, '#E8C97A', 0, 0, 0, { rz: Math.PI / 2, seg: 12 }),
  fence: () => P.fence(4),
  mushroom: () => { const g = new THREE.Group(); g.add(cyl(0.08, 0.1, 0.3, '#F4F1EA', 0, 0, 0, { seg: 6, noShadow: true }), mesh(G.sph(0.22, 1), '#E2574C', 0, 0.32, 0, { s: [1, 0.6, 1], noShadow: true })); return g; },
  lightPole: () => { const g = new THREE.Group(); g.add(cyl(0.08, 0.1, 5, '#2E3440', 0, 0, 0, { seg: 6 })); return g; },
  runwayLight: () => mesh(G.box(0.4, 0.25, 0.4), M('#FFF2B0', { emissive: '#FFE9A8', emissiveIntensity: 0.3, night: '#FFE9A8' }), 0, 0.12, 0, { noOutline: true, noShadow: true }),
  towel: (s = 0.3) => { const r = rng(s), cols = ['#E2574C', '#3D7FD9', '#F2C06B', '#2FA394', '#B07BE0']; return mesh(G.box(1, 0.03, 2), cols[Math.floor(r() * 5)], 0, 0.03, 0, { noOutline: true, noShadow: true }); },
  shell: () => mesh(G.cone(0.12, 0.1, 5), '#F7D9C2', 0, 0.04, 0, { rx: Math.PI / 2, noOutline: true, noShadow: true }),
  log: () => cyl(0.32, 0.32, 2.4, '#8E6440', 0, 0, 0, { rz: Math.PI / 2, seg: 8 }),
  crate: () => boxB(1, 1, 1, '#B98757', 0, 0, 0),
  barrel: () => cyl(0.4, 0.4, 1, '#8E4A37', 0, 0, 0, { seg: 10 }),
};

// ---------- small set pieces ----------
function stall(color, goods = ['#E2574C', '#F29A4A', '#F2C06B', '#5FAE57']) {
  const g = new THREE.Group();
  g.add(boxB(2.8, 1, 1.4, C.wood, 0, 0, 0), boxB(2.9, 0.1, 1.5, C.wood2, 0, 1, 0));
  for (const [x, z] of [[-1.35, -0.65], [1.35, -0.65], [-1.35, 0.65], [1.35, 0.65]]) g.add(boxB(0.1, 2.4, 0.1, C.wood2, x, 0, z));
  for (let i = 0; i < 5; i++) g.add(mesh(G.box(0.6, 0.08, 1.9), i % 2 ? '#F7F3EA' : color, -1.2 + i * 0.6, 2.55, 0.1, { rx: 0.25 }));
  for (let i = 0; i < 10; i++) g.add(mesh(G.sph(0.14, 0), goods[i % goods.length], -1 + (i % 5) * 0.5, 1.2, 0.35 - Math.floor(i / 5) * 0.3, { noOutline: true }));
  return g;
}
function lifeguardTower() {
  const g = new THREE.Group();
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(boxB(0.18, 3, 0.18, '#F4F1EA', x, 0, z));
  g.add(boxB(2.6, 0.2, 2.6, '#E2574C', 0, 3, 0), boxB(2.4, 1.4, 0.1, '#E2574C', 0, 3.2, -1.2), mesh(G.roof(2.8, 0.8, 2.8), '#F4F1EA', 0, 4.6, 0));
  for (let i = 0; i < 6; i++) g.add(boxB(1, 0.08, 0.3, '#B98757', 0, i * 0.5, 1.4 + i * 0.25));
  g.add(boxB(0.08, 3.6, 0.08, '#2E3440', 1.2, 4.6, 1.2), mesh(G.box(0.8, 0.5, 0.04), '#E2574C', 1.62, 7.8, 1.2, { noOutline: true }));
  return g;
}
function volleyNet() { const g = new THREE.Group(); for (const s of [-1, 1]) g.add(cyl(0.06, 0.06, 2.6, '#F4F1EA', s * 4.5, 0, 0, { seg: 6 })); g.add(mesh(G.box(9, 0.9, 0.04), M('#F4F1EA', { transparent: true, opacity: 0.7 }), 0, 2.1, 0, { noOutline: true })); g.add(mesh(G.sph(0.22, 1), '#F2C06B', 1.5, 0.22, 2)); return g; }
function iceCart() { const g = new THREE.Group(); g.add(boxB(2, 1.1, 1, '#F7D9C2', 0, 0.35, 0), cyl(0.35, 0.35, 0.12, INK, -0.7, 0, 0.55, { rx: Math.PI / 2 }), cyl(0.35, 0.35, 0.12, INK, 0.7, 0, 0.55, { rx: Math.PI / 2 }), cyl(0.04, 0.04, 1.8, '#F4F1EA', 0, 1.45, 0, { seg: 5 })); for (let i = 0; i < 6; i++) g.add(mesh(G.box(0.5, 0.06, 2.2), i % 2 ? '#E86AA6' : '#F4F1EA', -1.25 + i * 0.5, 3.2, 0, { rx: 0.15 })); for (let i = 0; i < 3; i++) g.add(mesh(G.sph(0.16, 1), ['#E86AA6', '#F2C06B', '#7A5233'][i], -0.5 + i * 0.5, 1.6, 0)); return g; }
function buoy(color = '#E2574C') { const g = new THREE.Group(); g.add(cyl(0.6, 0.8, 1.4, color, 0, -0.6, 0, { seg: 10 }), cyl(0.06, 0.06, 1.2, '#2E3440', 0, 0.8, 0, { seg: 5 }), mesh(G.sph(0.18, 0), M('#FFE9A8', { emissive: '#FFE9A8', emissiveIntensity: 0.4, night: '#FFE9A8' }), 0, 2.1, 0, { noOutline: true })); g.userData.dynamic = true; g.userData.bobber = true; return g; }
function tent(color) { const g = new THREE.Group(); g.add(mesh(G.cone(2.2, 2.4, 4), color, 0, 1.2, 0, { ry: Math.PI / 4 }), mesh(G.box(0.8, 1.2, 0.05), INK, 0, 0.6, 1.5, { noOutline: true })); return g; }
function stringLights(ax, az, bx, bz, h = 4.2, n = 14) {
  const g = new THREE.Group(), bulbs = ['#FFE9A8', '#FF9A8A', '#9AE0FF', '#B8FF9A'];
  for (const [x, z] of [[ax, az], [bx, bz]]) g.add(cyl(0.08, 0.1, h, '#2E3440', x, 0, z, { seg: 6 }));
  for (let i = 0; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = h - Math.sin(t * Math.PI) * 0.9; g.add(mesh(G.sph(0.12, 0), M(bulbs[i % 4], { emissive: bulbs[i % 4], emissiveIntensity: 0.5, night: bulbs[i % 4] }), x, y - 0.1, z, { noOutline: true, noShadow: true })); }
  return g;
}
function hangar(w = 22, d = 18, color = '#C9CED3') { const g = new THREE.Group(); g.add(mesh(G.halfCyl(w / 2, d, 20), color, 0, 0, 0, { ry: 0 })); g.add(boxB(w - 4, 7, 0.3, '#5D6672', 0, 0, d / 2 - 0.1), boxB(w * 0.9, 0.5, d + 0.4, '#8A939C', 0, 0, 0, { noOutline: true })); for (let i = 0; i < 6; i++) g.add(boxB(0.1, 6.6, 0.32, '#3A4150', -w / 2 + 3 + i * (w - 6) / 5, 0, d / 2 + 0.05, { noOutline: true })); return g; }
function farmAnimal(kind) {
  const g = new THREE.Group(), sheep = kind === 'sheep';
  const body = sheep ? '#F4F1EA' : '#F4F1EA', headC = sheep ? '#2E3440' : '#F4F1EA';
  g.add(mesh(sheep ? G.sph(0.6, 1) : G.box(1, 0.8, 1.8), body, 0, 0.95, 0, { s: sheep ? [1, 0.85, 1.35] : 1 }));
  if (!sheep) for (let i = 0; i < 3; i++) g.add(mesh(G.box(0.4, 0.4, 0.05), INK, (i - 1) * 0.3, 1.0 + (i % 2) * 0.2, 0.3 - i * 0.4, { ry: Math.PI / 2, noOutline: true }).translateX(0.48));
  g.add(mesh(G.box(0.45, 0.45, 0.55), headC, 0, 1.2, sheep ? 0.9 : 1.1));
  if (!sheep) g.add(mesh(G.box(0.4, 0.2, 0.1), '#F29A9A', 0, 1.05, 1.4, { noOutline: true }), mesh(G.cone(0.06, 0.2, 4), '#E8C97A', -0.18, 1.5, 1.1), mesh(G.cone(0.06, 0.2, 4), '#E8C97A', 0.18, 1.5, 1.1));
  for (const [x, z] of [[-0.3, -0.5], [0.3, -0.5], [-0.3, 0.5], [0.3, 0.5]]) g.add(boxB(0.16, 0.6, 0.16, INK, x, 0, z));
  g.userData.dynamic = true; return g;
}

// ---------- civic buildings (reuse the member-building styles with invented names) ----------
const CIVIC = {
  mart: { name: 'TRIBE MART', category: 'shop', accent: '#7EE04A', walls: '#F3EEE2', tiles: 2 },
  cafe: { name: 'BYTE CAFE', category: 'web design', accent: '#F29A4A', walls: '#F7E9D6', tiles: 1 },
  cinema: { name: 'PIXEL CINEMA', category: 'film', accent: '#E2574C', walls: '#2E3440', tiles: 3 },
  library: { name: 'OPEN LIBRARY', category: 'learn', accent: '#3D7FD9', walls: '#F4EFE4', tiles: 2 },
  arcade: { name: 'ARCADE 8', category: 'art', accent: '#B07BE0', walls: '#2F2A44', tiles: 1 },
  townhall: { name: 'TOWN HALL', category: 'community', accent: '#F2C06B', walls: '#F4EFE4', tiles: 3 },
  bakery: { name: 'CRUMB BAKERY', category: 'shop', accent: '#E86AA6', walls: '#FBE9EF', tiles: 1 },
  post: { name: 'POST OFFICE', category: 'mail', accent: '#E2574C', walls: '#F3EEE2', tiles: 2 },
  hotel: { name: 'HOTEL HORIZON', category: 'consult', accent: '#2FA394', walls: '#F7F1E6', tiles: 4 },
  surf: { name: 'SURF SHACK', category: 'web design', accent: '#2FA394', walls: '#BFE8E0', tiles: 1 },
  terminal: { name: 'FERRY TERMINAL', category: 'ship', accent: '#F2C06B', walls: '#E3E7EA', tiles: 2 },
  skyport: { name: 'SKYPORT TERMINAL', category: 'cloud', accent: '#3D7FD9', walls: '#E3E7EA', tiles: 2 },
  cabin: { name: 'RANGER CABIN', category: 'learn', accent: '#4C9A4A', walls: '#B98757', tiles: 1 },
  farmhouse: { name: 'FARMHOUSE', category: 'community', accent: '#E2574C', walls: '#F7E9D6', tiles: 2 },
  gym: { name: 'BEACH GYM', category: 'fitness', accent: '#E2574C', walls: '#F3EEE2', tiles: 1 },
  cottage: { name: 'KEEPER COTTAGE', category: 'shop', accent: '#3D7FD9', walls: '#F4EFE4', tiles: 1 },
  mission: { name: 'MISSION CONTROL', category: 'cloud', accent: '#3D7FD9', walls: '#E3E7EA', tiles: 3 },
  petshop: { name: 'PAW PALS PETS', category: 'shop', accent: '#F29A4A', walls: '#FFF4E0', tiles: 1 },
  dive: { name: 'DEEP BLUE DIVE', category: 'web design', accent: '#2FA394', walls: '#CDEBF2', tiles: 1 },
  hostel: { name: 'HARBOUR HOSTEL', category: 'community', accent: '#B07BE0', walls: '#F4EFE4', tiles: 2 },
  workshop: { name: 'MAKER WORKSHOP', category: 'art', accent: '#F2C06B', walls: '#D8D2C4', tiles: 2 },
  diner: { name: 'CORAL DINER', category: 'shop', accent: '#E2574C', walls: '#F7E9D6', tiles: 1 },
  police: { name: 'VIBE PD STATION', category: 'safety', accent: '#3D7FD9', walls: '#E8EEF5', tiles: 2 },
  hospital: { name: 'TRIBE HOSPITAL', category: 'health', accent: '#E2574C', walls: '#F7F9FB', tiles: 3 },
  prison: { name: 'IRONROCK PRISON', category: 'security', accent: '#F29A4A', walls: '#8A9199', tiles: 3 },
  yachtclub: { name: 'PALM YACHT CLUB', category: 'ship', accent: '#2FA394', walls: '#F7F1E6', tiles: 2 },
};
export const CIVIC_KINDS = CIVIC;
export function makeCivic(kind) {
  const c = CIVIC[kind];
  return makeBuilding({ slug: `civic-${kind}`, name: c.name, content: { profile: { category: c.category }, room: { theme: { accent: c.accent, walls: c.walls, sign: '#F7F3EA' } } }, votes: { tiles: c.tiles } });
}

export const rotXZ = (x, z, ry) => [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];

/**
 * Build the outer islands into ctx.root. ctx: { root, inst, at, addC, addBox, addPlat, lands, labels, anim, doors, stations, npcs, coins, seats, hill, critters }
 */
export function buildIslands(ctx) {
  const { root, inst, at, addC, addBox, addPlat, labels, anim, doors, stations, npcs, coins, seats, lands, hill, critters, jetties } = ctx;
  const land = (id) => lands.find(l => l.id === id);
  const tree = (key, x, z, s = 1, ry = 0, r = 0.5) => { inst.place(key, () => T[key](hash(key) + 0.1), x, hill(x, z), z, ry, s); if (r) addC(x, z, r * s); };
  const bench = (x, z, ry) => { inst.place('bench', T.bench, x, hill(x, z), z, ry); seats.push({ x: x + Math.sin(ry) * 0.12, z: z + Math.cos(ry) * 0.12, ry, y: hill(x, z) }); addBox(x - 0.9, z - 0.9, x + 0.9, z + 0.9, 0.6); };
  const coinLine = (ax, az, bx, bz, n, y = 1) => { for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1), x = ax + (bx - ax) * t, z = az + (bz - az) * t; coins.push({ x, y: hill(x, z) + y, z }); } };
  const building = (kind, x, z, ry, extra = {}) => {
    const b = makeCivic(kind); b.group.position.set(x, hill(x, z), z); b.group.rotation.y = ry; root.add(b.group);
    const hw = Math.min(5.6, b.w / 2), z0 = b.dz - b.d / 2, z1 = Math.min(b.dz + b.d / 2, b.doorZ);
    const c1 = rotXZ(-hw, z0, ry), c2 = rotXZ(hw, z1, ry); addBox(x + Math.min(c1[0], c2[0]), z + Math.min(c1[1], c2[1]), x + Math.max(c1[0], c2[0]), z + Math.max(c1[1], c2[1]));
    const [dx, dz] = rotXZ(0, b.doorZ + 0.9, ry);
    doors.push({ id: `civic-${kind}`, kind, name: CIVIC[kind].name, x: x + dx, z: z + dz, ry, accent: CIVIC[kind].accent, ...extra });
    labels.push({ id: `civic-${kind}`, text: CIVIC[kind].name, x, y: b.h + 2.5, z, civic: kind });
    return b;
  };
  const npc = (id, role, name, x, z, ry, extra = {}) => { npcs.push({ id, role, name, x, z, ry, mode: 'stand', ...extra }); addC(x, z, 0.45); };
  const crowd = (island, n, cx, cz, rad, mode = 'walk', seed = 1) => { const r = rng(hash(island) + seed); for (let i = 0; i < n; i++) { const a = r() * 6.28, d = r() * rad; npcs.push({ id: `${island}-crowd-${seed}-${i}`, role: null, name: null, x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, ry: r() * 6.28, mode, home: { x: cx, z: cz, r: rad }, crowd: true }); } };
  const jetty = (id, x0, z0, x1, z1, w = 3.4) => {
    jetties.push({ x0, z0, x1, z1, w }); const g = new THREE.Group(), dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
    for (let s = 0; s < len; s += 0.55) g.add(mesh(G.box(w, 0.14, 0.48), Math.round(s * 2) % 3 ? C.wood : C.wood2, 0, 0.12, s - len / 2 + 0.27));
    for (let s = 0; s <= len; s += 3.5) for (const k of [-1, 1]) g.add(boxB(0.24, 3.4, 0.24, C.wood2, k * w / 2, -2.4, s - len / 2));
    g.add(boxB(0.5, 0.5, 0.5, '#2E3440', w / 2 - 0.4, 0.2, len / 2 - 0.6), boxB(0.5, 0.5, 0.5, '#2E3440', -w / 2 + 0.4, 0.2, len / 2 - 0.6));
    g.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); g.rotation.y = Math.atan2(dx, dz); root.add(g);
    return g;
  };
  const ferryStop = (id, name, x0, z0, x1, z1, side = 1) => {
    jetty(id, x0, z0, x1, z1); const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    const sx = x1 - ux * 1.6, sz = z1 - uz * 1.6;
    const sign = new THREE.Group(); sign.add(boxB(0.14, 2.6, 0.14, '#2E3440', 0, 0, 0)); const nb = nameBoard('FERRY · ' + name, { accent: '#F2C06B', w: 3.6, h: 0.8 }); nb.position.y = 2.9; sign.add(nb);
    const [ox, oz] = [-uz * side * 1.4, ux * side * 1.4]; sign.position.set(sx - ox, 0.2, sz - oz); sign.rotation.y = Math.atan2(-ux, -uz) + Math.PI; root.add(sign);
    stations.push({ id, type: 'ferry', name, x: sx, z: sz, boat: { x: x1 + ux * 3 + uz * side * 6.5, z: z1 + uz * 3 - ux * side * 6.5, ry: Math.atan2(ux, uz) }, out: { x: ux, z: uz } });
  };
  const portal = (id, name, x, z, ry, accent) => {
    const py = hill(x, z);
    const p = L.portalGate(accent, name); p.position.set(x, py, z); p.rotation.y = ry; root.add(p); anim.portals.push(p.userData.portal);
    // Solid circular step surfaces so walking or spawning on a portal pedestal never sinks into the stone base
    addPlat(x - 5.1, z - 5.1, x + 5.1, z + 5.1, py + 0.5, { circle: { x, z, r: 5.0 } });
    addPlat(x - 4.2, z - 4.2, x + 4.2, z + 4.2, py + 0.85, { circle: { x, z, r: 4.15 } });
    // Solid colliders for flanking rune columns & crystal pedestals
    for (const side of [-1, 1]) {
      const [px, pz] = rotXZ(side * 4.0, 0, ry); addC(x + px, z + pz, 1.05);
      const [ox, oz] = rotXZ(side * 5.8, 0, ry); addC(x + ox, z + oz, 0.9);
    }
    stations.push({ id: 'portal-' + id, type: 'portal', name, x: x + Math.sin(ry) * 2.2, z: z + Math.cos(ry) * 2.2, gx: x, gz: z, face: ry + Math.PI, accent });
  };
  const label = (id, text, x, y, z) => labels.push({ id, text, x, y, z });
  ctx.h = { land, tree, bench, coinLine, building, npc, crowd, jetty, ferryStop, portal, label, stall, tent, stringLights, buoy, iceCart, lifeguardTower };

  // ================= HARBOUR (extends the old Launch Dock) =================
  { const l = land('dock'), x = l.x, z = l.z;
    building('terminal', x - 8, z + 12, 0);
    // Move ferry jetty to the south-east shore so it stays clear of Skyport Causeway (BRIDGES[3] at z=8..40)
    ferryStop('harbour', 'HARBOUR', x + 10, z + 23, x + 10, z + 42, -1);
    npc('harbourmaster', 'captain', 'HARBOUR MASTER', x + 20, z + 3, -Math.PI / 2, { quest: 'ferry' });
    npc('fisher', 'fisher', 'OLD FISHER', x + 30, z - 14.5, Math.PI, { mode: 'fish' });
    for (let i = 0; i < 4; i++) inst.place('barrel', T.barrel, x + 14 + i * 1.1, 0, z + 20, 0);
    for (let i = 0; i < 5; i++) inst.place('crate', T.crate, x - 18 + (i % 3) * 1.2, (i > 2 ? 1 : 0), z - 18, 0);
    addBox(x - 18.6, z - 18.6, x - 15, z - 17.4, 1.9); addBox(x + 13.4, z + 19.5, x + 18, z + 20.5, 1);
    coinLine(x - 12, z - 2, x + 10, z - 2, 6); coins.push({ x: x - 9.6, y: 5.8, z: z - 6 }, { x: x - 4.2, y: 5.8, z: z - 6 }, { x: x + 1.2, y: 3.4, z: z - 6 });
    addPlat(x - 14.5, z - 7.2, x + 1.5, z - 4.8, 2.4); addPlat(x - 14.5, z - 7.2, x - 4, z - 4.8, 4.8);
    crowd('dock', 4, x - 2, z + 4, 8, 'walk', 1);
    const pb = V.speedboat('#1D417A'); pb.position.set(x - 16, -0.7, z + 30); pb.rotation.y = Math.PI * 0.25; root.add(pb); anim.boats.push({ obj: pb, moored: true, y: -0.7, ph: 1.7 });
  }

  // ================= LIGHTHOUSE POINT (rebuilt) =================
  { const l = land('light'), x = l.x, z = l.z;
    const lh = L.lighthouse(); lh.position.set(x - 3, 0, z - 3); root.add(lh); anim.lighthouse = lh; ctx.lighthouse = { x: x - 3, z: z - 3, top: lh.userData.top };
    addC(x - 3, z - 3, 3.5, lh.userData.top - 0.2);
    addPlat(x - 3 - 5.6, z - 3 - 5.6, x - 3 + 5.6, z - 3 + 5.6, 1.85, { circle: { x: x - 3, z: z - 3, r: 5.8 } });
    for (let i = 0; i < 4; i++) addPlat(x - 3 - 0.9, z - 3 + 6.1 + i * 0.5, x - 3 + 0.9, z - 3 + 6.6 + i * 0.5, 1.85 - (i + 1) * 0.42);
    { const st = new THREE.Group(); for (let i = 0; i < 4; i++) st.add(boxB(1.8, 1.85 - (i + 1) * 0.42, 0.5, '#B3AC9D', 0, 0, 6.35 + i * 0.5)); st.position.set(x - 3, 0, z - 3); root.add(st); }
    doors.push({ id: 'lighthouse', kind: 'lighthouse', name: 'LIGHTHOUSE', x: x - 3, z: z - 3 + 4.3, ry: 0, accent: '#E2574C', y: 1.85 });
    ctx.gallery = { x: x - 3, z: z - 3, y: lh.userData.top + 0.25, r0: 1.75, r1: 2.55 };
    building('cottage', x + 7, z + 6, -Math.PI / 2);
    npc('keeper', 'keeper', 'LIGHTHOUSE KEEPER', x + 2, z + 9, Math.PI, { quest: 'lighthouse' });
    ferryStop('light', 'LIGHTHOUSE', x, z - 18, x, z - 34, 1);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + 0.4; tree('pine', x + Math.cos(a) * 14, z + Math.sin(a) * 14 + 2, 1, 0, 0.5); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; inst.place('flowers', () => T.flowers(0.3 + i * 0.05), x + Math.cos(a) * 12, 0, z + Math.sin(a) * 12, a); }
    inst.place('bike', T.bike, x + 11, 0, z + 3, -Math.PI / 2);
    bench(x - 10, z + 8, Math.PI * 0.75); bench(x + 1, z - 14, Math.PI); bench(x + 11, z - 6, -Math.PI / 2);
    crowd('light', 3, x + 4, z + 8, 6, 'walk', 11);
    coinLine(x - 12, z + 12, x + 12, z + 12, 5);
    label('light', 'LIGHTHOUSE POINT', x - 3, 34, z - 3);
  }

  // ================= SUNSET BEACH =================
  { const l = land('beach'), x = l.x, z = l.z, r = rng(0.51);
    building('hotel', x - 34, z - 4, Math.PI / 2);
    building('surf', x + 26, z - 8, 0);
    building('gym', x + 40, z + 4, -Math.PI / 2);
    for (let i = 0; i < 34; i++) { const px = x - 46 + r() * 92, pz = z - 20 + r() * 40; if (Math.abs(px - x) < 4 || Math.hypot(px - (x - 34), pz - (z - 4)) < 9 || Math.hypot(px - (x + 26), pz - (z - 8)) < 8 || Math.hypot(px - (x + 40), pz - (z + 4)) < 8) continue; tree('palm', px, pz, 0.9 + r() * 0.4, r() * 6.28, 0.35); }
    for (let i = 0; i < 14; i++) { const px = x - 22 + i * 3.4 + (r() - 0.5), pz = z + 12 + (r() - 0.5) * 4; inst.place('umbrella', () => T.umbrella(0.3), px, 0, pz, r() * 0.6 - 0.3); addC(px, pz, 0.25); if (i % 2) seats.push({ x: px - 1.1, z: pz + 0.3, ry: 0, y: 0.25, lie: true }); }
    for (let i = 0; i < 30; i++) inst.place('shell', T.shell, x - 48 + r() * 96, 0, z + 20 + r() * 3, r() * 6);
    const lg = lifeguardTower(); lg.position.set(x + 8, 0, z + 18); root.add(lg); addBox(x + 6.8, z + 16.8, x + 9.2, z + 19.2, 3); addPlat(x + 6.7, z + 16.7, x + 9.3, z + 19.3, 3.1);
    npc('lifeguard', 'lifeguard', 'LIFEGUARD', x + 11, z + 16, Math.PI, { quest: 'buoys' });
    const vn = volleyNet(); vn.position.set(x - 6, 0, z + 2); root.add(vn); addC(x - 10.5, z + 2, 0.2); addC(x - 1.5, z + 2, 0.2);
    crowd('beach-vb', 4, x - 6, z + 2, 4, 'hop', 2);
    const ic = iceCart(); ic.position.set(x + 4, 0, z - 6); ic.rotation.y = 0.3; root.add(ic); addBox(x + 3, z - 6.6, x + 5, z - 5.4, 1.5);
    npc('icecream', 'chef', 'ICE CREAM VENDOR', x + 4.6, z - 4.2, 0.3);
    for (const [bx, bz, c] of [[x - 30, z + 46, '#E2574C'], [x, z + 52, '#F2C06B'], [x + 30, z + 46, '#E2574C']]) { const b = buoy(c); b.position.set(bx, -0.8, bz); root.add(b); anim.bobbers.push(b); ctx.buoys.push({ x: bx, z: bz }); }
    ferryStop('beach', 'SUNSET BEACH', x + 52, z, x + 70, z, 1);
    portal('beach', 'SUNSET BEACH', x - 48, z + 10, Math.PI / 2, '#F29A4A');
    crowd('beach', 8, x, z + 6, 30, 'walk', 3); crowd('beach-sun', 5, x, z + 12, 20, 'lie', 4);
    for (let i = 0; i < 8; i++) if (Math.abs(-20 + i * 6) > 4) bench(x - 20 + i * 6, z - 19, Math.PI);
    coinLine(x - 40, z + 21, x + 40, z + 21, 14); coins.push({ x: x + 8, y: 4.6, z: z + 18 });
    for (const b of ctx.buoys) coins.push({ x: b.x, y: 1.6, z: b.z - 2 });
    label('beach', 'SUNSET BEACH', x, 12, z);
  }

  // ================= TRIBE SKYPORT =================
  { const l = land('airport'), x = l.x, z = l.z, r = rng(0.61);
    const rwZ = z + 18, rwX0 = x - 86, rwX1 = x + 86;
    root.add(mesh(G.box(rwX1 - rwX0, 0.06, 18), '#5A606B', x, 0.04, rwZ, { noOutline: true, noShadow: true }));
    for (let s = rwX0 + 6; s < rwX1 - 6; s += 8) root.add(mesh(G.box(4, 0.02, 0.45), '#F4F1EA', s, 0.08, rwZ, { noOutline: true, noShadow: true }));
    for (const e of [rwX0 + 3, rwX1 - 3]) for (let i = 0; i < 6; i++) root.add(mesh(G.box(1.6, 0.02, 0.7), '#F4F1EA', e, 0.08, rwZ - 6 + i * 2.4, { noOutline: true, noShadow: true }));
    for (const s of [-1, 1]) root.add(mesh(G.box(rwX1 - rwX0 - 4, 0.02, 0.3), '#F2C06B', x, 0.08, rwZ + s * 8.4, { noOutline: true, noShadow: true }));
    for (let s = rwX0; s <= rwX1; s += 6) for (const k of [-1, 1]) inst.place('runwayLight', T.runwayLight, s, 0, rwZ + k * 9.6, 0);
    root.add(mesh(G.box(70, 0.06, 26), '#6E7480', x - 14, 0.035, z - 12, { noOutline: true, noShadow: true }), mesh(G.box(8, 0.06, 14), '#6E7480', x - 30, 0.035, z + 4, { noOutline: true, noShadow: true }));
    for (let i = 0; i < 4; i++) root.add(mesh(G.box(0.3, 0.02, 12), '#F2C06B', x - 40 + i * 12, 0.07, z - 14, { noOutline: true, noShadow: true }));
    building('skyport', x - 50, z - 26, 0, { station: 'flight' });
    const tw = L.controlTower(); tw.position.set(x + 30, 0, z - 22); root.add(tw); addBox(x + 26, z - 26, x + 34, z - 18);
    const hg = hangar(); hg.position.set(x + 62, 0, z - 20); root.add(hg); addBox(x + 51, z - 29, x + 73, z - 11);
    doors.push({ id: 'hangar', kind: 'hangar', name: 'HANGAR 1', x: x + 62, z: z - 10, ry: 0, accent: '#3D7FD9' });
    const ws = L.windsock(); ws.position.set(x + 80, 0, z + 4); root.add(ws);
    const parked = V.airliner('#2FA394'); parked.position.set(x - 22, 3.55, z - 14); parked.rotation.y = Math.PI; root.add(parked); addBox(x - 26, z - 30, x - 18, z + 2, 4); addBox(x - 39, z - 12, x - 5, z - 6, 2.2);
    const pp = V.propPlane('#E2574C'); pp.position.set(x + 2, 1.9, z - 10); pp.rotation.y = Math.PI * 0.85; root.add(pp); addC(x + 2, z - 10, 3);
    stations.push({ id: 'flight', type: 'flight', name: 'SCENIC FLIGHT', x: x - 50, z: z - 15, plane: { x: x + 2, z: z - 10 } });
    npc('pilot', 'pilot', 'CAPTAIN AVA', x - 44, z - 16, 0, { quest: 'flight' }); // fictional pilot character
    crowd('airport', 4, x - 50, z - 12, 8, 'walk', 5);
    for (let i = 0; i < 10; i++) tree('tree', x - 90 + i * 4.5, z - 36, 1, r() * 6, 0.5);
    for (let i = 0; i < 6; i++) bench(x - 64 + i * 3, z - 17, Math.PI);
    { const sp = V.policeCruiser(); sp.position.set(x - 68, 0.04, z - 28); sp.rotation.y = Math.PI / 2; root.add(sp); addBox(x - 70.3, z - 29.2, x - 65.7, z - 26.8, 1.8);
      const am = V.ambulance(); am.position.set(x + 44, 0.04, z - 28); am.rotation.y = Math.PI; root.add(am); addBox(x + 42.5, z - 30.8, x + 45.5, z - 25.2, 2.4); }
    ferryStop('airport', 'SKYPORT', x - 30, z - 42, x - 30, z - 58, -1);
    portal('airport', 'SKYPORT', x - 80, z - 20, Math.PI / 2, '#3D7FD9');
    coinLine(rwX0 + 10, rwZ, rwX1 - 10, rwZ, 16);
    label('airport', 'TRIBE SKYPORT', x, 30, z);
    ctx.runway = { x0: rwX0, x1: rwX1, z: rwZ };
  }

  // ================= FESTIVAL ISLE =================
  { const l = land('festival'), x = l.x, z = l.z, r = rng(0.71);
    const st = L.stage('FESTIVAL ISLE'); st.position.set(x, 0, z - 22); root.add(st); anim.stage = st;
    addPlat(x - 9, z - 27, x + 9, z - 17, 1.42); addBox(x - 9, z - 27, x + 9, z - 26.2, 12);
    { const s = new THREE.Group(); for (let i = 0; i < 3; i++) s.add(boxB(1.6, 0.47 * (i + 1), 1.4, '#5D6672', 9.6 + (2 - i) * 0.6, 0, 4.4)); s.position.set(x, 0, z - 22); root.add(s); }
    for (const [a, b, h] of [[10.5, 11.6, 0.47], [9.9, 10.5, 0.94], [8.9, 9.9, 1.41]]) addPlat(x + a, z - 18.3, x + b, z - 16.9, h);
    npc('dj', 'dj', 'DJ NOVA', x, z - 23, 0, { quest: 'concert', mode: 'dance', y: 1.42 }); // fictional performer
    crowd('fest-dance', 10, x, z - 9, 6, 'dance', 6);
    const fw = L.ferrisWheel(); fw.position.set(x + 30, 0, z - 6); fw.rotation.y = -Math.PI / 2; root.add(fw); anim.wheel = fw; addBox(x + 26.5, z - 13, x + 33.5, z + 1);
    stations.push({ id: 'wheel', type: 'wheel', name: 'BIG WHEEL', x: x + 25, z: z - 6, wheel: fw });
    const cr = L.carousel(); cr.position.set(x - 28, 0, z - 4); root.add(cr); anim.carousel = cr; addC(x - 28, z - 4, 6.8);
    const cols = ['#E2574C', '#3D7FD9', '#F2C06B', '#2FA394', '#E86AA6'];
    for (let i = 0; i < 5; i++) { const s = stall(cols[i], [['#F2C06B', '#E2574C'], ['#F4F1EA', '#E86AA6'], ['#7A5233', '#F2C06B']][i % 3]); s.position.set(x - 16 + i * 8, 0, z + 16); s.rotation.y = Math.PI; root.add(s); addBox(x - 17.5 + i * 8, z + 15.2, x - 14.5 + i * 8, z + 16.8); }
    npc('vendor', 'chef', 'SNACK VENDOR', x - 8, z + 14, Math.PI);
    building('arcade', x + 34, z + 22, -Math.PI / 2 - 0.3);
    for (const [ax, az, bx, bz] of [[x - 22, z - 12, x - 8, z + 4], [x + 22, z - 12, x + 8, z + 4], [x - 12, z + 8, x + 12, z + 8]]) root.add(stringLights(ax, az, bx, bz));
    const cf = L.campfire(); cf.position.set(x - 30, 0, z + 22); root.add(cf); anim.fires.push(cf); addC(x - 30, z + 22, 1.3);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.4; seats.push({ x: x - 30 + Math.cos(a) * 3, z: z + 22 + Math.sin(a) * 3, ry: -a - Math.PI / 2, y: 0.35 }); }
    crowd('fest-fire', 3, x - 30, z + 22, 3.2, 'sit', 7);
    for (let i = 0; i < 4; i++) { const t = tent(cols[i]); t.position.set(x - 44 + i * 6, 0, z + 30); root.add(t); addC(x - 44 + i * 6, z + 30, 1.7); }
    for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = 34 + r() * 14, px = x + Math.cos(a) * d * 1.1, pz = z + Math.sin(a) * d * 0.85; if (Math.hypot(px - (x + 30), pz - (z - 6)) < 16 || Math.hypot(px - (x + 34), pz - (z + 22)) < 9) continue; tree(r() > 0.5 ? 'tree' : 'birch', px, pz, 1, r() * 6, 0.5); }
    for (let i = 0; i < 60; i++) inst.place('flowers', () => T.flowers(0.4), x - 50 + r() * 100, 0, z - 38 + r() * 76, r() * 6);
    ferryStop('festival', 'FESTIVAL ISLE', x + 54, z, x + 70, z, 1);
    portal('festival', 'FESTIVAL ISLE', x, z + 34, Math.PI, '#E86AA6');
    crowd('festival', 7, x, z + 4, 26, 'walk', 8);
    coinLine(x - 9, z - 22, x + 9, z - 22, 6, 2.6); coinLine(x - 30, z + 4, x + 20, z + 4, 10);
    label('festival', 'FESTIVAL ISLE', x, 26, z);
  }

  // ================= PINE RIDGE (hill) =================
  { const l = land('forest'), x = l.x, z = l.z, r = rng(0.81);
    const top = hill(x, z);
    const lk = L.lookout(); lk.position.set(x, top, z); root.add(lk); addC(x - 1.6, z - 1.6, 0.3); addC(x + 1.6, z - 1.6, 0.3); addC(x - 1.6, z + 1.6, 0.3); addC(x + 1.6, z + 1.6, 0.3);
    addPlat(x - 2.5, z - 2.5, x + 2.5, z + 2.5, top + 14.15, { under: true });
    // spiral stairs around the lookout
    { const s = new THREE.Group(); for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 4, y = top + (i + 1) * 0.5, px = Math.cos(a) * 3.4, pz = Math.sin(a) * 3.4; s.add(mesh(G.box(1.4, 0.18, 0.9), '#B98757', px, y - 0.09, pz, { ry: -a })); s.add(boxB(0.12, y - top, 0.12, '#8E6440', px * 1.2, top, pz * 1.2)); ctx.steps.push({ x: x + px, z: z + pz, y, r: 0.85, top: i === 27 }); } s.position.set(x, 0, z); root.add(s); }
    for (let i = 0; i < 120; i++) { const a = r() * 6.28, d = 6 + Math.sqrt(r()) * 46, px = x + Math.cos(a) * d * 1.05, pz = z + Math.sin(a) * d * 0.9; if (Math.abs(Math.atan2(pz - z, px - x) - 0.6) < 0.18 && d > 10) continue; tree(r() > 0.25 ? 'tallPine' : 'pine', px, pz, 0.8 + r() * 0.6, r() * 6, 0.6); }
    for (let i = 0; i < 40; i++) { const a = r() * 6.28, d = 8 + r() * 42, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d * 0.85; inst.place(r() > 0.5 ? 'mushroom' : 'grass', T[r() > 0.5 ? 'mushroom' : 'grass'], px, hill(px, pz), pz, r() * 6); }
    for (let i = 0; i < 16; i++) { const a = r() * 6.28, d = 10 + r() * 40, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d * 0.85; inst.place('rock', T.rock, px, hill(px, pz), pz, r() * 6, 1 + r() * 1.5); addC(px, pz, 1.1); }
    // trail: stepping stones from the jetty to the summit (south-east)
    for (let i = 0; i < 26; i++) { const t = i / 25, px = x + 46 - t * 43, pz = z + 26 - t * 23 + Math.sin(t * 9) * 3; root.add(mesh(G.cyl(0.9, 1.05, 0.42, 8), '#C9C3B5', px, hill(px, pz) - 0.14, pz, { noOutline: true })); }
    building('cabin', x + 34, z + 8, -Math.PI / 2.5);
    const cf = L.campfire(); cf.position.set(x + 30, hill(x + 30, z + 20), z + 20); root.add(cf); anim.fires.push(cf); addC(x + 30, z + 20, 1.3);
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28; const px = x + 30 + Math.cos(a) * 3, pz = z + 20 + Math.sin(a) * 3; seats.push({ x: px, z: pz, ry: -a - Math.PI / 2, y: hill(px, pz) + 0.35 }); }
    npc('ranger', 'ranger', 'PARK RANGER', x + 38, z + 18, Math.PI * 0.8, { quest: 'mushrooms' });
    crowd('forest', 3, x + 20, z + 14, 14, 'walk', 9);
    ferryStop('forest', 'PINE RIDGE', x + 55, z + 28, x + 72, z + 28, 1);
    portal('forest', 'PINE RIDGE', x + 14, z + 34, Math.PI * 0.85, '#4C9A4A');
    // glowing mushrooms for the ranger's quest
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.3, d = 18 + (i % 3) * 9, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d * 0.85; ctx.pickups.push({ id: 'shroom-' + i, kind: 'mushroom', x: px, y: hill(px, pz), z: pz }); }
    coins.push({ x, y: top + 15.2, z }); coinLine(x + 44, z + 25, x + 6, z + 4, 10, 1.2);
    label('forest', 'PINE RIDGE', x, top + 22, z);
  }

  // ================= WINDMILL FARM =================
  { const l = land('farm'), x = l.x, z = l.z, r = rng(0.91);
    const wm = L.windmill(); wm.position.set(x + 30, 0, z - 22); root.add(wm); anim.windmill = wm; addC(x + 30, z - 22, 3.4);
    building('farmhouse', x - 36, z - 18, 0);
    { const bn = new THREE.Group(); bn.add(boxB(14, 7, 11, '#C64B3E', 0, 0, 0), mesh(G.roof(14.6, 4, 11.8), '#5D6672', 0, 7, 0), boxB(4.4, 5, 0.3, '#F4F1EA', 0, 0, 5.55), mesh(G.box(4.4, 0.25, 0.32), '#F4F1EA', 0, 2.6, 5.56, { rz: 0.85, noOutline: true }), mesh(G.box(4.4, 0.25, 0.32), '#F4F1EA', 0, 2.6, 5.56, { rz: -0.85, noOutline: true }), boxB(2, 1.6, 0.2, '#F4F1EA', 0, 7.6, 5.6));
      bn.position.set(x - 6, 0, z - 24); root.add(bn); addBox(x - 13, z - 29.5, x + 1, z - 18.5); doors.push({ id: 'barn', kind: 'barn', name: 'RED BARN', x: x - 6, z: z - 17.6, ry: 0, accent: '#C64B3E' }); label('barn', 'RED BARN', x - 6, 14, z - 24); }
    // fields
    for (let row = 0; row < 8; row++) for (let i = 0; i < 9; i++) { inst.place('wheat', T.wheat, x - 46 + i * 3, 0, z + 4 + row * 1.6, 0); }
    for (let row = 0; row < 5; row++) for (let i = 0; i < 9; i++) inst.place('cabbage', T.cabbage, x - 16 + i * 3, 0, z + 4 + row * 2.2, 0);
    for (let i = 0; i < 18; i++) inst.place('sunflower', T.sunflower, x + 16 + (i % 6) * 2.2, 0, z + 6 + Math.floor(i / 6) * 2.4, 0);
    for (let i = 0; i < 12; i++) { const px = x - 44 + r() * 24, pz = z + 22 + r() * 12; inst.place('pumpkin', T.pumpkin, px, 0, pz, r() * 6); }
    for (let i = 0; i < 7; i++) { const px = x + 8 + i * 3.4, pz = z - 8; inst.place('hay', T.hay, px, 0, pz, 0); addC(px, pz, 0.8); }
    for (let i = 0; i < 14; i++) inst.place('fence', T.fence, x - 48 + i * 4, 0, z + 2, 0);
    for (let i = 0; i < 8; i++) inst.place('fence', T.fence, x - 50, 0, z + 4 + i * 4, Math.PI / 2);
    for (let i = 0; i < 3; i++) critters.push({ kind: 'cow', x: x + 10 + i * 6, z: z + 30, home: { x: x + 18, z: z + 30, r: 12 } });
    for (let i = 0; i < 5; i++) critters.push({ kind: 'sheep', x: x - 28 + i * 3, z: z - 2 + (i % 2) * 2, home: { x: x - 30, z: z - 4, r: 10 } });
    // balloon field: tethered balloons, one boards
    const bcols = [['#E2574C', '#F2C06B'], ['#3D7FD9', '#F4F1EA'], ['#2FA394', '#F2C06B'], ['#B07BE0', '#F4F1EA']];
    for (let i = 0; i < 4; i++) { const b = V.balloon(bcols[i]); const bx = x + 38 + (i % 2) * 12, bz = z + 14 + Math.floor(i / 2) * 14; b.position.set(bx, 0.2, bz); root.add(b); anim.tethered.push({ obj: b, ph: i * 1.3, y: 0.2 }); addC(bx, bz, 2); if (i === 0) stations.push({ id: 'balloon', type: 'balloon', name: 'BALLOON RIDE', x: bx - 4, z: bz, balloon: b }); }
    npc('farmer', 'farmer', 'FARMER JUNE', x - 30, z - 10, 0.4, { quest: 'pumpkins' }); // fictional farmer
    npc('balloonist', 'pilot', 'BALLOON PILOT', x + 33, z + 16, -Math.PI / 2);
    crowd('farm', 3, x, z - 12, 12, 'walk', 10);
    for (let i = 0; i < 8; i++) tree('tree', x - 54 + i * 3, z - 38, 1, r() * 6, 0.5);
    for (let i = 0; i < 5; i++) ctx.pickups.push({ id: 'pumpkin-' + i, kind: 'pumpkin', x: x - 44 + i * 5 + r() * 2, y: 0, z: z + 25 + r() * 6 });
    ferryStop('farm', 'WINDMILL FARM', x - 58, z + 6, x - 74, z + 6, -1);
    portal('farm', 'WINDMILL FARM', x + 4, z - 36, 0, '#F2C06B');
    coinLine(x - 44, z, x + 44, z, 14);
    label('farm', 'WINDMILL FARM', x, 22, z);
  }

  // ================= REVIEW HALL extras =================
  { const l = land('review'); doors.push({ id: 'review', kind: 'review', name: 'REVIEW HALL', x: l.x, z: l.z - 0.4, ry: 0, accent: '#7EE04A' }); npc('clerk', 'mayor', 'HALL CLERK', l.x + 4, l.z + 1.5, Math.PI * 0.85, { quest: 'review' }); coinLine(l.x - 12, l.z + 12, l.x + 12, l.z + 12, 5); }
}
