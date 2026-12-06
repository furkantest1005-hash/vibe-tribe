// Walkable 3D interiors. Every enterable building gets its own little scene: member rooms are rebuilt from
// their saved room JSON (room3d.buildRoom) plus a host and a laptop; civic buildings get a furnished interior
// per kind. Layout: floor spans x 0..W, z 0..D; full walls on the north (z=0) and west (x=0), low walls on the
// south and east so the camera can look in (dollhouse view). The door gap is in the south wall at x = W/2.
import * as THREE from 'three';
import { makeDog, BREED_KEYS } from './dog.js';
import { M, G, mesh, boxB, cyl, canvasTex, bakeGroup, INK, rng, hash, shade } from './toon.js';
import { drawPixelText, measure } from './pixelfont.js';
import { buildRoom, CATALOG_SIZES, WALL_TYPES, PLATFORM_TYPES } from '../room3d.js';
import { createCharacter, npcOutfit } from './character.js';
import * as V from './vehicles.js';
import { campfire } from './landmarks.js';

const WOOD = '#C9935F', WOOD2 = '#8E6440', DARK = '#2E3440', WHITE = '#F4F1EA';
const glow = (c, i = 1) => M(c, { emissive: c, emissiveIntensity: i });
function sign(text, { w = 4, h = 0.8, bg = '#1F2630', fg = '#EFECE4', accent = '#7EE04A' } = {}) {
  const cw = 512, ch = Math.round(cw * h / w);
  const tex = canvasTex(cw, ch, (ctx) => { ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch); ctx.fillStyle = accent; ctx.fillRect(0, ch - 8, cw, 8); let px = 10; while (measure(text, px) > cw - 30 && px > 2) px--; drawPixelText(ctx, text, (cw - measure(text, px)) / 2, (ch - 8 - 7 * px) / 2, px, { color: fg, shadow: null }); });
  tex.magFilter = THREE.NearestFilter;
  const m = new THREE.Mesh(G.plane(w, h), new THREE.MeshBasicMaterial({ map: tex })); m.userData.noOutline = true; m.userData.dynamic = true; return m;
}
function screenTex(lines, { bg = '#10202A', fg = '#7EE04A', w = 512, h = 288 } = {}) {
  return canvasTex(w, h, (ctx) => { const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, bg); g.addColorStop(1, shade(bg, 0.6)); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); lines.forEach((t, i) => { let px = i ? 5 : 8; while (measure(t, px) > w - 30 && px > 2) px--; drawPixelText(ctx, t, (w - measure(t, px)) / 2, 40 + i * 64, px, { color: i ? '#F4F1EA' : fg, shadow: null }); }); ctx.fillStyle = 'rgba(255,255,255,.05)'; for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1); });
}

// ---------- furniture ----------
const F = {
  shelf: (cols) => { const g = new THREE.Group(); g.add(boxB(3, 2.2, 0.08, WOOD2, 0, 0, -0.31), boxB(0.08, 2.2, 0.7, WOOD2, -1.46, 0, 0), boxB(0.08, 2.2, 0.7, WOOD2, 1.46, 0, 0), boxB(3, 0.08, 0.7, WOOD2, 0, 2.12, 0)); for (let s = 0; s < 4; s++) { g.add(boxB(2.84, 0.06, 0.64, WOOD, 0, 0.22 + s * 0.48, 0.02)); for (let i = 0; i < 7; i++) g.add(boxB(0.3, 0.28 + (i % 3) * 0.05, 0.28, cols[(i + s) % cols.length], -1.14 + i * 0.38, 0.28 + s * 0.48, 0.14)); } return g; },
  counter: (c = WOOD, top = WHITE, w = 4) => { const g = new THREE.Group(); g.add(boxB(w, 1.05, 0.9, c, 0, 0, 0), boxB(w + 0.2, 0.08, 1.05, top, 0, 1.05, 0)); return g; },
  register: () => { const g = new THREE.Group(); g.add(boxB(0.6, 0.25, 0.45, DARK, 0, 0, 0), mesh(G.box(0.5, 0.3, 0.05), glow('#7EE04A', 0.35), 0, 0.45, -0.1, { rx: -0.3, noOutline: true })); return g; },
  table: (c = WOOD, w = 1.6, d = 1) => { const g = new THREE.Group(); g.add(boxB(w, 0.08, d, c, 0, 0.74, 0)); for (const [x, z] of [[-w / 2 + 0.1, -d / 2 + 0.1], [w / 2 - 0.1, -d / 2 + 0.1], [-w / 2 + 0.1, d / 2 - 0.1], [w / 2 - 0.1, d / 2 - 0.1]]) g.add(boxB(0.08, 0.74, 0.08, WOOD2, x, 0, z)); return g; },
  roundTable: (c = WHITE) => { const g = new THREE.Group(); g.add(cyl(0.6, 0.6, 0.06, c, 0, 0.74, 0, { seg: 14 }), cyl(0.06, 0.06, 0.74, DARK, 0, 0, 0, { seg: 6 }), cyl(0.3, 0.3, 0.04, DARK, 0, 0, 0, { seg: 10 })); return g; },
  chair: (c = '#E2574C') => { const g = new THREE.Group(); g.add(boxB(0.5, 0.06, 0.5, c, 0, 0.45, 0), boxB(0.5, 0.55, 0.06, c, 0, 0.5, -0.22)); for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) g.add(boxB(0.05, 0.45, 0.05, DARK, x, 0, z)); return g; },
  sofa: (c = '#3D7FD9', w = 2.4) => { const g = new THREE.Group(); g.add(boxB(w, 0.45, 0.9, c, 0, 0, 0), boxB(w, 0.6, 0.25, shade(c, 0.85), 0, 0.45, -0.33), boxB(0.25, 0.3, 0.9, shade(c, 0.85), -w / 2 + 0.12, 0.45, 0), boxB(0.25, 0.3, 0.9, shade(c, 0.85), w / 2 - 0.12, 0.45, 0)); return g; },
  bed: (c = '#3D7FD9') => { const g = new THREE.Group(); g.add(boxB(2, 0.45, 2.6, WOOD2, 0, 0, 0), boxB(1.9, 0.2, 2.5, WHITE, 0, 0.45, 0), boxB(1.95, 0.12, 1.6, c, 0, 0.6, 0.45), boxB(0.7, 0.18, 0.45, WHITE, -0.45, 0.65, -0.9), boxB(0.7, 0.18, 0.45, WHITE, 0.45, 0.65, -0.9), boxB(2, 1.1, 0.12, WOOD2, 0, 0, -1.3)); return g; },
  plant: (s = 1) => { const g = new THREE.Group(); g.add(cyl(0.28 * s, 0.22 * s, 0.45 * s, '#D98E5F', 0, 0, 0, { seg: 8 })); for (let i = 0; i < 4; i++) g.add(mesh(G.sph(0.32 * s, 0), i % 2 ? '#5FAE57' : '#4C9A4A', (i - 1.5) * 0.15 * s, (0.75 + (i % 2) * 0.3) * s, ((i % 3) - 1) * 0.12 * s)); return g; },
  rug: (c = '#E2574C', w = 3, d = 2) => { const g = new THREE.Group(); g.add(mesh(G.box(w, 0.03, d), c, 0, 0.02, 0, { noOutline: true, noShadow: true }), mesh(G.box(w - 0.4, 0.035, d - 0.4), shade(c, 1.2), 0, 0.025, 0, { noOutline: true, noShadow: true })); return g; },
  floorLamp: () => { const g = new THREE.Group(); g.add(cyl(0.2, 0.25, 0.06, DARK, 0, 0, 0), cyl(0.03, 0.03, 1.6, DARK, 0, 0, 0, { seg: 5 }), mesh(G.cone(0.32, 0.4, 10), glow('#FFE7A8', 0.45), 0, 1.75, 0)); return g; },
  pendant: (c = '#F2C06B') => { const g = new THREE.Group(); g.add(cyl(0.01, 0.01, 1.2, DARK, 0, -1.2, 0, { seg: 3 }), mesh(G.cone(0.35, 0.3, 10), c, 0, -1.25, 0), mesh(G.sph(0.12, 0), glow('#FFE9A8', 0.65), 0, -1.42, 0, { noOutline: true })); return g; },
  cabinet: (c) => { const g = new THREE.Group(); g.add(boxB(1, 1.9, 0.9, c, 0, 0, 0), mesh(G.box(0.8, 0.6, 0.05), glow('#7EE04A', 0.9), 0, 1.35, 0.44, { rx: -0.25, noOutline: true }), boxB(0.9, 0.12, 0.5, DARK, 0, 0.95, 0.4)); for (let i = 0; i < 3; i++) g.add(mesh(G.cyl(0.05, 0.05, 0.08, 8), ['#E2574C', '#F2C06B', '#3D7FD9'][i], -0.2 + i * 0.2, 1.06, 0.45, { noOutline: true })); return g; },
  bookcase: (seed) => { const r = rng(seed), g = new THREE.Group(), cols = ['#E2574C', '#3D7FD9', '#F2C06B', '#4C9A4A', '#B07BE0', '#2E3440', '#F29A4A']; g.add(boxB(2.4, 3, 0.6, WOOD2, 0, 0, 0)); for (let s = 0; s < 5; s++) { g.add(boxB(2.3, 0.05, 0.56, WOOD, 0, 0.2 + s * 0.58, 0.02)); let x = -1.05; while (x < 1.0) { const w = 0.1 + r() * 0.1; g.add(boxB(w, 0.36 + r() * 0.12, 0.4, cols[Math.floor(r() * cols.length)], x + w / 2, 0.25 + s * 0.58, 0.05, { noOutline: true })); x += w + 0.02; } } return g; },
  fridge: () => { const g = new THREE.Group(); g.add(boxB(1.8, 2.2, 0.8, '#D8E2E8', 0, 0, 0), mesh(G.box(1.6, 1.8, 0.05), M('#BFF0FF', { transparent: true, opacity: 0.5 }), 0, 1.15, 0.41, { noOutline: true })); for (let s = 0; s < 3; s++) for (let i = 0; i < 5; i++) g.add(cyl(0.08, 0.08, 0.3, ['#E2574C', '#7EE04A', '#F2C06B', '#3D7FD9'][(i + s) % 4], -0.6 + i * 0.3, 0.4 + s * 0.6, 0.15, { seg: 6, noOutline: true })); return g; },
  rack: (cols) => { const g = new THREE.Group(); g.add(boxB(2.4, 0.06, 0.06, DARK, 0, 1.7, 0), boxB(0.06, 1.7, 0.06, DARK, -1.15, 0, 0), boxB(0.06, 1.7, 0.06, DARK, 1.15, 0, 0)); for (let i = 0; i < 6; i++) g.add(boxB(0.32, 0.8, 0.5, cols[i % cols.length], -0.9 + i * 0.36, 0.85, 0)); return g; },
  mirror: () => { const g = new THREE.Group(); g.add(boxB(1.1, 2.2, 0.1, '#F2C06B', 0, 0, 0), mesh(G.box(0.9, 2, 0.05), M('#CFEFFF', { emissive: '#A9DCEB', emissiveIntensity: 0.25 }), 0, 1.1, 0.05, { noOutline: true })); return g; },
  coffee: () => { const g = new THREE.Group(); g.add(boxB(0.8, 0.7, 0.55, '#B3AC9D', 0, 0, 0), boxB(0.6, 0.1, 0.3, DARK, 0, 0.15, 0.15), cyl(0.06, 0.06, 0.12, WHITE, -0.15, 0.25, 0.2, { seg: 6 }), cyl(0.06, 0.06, 0.12, WHITE, 0.15, 0.25, 0.2, { seg: 6 })); return g; },
  oven: () => { const g = new THREE.Group(); g.add(boxB(1.6, 1.6, 1, '#B3AC9D', 0, 0, 0), mesh(G.halfCyl(0.8, 1, 12), '#B3AC9D', 0, 1.6, 0), mesh(G.box(0.9, 0.6, 0.05), glow('#FF8A2A', 1.2), 0, 0.7, 0.51, { noOutline: true })); return g; },
  display: (goods) => { const g = new THREE.Group(); g.add(boxB(2, 0.9, 0.8, WHITE, 0, 0, 0), mesh(G.box(1.9, 0.5, 0.75), M('#CFEFFF', { transparent: true, opacity: 0.35 }), 0, 1.15, 0, { noOutline: true })); for (let i = 0; i < 8; i++) g.add(mesh(G.sph(0.14, 0), goods[i % goods.length], -0.7 + (i % 4) * 0.46, 1.02, -0.15 + Math.floor(i / 4) * 0.3, { s: [1.4, 0.7, 1] })); return g; },
  seatRow: (n, c = '#C64B3E') => { const g = new THREE.Group(); for (let i = 0; i < n; i++) { g.add(boxB(0.7, 0.45, 0.7, shade(c, 0.85), i * 0.8, 0, 0), boxB(0.7, 0.8, 0.15, c, i * 0.8, 0.3, -0.3)); } return g; },
  board: (lines, bg) => { const m = new THREE.Mesh(G.plane(3.2, 1.8), new THREE.MeshBasicMaterial({ map: screenTex(lines, { bg }) })); m.userData.noOutline = true; m.userData.dynamic = true; return m; },
  window: (w = 2, h = 1.6) => { const g = new THREE.Group(); g.add(mesh(G.box(w + 0.2, h + 0.2, 0.1), WHITE, 0, 0, 0), mesh(G.box(w, h, 0.12), M('#BFE8F5', { emissive: '#BFE8F5', emissiveIntensity: 0.12 }), 0, 0, 0.01, { noOutline: true }), mesh(G.box(0.06, h, 0.14), WHITE, 0, 0, 0.02, { noOutline: true }), mesh(G.box(w, 0.06, 0.14), WHITE, 0, 0, 0.02, { noOutline: true })); g.userData.dynamic = false; return g; },
  laptop: () => { const g = new THREE.Group(); g.add(boxB(0.6, 0.03, 0.42, '#B3BAC2', 0, 0, 0)); const lid = mesh(G.box(0.6, 0.4, 0.02), '#B3BAC2', 0, 0.22, -0.2, { rx: -0.25 }); g.add(lid, mesh(G.box(0.54, 0.34, 0.01), glow('#7EE04A', 0.5), 0, 0.22, -0.185, { rx: -0.25, noOutline: true })); return g; },
  tablet: () => { const g = new THREE.Group(); g.add(boxB(0.5, 0.03, 0.36, DARK, 0, 0, 0), mesh(G.box(0.44, 0.005, 0.3), glow('#5AC8FF', 0.6), 0, 0.034, 0, { noOutline: true })); return g; },
  stairsSpiral: (r, h, n) => { const g = new THREE.Group(); g.add(cyl(0.25, 0.25, h, '#5D6672', 0, 0, 0, { seg: 8 })); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2.5, y = (i + 1) * h / n; g.add(mesh(G.box(r, 0.12, 0.9), '#8A939C', Math.cos(a) * r / 2, y, Math.sin(a) * r / 2, { ry: -a })); } return g; },
  fireplace: () => { const g = new THREE.Group(); g.add(boxB(2.4, 2.4, 0.8, '#9C9688', 0, 0, 0), boxB(1.4, 1.1, 0.82, '#2E2A2A', 0, 0.2, 0.02, { noOutline: true }), boxB(2.6, 0.2, 1, WOOD2, 0, 2.4, 0.05), boxB(1.2, 2, 0.6, '#9C9688', 0, 2.6, -0.1)); return g; },
  piano: () => { const g = new THREE.Group(); g.add(boxB(1.6, 1.2, 0.6, '#2E2A2A', 0, 0, 0), boxB(1.5, 0.06, 0.3, WHITE, 0, 0.78, 0.4)); for (let i = 0; i < 10; i++) g.add(boxB(0.06, 0.04, 0.16, INK, -0.65 + i * 0.15, 0.84, 0.36, { noOutline: true })); return g; },
  tv: (lines) => { const g = new THREE.Group(); g.add(boxB(2.2, 1.3, 0.12, DARK, 0, 0, 0)); const s = new THREE.Mesh(G.plane(2, 1.1), new THREE.MeshBasicMaterial({ map: screenTex(lines) })); s.position.set(0, 0.65, 0.07); s.userData.noOutline = true; s.userData.dynamic = true; g.add(s); return g; },
  globe: () => { const g = new THREE.Group(); g.add(cyl(0.2, 0.3, 0.8, WOOD2, 0, 0, 0, { seg: 8 }), mesh(G.sph(0.4, 2), '#3D7FD9', 0, 1.2, 0), mesh(G.sph(0.25, 1), '#5FAE57', 0.18, 1.3, 0.2, { s: [1, 0.5, 0.6], noOutline: true })); return g; },
  surfboard: (c) => mesh(G.box(0.55, 2.4, 0.08), c, 0, 1.2, 0, { s: [1, 1, 1] }),
  treadmill: () => { const g = new THREE.Group(); g.add(boxB(0.9, 0.25, 2, DARK, 0, 0, 0), boxB(0.06, 1.2, 0.06, '#8A939C', -0.4, 0.2, -0.8), boxB(0.06, 1.2, 0.06, '#8A939C', 0.4, 0.2, -0.8), boxB(0.9, 0.3, 0.2, DARK, 0, 1.3, -0.8), mesh(G.box(0.5, 0.2, 0.02), glow('#E2574C', 0.6), 0, 1.45, -0.69, { noOutline: true })); return g; },
  weights: () => { const g = new THREE.Group(); g.add(boxB(2, 0.9, 0.5, DARK, 0, 0, 0)); for (let i = 0; i < 5; i++) g.add(mesh(G.cyl(0.12 + i * 0.02, 0.12 + i * 0.02, 0.25, 10), '#5D6672', -0.8 + i * 0.4, 1.05, 0, { rz: Math.PI / 2 })); return g; },
  hay: () => mesh(G.cyl(0.7, 0.7, 1.2, 12), '#E8C97A', 0, 0.7, 0, { rz: Math.PI / 2 }),
  benchIn: () => { const g = new THREE.Group(); g.add(boxB(2.4, 0.08, 0.6, WOOD, 0, 0.45, 0), boxB(0.08, 0.45, 0.5, DARK, -1.1, 0, 0), boxB(0.08, 0.45, 0.5, DARK, 1.1, 0, 0)); return g; },
  mailWall: () => { const g = new THREE.Group(); g.add(boxB(4, 2.4, 0.4, WOOD2, 0, 0, 0)); for (let y = 0; y < 5; y++) for (let x = 0; x < 9; x++) g.add(boxB(0.36, 0.36, 0.05, (x + y) % 4 ? '#F2C06B' : '#E2574C', -1.75 + x * 0.44, 0.25 + y * 0.42, 0.2, { noOutline: true })); return g; },
  belt: () => { const g = new THREE.Group(); g.add(boxB(6, 0.6, 1.2, '#5D6672', 0, 0, 0), boxB(6, 0.05, 1, '#2E3440', 0, 0.6, 0)); for (let i = 0; i < 4; i++) g.add(boxB(0.7, 0.5, 0.4, ['#E2574C', '#3D7FD9', '#F2C06B', '#4C9A4A'][i], -2.2 + i * 1.4, 0.65, 0)); return g; },
  miniIsland: () => { const g = new THREE.Group(); g.add(boxB(3, 0.9, 2, WOOD2, 0, 0, 0), boxB(2.8, 0.05, 1.8, '#6FD0C0', 0, 0.9, 0)); g.add(boxB(1.2, 0.08, 1.2, '#A9D98B', 0, 0.95, 0)); for (let i = 0; i < 9; i++) g.add(boxB(0.18, 0.2 + (i % 3) * 0.15, 0.18, ['#E2574C', '#3D7FD9', '#F2C06B', '#B07BE0'][i % 4], -0.4 + (i % 3) * 0.4, 1.03, -0.4 + Math.floor(i / 3) * 0.4)); g.add(cyl(0.08, 0.1, 0.5, '#E2574C', 1.1, 0.95, 0.5, { seg: 6 })); return g; },
  artFrame: (c = '#3D7FD9', bg = '#F7F3EA') => { const g = new THREE.Group(); g.add(boxB(1.4, 1.0, 0.06, WOOD2, 0, 0, 0), boxB(1.2, 0.8, 0.07, bg, 0, 0.1, 0.01, { noOutline: true }), boxB(0.7, 0.4, 0.08, c, -0.15, 0.25, 0.015, { noOutline: true }), mesh(G.sph(0.16, 0), '#F2C06B', 0.28, 0.62, 0.03, { noOutline: true })); return g; },
  computerDesk: (screenC = '#5AC8FF') => { const g = new THREE.Group(); g.add(F.table(WOOD2, 1.8, 0.9), boxB(0.95, 0.6, 0.06, DARK, 0, 0.85, -0.25), mesh(G.box(0.86, 0.5, 0.02), glow(screenC, 0.75), 0, 1.15, -0.21, { noOutline: true }), boxB(0.55, 0.04, 0.22, '#D8DEE6', 0, 0.82, 0.14), boxB(0.24, 0.48, 0.44, DARK, 0.62, 0, 0)); return g; },
  medBed: () => { const g = new THREE.Group(); g.add(boxB(1.2, 0.45, 2.2, '#CFD8E0', 0, 0.25, 0), boxB(1.12, 0.18, 2.1, WHITE, 0, 0.7, 0), boxB(0.9, 0.16, 0.45, '#5AC8FF', 0, 0.88, -0.7), boxB(1.14, 0.12, 1.2, '#3D7FD9', 0, 0.84, 0.35), boxB(1.24, 0.35, 0.08, '#8A939C', 0, 0.85, -1.06)); for (const [x, z] of [[-0.5, -0.95], [0.5, -0.95], [-0.5, 0.95], [0.5, 0.95]]) g.add(cyl(0.05, 0.05, 0.25, DARK, x, 0, z, { seg: 6 })); return g; },
  ivPole: () => { const g = new THREE.Group(); g.add(cyl(0.25, 0.3, 0.06, '#8A939C', 0, 0, 0, { seg: 8 }), cyl(0.03, 0.03, 2.1, '#B3BAC2', 0, 0.06, 0, { seg: 6 }), boxB(0.4, 0.04, 0.04, '#B3BAC2', 0, 2.12, 0), mesh(G.box(0.16, 0.28, 0.08), glow('#7EE8FF', 0.45), -0.15, 1.9, 0, { noOutline: true })); return g; },
  monitorCart: () => { const g = new THREE.Group(); g.add(boxB(0.7, 1.0, 0.55, '#CFD8E0', 0, 0, 0), boxB(0.55, 0.45, 0.38, DARK, 0, 1.0, 0), mesh(G.box(0.48, 0.34, 0.02), glow('#7EE04A', 0.9), 0, 1.22, 0.19, { noOutline: true }), mesh(G.box(0.32, 0.04, 0.03), glow('#FF3B30', 0.8), 0, 1.32, 0.2, { noOutline: true })); return g; },
  cellBars: (w = 3.2, doorGap = true) => { const g = new THREE.Group(); g.add(boxB(w, 0.12, 0.14, '#3A4150', 0, 0, 0), boxB(w, 0.16, 0.14, '#3A4150', 0, 2.8, 0)); const n = Math.floor(w / 0.26); for (let i = 0; i <= n; i++) { const bx = -w / 2 + i * (w / n); if (doorGap && Math.abs(bx) < 0.45) continue; g.add(cyl(0.035, 0.035, 2.8, '#5D6672', bx, 0, 0, { seg: 6 })); } return g; },
  bunkBed: (c = '#E86B22') => { const g = new THREE.Group(); for (const [x, z] of [[-0.5, -1.0], [0.5, -1.0], [-0.5, 1.0], [0.5, 1.0]]) g.add(boxB(0.08, 2.3, 0.08, '#4A515B', x, 0, z)); for (const y of [0.35, 1.45]) { g.add(boxB(1.05, 0.14, 2.1, '#5D6672', 0, y, 0), boxB(0.95, 0.14, 1.95, WHITE, 0, y + 0.14, 0), boxB(0.96, 0.08, 1.2, c, 0, y + 0.24, 0.3), boxB(0.6, 0.12, 0.36, '#E8EEF5', 0, y + 0.28, -0.68)); } return g; },
  steelSinkToilet: () => { const g = new THREE.Group(); g.add(cyl(0.22, 0.16, 0.48, '#D8DEE6', -0.4, 0, 0, { seg: 10 }), boxB(0.55, 0.22, 0.4, '#D8DEE6', 0.35, 0.62, 0), boxB(0.14, 0.62, 0.2, '#9AA3AD', 0.35, 0, -0.05), cyl(0.04, 0.04, 0.18, '#B3BAC2', 0.35, 0.84, -0.08, { seg: 6 })); return g; },
  steelTable: (w = 2.6, d = 1.1) => { const g = new THREE.Group(); g.add(boxB(w, 0.08, d, '#B3BAC2', 0, 0.74, 0), boxB(w + 0.1, 0.06, 0.45, '#8A939C', 0, 0.42, -0.85), boxB(w + 0.1, 0.06, 0.45, '#8A939C', 0, 0.42, 0.85)); for (const [x, z] of [[-w / 2 + 0.2, -0.6], [w / 2 - 0.2, -0.6], [-w / 2 + 0.2, 0.6], [w / 2 - 0.2, 0.6]]) g.add(cyl(0.05, 0.05, 0.74, '#4A515B', x, 0, z, { seg: 6 })); return g; },
  nauticalWheel: () => { const g = new THREE.Group(); g.add(mesh(G.torus(0.5, 0.06, 6, 16), WOOD2, 0, 0, 0)); for (let i = 0; i < 8; i++) g.add(mesh(G.cyl(0.03, 0.03, 1.25, 6), WOOD, 0, 0, 0, { rz: i * Math.PI / 4 })); return g; },
};

/** Build an interior. spec: { kind, name, accent, room (member room), outfitFor(role) } */
export function buildInterior(spec) {
  const kind = spec.kind, accent = spec.accent || '#7EE04A';
  const scene = new THREE.Scene();
  const root = new THREE.Group(); scene.add(root);
  const colliders = [], plats = [], items = [], npcs = [], seats = [], dyn = { flames: [], screens: [], animScreens: [], spin: [] };
  const box = (x0, z0, x1, z1, top) => colliders.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), top });
  const put = (o, x, z, ry = 0, y = 0, col = null) => { o.position.set(x, y, z); o.rotation.y = ry; root.add(o); if (col) box(x - col[0] / 2, z - col[1] / 2, x + col[0] / 2, z + col[1] / 2, col[2]); return o; };
  const item = (type, x, z, label, extra = {}) => items.push({ type, x, z, r: extra.r || 1.6, label, ...extra });
  const npc = (role, name, x, z, ry, line, extra = {}) => npcs.push({ role, name, x, z, ry, line, ...extra });
  let W = 12, D = 12, wallC = '#F4EFE4', floorC = '#E6D8BE', floorPat = 'planks', H = 4, round = false;
  const SIZES = { mart: [16, 12], cafe: [12, 10], cinema: [16, 14], library: [14, 12], arcade: [12, 10], townhall: [16, 12], bakery: [10, 8], post: [10, 8], hotel: [16, 12], surf: [10, 8], gym: [12, 10], terminal: [14, 10], skyport: [16, 12], hangar: [22, 16], review: [14, 12], adminhq: [22, 16], lighthouse: [10, 10], cottage: [10, 8], farmhouse: [12, 10], cabin: [10, 8], barn: [16, 12], member: [12, 12], rocket: [12, 10], mission: [16, 12], petshop: [12, 10], dive: [10, 8], hostel: [14, 10], workshop: [14, 10], diner: [12, 10], police: [16, 12], hospital: [16, 14], prison: [22, 16], yachtclub: [14, 12] };
  [W, D] = SIZES[kind] || [12, 10];
  const STYLE = { cinema: ['#2A2238', '#3A2E4A', 'carpet'], arcade: ['#211C36', '#2B2448', 'checker'], mart: ['#F3EEE2', '#E9E6DF', 'tiles'], gym: ['#EFEFEF', '#5D6672', 'rubber'], hangar: ['#C9CED3', '#9AA1A8', 'concrete'], barn: ['#B65A48', '#B98757', 'planks'], terminal: ['#E3E7EA', '#D8DCE0', 'tiles'], skyport: ['#E3E7EA', '#CFD6DC', 'tiles'], review: ['#F4EFE4', '#E6DFCF', 'tiles'], adminhq: ['#161F2E', '#1F2A3E', 'tiles'], lighthouse: ['#F4F1EA', '#9C9688', 'stone'], cafe: ['#F7E9D6', '#C9935F', 'planks'], bakery: ['#FBE9EF', '#F4E3C8', 'checker'], library: ['#EFE6D2', '#B98757', 'planks'], hotel: ['#F7F1E6', '#D8C8A8', 'carpet'], surf: ['#BFE8E0', '#E8D7AE', 'planks'], townhall: ['#F4EFE4', '#C9C3B5', 'tiles'], post: ['#F3EEE2', '#D8D2C4', 'tiles'], cottage: ['#F4EFE4', '#B98757', 'planks'], cabin: ['#C9935F', '#8E6440', 'planks'], farmhouse: ['#F7E9D6', '#B98757', 'planks'], rocket: ['#3A4252', '#2A303C', 'tiles'], mission: ['#2E3440', '#3A4150', 'carpet'], petshop: ['#FFF4E0', '#E8D7B8', 'checker'], dive: ['#CDEBF2', '#B8C9CF', 'tiles'], hostel: ['#F4EFE4', '#C9935F', 'planks'], workshop: ['#D8D2C4', '#9AA1A8', 'concrete'], diner: ['#F7E9D6', '#E2574C', 'checker'], police: ['#E8EEF5', '#CFD6DF', 'tiles'], hospital: ['#F7F9FB', '#E1F0F4', 'tiles'], prison: ['#8E959E', '#767D86', 'concrete'], yachtclub: ['#F7F1E6', '#C9935F', 'planks'] };
  if (STYLE[kind]) [wallC, floorC, floorPat] = STYLE[kind];
  if (kind === 'lighthouse') round = true;

  // ---------- shell ----------
  if (kind !== 'member') {
    const fl = new THREE.Group();
    if (round) fl.add(mesh(G.cyl(W / 2, W / 2, 0.2, 28), floorC, W / 2, -0.1, D / 2, { noOutline: true }));
    else fl.add(mesh(G.box(W, 0.2, D), floorC, W / 2, -0.1, D / 2, { noOutline: true }));
    if (!round && floorPat === 'planks') for (let z = 0.5; z < D; z += 1) fl.add(mesh(G.box(W, 0.01, 0.04), shade(floorC, 0.85), W / 2, 0.005, z, { noOutline: true, noShadow: true }));
    if (!round && (floorPat === 'tiles' || floorPat === 'checker')) for (let x = 0; x < W; x += 1) for (let z = 0; z < D; z += 1) if ((Math.floor(x) + Math.floor(z)) % 2) fl.add(mesh(G.box(1, 0.01, 1), floorPat === 'checker' ? shade(floorC, 0.55) : shade(floorC, 0.94), x + 0.5, 0.005, z + 0.5, { noOutline: true, noShadow: true }));
    root.add(fl);
    if (round) {
      const R = W / 2; for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; if (Math.sin(a) > 0.86) continue; const lowSide = Math.sin(a) > 0.2 || Math.cos(a) > 0.5; const h = lowSide ? 0.9 : H + 2; root.add(mesh(G.box(1.2, h, 0.35), wallC, W / 2 + Math.cos(a) * R, h / 2, D / 2 + Math.sin(a) * R, { ry: -a + Math.PI / 2 })); if (!lowSide && i % 4 === 0) root.add(mesh(G.box(0.7, 1, 0.38), M('#BFE8F5', { emissive: '#BFE8F5', emissiveIntensity: 0.4 }), W / 2 + Math.cos(a) * R, 2.6, D / 2 + Math.sin(a) * R, { ry: -a + Math.PI / 2, noOutline: true })); }
    } else {
      root.add(boxB(W, H, 0.3, wallC, W / 2, 0, -0.15), boxB(0.3, H, D, shade(wallC, 0.93), -0.15, 0, D / 2));
      root.add(boxB(W, 0.25, 0.32, accent, W / 2, H, -0.16), boxB(0.32, 0.25, D, accent, -0.16, H, D / 2));
      root.add(boxB(W, 0.2, 0.05, shade(wallC, 0.75), W / 2, 0, 0.03), boxB(0.05, 0.2, D, shade(wallC, 0.75), 0.03, 0, D / 2));
      const dw = 2.2, lw = (W - dw) / 2;
      root.add(boxB(lw, 0.9, 0.3, wallC, lw / 2, 0, D + 0.15), boxB(lw, 0.9, 0.3, wallC, W - lw / 2, 0, D + 0.15), boxB(0.3, 0.9, D, shade(wallC, 0.93), W + 0.15, 0, D / 2));
      root.add(boxB(0.25, 2.6, 0.35, accent, W / 2 - dw / 2 - 0.12, 0, D + 0.15), boxB(0.25, 2.6, 0.35, accent, W / 2 + dw / 2 + 0.12, 0, D + 0.15));
      for (let i = 0; i < Math.floor(W / 4); i++) { const w = F.window(1.8, 1.4); w.position.set(2 + i * 4 + (W % 4) / 2, 2.2, 0.06); root.add(w); }
      for (let i = 0; i < Math.floor(D / 5); i++) { const w = F.window(1.8, 1.4); w.position.set(0.06, 2.2, 2.5 + i * 5); w.rotation.y = Math.PI / 2; root.add(w); }
      const s = sign(spec.name || '', { w: Math.min(W - 2, 6), h: 0.9, accent }); s.position.set(W / 2, H - 0.7, 0.07); root.add(s);
      box(-1, -1, W + 1, 0); box(-1, -1, 0, D + 1); box(W, -1, W + 1, D + 1); box(-1, D, W / 2 - dw / 2, D + 1); box(W / 2 + dw / 2, D, W + 1, D + 1);
    }
    root.add(mesh(G.box(2, 0.03, 1.2), '#1B2430', W / 2, 0.03, D - 0.8, { noOutline: true, noShadow: true }));
  }
  const cols = ['#E2574C', '#3D7FD9', '#F2C06B', '#4C9A4A', '#B07BE0', '#F29A4A', '#2FA394', '#E86AA6'];
  const r = rng(hash(kind + (spec.room?.slug || '')));

  // ---------- contents per kind ----------
  switch (kind) {
    case 'member': {
      const room = spec.room, slug = room.slug || '';
      W = 18; D = 16; H = 4.8;
      const built = buildRoom(room.content || {}, { shellW: W, shellD: D, wallH: H });
      root.add(built.group);
      const theme = built.theme, dw = 2.4, lw = (W - dw) / 2;
      // Low south & east walls around the expanded 18×16 studio with wide south entrance at x = W/2
      root.add(boxB(lw, 0.9, 0.3, theme.walls, lw / 2, 0, D + 0.15), boxB(lw, 0.9, 0.3, theme.walls, W - lw / 2, 0, D + 0.15), boxB(0.3, 0.9, D, theme.walls, W + 0.15, 0, D / 2));
      root.add(boxB(0.28, 2.8, 0.36, theme.accent, W / 2 - dw / 2 - 0.14, 0, D + 0.15), boxB(0.28, 2.8, 0.36, theme.accent, W / 2 + dw / 2 + 0.14, 0, D + 0.15));
      box(-1, -1, W + 1, 0); box(-1, -1, 0, D + 1); box(W, -1, W + 1, D + 1);
      box(-1, D, W / 2 - dw / 2, D + 1); box(W / 2 + dw / 2, D, W + 1, D + 1);
      for (const o of room.content?.room?.objects || []) {
        if (WALL_TYPES.has(o.type)) continue;
        const [w0, d0] = CATALOG_SIZES[o.type] || [1, 1], rot = o.rotation || 0, [w, d] = rot % 180 === 0 ? [w0, d0] : [d0, w0];
        if (PLATFORM_TYPES.has(o.type)) { if (o.type === 'stage') plats.push({ x0: o.x, z0: o.y, x1: o.x + w, z1: o.y + d, y: 0.38 }); continue; }
        box(o.x + 0.1, o.y + 0.1, o.x + w - 0.1, o.y + d - 0.1, ['chair', 'bean_bag', 'sofa', 'armchair', 'coffee_table'].includes(o.type) ? 0.55 : undefined);
        if (['chair', 'armchair', 'sofa', 'bean_bag'].includes(o.type)) seats.push({ x: o.x + w / 2, z: o.y + d / 2, ry: -THREE.MathUtils.degToRad(rot), y: 0.05 });
        if (o.interaction && o.interaction !== 'none') item('object', o.x + w / 2, o.y + d / 2, (o.label || o.type.replace(/_/g, ' ')).toUpperCase(), { obj: o, r: Math.max(w, d) / 2 + 1.25 });
      }

      // Helper for live-animated CanvasTexture screens & PCs inside every expanded member room
      const addAnimScreen = (mode, w, h, x, y, z, ry = 0, rx = 0) => {
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
        const ctx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
        const m = new THREE.Mesh(G.plane(w, h), new THREE.MeshBasicMaterial({ map: tex }));
        m.position.set(x, y, z); m.rotation.y = ry; m.rotation.x = rx; m.userData.noOutline = true; m.userData.dynamic = true; root.add(m);
        dyn.animScreens.push({ cv, ctx, tex, mode, label: room.name || slug, accent: theme.accent, last: -1 });
      };

      // Architectural ceiling trusses & studio lighting across the 18×16 hall
      for (const tx of [4.5, 9, 13.5]) {
        put(F.pendant(theme.accent), tx, 5.5, 0, H);
        put(F.pendant(theme.accent), tx, 11.5, 0, H);
      }

      // East Wing: Giant Animated Live Monitor Wall + Interactive Multi-Screen Command PC
      root.add(boxB(5.2, 2.7, 0.14, '#10151D', 15, 2.55, 0.12), mesh(G.box(5.3, 2.8, 0.04), glow(theme.accent, 0.35), 15, 2.55, 0.06, { noOutline: true }));
      addAnimScreen(slug || 'studio', 4.9, 2.4, 15, 2.55, 0.21, 0);

      // Interactive Animated Brand PC Workstation (east wing)
      const pcDesk = new THREE.Group();
      pcDesk.add(boxB(3.0, 0.9, 1.1, '#1A2434', 0, 0, 0), boxB(3.12, 0.07, 1.18, theme.accent, 0, 0.9, 0));
      pcDesk.add(boxB(1.75, 1.05, 0.08, '#0D131D', 0, 1.48, -0.32));
      pcDesk.add(boxB(0.75, 0.04, 0.28, '#2C3748', 0, 0.99, 0.18), boxB(0.28, 0.56, 0.52, '#10151D', 1.18, 0.28, 0));
      put(pcDesk, 15.0, 3.6, 0, 0, [3.0, 1.1]);
      addAnimScreen(slug || 'studio', 1.62, 0.92, 15.0, 1.48, 3.33, 0, -0.06);
      put(F.chair(theme.accent), 15.0, 4.9, Math.PI, 0, [0.55, 0.55, 0.55]);
      seats.push({ x: 15.0, z: 4.9, ry: Math.PI, y: 0.05 });

      const appLabel = {
        'tommyyipxyz': '🎬 FILM VIDEO & YOUTUBE STUDIO',
        'colateral': '🧠 OPEN COLATERAL CANVAS PC',
        'breezedeploy': '🚀 OPEN DEPLOY TERMINAL PC',
        'vital': '💪 VITAL WORKOUT & HYDRATION PC',
        'dollarvibeclub': '🪙 DOLLARVIBECLUB SQUARE PC',
        'b2g-pomodoro': '⏱️ B2G 25:00 FOCUS STUDIO PC',
        'novafront': '📅 NOVAFRONT PORTFOLIO & BOOKING PC',
        'hey-quad': '📞 HEY QUAD AI RECEPTIONIST PC',
        'yiplabs-be': '🧱 YIPLABS WORDPRESS STUDIO PC',
        'vestige': '📜 VESTIGE MYTH & AUDIO CODEX PC',
      }[slug] || `🖥️ OPEN ${room.name.toUpperCase()} WORKSPACE`;
      item('room_app', 15.0, 4.2, appLabel, { r: 2.3, slug, room });

      // Laptop pedestal near south-right entrance + cozy lounge seating corner
      const lp = new THREE.Group(); lp.add(boxB(0.95, 1.0, 0.75, theme.accent, 0, 0, 0)); const lt = F.laptop(); lt.position.y = 1.0; lp.add(lt);
      put(lp, 16.4, 14.2, -0.55, 0, [0.95, 0.75]);
      item('laptop', 16.4, 14.2, 'LAPTOP: SITE & GUESTBOOK', { r: 1.8 });
      put(F.sofa(theme.accent, 2.8), 2.4, 14.2, 0, 0, [2.8, 0.9, 0.55]); seats.push({ x: 2.4, z: 14.2, ry: 0, y: 0.05 });
      put(F.plant(1.1), 17.1, 1.0, 0, 0, [0.5, 0.5]);
      put(F.plant(1.1), 17.1, 15.0, 0, 0, [0.5, 0.5]);

      // Brand-custom 3D kinetic centerpiece & extra specialist NPC in the East Lounge (x: 13..17, z: 7.5..12.5)
      if (slug === 'tommyyipxyz') {
        put(F.rug('#E5484D', 4.4, 4.4), 15.0, 9.6, 0, 0);
        // Pro filming rig + twin studio lights + clapboard kiosk + direct @TOMMYYIPXYZ YouTube screen
        const camRig = new THREE.Group();
        camRig.add(cyl(0.05, 0.05, 1.35, '#242A34', 0, 0, 0, { seg: 8 }), boxB(0.55, 0.36, 0.42, '#1A1F29', 0, 1.35, 0), cyl(0.14, 0.16, 0.38, '#11161E', 0, 1.52, 0.34, { rx: Math.PI / 2, seg: 14 }));
        const recDot = mesh(G.sph(0.08, 0), glow('#FF3B30', 1.4), 0.22, 1.78, 0.1, { noOutline: true }); recDot.userData.dynamic = true; camRig.add(recDot);
        put(camRig, 13.6, 11.2, 0.55, 0, [0.7, 0.7]);
        const ring = new THREE.Group(); ring.add(cyl(0.03, 0.03, 1.7, '#222', 0, 0, 0), mesh(G.torus(0.38, 0.055, 10, 28), glow('#FFF4E0', 1.1), 0, 1.75, 0));
        put(ring, 16.4, 11.2, -0.5, 0, [0.5, 0.5]);
        const ytStand = new THREE.Group(); ytStand.add(boxB(2.4, 1.5, 0.14, '#151922', 0, 1.3, 0), boxB(0.25, 0.65, 0.25, '#2B3242', 0, 0, 0));
        put(ytStand, 15.0, 8.2, 0, 0, [2.4, 0.5]);
        addAnimScreen('youtube_wall', 2.2, 1.3, 15.0, 1.3, 8.29, 0);
        put(F.chair('#E5484D'), 15.0, 10.6, Math.PI, 0, [0.55, 0.55, 0.55]); seats.push({ x: 15.0, z: 10.6, ry: Math.PI, y: 0.05 });
        item('youtube_app', 15.0, 9.2, '▶ OPEN @TOMMYYIPXYZ YOUTUBE (APPLE PHONE)', { r: 2.2 });
        item('film_video', 13.8, 11.2, '🎬 FILM & EDIT VIDEO IN STUDIO', { r: 2.0 });
        npc('artist', 'TOMMY (CREATOR)', 16.6, 9.2, -0.7, 'HEY! STEP UP TO THE CAMERA TO FILM A LIVE BUILD VIDEO OR OPEN @TOMMYYIPXYZ ON YOUTUBE!');
      } else if (slug === 'dollarvibeclub') {
        const ped = new THREE.Group(); ped.add(boxB(1.8, 0.9, 1.8, '#2A2218', 0, 0, 0), boxB(1.9, 0.08, 1.9, '#E4B24A', 0, 0.9, 0));
        put(ped, 15.0, 9.6, 0, 0, [1.8, 1.8]);
        const coin = mesh(G.cyl(0.7, 0.7, 0.16, 20), glow('#F2C06B', 0.8), 15.0, 1.85, 9.6, { rx: Math.PI / 2 }); coin.userData.dynamic = true; root.add(coin); dyn.spin.push(coin);
        put(F.sofa('#E4B24A', 2.6), 15.0, 12.2, Math.PI, 0, [2.6, 0.9, 0.55]); seats.push({ x: 15.0, z: 12.2, ry: Math.PI, y: 0.05 });
        npc('mayor', 'VIBE CLUB LEAD', 16.8, 8.6, -0.6, 'WELCOME TO DOLLARVIBECLUB! THIS VIRTUAL SQUARE IS OUR COMMUNITY HUB — SEPARATE FROM TOMMY\'S YOUTUBE!');
      } else {
        const holo = new THREE.Group(); holo.add(boxB(1.8, 0.85, 1.8, '#1A2434', 0, 0, 0), mesh(G.box(1.9, 0.06, 1.9), glow(theme.accent, 0.8), 0, 0.86, 0, { noOutline: true }));
        put(holo, 15.0, 9.6, 0, 0, [1.8, 1.8]);
        const orb = mesh(G.torus(0.65, 0.12, 8, 22), glow(theme.accent, 0.9), 15.0, 1.65, 9.6); orb.userData.dynamic = true; root.add(orb); dyn.spin.push(orb);
        put(F.sofa(theme.accent, 2.4), 15.0, 12.2, Math.PI, 0, [2.4, 0.9, 0.55]); seats.push({ x: 15.0, z: 12.2, ry: Math.PI, y: 0.05 });
        const specialist = {
          'colateral': ['NIC VANDEWETERING', 'WELCOME TO COLATERAL! CLICK THE AI CANVAS WORKBENCH PC TO ARRANGE LIVE AI TOOLS OR VISIT COLATERALAI.COM!'],
          'breezedeploy': ['DEPLOY ENGINEER', 'SAY A CHAT COMMAND AT THE DEPLOY PC TO LAUNCH CONTAINERS OR VISIT BREEZEDEPLOY.DEV!'],
          'vital': ['COACH VITAL', 'LOG YOUR WORKOUT, WATER & MEALS AT THE VITAL TRACKER PC OR TRY THE TREADMILLS FOR A SPEED BOOST!'],
          'b2g-pomodoro': ['FOCUS GUIDE', 'SIT BY THE PAINTED SCENERY WINDOW AND START A 25:00 FOCUS SESSION AT THE POMODORO PC!'],
          'novafront': ['STUDIO DESIGNER', 'PREVIEW FREELANCER PORTFOLIOS AND BOOK A CLIENT CALL RIGHT FROM OUR DESIGN PC!'],
          'hey-quad': ['AI RECEPTIONIST', 'RING THE HEY QUAD SWITCHBOARD PC TO HEAR OUR AI VOICE RECEPTIONIST IN ACTION!'],
          'yiplabs-be': ['HUNTER · YIPLABS', 'CUSTOM GUTENBERG BLOCKS & FAST WORDPRESS ENGINEERING — TEST OUR STACK AT THE STUDIO PC!'],
          'vestige': ['CURATOR ATHENA', 'EXPLORE THE ILLUSTRATED HISTORY & MYTH CODEX — READ OR LISTEN ALOUD AT THE CODEX PC!'],
        }[slug] || ['STUDIO SPECIALIST', `WELCOME TO ${room.name.toUpperCase()}! TRY THE ANIMATED WORKSTATION PC TO LAUNCH OUR INTERACTIVE TOOLS!`];
        npc('guide', specialist[0], 16.8, 8.6, -0.6, specialist[1]);
      }

      npc('host', room.name.toUpperCase(), 3, 9.5, 0.8, null, { host: true, outfit: npcOutfit(room.slug, theme.accent) });
      break;
    }
    case 'mart': {
      for (let i = 0; i < 3; i++) { put(F.shelf(cols.slice(i, i + 5)), 3.4 + i * 3.6, 4.1, 0, 0, [3, 0.7]); put(F.shelf(cols.slice(i + 2, i + 7)), 3.4 + i * 3.6, 5.2, Math.PI, 0, [3, 0.7]); }
      for (let i = 0; i < 3; i++) put(F.display(['#E2574C', '#7EE04A', '#F2C06B', '#F29A4A']), 3.2 + i * 3.1, 1.4, 0, 0, [2, 0.8]);
      // VIP Central Showcase Pedestal (Golden Crown & Featured Merch)
      const vip = new THREE.Group(); vip.add(boxB(1.5, 0.95, 1.5, '#1F2630', 0, 0, 0), mesh(G.box(1.4, 0.7, 1.4), M('#CFEFFF', { transparent: true, opacity: 0.3 }), 0, 1.3, 0, { noOutline: true }), mesh(G.torus(0.28, 0.08, 6, 12), '#F2C06B', 0, 1.15, 0, { rx: Math.PI / 2 })); put(vip, 6.2, 8.8, 0, 0, [1.5, 1.5]);
      // Twin express checkouts + registers + scanner arches
      put(F.counter('#7EE04A', WHITE, 4.8), 11.6, 9, 0, 0, [4.9, 1]); put(F.register(), 12.8, 9, 0, 1.13); put(F.register(), 10.4, 9, 0, 1.13);
      for (const cx of [10.4, 12.8]) root.add(boxB(0.8, 0.04, 1.2, DARK, cx, 1.12, 8.6, { noOutline: true }));
      put(F.fridge(), 14.5, 1, 0, 0, [1.8, 0.8]); put(F.fridge(), 12.4, 1, 0, 0, [1.8, 0.8]);
      put(F.rack(['#E2574C', '#2FA394', '#F2C06B', '#B07BE0']), 2.2, 9.6, Math.PI / 2, 0, [0.6, 2.4]); put(F.mirror(), 0.4, 6.8, Math.PI / 2, 0, [0.3, 1.1]);
      // Aisle banners + stacked baskets by entrance
      for (let i = 0; i < 3; i++) { const b = sign(['SNACKS', 'STYLE', 'TECH'][i], { w: 2.2, h: 0.45, bg: '#1F2630', accent: cols[i] }); b.position.set(3.4 + i * 3.6, 3.2, 4.6); root.add(b); }
      for (let i = 0; i < 4; i++) root.add(boxB(0.55, 0.16, 0.4, '#7EE04A', 9.2, 0.08 + i * 0.14, 11.1));
      put(F.artFrame('#7EE04A'), 6, 0.08, 0, 1.8); put(F.artFrame('#F2C06B'), 9, 0.08, 0, 1.8);
      for (let i = 0; i < 4; i++) put(F.pendant('#7EE04A'), 3 + i * 3.3, 4.8, 0, H);
      put(F.plant(1.2), 15, 11, 0, 0, [0.6, 0.6]); put(F.plant(1.2), 0.9, 11, 0, 0, [0.6, 0.6]); put(F.rug('#7EE04A', 3.4, 1.8), 11.6, 10.2);
      const tb = sign('COINS ONLY · NO REAL MONEY', { w: 4.6, h: 0.6, accent: '#F2C06B' }); tb.position.set(11.6, 2.2, 8.4); root.add(tb);
      item('shop', 11.6, 10.1, 'SHOP COUNTER', { r: 2.0 }); item('wardrobe', 1.4, 7.6, 'CHANGING MIRROR', { r: 1.8 });
      item('inspect', 6.2, 7.5, 'VIP SHOWCASE: INSPECT ITEMS', { r: 1.6 });
      npc('shop', 'SHOPKEEPER', 11.6, 8.1, 0, 'WELCOME TO TRIBE MART! EVERYTHING HERE COSTS GAME COINS, NEVER REAL MONEY.', { quest: 'starter' });
      npc('shop', 'FLOOR ASSOCIATE LEO', 4.6, 7.4, 0.4, 'OUR VIP SHOWCASE ROTATES ISLAND FASHION EVERY SEASON. CHECK THE CHANGING MIRROR!');
      break;
    }
    case 'cafe': {
      put(F.counter(WOOD, '#2E3440', 5.2), 5.6, 2.2, 0, 0, [5.4, 1]); put(F.coffee(), 3.8, 2.2, 0, 1.13); put(F.coffee(), 5.6, 2.2, 0, 1.13);
      put(F.display(['#E8C97A', '#E86AA6', '#7A5233', '#F4F1EA']), 7.8, 2.2, 0, 0, [2, 0.8]);
      const mb = F.board(['BYTE CAFE MENU', 'FLAT WHITE  3C', 'TURBO BREW  3C', 'PASTRY BOX  5C'], '#2E3440'); mb.position.set(5.6, 2.7, 0.08); root.add(mb);
      // Cafe seating tables + cozy corner lounge sofa + bookshelf + acoustic stage
      for (const [x, z] of [[2.8, 5.4], [6.2, 6.2], [9.4, 5.2], [3.2, 8.2]]) { put(F.roundTable(), x, z, 0, 0, [1.1, 1.1, 0.8]); for (const a of [0, Math.PI]) { const c = F.chair(cols[Math.floor(r() * 8)]); put(c, x + Math.sin(a) * 0.95, z + Math.cos(a) * 0.95, a + Math.PI); seats.push({ x: x + Math.sin(a) * 0.95, z: z + Math.cos(a) * 0.95, ry: a + Math.PI, y: 0 }); } }
      put(F.sofa('#E2574C', 2.4), 1.4, 6.4, Math.PI / 2, 0, [0.9, 2.4, 0.55]); seats.push({ x: 1.4, z: 6.4, ry: Math.PI / 2, y: 0.05 });
      put(F.bookcase(0.22), 0.4, 2.6, Math.PI / 2, 0, [0.6, 2.4]);
      // Mini Indie Stage + Jukebox corner (east side)
      root.add(boxB(2.6, 0.25, 2.6, WOOD2, 10.4, 0, 8.4));
      put(F.piano(), 10.6, 8.4, -Math.PI / 2, 0.25, [0.6, 1.6]);
      const amp = new THREE.Group(); amp.add(boxB(0.8, 0.9, 0.6, DARK, 0, 0, 0), mesh(G.cyl(0.22, 0.22, 0.06, 10), '#F29A4A', 0, 0.5, 0.31, { rx: Math.PI / 2 })); put(amp, 10.5, 1.3, 0, 0, [0.8, 0.6]);
      const lt = F.laptop(); put(lt, 6.2, 6.2, 0.3, 0.78); item('laptop', 6.2, 6.2, 'CAFE LAPTOP: BROWSE ROOMS', { r: 1.6, generic: true });
      item('radio', 10.5, 2.2, 'JUKEBOX / RADIO', { r: 1.6 }); item('piano', 9.6, 8.4, 'PLAY CAFE PIANO', { r: 1.7 });
      for (let i = 0; i < 4; i++) put(F.pendant(cols[i]), 2 + i * 2.6, 6.0, 0, H);
      put(F.rug('#F29A4A', 3.4, 2.2), 5.6, 4.0);
      put(F.plant(1.3), 0.8, 9.2, 0, 0, [0.6, 0.6]); put(F.plant(1.3), 11.2, 1.1, 0, 0, [0.6, 0.6]);
      item('barista', 5.6, 3.4, 'ORDER: PICK A RECIPE', { r: 1.8 });
      npc('chef', 'BARISTA', 5.6, 1.4, 0, 'A TURBO BREW MAKES YOU RUN FASTER FOR A MINUTE. FLAT WHITE MAKES YOU JUMP HIGHER.', { quest: 'coffee' });
      npc('artist', 'MUSICIAN LUCY', 9.4, 7.2, -0.5, 'I WRITE CODE BY DAY AND PLAY ISLAND JAZZ AT BYTE CAFE EVERY EVENING!');
      break;
    }
    case 'cinema': {
      const scr = new THREE.Mesh(G.plane(12, 5.4), new THREE.MeshBasicMaterial({ map: screenTex(['NOW SHOWING', 'A VERY SHORT FILM', 'PRESS F TO PLAY'], { bg: '#1A1030', fg: '#F2C06B', w: 640, h: 288 }) })); scr.position.set(8, 3.4, 0.1); root.add(scr); dyn.screens.push(scr);
      root.add(boxB(13, 0.4, 0.3, '#C64B3E', 8, 0.4, 0.3), boxB(0.6, 6, 0.4, '#C64B3E', 1.4, 0, 0.3), boxB(0.6, 6, 0.4, '#C64B3E', 14.6, 0, 0.3));
      // Raised velvet stage apron + VIP red carpet runner + rear projector light cone
      root.add(boxB(12.4, 0.35, 1.4, '#7E2822', 8, 0, 1.1, { noOutline: true }), mesh(G.box(1.4, 0.025, 11.4), '#C64B3E', 8, 0.02, 7.6, { noOutline: true, noShadow: true }));
      const beam = new THREE.Mesh(new THREE.ConeGeometry(3.2, 12.5, 16, 1, true), M('#FFF2C8', { transparent: true, opacity: 0.08, glow: true, side: THREE.DoubleSide }));
      beam.rotation.x = Math.PI / 2; beam.position.set(8, 4.3, 6.8); beam.userData.noOutline = true; beam.userData.dynamic = true; root.add(beam);
      // 4 Movie posters along west aisle
      for (let i = 0; i < 4; i++) put(F.artFrame(cols[i], '#1F1830'), 0.1, 2.4 + i * 2.8, Math.PI / 2, 1.8);
      for (let row = 0; row < 5; row++) { const n = 10, z = 5 + row * 1.6, y = row * 0.25; if (row) { root.add(boxB(12, y, 1.6, shade(floorC, 1.1), 8, 0, z)); plats.push({ x0: 2, z0: z - 0.8, x1: 14, z1: z + 0.8, y }); } put(F.seatRow(n), 8 - (n - 1) * 0.4, z + 0.2, 0, y, null); for (let i = 0; i < n; i++) seats.push({ x: 8 - (n - 1) * 0.4 + i * 0.8, z: z + 0.2, ry: Math.PI, y: y + 0.05 }); box(2, z - 0.25, 14, z + 0.55, y + 0.5); }
      // Concession counter + popcorn popper + soda machine
      put(F.counter('#F2C06B', '#E2574C', 3.4), 13.6, 12.2, Math.PI / 2, 0, [1, 3.4]);
      const pop = new THREE.Group(); pop.add(boxB(0.8, 0.9, 0.7, '#E2574C', 0, 0, 0), mesh(G.box(0.7, 0.6, 0.6), M('#FFE7A8', { transparent: true, opacity: 0.55 }), 0, 1.1, 0, { noOutline: true })); put(pop, 14.5, 1.8, 0, 0, [0.8, 0.7]);
      for (let i = 0; i < 5; i++) put(mesh(G.cyl(0.18, 0.14, 0.4, 8), '#F4F1EA', 0, 0.2, 0), 13.6, 11.0 + i * 0.5, 0, 1.13);
      put(F.plant(1.1), 1.0, 12.8, 0, 0, [0.6, 0.6]);
      item('screen', 8, 3.2, 'PLAY THE FILM', { r: 3 });
      item('cafe', 12.5, 12.2, 'CINEMA SNACKS & SODA', { r: 2.0 });
      npc('chef', 'USHER', 12.5, 11.2, -Math.PI / 2, 'TAKE A SEAT AND PRESS F AT THE SCREEN. GRAB POPCORN AT CONCESSIONS FIRST!', { quest: 'premiere' });
      break;
    }
    case 'library': {
      for (let i = 0; i < 5; i++) put(F.bookcase(i * 0.13), 1.6 + i * 2.6, 0.4, 0, 0, [2.4, 0.6]);
      for (let i = 0; i < 3; i++) put(F.bookcase(0.5 + i * 0.1), 0.4, 3 + i * 2.6, Math.PI / 2, 0, [0.6, 2.4]);
      for (const [x, z] of [[5, 5.2], [9.2, 5.2], [5, 8.2], [9.2, 8.2]]) {
        put(F.table(WOOD, 2.2, 1.2), x, z, 0, 0, [2.2, 1.2, 0.82]);
        for (const s of [-1, 1]) { put(F.chair('#3D7FD9'), x, z + s * 1, s > 0 ? Math.PI : 0); seats.push({ x, z: z + s * 1, ry: s > 0 ? Math.PI : 0, y: 0 }); }
        put(mesh(G.box(0.5, 0.08, 0.35), cols[Math.floor(r() * 8)], 0, 0.04, 0), x - 0.4, z, 0.2, 0.78);
        put(mesh(G.cone(0.22, 0.22, 8), glow('#4FAE2B', 0.45), 0, 0.35, 0, { noOutline: true }), x + 0.65, z, 0, 0.78);
      }
      // Celestial spinning orrery + reading lounge nook + archive codex podium
      const ped = boxB(1.2, 1.0, 1.2, WOOD2, 12.5, 0, 5.0); root.add(ped);
      const orr = mesh(G.torus(0.55, 0.04, 6, 18), '#F2C06B', 12.5, 1.65, 5.0, { noOutline: true }); orr.userData.dynamic = true; root.add(orr); dyn.spin.push(orr);
      put(F.sofa('#4C9A4A', 2.4), 12.4, 9.8, Math.PI, 0, [2.4, 0.9, 0.55]); seats.push({ x: 12.4, z: 9.8, ry: Math.PI, y: 0.05 });
      put(F.rug('#3D7FD9', 4.8, 3.2), 7.1, 6.7);
      put(F.globe(), 12.5, 2.0, 0, 0, [0.6, 0.6]); put(F.tablet(), 9.2, 5.2, 0, 0.78); put(F.floorLamp(), 12.8, 10.6, 0, 0, [0.4, 0.4]);
      put(F.plant(1.2), 1.0, 10.6, 0, 0, [0.6, 0.6]);
      item('book', 3.2, 2, 'READ A BOOK', { r: 2 }); item('book', 7.4, 1.6, 'READ A BOOK', { r: 1.4 }); item('book', 11.2, 1.6, 'READ A BOOK', { r: 1.4 }); item('book', 1.4, 6.4, 'READ A BOOK', { r: 1.4 }); item('tablet', 9.2, 5.2, 'TABLET: ROOM DIRECTORY', { r: 1.6 });
      item('trivia', 11.4, 5.0, 'ISLAND CODEX QUIZ: 3 QUESTIONS (+COINS)', { r: 1.8 });
      npc('artist', 'LIBRARIAN', 11.6, 3.2, -Math.PI / 2, 'EVERY BOOK HERE TELLS A BIT OF ISLAND HISTORY. TRY THE CODEX QUIZ ON THE ORRERY PEDESTAL!', { quest: 'bookworm' });
      npc('volunteer', 'SCHOLAR FINN', 5.0, 6.2, 0, 'VIBE TRIBE GREW FROM A SINGLE CENTER ARCH INTO FOURTEEN CONNECTED ISLANDS.');
      break;
    }
    case 'arcade': {
      for (let i = 0; i < 6; i++) { put(F.cabinet(cols[i]), 1.3 + i * 1.45, 0.9, 0, 0, [1, 0.9]); }
      for (let i = 0; i < 4; i++) { put(F.cabinet(cols[i + 3]), 0.9, 3 + i * 1.5, Math.PI / 2, 0, [0.9, 1]); }
      const claw = new THREE.Group(); claw.add(boxB(1.6, 1, 1.6, '#E86AA6', 0, 0, 0), mesh(G.box(1.5, 1.4, 1.5), M('#CFEFFF', { transparent: true, opacity: 0.35 }), 0, 1.7, 0, { noOutline: true }), boxB(1.6, 0.3, 1.6, '#E86AA6', 0, 2.4, 0)); for (let i = 0; i < 6; i++) claw.add(mesh(G.sph(0.2, 0), cols[i], -0.4 + (i % 3) * 0.4, 1.2, -0.3 + Math.floor(i / 3) * 0.5)); put(claw, 10.4, 2.2, 0, 0, [1.6, 1.6]);
      // Interactive glowing neon air-hockey table + scoreboard TV + pulsing neon floor tiles
      const airH = new THREE.Group(); airH.add(boxB(2.6, 0.85, 1.5, '#1B2030', 0, 0, 0), mesh(G.box(2.4, 0.04, 1.3), glow('#5AC8FF', 0.65), 0, 0.88, 0, { noOutline: true }), mesh(G.cyl(0.12, 0.12, 0.05, 10), '#FF3B30', 0.3, 0.92, 0)); put(airH, 6.4, 4.8, 0, 0, [2.6, 1.5]);
      put(F.tv(['ARCADE 8', 'HIGH SCORE', 'COIN CATCHER']), 10.8, 0.15, 0, 1.8, [2.2, 0.2]);
      for (let i = 0; i < 6; i++) root.add(mesh(G.box(W, 0.06, 0.06), glow(cols[i], 0.85), W / 2, 3.6 - i * 0.05, 0.2 + i * 0.01, { noOutline: true }));
      put(F.rug('#B07BE0', 5, 3), 6.2, 7.2);
      for (let i = 0; i < 4; i++) root.add(mesh(G.box(0.85, 0.03, 0.85), glow(cols[(i * 2) % 8], 0.55), 4.6 + i * 1.05, 0.03, 7.2, { noOutline: true }));
      item('arcade', 4.2, 2.0, 'PLAY: COIN CATCHER', { r: 2.2 }); item('memory', 2.0, 5.2, 'PLAY: NEON MEMORY', { r: 2.0 });
      item('claw', 9.2, 2.8, 'CLAW PRIZE MACHINE', { r: 2.0 });
      npc('dj', 'ARCADE HOST', 9.2, 7.6, -0.6, 'HIGH SCORE ON COIN CATCHER PAYS OUT COINS. TRY YOUR LUCK AT THE CLAW MACHINE TOO!');
      npc('kid', 'PRO GAMER REX', 4.2, 6.2, 0.3, 'WE BEAT THE AIR-HOCKEY RECORD TWICE ALREADY TODAY. PRESS F ON ANY CABINET TO PLAY!', { quest: 'cabinets' });
      break;
    }
    case 'townhall': {
      // Grand red carpet aisle + upgraded Holographic Island Table + dual Council Wing Desks + Trophy Case + Bounty Board
      put(F.rug('#C64B3E', 3.4, 8.6), 8, 6.6);
      put(F.miniIsland(), 8, 6.2, 0, 0, [3, 2]);
      const holo = mesh(G.torus(1.4, 0.04, 4, 32), M('#7EE8FF', { glow: true }), 8, 1.25, 6.2, { rx: Math.PI / 2, noOutline: true }); holo.userData.dynamic = true; root.add(holo); dyn.spin.push(holo);
      put(F.counter(WOOD2, '#F2C06B', 5.4), 8, 2.1, 0, 0, [5.6, 1]); put(F.laptop(), 9.6, 2.1, 0, 1.13);
      put(F.computerDesk('#7EE04A'), 2.2, 6.2, Math.PI / 2, 0, [1.1, 1.8]); put(F.computerDesk('#5AC8FF'), 13.8, 6.2, -Math.PI / 2, 0, [1.1, 1.8]);
      const nb = F.board(['ARCHIPELAGO HUB', '14 ISLANDS · LIVE', 'F: BOUNTY MISSIONS'], '#1F3A5F'); nb.position.set(3.2, 2.4, 0.08); root.add(nb);
      const tb = F.board(['FOUNDER GALLERY', 'ALL BUILDERS', 'WELCOME TO TOWN'], '#241E12'); tb.position.set(12.8, 2.4, 0.08); root.add(tb);
      for (const s of [-1, 1]) { const fl = new THREE.Group(); fl.add(cyl(0.04, 0.04, 3, '#F2C06B', 0, 0, 0, { seg: 5 }), mesh(G.box(0.9, 0.6, 0.02), s > 0 ? '#7EE04A' : '#3D7FD9', 0.46, 2.6, 0, { noOutline: true })); put(fl, 8 + s * 4.2, 1, 0, 0, [0.3, 0.3]); }
      for (let i = 0; i < 3; i++) { put(F.benchIn(), 4 + i * 4, 10.2, 0, 0, [2.4, 0.6, 0.55]); seats.push({ x: 4 + i * 4, z: 10.2, ry: Math.PI, y: 0.05 }); }
      put(F.plant(1.3), 1.0, 10.6, 0, 0, [0.6, 0.6]); put(F.plant(1.3), 15.0, 10.6, 0, 0, [0.6, 0.6]);
      item('board', 3.2, 1.8, 'LIVE EVENTS SCHEDULE', { r: 2.0 }); item('model', 8, 6.2, '3D WORLD MAP MODEL', { r: 2.5 });
      item('bounty_board', 8, 3.2, 'CITY QUESTS & BOUNTIES', { r: 2.0 }); item('tablet', 12.8, 6.2, 'CITY ROOM DIRECTORY', { r: 1.9 });
      { const k = new THREE.Group(); k.add(boxB(0.7, 1.15, 0.5, '#1F3A5F', 0, 0, 0), boxB(0.74, 0.08, 0.54, '#F2C06B', 0, 1.15, 0), mesh(G.box(0.56, 0.42, 0.03), glow('#7EE04A', 0.8), 0, 0.92, 0.26, { rx: -0.25, noOutline: true }), mesh(G.box(0.3, 0.06, 0.02), glow('#FFFFFF', 0.6), 0, 0.62, 0.26, { noOutline: true })); put(k, 13.7, 8.6, -Math.PI / 2, 0, [0.6, 0.7]); }
      item('vote', 13.2, 8.6, 'CITY VOTE TERMINAL', { r: 1.6 }); item('chronicle', 12.8, 1.8, 'CITY CHRONICLE (FOUNDER GALLERY)', { r: 1.8 });
      npc('mayor', 'DEPUTY MAYOR', 8, 1.3, 0, 'THE HOLOGRAPHIC MODEL TRACKS ALL FOURTEEN ISLANDS! CHECK THE CITY BOUNTIES RIGHT AT THIS DESK.', { quest: 'tycoon' });
      npc('guide', 'TOWN CLERK MIA', 3.2, 6.2, Math.PI / 2, 'STEP TO THE DIRECTORY TABLET ON THE RIGHT WING TO SEARCH OR BOOKMARK ANY MEMBER ROOM!', { quest: 'passport' });
      break;
    }
    case 'bakery': {
      put(F.display(['#E8C97A', '#C98B4B', '#F7D9C2']), 3, 4.5, 0, 0, [2, 0.8]); put(F.display(['#E86AA6', '#F4F1EA', '#7A5233']), 6.6, 4.5, 0, 0, [2, 0.8]);
      put(F.oven(), 8.4, 1, 0, 0, [1.6, 1]); put(F.counter(WOOD, WHITE, 3), 3, 1.4, 0, 0, [3.2, 1]);
      for (let i = 0; i < 6; i++) put(mesh(G.sph(0.25, 1), '#C98B4B', 0, 0.18, 0, { s: [1.5, 0.7, 1] }), 1.8 + i * 0.5, 1.4, 0, 1.13);
      put(F.roundTable('#F7D9C2'), 2.5, 6.6, 0, 0, [1.1, 1.1]); put(F.chair('#E86AA6'), 1.6, 6.6, Math.PI / 2); seats.push({ x: 1.6, z: 6.6, ry: Math.PI / 2, y: 0 });
      item('bakery', 4.8, 5.6, 'BUY A SNACK', { r: 2 }); npc('chef', 'BAKER', 5, 2.6, 0, 'FRESH OUT OF THE OVEN. A BUN GIVES YOU A BIG JUMP FOR A MINUTE.');
      break;
    }
    case 'post': {
      put(F.mailWall(), 5, 0.4, 0, 0, [4, 0.4]); put(F.counter('#E2574C', WHITE, 5), 5, 3.4, 0, 0, [5.2, 1]);
      for (let i = 0; i < 6; i++) put(mesh(G.box(0.4, 0.3, 0.3), '#C98B4B', 0, 0.15, 0), 1.2 + (i % 3) * 0.5, 6.8 + Math.floor(i / 3) * 0.4, 0, Math.floor(i / 3) * 0.3);
      item('mail', 5, 4.6, 'CHECK YOUR MAIL', { r: 1.9 }); npc('captain', 'POST CLERK', 5, 2.4, 0, 'NOTIFICATIONS FROM YOUR ACCOUNT ARRIVE HERE, AND ON YOUR PHONE.');
      break;
    }
    case 'hotel': {
      put(F.counter('#2FA394', WHITE, 4), 4, 2.4, 0, 0, [4.2, 1]); put(F.sofa('#E2574C'), 4, 8, Math.PI, 0, [2.4, 0.9, 0.55]); put(F.sofa('#E2574C'), 1.4, 6, Math.PI / 2, 0, [0.9, 2.4, 0.55]);
      seats.push({ x: 4, z: 8, ry: Math.PI, y: 0.05 }, { x: 1.4, z: 6, ry: Math.PI / 2, y: 0.05 });
      put(F.roundTable('#F2C06B'), 3.6, 6.2, 0, 0, [1, 1]); put(F.plant(1.4), 0.8, 9.6, 0, 0, [0.6, 0.6]);
      root.add(boxB(0.2, H, 6, wallC, 9, 0, 3)); box(8.9, 0, 9.1, 6); put(F.bed('#2FA394'), 12.5, 2.2, 0, 0, [2, 2.6, 0.65]); put(F.floorLamp(), 14.8, 1, 0, 0, [0.4, 0.4]); put(F.tv(['HOTEL TV', 'CHANNEL 8: SUNSET', 'LIVE FROM THE PIER']), 12.5, 5.8, Math.PI, 0.8, [2.2, 0.2]);
      put(F.rug('#F2C06B', 3, 2), 12.5, 4.5); item('bed', 12.5, 3.6, 'SLEEP (SKIP TIME)', { r: 2 }); item('desk', 4, 3.6, 'RECEPTION', { r: 2 });
      npc('mayor', 'RECEPTIONIST', 4, 1.6, 0, 'ROOM 1 IS YOURS. A NAP IN THE BED SKIPS TO THE NEXT MORNING OR EVENING.');
      break;
    }
    case 'surf': {
      for (let i = 0; i < 6; i++) { const s = F.surfboard(cols[i]); s.position.set(1 + i * 1.3, 0.14, 0.45); s.rotation.x = -0.12; root.add(s); }
      put(F.counter('#2FA394', '#F2C06B', 3), 6.5, 4, 0, 0, [3.2, 1]); put(F.coffee(), 7.4, 4, 0, 1.13); put(F.plant(1.2), 9.2, 7.2, 0, 0, [0.6, 0.6]); put(F.rug('#F29A4A', 2.6, 1.6), 3, 6);
      item('smoothie', 6.5, 5.2, 'ORDER A SMOOTHIE', { r: 1.9 }); npc('lifeguard', 'SURF COACH', 6.5, 3.2, 0, 'THE BUOYS ARE FURTHER OUT THAN THEY LOOK. A SMOOTHIE HELPS YOU SWIM FASTER.');
      break;
    }
    case 'gym': {
      for (let i = 0; i < 3; i++) put(F.treadmill(), 2 + i * 1.6, 2, 0, 0, [0.9, 2]); put(F.weights(), 9.5, 1, 0, 0, [2, 0.5]); put(F.rug('#5D6672', 4, 3), 8.6, 6);
      item('treadmill', 3.6, 3.6, 'WORK OUT', { r: 2.2 }); npc('lifeguard', 'TRAINER', 8.5, 4.5, -0.5, 'TEN SECONDS ON THE TREADMILL AND YOU HAVE EARNED A SNACK.');
      break;
    }
    case 'terminal': case 'skyport': {
      const isAir = kind === 'skyport';
      put(F.counter(isAir ? '#3D7FD9' : '#F2C06B', WHITE, 5), W / 2, 2.4, 0, 0, [5.2, 1]);
      const bd = F.board(isAir ? ['DEPARTURES', 'SCENIC FLIGHT  BOARDING', 'ISLAND HOP     ON TIME'] : ['FERRIES', 'ALL ISLANDS   EVERY DAY', 'ASK AT THE DESK'], isAir ? '#10233A' : '#2A2410'); bd.position.set(W / 2, 3.2, 0.08); root.add(bd);
      for (let i = 0; i < 3; i++) { put(F.benchIn(), 3 + i * 4, 7.2, 0, 0, [2.4, 0.6, 0.55]); seats.push({ x: 3 + i * 4, z: 7.2, ry: Math.PI, y: 0.05 }); }
      if (isAir) put(F.belt(), 4.5, 10.2, 0, 0, [6, 1.2, 0.7]);
      put(F.plant(1.3), W - 1, 1, 0, 0, [0.6, 0.6]);
      item(isAir ? 'flight' : 'ferry', W / 2, 3.6, isAir ? 'BOOK A SCENIC FLIGHT' : 'BOOK A FERRY', { r: 2 });
      npc(isAir ? 'pilot' : 'captain', isAir ? 'CHECK-IN DESK' : 'TICKET DESK', W / 2, 1.6, 0, isAir ? 'SCENIC FLIGHTS ARE FREE TODAY. TAKE A SEAT BY THE WINDOW.' : 'FERRIES ARE FREE, ALL DAY. PICK AN ISLAND.');
      break;
    }
    case 'hangar': {
      const pl = V.propPlane('#F2C06B'); pl.scale.setScalar(1.1); pl.position.set(11, 2.09, 7); pl.rotation.y = Math.PI * 0.85; root.add(pl); box(7, 4, 15, 10, 2.5);
      for (let i = 0; i < 3; i++) put(boxB(1.2, 1, 0.6, '#E2574C', 0, 0, 0), 2 + i * 1.6, 1, 0, 0, [1.2, 0.6]);
      put(F.counter('#5D6672', '#8A939C', 4), 18, 2, 0, 0, [4.2, 1]); item('plane', 11, 9.5, 'INSPECT THE PLANE', { r: 3 });
      npc('pilot', 'MECHANIC', 16, 9, -0.8, 'SHE FLIES BETTER THAN SHE LOOKS. ASK THE CAPTAIN OUTSIDE FOR A FLIGHT.');
      break;
    }
    case 'review': {
      for (let i = 0; i < 3; i++) { put(F.table(WHITE, 2.4, 1.2), 3 + i * 4, 4.5, 0, 0, [2.4, 1.2, 0.82]); put(F.chair('#7EE04A'), 3 + i * 4, 3.5, 0); for (let k = 0; k < 4; k++) put(mesh(G.box(0.4, 0.02, 0.55), WHITE, 0, 0.01 + k * 0.025, 0, { noOutline: true }), 2.6 + i * 4 + k * 0.05, 4.5, 0.1 * k, 0.78); }
      const st = new THREE.Group(); st.add(cyl(0.5, 0.5, 0.3, '#E2574C', 0, 0, 0), cyl(0.12, 0.18, 0.6, WOOD2, 0, 0.3, 0), mesh(G.sph(0.25, 1), WOOD2, 0, 1.0, 0)); put(st, 7, 8.5, 0, 0.8); put(F.table(WOOD2, 1.4, 1.4), 7, 8.5, 0, 0, [1.4, 1.4]);
      item('stamp', 7, 8.5, 'THE APPROVAL STAMP', { r: 2 }); npc('mayor', 'REVIEWER', 11, 7.5, -0.7, 'SUBMITTED ROOMS ARE CHECKED BY A HUMAN ADMIN BEFORE THEY GET A BUILDING. NO AUTOMATIC APPROVALS.');
      break;
    }
    case 'lighthouse': {
      // a real, walkable spiral stair: 40 steps (0.15 m each) winding 1.6 turns round the central pole up to the lamp room hatch
      const cx = W / 2, cz = D / 2, N = 40, a0 = Math.PI * 0.62;
      root.add(cyl(0.42, 0.42, 6.4, '#5D6672', cx, 0, cz, { seg: 12 }));
      for (let i = 0; i < N; i++) {
        const a = a0 - i / N * Math.PI * 2 * 1.6, y = (i + 1) * 0.15, c = Math.cos(a), s = Math.sin(a);
        root.add(mesh(G.box(2.7, 0.12, 0.66), i % 2 ? '#8A939C' : '#9AA3AD', cx + c * 1.75, y - 0.06, cz + s * 1.75, { ry: -a }));
        if (i % 3 === 0) root.add(cyl(0.035, 0.035, 0.95, '#2E3440', cx + c * 3.05, y, cz + s * 3.05, { seg: 5, noOutline: true }));
        for (const rr of [1.1, 1.9, 2.7]) plats.push({ x0: cx + c * rr - 0.4, x1: cx + c * rr + 0.4, z0: cz + s * rr - 0.4, z1: cz + s * rr + 0.4, y, under: true });
      }
      { const pts = []; for (let i = 0; i <= 64; i++) { const a = a0 - i / 64 * Math.PI * 2 * 1.6; pts.push(new THREE.Vector3(cx + Math.cos(a) * 3.05, 0.95 + i / 64 * N * 0.15, cz + Math.sin(a) * 3.05)); } root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.05, 5), M('#2E3440'))); }
      root.add(mesh(G.cyl(1.6, 1.6, 0.2, 18), '#5D6672', cx, 6.1, cz), mesh(G.sph(0.6, 1), glow('#FFF4C2', 1.6), cx, 6.8, cz, { noOutline: true }));
      box(cx - 0.5, cz - 0.5, cx + 0.5, cz + 0.5);
      put(F.table(WOOD, 1.4, 0.9), 2.2, 3, 0.6, 0, [1.2, 1.2]); put(F.chair('#3D7FD9'), 2.8, 4, Math.PI); put(mesh(G.box(0.5, 0.05, 0.35), '#F4F1EA', 0, 0.025, 0, { noOutline: true }), 2.2, 3, 0.6, 0.78);
      item('climb', 8.6, 8.4, 'WALK UP THE STAIRS · OR F: KEEPER\'S LIFT', { r: 1.2 }); item('log', 2.2, 3, 'KEEPER\'S LOGBOOK', { r: 1.7 });
      box(-1, -1, W + 1, 0.2); box(-1, -1, 0.2, D + 1); box(W - 0.2, -1, W + 1, D + 1);
      break;
    }
    case 'cottage': case 'cabin': case 'farmhouse': {
      put(F.fireplace(), W / 2, 0.5, 0, 0, [2.4, 0.8]); const fire = campfire(); fire.scale.setScalar(0.5); fire.position.set(W / 2, 0.2, 0.8); root.add(fire); dyn.flames.push(...fire.userData.flames);
      put(F.rug('#E2574C', 3, 2), W / 2, 3.6); put(F.sofa(kind === 'cabin' ? '#4C9A4A' : '#3D7FD9'), W / 2, 4.6, Math.PI, 0, [2.4, 0.9, 0.55]); seats.push({ x: W / 2, z: 4.6, ry: Math.PI, y: 0.05 });
      put(F.bed(kind === 'cabin' ? '#4C9A4A' : '#E86AA6'), 1.4, 2, 0, 0, [2, 2.6, 0.65]); item('bed', 1.4, 3.4, 'NAP (SKIP TIME)', { r: 1.8 });
      put(F.table(WOOD, 1.6, 1), W - 2, 2.4, 0, 0, [1.6, 1, 0.82]); for (const s of [-1, 1]) { put(F.chair('#C9935F'), W - 2 + s * 1.1, 2.4, -s * Math.PI / 2); seats.push({ x: W - 2 + s * 1.1, z: 2.4, ry: -s * Math.PI / 2, y: 0 }); }
      put(F.piano(), W - 1, D - 2.6, -Math.PI / 2, 0, [0.6, 1.6]); item('piano', W - 1.8, D - 2.6, 'PLAY THE PIANO', { r: 1.6 }); put(F.plant(1.2), 1, D - 1.4, 0, 0, [0.6, 0.6]);
      npc(kind === 'cabin' ? 'ranger' : kind === 'farmhouse' ? 'farmer' : 'keeper', kind === 'cabin' ? 'RANGER ON BREAK' : kind === 'farmhouse' ? 'FARMHAND' : 'KEEPER\'S FRIEND', W - 2, 4.4, Math.PI, kind === 'cabin' ? 'THE TRAIL GOES ROUND THE HILL. THE LOOKOUT HAS THE BEST VIEW OF THE ISLANDS.' : 'MAKE YOURSELF AT HOME. THE PIANO IS A BIT OUT OF TUNE.');
      break;
    }
    case 'rocket': { // control room inside the rocket's crew deck
      const scr = (w, h, c) => { const m = mesh(G.box(w, h, 0.05), M(c, { emissive: c, emissiveIntensity: 0.9 }), 0, 0, 0, { noOutline: true }); return m; };
      const win = mesh(G.box(6, 2.2, 0.05), M('#7FC6FF', { emissive: '#5AA8F0', emissiveIntensity: 0.8 }), W / 2, 2.3, 0.08, { noOutline: true }); root.add(win); dyn.screens.push(win);
      for (let i = 0; i < 7; i++) root.add(boxB(0.12, 2.4, 0.12, '#1B2030', W / 2 - 3 + i, 1.2, 0.12));
      for (let i = 0; i < 3; i++) { const con = new THREE.Group(); con.add(boxB(2.6, 0.95, 1, '#5D6672', 0, 0, 0), mesh(G.box(2.6, 0.08, 1.1), '#2E3440', 0, 1.0, 0.05, { rx: -0.35 }));
        for (let k = 0; k < 8; k++) con.add(mesh(G.cyl(0.05, 0.05, 0.05, 8), M(cols[k], { emissive: cols[k], emissiveIntensity: 0.7 }), -1.05 + k * 0.3, 1.08, 0.2, { rx: -0.35, noOutline: true }));
        const sc = scr(1.2, 0.7, ['#2FA394', '#3D7FD9', '#B07BE0'][i]); sc.position.set(0, 1.55, -0.35); sc.rotation.x = -0.15; con.add(sc); dyn.screens.push(sc);
        put(con, 2.6 + i * 3.4, 2.2, 0, 0, [2.6, 1]); const ch = F.chair('#2E3440'); put(ch, 2.6 + i * 3.4, 3.4, Math.PI); seats.push({ x: 2.6 + i * 3.4, z: 3.4, ry: Math.PI, y: 0 }); }
      const ped = new THREE.Group(); ped.add(cyl(0.45, 0.55, 1.05, '#2E3440', 0, 0, 0, { seg: 12 }), cyl(0.5, 0.5, 0.06, '#F2C06B', 0, 1.05, 0, { seg: 16 }));
      for (let k = 0; k < 8; k++) ped.add(mesh(G.box(0.12, 0.06, 0.5), k % 2 ? '#F2C06B' : '#1F2630', Math.cos(k / 8 * 6.28) * 0.44, 1.08, Math.sin(k / 8 * 6.28) * 0.44, { ry: -k / 8 * 6.28, noOutline: true }));
      const btn = mesh(G.sph(0.28, 1), M('#FF3B30', { emissive: '#FF2A20', emissiveIntensity: 1.2 }), 0, 1.15, 0, { s: [1, 0.5, 1] }); ped.add(btn); dyn.screens.push(btn);
      ped.add(mesh(G.box(0.7, 0.04, 0.7), M('#BFE8F5', { transparent: true, opacity: 0.35 }), 0, 1.55, -0.2, { rx: -1.1, noOutline: true }));
      put(ped, W / 2, 6.4, 0, 0, [1.1, 1.1]);
      const lk = new THREE.Group(); lk.add(boxB(1.6, 2.4, 0.7, '#C9CED3', 0, 0, 0), mesh(G.box(0.05, 2.2, 0.05), INK, 0, 1.2, 0.36, { noOutline: true })); const suit = new THREE.Group(); suit.add(mesh(G.sph(0.25, 1), '#F4F1EA', 0, 1.9, 0.2), mesh(G.sph(0.17, 1), M('#3D7FD9', { emissive: '#3D7FD9', emissiveIntensity: 0.4 }), 0, 1.9, 0.34, { s: [1, 0.8, 0.5] }), boxB(0.5, 0.7, 0.3, '#F4F1EA', 0, 1.05, 0.2), boxB(0.3, 0.3, 0.1, '#E2574C', 0, 1.3, 0.36)); lk.add(suit); put(lk, 1.2, 7.5, Math.PI / 2, 0, [0.7, 1.6]);
      const sg = sign('T-MINUS · READY', { w: 3.4, h: 0.6, accent: '#E2574C' }); sg.position.set(W / 2, 3.65, 0.1); root.add(sg);
      item('launch', W / 2, 6.4, 'LAUNCH CONSOLE · PRESS F TO LAUNCH', { r: 1.9 }); item('suit', 1.6, 7.5, 'SPACESUIT LOCKER', { r: 1.6 });
      npc('flight', 'FLIGHT DIRECTOR', 9.6, 6.8, -1.2, 'ALL SYSTEMS GREEN. SUIT UP, HIT THE BIG RED BUTTON, AND WE GO TO SPACE. THIS IS A GAME ROCKET: NO REAL PHYSICS WERE HARMED.');
      break;
    }
    case 'mission': {
      const wall = mesh(G.box(12, 3, 0.05), M('#0E2238', { emissive: '#14385E', emissiveIntensity: 0.6 }), W / 2, 2.2, 0.08, { noOutline: true }); root.add(wall);
      const orbit = mesh(G.torus(1, 0.03, 4, 48), M('#7EE04A', { glow: true }), W / 2, 2.2, 0.12, { noOutline: true }); orbit.userData.dynamic = true; root.add(orbit); dyn.spin.push(orbit);
      root.add(mesh(G.sph(0.45, 2), M('#3D7FD9', { emissive: '#2F6FD0', emissiveIntensity: 0.5 }), W / 2, 2.2, 0.2, { noOutline: true }));
      for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) { const x = 2.4 + i * 3.7, z = 4 + row * 2.6; put(F.table(WOOD2, 2.8, 0.9), x, z, 0, 0, [2.8, 0.9]); const sc = mesh(G.box(0.9, 0.55, 0.05), M(cols[(i + row) % 8], { emissive: cols[(i + row) % 8], emissiveIntensity: 0.6 }), x, 1.35, z - 0.2, { noOutline: true }); root.add(sc); dyn.screens.push(sc); const c = F.chair('#3A4150'); put(c, x, z + 0.8, Math.PI); seats.push({ x, z: z + 0.8, ry: Math.PI, y: 0 }); }
      item('missions', W / 2, 2.4, 'MISSION BOARD', { r: 2.4 });
      npc('capcom', 'CAPCOM', 3, 2.4, 0.4, 'WELCOME TO MISSION CONTROL. THE ROCKET IS ON PAD 39-T. EVERY PLANET HAS JOBS POSTED ON THE BOARD.');
      npc('tech', 'ROCKET TECH', 12, 9.6, -1, 'WE TESTED THE SPACESUIT IN THE SWIMMING POOL. IT LEAKS A LITTLE. WATCH YOUR OXYGEN.');
      break;
    }
    case 'petshop': {
      for (let i = 0; i < 4; i++) { const x = 2 + i * 2.7, pen = new THREE.Group(); pen.add(mesh(G.box(2.3, 0.04, 2), '#E8C97A', 0, 0.02, 0, { noOutline: true })); for (const [w, d, px, pz] of [[2.3, 0.06, 0, -1], [0.06, 2, -1.15, 0], [0.06, 2, 1.15, 0]]) for (let y = 0; y < 3; y++) pen.add(boxB(w, 0.05, d, '#C9CED3', px, 0.2 + y * 0.25, pz, { noOutline: true })); put(pen, x, 2.2, 0, 0, [2.3, 0.2]);
        const dg = makeDog(BREED_KEYS[(i * 3) % BREED_KEYS.length]); dg.root.position.set(x, 0, 2.3); dg.root.rotation.y = 0.3; dg.root.userData.dynamic = true; root.add(dg.root); dyn.spin.push({ dog: dg }); }
      put(F.counter('#F29A4A', WHITE, 4), 9.6, 7.4, 0, 0, [4.2, 1]); put(F.register(), 10.4, 7.4, 0, 1.13);
      put(F.shelf(['#E2574C', '#F2C06B', '#3D7FD9', '#7EE04A', '#B07BE0']), 1.6, 8.4, Math.PI / 2, 0, [0.7, 3]);
      for (let i = 0; i < 4; i++) root.add(mesh(G.sph(0.15, 1), cols[i], 4 + i * 0.5, 0.15, 8.6));
      item('adopt', 9.6, 8.5, 'ADOPT A DOG', { r: 1.9 }); item('shop', 2.4, 8.4, 'PET SUPPLIES', { r: 1.8, shopCat: 'pet' });
      npc('pets', 'PET KEEPER', 9.6, 6.6, 0, 'EVERY DOG HERE NEEDS A FRIEND TO WALK WITH. ADOPTING COSTS COINS, CUDDLES ARE FREE.');
      break;
    }
    case 'dive': {
      for (let i = 0; i < 5; i++) { put(cyl(0.18, 0.18, 1.1, i % 2 ? '#F2C06B' : '#E2574C', 0, 0, 0, { seg: 10 }), 1 + i * 0.5, 0.6, 0); }
      for (let i = 0; i < 4; i++) root.add(mesh(G.box(0.25, 0.02, 0.6), ['#3D7FD9', '#2FA394', '#F2C06B', '#E86AA6'][i], 4.6 + i * 0.5, 1.6, 0.35, { rx: Math.PI / 2, noOutline: true }));
      put(F.surfboard('#2FA394'), 8.6, 0.6, 0.2); put(F.counter('#2FA394', WHITE, 3.2), 6.4, 4.6, 0, 0, [3.4, 1]);
      const tank = mesh(G.box(2.2, 1.2, 0.8), M('#7FD8F0', { transparent: true, opacity: 0.55 }), 2, 1.6, 4.2, { noOutline: true }); root.add(boxB(2.3, 1, 0.9, WOOD2, 2, 0, 4.2), tank);
      for (let i = 0; i < 5; i++) { const fish = mesh(G.cone(0.08, 0.25, 5), cols[i], 1.3 + i * 0.35, 1.5 + (i % 2) * 0.3, 4.2, { rz: Math.PI / 2, noOutline: true }); fish.userData.dynamic = true; root.add(fish); dyn.spin.push(fish); }
      item('shop', 6.4, 5.6, 'DIVE GEAR COUNTER', { r: 1.9, shopCat: 'dive' });
      npc('diver', 'DIVE INSTRUCTOR', 6.4, 3.6, 0, 'WHEN YOU SWIM, HOLD C TO DIVE. FISH, A SHIPWRECK AND A FEW SHARKS LIVE OFF THE COAST. SHARKS HERE ARE GRUMPY, NOT HUNGRY.');
      break;
    }
    case 'hostel': {
      for (let i = 0; i < 4; i++) { const bunk = new THREE.Group(); for (const y of [0, 1.2]) bunk.add(boxB(1, 0.25, 2.1, '#F4F1EA', 0, 0.35 + y, 0), boxB(0.95, 0.1, 0.5, cols[(i + y * 2) % 8], 0, 0.6 + y, -0.7)); for (const [x, z] of [[-0.5, -1], [0.5, -1], [-0.5, 1], [0.5, 1]]) bunk.add(boxB(0.08, 2.2, 0.08, WOOD2, x, 0, z)); put(bunk, 1.4 + i * 1.6, 2, 0, 0, [1.1, 2.2]); }
      put(F.table(WOOD, 3, 1.2), 10.5, 3, 0, 0, [3, 1.2]); put(F.oven(), 12.8, 0.8, 0, 0, [1, 0.8]); put(F.fridge(), 11.4, 0.8, 0, 0, [1, 0.8]);
      for (const x of [9.6, 11.4]) { put(F.chair('#F29A4A'), x, 4.1, Math.PI); seats.push({ x, z: 4.1, ry: Math.PI, y: 0 }); }
      put(F.sofa('#3D7FD9'), 5, 7.6, Math.PI, 0, [2.4, 1]); seats.push({ x: 5, z: 7.4, ry: Math.PI, y: 0.05 });
      const b = F.board(['HARBOUR HOSTEL', 'HOT SOUP 6PM', 'BEDS FOR ANYONE', 'NO QUESTIONS'], '#2E3440'); b.position.set(10.5, 2.4, 0.08); root.add(b);
      item('hostel', 10.5, 4.6, 'VOLUNTEER DESK', { r: 1.9 });
      npc('volunteer', 'HOSTEL VOLUNTEER', 10.5, 5.6, 0, 'ANYONE CAN SLEEP HERE. IF YOU MEET SOMEONE SLEEPING OUTSIDE, BRING THEM A MEAL AND TELL THEM ABOUT US.');
      break;
    }
    case 'workshop': {
      for (let i = 0; i < 3; i++) put(F.table('#8E6440', 3, 1.1), 2.4 + i * 4.2, 3, 0, 0, [3, 1.1]);
      for (let i = 0; i < 9; i++) root.add(mesh(G.box(0.08, 0.5, 0.08), cols[i % 8], 0.8 + i * 0.3, 2.4, 0.12, { rz: 0.2 * (i % 3 - 1), noOutline: true }));
      put(F.miniIsland(), W / 2, 7, 0, 0, [3, 2]); put(F.bookcase(0.4), 12.6, 6.6, -Math.PI / 2, 0, [0.6, 2]);
      item('maker', W / 2, 7, 'BUILD TOOLKIT · TOUR', { r: 2.4 });
      npc('builder', 'MASTER BUILDER', 3, 6.4, 0.6, 'OUT ON MAKER ISLE EVERYTHING IS YOURS: DIG, RAISE LAND, PLANT TREES, PLACE HOUSES, PEOPLE AND DOGS. PRESS B THERE TO OPEN THE TOOLKIT.');
      break;
    }
    case 'diner': {
      put(F.counter('#E2574C', WHITE, 6), 6, 2.4, 0, 0, [6.2, 1]); for (let i = 0; i < 5; i++) { const x = 3.6 + i * 1.2; put(cyl(0.25, 0.2, 0.75, '#E2574C', 0, 0, 0, { seg: 10 }), x, 3.5); seats.push({ x, z: 3.5, ry: 0, y: 0.3 }); }
      for (const [x, z] of [[2.5, 7], [6, 7.6], [9.5, 7]]) { put(F.table('#F4F1EA', 1.6, 1.1), x, z, 0, 0, [1.6, 1.1]); put(F.sofa('#E2574C'), x, z + 1, Math.PI); seats.push({ x, z: z + 0.95, ry: Math.PI, y: 0.05 }); }
      const mb = F.board(['CORAL BAY DINER', 'FISH TACO  9C', 'MANGO SHAKE 6C', 'SOUP OF DAY 5C'], '#2E3440'); mb.position.set(6, 2.6, 0.08); root.add(mb);
      item('food', 6, 3.4, 'ORDER FOOD', { r: 2 });
      npc('cook', 'DINER COOK', 6, 1.6, 0, 'FRESH FROM THE BAY! TAKE-AWAY BAGS ARE FREE IF YOU ARE BRINGING FOOD TO SOMEONE WHO NEEDS IT.');
      break;
    }    case 'barn': {
      for (let i = 0; i < 8; i++) put(F.hay(), 1.4 + (i % 4) * 1.4, 1 + Math.floor(i / 4) * 1.4, 0, 0, [1.2, 1.4]);
      for (let i = 0; i < 3; i++) put(F.hay(), 2.1 + i * 1.4, 1.7, 0, 1.22);
      const tr = new THREE.Group(); tr.add(boxB(2.2, 1, 3.4, '#E2574C', 0, 0.5, 0), boxB(1.6, 1.4, 1.4, '#E2574C', 0, 1.5, -0.6), mesh(G.box(1.5, 0.8, 0.05), M('#BFE8F5'), 0, 2.4, 0.11, { noOutline: true }), mesh(G.cyl(0.9, 0.9, 0.5, 12), INK, -1.2, 0.9, -0.8, { rz: Math.PI / 2 }), mesh(G.cyl(0.9, 0.9, 0.5, 12), INK, 1.2, 0.9, -0.8, { rz: Math.PI / 2 }), mesh(G.cyl(0.5, 0.5, 0.4, 12), INK, -1.1, 0.5, 1.2, { rz: Math.PI / 2 }), mesh(G.cyl(0.5, 0.5, 0.4, 12), INK, 1.1, 0.5, 1.2, { rz: Math.PI / 2 }), cyl(0.1, 0.1, 1.2, DARK, 0.6, 1.5, 1.2, { seg: 6 }));
      put(tr, 11.5, 4, 0.3, 0, [2.6, 3.6]);
      for (let i = 0; i < 4; i++) { const ch = new THREE.Group(); ch.add(mesh(G.sph(0.25, 0), WHITE, 0, 0.3, 0, { s: [1, 0.9, 1.2] }), mesh(G.sph(0.13, 0), WHITE, 0, 0.55, 0.2), mesh(G.cone(0.05, 0.1, 4), '#F29A4A', 0, 0.55, 0.36, { rx: Math.PI / 2 }), mesh(G.box(0.06, 0.1, 0.1), '#E2574C', 0, 0.7, 0.2)); ch.userData.dynamic = true; put(ch, 4 + i * 1.6, 8 + (i % 2), r() * 6); dyn.spin.push(ch); }
      item('eggs', 5.5, 8.5, 'COLLECT EGGS', { r: 2.2 }); npc('farmer', 'FARMHAND', 9, 9, -0.8, 'THE HENS LAY EVERY FEW MINUTES. FARMER JUNE PAYS IN COINS FOR PUMPKINS, NOT EGGS.');
      break;
    }
    case 'police': {
      put(F.counter('#1F3A5F', WHITE, 5.4), 5.2, 3.2, 0, 0, [5.6, 1]);
      put(F.register(), 3.6, 3.2, 0, 1.13); put(F.laptop(), 6.8, 3.2, 0, 1.13);
      const db = F.board(['VIBE PD DISPATCH', 'ALL PATROLS ACTIVE', 'CALL 911 ON PHONE'], '#10203A'); db.position.set(5.2, 2.3, 0.08); root.add(db);
      put(F.computerDesk('#5AC8FF'), 2.2, 7.6, Math.PI / 2, 0, [1.1, 1.8]); put(F.chair('#1F3A5F'), 3.1, 7.6, -Math.PI / 2); seats.push({ x: 3.1, z: 7.6, ry: -Math.PI / 2, y: 0 });
      put(F.shelf(['#3D7FD9', '#F2C06B', '#9AA3AD', '#2E3440']), 9.8, 0.6, 0, 0, [3, 0.7]);
      // Holding cell room with iron bars & bunk bed (east wing)
      root.add(boxB(0.24, H, 5.4, '#8A9199', 11.4, 0, 2.7)); box(11.2, 0, 11.6, 5.4);
      put(F.cellBars(4.4, false), 13.7, 5.4, 0, 0); box(11.4, 5.2, 16, 5.6);
      put(F.bunkBed('#3D7FD9'), 14.9, 2.2, 0, 0, [1.1, 2.1]);
      put(F.steelSinkToilet(), 12.6, 1.0, 0, 0, [1.2, 0.7]);
      put(F.benchIn(), 6.8, 9.6, 0, 0, [2.4, 0.6, 0.55]); seats.push({ x: 6.8, z: 9.6, ry: Math.PI, y: 0.05 });
      put(F.rug('#3D7FD9', 4, 2.2), 5.2, 5.6);
      put(F.plant(1.2), 14.8, 10.6, 0, 0, [0.6, 0.6]); put(F.plant(1.2), 1.0, 10.6, 0, 0, [0.6, 0.6]);
      item('dispatch', 5.2, 4.3, 'POLICE DISPATCH TERMINAL', { r: 2 });
      item('evidence', 9.8, 1.6, 'EVIDENCE & LOG CABINET', { r: 1.8 }); item('cctv', 2.6, 7.6, 'CCTV MONITOR WALL (LIVE CITY DATA)', { r: 1.6 });
      npc('police', 'DESK SERGEANT COLE', 5.2, 2.1, 0, 'VIBE PD REPORTING ROOM. DIAL 911 FROM YOUR PHONE ANY TIME TO DISPATCH A CRUISER, BOAT, OR POLICE HELICOPTER.');
      npc('police', 'OFFICER MAYER', 2.6, 6.2, 0.4, 'OUR HOLDING CELL IS ONLY FOR HOLDING UNRULY ROWDIES BEFORE FERRY TRANSFER OUT TO IRONROCK.');
      break;
    }
    case 'hospital': {
      put(F.counter('#E2574C', WHITE, 5.2), 4.6, 3.0, 0, 0, [5.4, 1]);
      put(F.register(), 3.2, 3.0, 0, 1.13); put(F.tablet(), 6.0, 3.0, 0, 1.13);
      const hb = F.board(['TRIBE GENERAL ER', 'TRIAGE OPEN 24/7', 'FREE FIRST AID'], '#2A1016'); hb.position.set(4.6, 2.3, 0.08); root.add(hb);
      // 3 Triage Recovery Bays with beds, IV poles, monitor carts, privacy dividers
      for (let i = 0; i < 3; i++) {
        const bx = 10.0 + (i % 2) * 3.6, bz = i < 2 ? 2.6 : 7.8;
        put(F.medBed(), bx, bz, 0, 0, [1.25, 2.2]);
        put(F.ivPole(), bx - 0.85, bz - 0.6, 0, 0, [0.3, 0.3]);
        put(F.monitorCart(), bx + 0.9, bz - 0.5, 0, 0, [0.7, 0.55]);
        if (i === 0) root.add(boxB(0.12, 2.4, 2.8, '#BFE8F5', bx + 1.8, 0, bz, { noOutline: true }));
      }
      put(F.shelf(['#E2574C', '#FFFFFF', '#5AC8FF', '#7EE04A']), 2.0, 7.6, Math.PI / 2, 0, [0.7, 3]);
      for (let i = 0; i < 3; i++) { put(F.chair('#3D7FD9'), 4.4 + i * 1.1, 10.6, Math.PI); seats.push({ x: 4.4 + i * 1.1, z: 10.6, ry: Math.PI, y: 0 }); }
      put(F.rug('#5AC8FF', 3.4, 2.0), 4.6, 5.4);
      put(F.plant(1.3), 1.0, 12.6, 0, 0, [0.6, 0.6]); put(F.plant(1.3), 14.8, 12.6, 0, 0, [0.6, 0.6]);
      item('triage', 4.6, 4.1, 'ER TRIAGE & HEAL', { r: 2.0 });
      item('medcabinet', 2.7, 7.6, 'MEDICAL SUPPLY CABINET', { r: 1.8 });
      { const d = new THREE.Group(); d.add(boxB(0.5, 0.2, 0.75, '#F29A4A', 0, 0.02, 0), mesh(G.sph(0.16, 1), '#F2C9A8', 0, 0.16, -0.5), boxB(0.16, 0.12, 0.6, '#3D7FD9', -0.13, 0.02, 0.62), boxB(0.16, 0.12, 0.6, '#3D7FD9', 0.13, 0.02, 0.62), boxB(0.12, 0.1, 0.55, '#F29A4A', -0.36, 0.02, -0.05, { ry: 0.3 }), boxB(0.12, 0.1, 0.55, '#F29A4A', 0.36, 0.02, -0.05, { ry: -0.3 }), mesh(G.box(0.14, 0.02, 0.14), '#E2574C', 0, 0.23, -0.12, { noOutline: true })); put(d, 4.6, 5.6, 0.2); }
      item('firstaid', 4.6, 5.6, 'FIRST-AID TRAINING DUMMY', { r: 1.8 });
      npc('medic', 'NURSE ELENA', 4.6, 2.0, 0, 'WELCOME TO TRIBE GENERAL! CHECK IN AT TRIAGE FOR A FULL HEALTH BOOST ANY TIME.');
      npc('medic', 'DR. HARRIS', 11.4, 5.2, -0.5, 'OUR AMBULANCE CREWS STAND READY ACROSS ALL ISLANDS WHENEVER YOU CALL 911.');
      break;
    }
    case 'prison': {
      // North Wing: 5 Barred Cells lined along z = 0..4.4 with open door gaps so player can walk inside cells!
      for (let c = 0; c < 5; c++) {
        const cx = 2.2 + c * 4.2;
        if (c > 0) { root.add(boxB(0.22, 3.1, 4.4, '#7D848D', cx - 2.1, 0, 2.2)); box(cx - 2.2, 0, cx - 2.0, 4.4); }
        // Barred cell front with 1m open sliding gateway
        put(F.cellBars(1.4, false), cx - 1.35, 4.4, 0, 0); box(cx - 2.05, 4.3, cx - 0.65, 4.5);
        put(F.cellBars(1.4, false), cx + 1.35, 4.4, 0, 0); box(cx + 0.65, 4.3, cx + 2.05, 4.5);
        put(F.bunkBed(c % 2 ? '#E86B22' : '#F29A4A'), cx - 1.2, 1.6, 0, 0, [1.05, 2.1]);
        put(F.steelSinkToilet(), cx + 1.1, 0.7, 0, 0, [1.2, 0.65]);
        put(F.chair('#5D6672'), cx + 1.2, 2.8, -Math.PI / 2); seats.push({ x: cx + 1.2, z: 2.8, ry: -Math.PI / 2, y: 0 });
        const cid = sign(`CELL A-${c + 1}`, { w: 1.3, h: 0.38, bg: '#2E3440', accent: '#F29A4A' }); cid.position.set(cx, 3.15, 4.45); root.add(cid);
      }
      // East Wing: Mess Hall tables + kitchen pass
      for (let r2 = 0; r2 < 2; r2++) { put(F.steelTable(3.2, 1.1), 16.5, 8.2 + r2 * 3.4, 0, 0, [3.2, 1.3]); seats.push({ x: 16.5, z: 7.35 + r2 * 3.4, ry: 0, y: 0.05 }, { x: 16.5, z: 9.05 + r2 * 3.4, ry: Math.PI, y: 0.05 }); }
      put(F.counter('#5D6672', '#D8DEE6', 4.6), 19.6, 11.4, Math.PI / 2, 0, [1, 4.6]);
      // West Wing: Security Desk & Visitation Log
      put(F.counter('#2E3440', '#B3BAC2', 4.4), 4.0, 10.6, 0, 0, [4.6, 1]);
      put(F.computerDesk('#F29A4A'), 2.6, 10.6, 0, 1.13);
      const pb = F.board(['IRONROCK CELLBLOCK A', 'LIGHTS OUT 22:00', 'YARD REC 14:00'], '#1F2630'); pb.position.set(4.0, 2.5, 0.12); root.add(pb);
      put(F.plant(1.2), 1.0, 14.5, 0, 0, [0.6, 0.6]); put(F.benchIn(), 10.5, 13.8, 0, 0, [2.4, 0.6, 0.55]); seats.push({ x: 10.5, z: 13.8, ry: Math.PI, y: 0.05 });
      item('cellblock', 4.0, 11.8, 'PRISON VISITOR & CELL ROSTER', { r: 2.2 });
      item('food', 18.2, 11.4, 'MESS HALL TRAY STATION', { r: 2.0 });
      npc('guard', 'GUARD BARNES', 4.0, 9.6, 0, 'WELCOME TO CELLBLOCK A. FEEL FREE TO WALK INTO ANY OPEN CELL AND TALK WITH OUR INMATES IN ENGLISH.');
      npc('prisoner', 'INMATE RICKY', 2.8, 2.6, 0, 'CELL A-1 IS CLEANER THAN MY LAST STUDIO APARTMENT! WANT TO SEE THE MESS HALL?');
      npc('prisoner', 'INMATE SAMMY', 10.6, 2.8, 0.2, 'I AM LEARNING THREE.JS FROM THE PRISON LIBRARY TABLETS WHILE WAITING FOR PAROLE.');
      npc('prisoner', 'INMATE VERA', 15.8, 6.8, -0.4, 'THE CHEF ACTUALLY SERVES DECENT FISH TACOS HERE ON FRIDAYS.');
      npc('prisoner', 'INMATE CHRIS', 19.0, 3.0, -0.2, 'TELL OFFICER KATE AT VIBE PD I PROMISE NO MORE ILLEGAL HELICOPTER PARKING ON TRIBE SQUARE.');
      break;
    }
    case 'yachtclub': {
      put(F.counter('#2FA394', WHITE, 4.6), 4.4, 2.8, 0, 0, [4.8, 1]);
      put(F.nauticalWheel(), 4.4, 2.2, 0, 2.0);
      for (const [x, z] of [[10, 3.4], [10, 7.6], [4, 7.6]]) { put(F.roundTable(WHITE), x, z, 0, 0, [1.1, 1.1]); put(F.chair('#2FA394'), x - 0.9, z, Math.PI / 2); seats.push({ x: x - 0.9, z, ry: Math.PI / 2, y: 0 }); }
      put(F.surfboard('#3D7FD9'), 12.8, 1.2, 0.2); put(F.plant(1.3), 1.0, 10.6, 0, 0, [0.6, 0.6]); put(F.rug('#2FA394', 3.4, 2), 7, 5.5);
      item('order_vessel', 4.4, 4.0, 'CHARTER DESK · ORDER BOAT', { r: 2.0 });
      npc('captain', 'COMMODORE REED', 4.4, 1.9, 0, 'WELCOME TO PALM YACHT CLUB! ORDER ANY VESSEL NEAR THE WATERFRONT TO CRUISE THE ARCHIPELAGO.');
      break;
    }
    case 'adminhq': {
      // Live animated PC monitor & giant Command Wall Screen canvases
      const addAnimScreen = (w, h, px, py, pz, ry = 0, rx = 0, mode = 'main') => {
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
        const ctx2 = cv.getContext('2d');
        const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
        const m = new THREE.Mesh(G.plane(w, h), new THREE.MeshBasicMaterial({ map: tex }));
        m.position.set(px, py, pz); m.rotation.set(rx, ry, 0); m.userData.noOutline = true; m.userData.dynamic = true;
        root.add(m);
        dyn.animScreens.push({ cv, ctx: ctx2, tex, mode, last: -1 });
      };
      // Giant panoramic Mega Wall Display + twin side live telemetry screens on the North wall
      root.add(boxB(10.2, 3.6, 0.2, '#0B101A', 11, 0.6, 0.14), boxB(10.4, 0.14, 0.24, '#5CE1E6', 11, 4.2, 0.14));
      addAnimScreen(9.6, 3.2, 11, 2.4, 0.26, 0, 0, 'mega');
      root.add(boxB(4.6, 2.4, 0.18, '#0B101A', 3.1, 1.2, 0.14));
      addAnimScreen(4.2, 2.05, 3.1, 2.4, 0.25, 0, 0, 'queue');
      root.add(boxB(4.6, 2.4, 0.18, '#0B101A', 18.9, 1.2, 0.14));
      addAnimScreen(4.2, 2.05, 18.9, 2.4, 0.25, 0, 0, 'mcp');
      // Center curved Executive Desk + Triple Animated PC Monitors + Executive Seat
      put(F.counter('#1E2636', '#5CE1E6', 5.6), 11, 5.2, 0, 0, [5.8, 1.1]);
      for (const ox of [-1.45, 0, 1.45]) {
        const ang = ox === 0 ? 0 : ox < 0 ? 0.24 : -0.24;
        root.add(mesh(G.box(1.15, 0.72, 0.06), DARK, 11 + ox, 1.54, 4.95, { ry: ang }));
        addAnimScreen(1.06, 0.62, 11 + ox + Math.sin(ang) * 0.04, 1.54, 4.99, ang, 0, ox === 0 ? 'winos' : 'term');
      }
      put(F.chair('#5CE1E6'), 11, 6.6, Math.PI, 0, [0.6, 0.6]); seats.push({ x: 11, z: 6.6, ry: Math.PI, y: 0 });
      // Side Operator PC Workstations with animated screens & sit-able swivel chairs
      for (const [wx, rot, lb] of [[4.2, 0.35, 'WORLD OS MONITOR'], [17.8, -0.35, 'MCP 40-TOOLS PC']]) {
        put(F.table('#273248', 2.4, 1.0), wx, 6.2, rot, 0, [2.4, 1.1]);
        root.add(mesh(G.box(1.5, 0.85, 0.06), DARK, wx, 1.28, 6.0, { ry: rot }));
        addAnimScreen(1.38, 0.76, wx + Math.sin(rot) * 0.05, 1.28, 6.05, rot, 0, wx < 10 ? 'term' : 'mcp');
        put(F.chair('#F2C06B'), wx, 7.4, Math.PI + rot, 0, [0.55, 0.55]);
        seats.push({ x: wx, z: 7.4, ry: Math.PI + rot, y: 0 });
        item('pc_station', wx, 7.6, lb, { r: 2.0 });
      }
      // Server racks + Live World Hologram Table + Jury Lounge Sofas
      for (let i = 0; i < 4; i++) {
        root.add(boxB(0.9, 2.5, 1.0, '#101622', 0.8, 0, 2.5 + i * 2.3), mesh(G.box(0.04, 1.9, 0.7), glow(i % 2 ? '#5CE1E6' : '#7EE04A', 0.7), 1.26, 1.2, 2.5 + i * 2.3, { noOutline: true }));
        root.add(boxB(0.9, 2.5, 1.0, '#101622', 21.2, 0, 2.5 + i * 2.3), mesh(G.box(0.04, 1.9, 0.7), glow(i % 2 ? '#F2C06B' : '#5CE1E6', 0.7), 20.74, 1.2, 2.5 + i * 2.3, { noOutline: true }));
      }
      box(0.2, 1.8, 1.4, 11.4); box(20.6, 1.8, 21.8, 11.4);
      put(F.miniIsland(), 11, 10.6, 0, 0, [3, 2]);
      const aHolo = mesh(G.torus(1.4, 0.04, 4, 32), glow('#5CE1E6', 1.1), 11, 1.35, 10.6, { rx: Math.PI / 2, noOutline: true });
      aHolo.userData.dynamic = true; root.add(aHolo); dyn.spin.push(aHolo);
      put(F.sofa('#2A3950', 2.8), 4.6, 11.6, Math.PI / 2, 0, [0.9, 2.8, 0.55]); seats.push({ x: 4.6, z: 11.6, ry: Math.PI / 2, y: 0.05 });
      put(F.sofa('#2A3950', 2.8), 17.4, 11.6, -Math.PI / 2, 0, [0.9, 2.8, 0.55]); seats.push({ x: 17.4, z: 11.6, ry: -Math.PI / 2, y: 0.05 });
      item('admin_os', 11, 6.8, 'WINDOWS ADMIN CONTROL OS', { r: 2.5 });
      npc('mayor', 'SYSTEM ADMIN', 13.4, 4.4, -0.3, 'THIS IS ADMIN COMMAND HQ! SIT AT ANY PC WORKSTATION OR PRESS F AT THE CONSOLE FOR WINDOWS WORLD CONTROL.');
      break;
    }
  }
  // Universal interior architectural & decor enrichment so no interior looks empty
  if (!round && kind !== 'member' && kind !== 'prison') {
    if (W >= 12 && !['cinema', 'rocket', 'mission'].includes(kind)) {
      put(F.artFrame(accent), 1.6, 0.08, 0, 1.85);
      put(F.artFrame(cols[(hash(kind) * 7 | 0) % 8]), W - 1.6, 0.08, 0, 1.85);
    }
    put(F.pendant(accent), W * 0.33, D * 0.48, 0, H);
    put(F.pendant(accent), W * 0.67, D * 0.48, 0, H);
    put(F.plant(0.9), 0.75, 0.75, 0, 0, [0.45, 0.45]);
  }
  item('exit', W / 2, D - 0.2, 'LEAVE', { r: 1.4, exit: true });

  // ---------- bake + lights ----------
  const baked = bakeGroup(root); scene.remove(root); scene.add(baked);
  const hemi = new THREE.HemisphereLight('#FFF6E6', '#5B4A3A', 0.85); scene.add(hemi);
  const key = new THREE.DirectionalLight('#FFF1DC', 0.95); key.position.set(W * 0.2 - 4, 16, D + 6); key.target.position.set(W / 2, 0, D / 2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 55 }); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.03; scene.add(key, key.target);
  const warm = new THREE.PointLight(kind === 'arcade' || kind === 'cinema' ? '#B07BE0' : '#FFD9A0', kind === 'arcade' || kind === 'cinema' ? 7 : 5.0, 28, 1.1); warm.position.set(W / 2, H - 0.5, D / 2); scene.add(warm);
  const bg = kind === 'arcade' || kind === 'cinema' ? '#120E20' : shade(accent, 0.18); scene.background = new THREE.Color(bg); scene.fog = new THREE.Fog(bg, 30, 60);

  // ---------- NPCs ----------
  const chars = npcs.map((n, i) => { const c = createCharacter(n.outfit || npcOutfit(kind + n.role + i, accent, n.role)); c.root.position.set(n.x, 0, n.z); c.root.rotation.y = n.ry; scene.add(c.root); return { ...n, char: c, baseRy: n.ry }; });
  for (const c of chars) colliders.push({ x: c.x, z: c.z, r: 0.45 });

  const spawn = { x: W / 2, z: D - 1.2, face: Math.PI };
  function groundAt(x, z, y = Infinity) { if (round) { if (Math.hypot(x - W / 2, z - D / 2) > W / 2 + 1.5) return z > D / 2 ? 0 : null; } else if (x < -0.2 || x > W + 0.2 || z < -0.2) return null; let g = 0; for (const p of plats) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && p.y <= y + 0.75) g = Math.max(g, p.y); return g; }
  function blockedAt(x, z, y) { for (const p of plats) if (!p.under && x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && p.y > y + 0.75) return true; return false; }
  function collide(x, z, rr = 0.4, y = 0) {
    for (let pass = 0; pass < 2; pass++) for (const c of colliders) {
      if (c.top != null && y >= c.top - 0.05) continue;
      if (c.r != null) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + rr; if (d < m && d > 1e-4) { x = c.x + dx / d * m; z = c.z + dz / d * m; } continue; }
      const px = Math.max(c.x0, Math.min(x, c.x1)), pz = Math.max(c.z0, Math.min(z, c.z1)), dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
      if (d < rr) { if (d > 1e-4) { x = px + dx / d * rr; z = pz + dz / d * rr; } else { const l = x - c.x0, ri = c.x1 - x, t = z - c.z0, bo = c.z1 - z, m = Math.min(l, ri, t, bo); if (m === l) x = c.x0 - rr; else if (m === ri) x = c.x1 + rr; else if (m === t) z = c.z0 - rr; else z = c.z1 + rr; } }
    }
    if (round) { const dx = x - W / 2, dz = z - D / 2, d = Math.hypot(dx, dz), R = W / 2 - 0.6; if (d > R && !(dz > 0 && Math.abs(dx) < 1.1)) { x = W / 2 + dx / d * R; z = D / 2 + dz / d * R; } }
    return [x, z];
  }
  return {
    scene, kind, name: spec.name, W, D, H, items, seats, chars, spawn, exitZ: D + 0.5, groundAt, blockedAt, collide, screens: dyn.screens,
    update(dt, t, px, pz) {
      for (const f of dyn.flames) f.scale.set(1 + Math.sin(t * 13 + f.userData.flame) * 0.12, 0.85 + Math.sin(t * 9 + f.userData.flame * 2) * 0.2, 1);
      for (const c of dyn.spin) { if (c.dog) { c.dog.update(dt, { sit: Math.sin(t * 0.3 + c.dog.root.position.x) > 0, wag: 1, bark: Math.random() < dt * 0.15 }); continue; } c.userData.baseY ??= c.position.y; c.rotation.y += dt * 1.15; c.position.y = c.userData.baseY + Math.abs(Math.sin(t * 3 + c.position.x)) * 0.08; }
      for (const c of chars) { const d = Math.hypot(px - c.x, pz - c.z); const want = d < 5 ? Math.atan2(px - c.x, pz - c.z) : c.baseRy; let dr = want - c.char.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); c.char.root.rotation.y += dr * Math.min(1, dt * 4); c.char.update(dt, {}); }
      warm.intensity = (kind === 'arcade' ? 6.5 + Math.sin(t * 3) * 1.5 : warm.intensity);
      if (dyn.animScreens?.length) {
        for (const sc of dyn.animScreens) {
          if (t - sc.last < 0.1) continue;
          sc.last = t;
          const g = sc.ctx, cw = sc.cv.width, ch = sc.cv.height;
          g.fillStyle = sc.mode === 'youtube_wall' ? '#0F0F0F' : '#0A101B'; g.fillRect(0, 0, cw, ch);
          g.strokeStyle = 'rgba(92,225,230,0.12)'; g.lineWidth = 1;
          for (let x = 0; x < cw; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, ch); g.stroke(); }
          for (let y = 0; y < ch; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(cw, y); g.stroke(); }
          const hdrBg = sc.mode === 'youtube_wall' || sc.mode === 'tommyyipxyz' ? '#CC0000' : sc.mode === 'winos' ? '#1E3A5F' : '#132238';
          g.fillStyle = hdrBg; g.fillRect(0, 0, cw, 30);
          g.fillStyle = Math.sin(t * 4) > 0 ? '#7EE04A' : (sc.accent || '#5CE1E6'); g.fillRect(10, 9, 10, 12);
          g.fillStyle = '#F7F3EA'; g.font = 'bold 14px monospace';
          const hdrMap = {
            mega: 'VIBE TRIBE // ADMIN COMMAND CENTER // LIVE TELEMETRY',
            winos: 'ADMIN WINDOWS OS v2.6 [ONLINE]',
            queue: 'REVIEW QUEUE & ROOM APPROVALS',
            mcp: 'MCP SERVER: 40 TOOLS ACTIVE',
            youtube_wall: '▶ YOUTUBE · @TOMMYYIPXYZ · 305K SUBS · ON AIR',
            tommyyipxyz: '▶ @TOMMYYIPXYZ · LIVE AI STUDIO [REC ●]',
            colateral: 'COLATERAL.COM // SHARED AI CANVAS WORKBENCH',
            breezedeploy: 'BREEZEDEPLOY.DEV // CHAT-TO-CLOUD DEPLOY ENGINE',
            vital: 'VITAL // WORKOUTS · NUTRITION · HYDRATION LIVE',
            dollarvibeclub: '$DOLLARVIBECLUB.COM // COMMUNITY SQUARE HQ',
            'b2g-pomodoro': 'B2GPOMODORO.ME // FOCUS SESSION 25:00 · PAINTED HILLS',
            novafront: 'NOVAFRONT.CC // FREELANCE PORTFOLIOS & BOOKINGS',
            'hey-quad': 'HEYQUAD.COM // AI VOICE RECEPTIONIST SWITCHBOARD',
            'yiplabs-be': 'YIPLABS.BE // HUNTER CUSTOM WORDPRESS ARCHITECTURE',
            vestige: 'LEARNVESTIGE.APP // HISTORY & MYTH AUDIO ARCHIVE',
          };
          g.fillText(hdrMap[sc.mode] || `${(sc.label || 'STUDIO').toUpperCase()} // LIVE MONITOR`, 28, 20);
          for (let i = 0; i < 12; i++) {
            const bh = 16 + Math.abs(Math.sin(t * 2.5 + i * 0.7)) * (ch * 0.44);
            g.fillStyle = i % 3 === 0 ? '#F2C06B' : (sc.accent || '#5CE1E6');
            g.fillRect(18 + i * ((cw - 36) / 12), ch - 18 - bh, Math.max(8, (cw - 80) / 14), bh);
          }
          g.strokeStyle = sc.mode === 'youtube_wall' ? '#FF4B40' : '#7EE04A'; g.lineWidth = 3; g.beginPath();
          for (let x = 14; x < cw - 14; x += 10) {
            const yy = ch * 0.45 + Math.sin(x * 0.04 + t * 5) * (ch * 0.16);
            if (x === 14) g.moveTo(x, yy); else g.lineTo(x, yy);
          }
          g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, (t * 140) % ch, cw, 4);
          sc.tex.needsUpdate = true;
        }
      }
    },
    dispose() { scene.traverse(o => { if (o.isMesh && o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.(); }); },
  };
}
