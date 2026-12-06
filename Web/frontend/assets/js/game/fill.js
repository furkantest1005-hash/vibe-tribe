// Fills bare patches on the outer islands with small hand-made street scenes (market stall, café terrace, picnic,
// busker, painter, info board, flower lamp, scooter parking, roadworks) and the people who belong to them.
// Everything is built from primitives and merged by the static batcher, so the scenes add almost no draw calls.
import * as THREE from 'three';
import { G, mesh, M, rng } from './toon.js';

const WOOD = '#B07A4C', WOOD2 = '#8A5A36', INK = '#1F2630', CREAM = '#F4F1EA';

function sceneStall(g, r) {
  const c = ['#E2574C', '#3D7FD9', '#4C9A4A', '#F29A4A'][Math.floor(r() * 4)];
  g.add(mesh(G.box(2.6, 0.9, 1), WOOD, 0, 0.45, 0), mesh(G.box(2.7, 0.08, 1.1), WOOD2, 0, 0.94, 0));
  for (const s of [-1, 1]) g.add(mesh(G.box(0.1, 2.3, 0.1), WOOD2, s * 1.25, 1.15, -0.45), mesh(G.box(0.1, 2.0, 0.1), WOOD2, s * 1.25, 1.0, 0.45));
  for (let i = 0; i < 6; i++) g.add(mesh(G.box(0.46, 0.06, 1.5), i % 2 ? CREAM : c, -1.15 + i * 0.46, 2.2, 0.05, { rx: -0.32 }));
  const fruit = ['#F29A4A', '#E2574C', '#F2C06B', '#7EE04A'];
  for (let k = 0; k < 3; k++) { g.add(mesh(G.box(0.7, 0.22, 0.55), WOOD, -0.85 + k * 0.85, 1.07, 0.15)); for (let i = 0; i < 5; i++) g.add(mesh(G.sph(0.09, 0), fruit[(k + i) % 4], -1.05 + k * 0.85 + (i % 3) * 0.17, 1.22, 0.05 + Math.floor(i / 3) * 0.2, { noOutline: true })); }
  g.add(mesh(G.box(0.9, 0.35, 0.04), INK, 0, 1.55, 0.52, { noOutline: true }), mesh(G.box(0.7, 0.06, 0.045), '#F2C06B', 0, 1.6, 0.53, { noOutline: true }));
  return { solid: [[0, 0, 1.4]], people: [{ lx: 0, lz: -1.0, face: 0, role: 'chef', job: 'fruit seller', names: ['ROSA', 'TEO', 'MALIA'], line: 'FRESH MANGOES FROM THE GREENHOUSE ISLAND. TWO COINS, OR ONE GOOD STORY.' }] };
}
function sceneCafe(g, r) {
  const tab = (x, z) => { g.add(mesh(G.cyl(0.45, 0.45, 0.05, 14), CREAM, x, 0.74, z), mesh(G.cyl(0.05, 0.05, 0.72, 6), INK, x, 0.37, z), mesh(G.cyl(0.25, 0.25, 0.03, 10), INK, x, 0.02, z));
    g.add(mesh(G.cyl(0.05, 0.04, 0.09, 8), '#FFFFFF', x + 0.15, 0.81, z + 0.05), mesh(G.cyl(0.05, 0.04, 0.09, 8), '#E2574C', x - 0.14, 0.81, z - 0.06), mesh(G.box(0.14, 0.02, 0.2), '#F2C06B', x, 0.78, z + 0.18, { noOutline: true })); };
  const chair = (x, z, ry) => { const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = ry; c.add(mesh(G.box(0.44, 0.06, 0.42), '#3D7FD9', 0, 0.45, 0), mesh(G.box(0.44, 0.5, 0.05), '#3D7FD9', 0, 0.72, -0.2)); for (const a of [-1, 1]) for (const b of [-1, 1]) c.add(mesh(G.box(0.04, 0.45, 0.04), INK, a * 0.19, 0.22, b * 0.18)); g.add(c); };
  tab(-0.9, 0); tab(1.1, 0.2);
  chair(-0.9, -0.75, 0); chair(-0.9, 0.75, Math.PI); chair(1.1, -0.55, 0); chair(1.85, 0.2, -Math.PI / 2);
  g.add(mesh(G.cyl(0.04, 0.04, 2.4, 6), INK, 0.1, 1.2, 0.1), mesh(G.cone(1.6, 0.6, 10), '#E2574C', 0.1, 2.5, 0.1, { noOutline: false }), mesh(G.cone(1.62, 0.12, 10), CREAM, 0.1, 2.18, 0.1, { noOutline: true }));
  // chalkboard menu (A-frame)
  const mb = new THREE.Group(); mb.position.set(-2.4, 0, 1.2); mb.rotation.y = 0.5; mb.add(mesh(G.box(0.7, 1.0, 0.05), INK, 0, 0.5, 0.12, { rx: -0.15 }), mesh(G.box(0.7, 1.0, 0.05), WOOD2, 0, 0.5, -0.12, { rx: 0.15 }));
  for (let i = 0; i < 4; i++) mb.add(mesh(G.box(0.4 - (i % 2) * 0.12, 0.03, 0.01), i ? CREAM : '#F2C06B', -0.05, 0.82 - i * 0.16, 0.16, { rx: -0.15, noOutline: true })); g.add(mb);
  return { solid: [[-0.9, 0, 0.6], [1.1, 0.2, 0.6], [-2.4, 1.2, 0.4]], seats: [[-0.9, 0.75, Math.PI], [1.85, 0.2, -Math.PI / 2]],
    people: [{ lx: -0.9, lz: -0.75, face: 0, mode: 'sit', job: 'café regular', names: ['IMOGEN', 'BASTI', 'LUCA'], line: 'BEST SEAT ON THE ISLAND. THE SEAGULLS AGREE, SADLY.' },
      { lx: 1.1, lz: -0.55, face: 0, mode: 'sit', job: 'freelance designer', names: ['YUKI', 'NOAH', 'PRIYA'], line: 'I DESIGN ROOMS FOR THE CITY. THIS CAPPUCCINO IS MY OFFICE.' }] };
}
function scenePicnic(g, r) {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.add(mesh(G.box(0.5, 0.02, 0.5), (i + j) % 2 ? '#E2574C' : CREAM, -0.75 + i * 0.5, 0.02, -0.75 + j * 0.5, { noOutline: true }));
  g.add(mesh(G.box(0.5, 0.32, 0.36), '#C9A26B', 0.55, 0.18, 0.5), mesh(G.torus(0.2, 0.03, 4, 12, Math.PI), WOOD2, 0.55, 0.34, 0.5), mesh(G.box(0.08, 0.3, 0.08), '#7EE04A', -0.5, 0.17, 0.55), mesh(G.sph(0.12, 0), '#E2574C', -0.2, 0.1, 0.6, { noOutline: true }));
  return { solid: [], people: [
    { lx: -0.45, lz: -0.3, face: 2.4, mode: 'sitground', job: 'birdwatcher', names: ['GRETA', 'OSKAR'], line: 'WE COME HERE EVERY SUNDAY TO COUNT FERRIES. YESTERDAY: ELEVEN.' },
    { lx: 0.4, lz: -0.45, face: -2.6, mode: 'lie', job: 'sunbather', names: ['JONAS', 'ELLIE'], line: 'SHH. I AM PHOTOSYNTHESISING.' }] };
}
function sceneBusker(g, r) {
  g.add(mesh(G.box(0.9, 0.12, 0.35), '#2E3440', 0.9, 0.06, 0.6), mesh(G.box(0.86, 0.02, 0.31), '#8C2F2F', 0.9, 0.13, 0.6, { noOutline: true }));
  for (let i = 0; i < 5; i++) g.add(mesh(G.cyl(0.04, 0.04, 0.012, 8), '#F2C06B', 0.7 + i * 0.1, 0.145, 0.6 + (i % 2) * 0.06, { noOutline: true }));
  g.add(mesh(G.box(0.5, 0.55, 0.35), INK, -0.9, 0.28, 0.2), mesh(G.cyl(0.14, 0.14, 0.02, 12), '#9AA3AD', -0.9, 0.35, 0.38, { rx: Math.PI / 2, noOutline: true }));
  return { solid: [[-0.9, 0.2, 0.4]], people: [{ lx: 0, lz: 0, face: 0, mode: 'dance', job: 'musician', names: ['RIO', 'JUNO', 'FINN'], line: 'REQUESTS ARE FREE. APPLAUSE IS ALSO FREE. PLEASE CLAP.' }] };
}
function scenePainter(g, r) {
  const e = new THREE.Group(); e.position.set(0, 0, 0.7);
  e.add(mesh(G.box(0.06, 1.6, 0.06), WOOD, -0.35, 0.8, 0, { rz: -0.12 }), mesh(G.box(0.06, 1.6, 0.06), WOOD, 0.35, 0.8, 0, { rz: 0.12 }), mesh(G.box(0.06, 1.6, 0.06), WOOD, 0, 0.78, -0.35, { rx: 0.35 }));
  e.add(mesh(G.box(0.9, 0.7, 0.04), CREAM, 0, 1.3, 0.04, { rx: -0.08 }));
  const cols = ['#3E9FC0', '#7EE04A', '#F2C06B', '#E86AA6', '#3D7FD9'];
  for (let i = 0; i < 7; i++) e.add(mesh(G.box(0.12 + r() * 0.18, 0.08 + r() * 0.15, 0.01), cols[i % 5], -0.3 + r() * 0.6, 1.08 + r() * 0.45, 0.075, { rx: -0.08, noOutline: true }));
  g.add(e, mesh(G.cyl(0.2, 0.2, 0.05, 10), WOOD2, 0.9, 0.5, 0.3), mesh(G.cyl(0.03, 0.03, 0.5, 5), WOOD2, 0.9, 0.25, 0.3));
  for (let i = 0; i < 3; i++) g.add(mesh(G.cyl(0.05, 0.05, 0.12, 6), cols[i], 0.85 + i * 0.07, 0.58, 0.25, { noOutline: true }));
  return { solid: [[0, 0.7, 0.55]], people: [{ lx: 0, lz: -0.3, face: 0, job: 'street painter', names: ['AMÉLIE', 'DIEGO', 'SANA'], line: 'I PAINT EVERY NEW ROOM THE DAY IT OPENS. THE CITY GROWS FASTER THAN MY BRUSH.' }] };
}
function sceneInfo(g, r) {
  for (const s of [-1, 1]) g.add(mesh(G.box(0.12, 2.2, 0.12), WOOD2, s * 0.9, 1.1, 0));
  g.add(mesh(G.box(2.0, 1.2, 0.1), CREAM, 0, 1.45, 0), mesh(G.box(2.2, 0.12, 0.5), '#2FA394', 0, 2.25, 0));
  g.add(mesh(G.box(1.6, 0.8, 0.02), '#3E9FC0', 0, 1.45, 0.06, { noOutline: true }));
  for (let i = 0; i < 6; i++) g.add(mesh(G.box(0.18 + r() * 0.25, 0.14 + r() * 0.15, 0.015), '#F1E2B8', -0.6 + r() * 1.2, 1.2 + r() * 0.5, 0.075, { noOutline: true }));
  g.add(mesh(G.sph(0.05, 0), '#E2574C', 0.1, 1.5, 0.09, { noOutline: true }), mesh(G.box(0.6, 0.06, 0.012), INK, 0, 1.92, 0.07, { noOutline: true }));
  return { solid: [[0, 0, 1.1]], people: [] };
}
function sceneLamp(g, r) {
  g.add(mesh(G.cyl(0.07, 0.1, 3.4, 8), INK, 0, 1.7, 0), mesh(G.box(0.9, 0.06, 0.06), INK, 0, 3.2, 0), mesh(G.cyl(0.18, 0.12, 0.35, 8), M('#FFE9A8', { emissive: '#FFD27A', emissiveIntensity: 0.7 }), 0, 3.55, 0));
  for (const s of [-1, 1]) { g.add(mesh(G.cyl(0.005, 0.005, 0.35, 3), INK, s * 0.4, 3.0, 0, { noOutline: true }), mesh(G.cyl(0.22, 0.14, 0.2, 10), '#8A5A36', s * 0.4, 2.75, 0));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(mesh(G.sph(0.08, 0), i % 2 ? '#E86AA6' : '#F2C06B', s * 0.4 + Math.cos(a) * 0.16, 2.88, Math.sin(a) * 0.16, { noOutline: true })); }
    g.add(mesh(G.sph(0.12, 0), '#4C9A4A', s * 0.4, 2.62, 0, { s: [1.3, 0.8, 1.3], noOutline: true })); }
  g.add(mesh(G.cyl(0.25, 0.3, 0.12, 10), INK, 0, 0.06, 0));
  return { solid: [[0, 0, 0.25]], people: [] };
}
function sceneScooters(g, r) {
  const cols = ['#7EE04A', '#3D7FD9', '#E86AA6'];
  for (let i = 0; i < 3; i++) { const s = new THREE.Group(); s.position.set(-0.9 + i * 0.9, 0, 0); s.rotation.y = 0.1 * (i - 1);
    s.add(mesh(G.box(0.18, 0.06, 0.95), cols[i], 0, 0.14, 0), mesh(G.cyl(0.025, 0.025, 1.0, 6), INK, 0, 0.62, 0.42, { rx: -0.12 }), mesh(G.box(0.45, 0.04, 0.04), INK, 0, 1.1, 0.48));
    for (const z of [-0.4, 0.45]) s.add(mesh(G.cyl(0.1, 0.1, 0.06, 10), INK, 0, 0.1, z, { rz: Math.PI / 2 }));
    g.add(s); }
  g.add(mesh(G.box(0.06, 1.8, 0.06), INK, 1.7, 0.9, 0), mesh(G.box(0.55, 0.55, 0.05), '#7EE04A', 1.7, 1.65, 0.03), mesh(G.box(0.3, 0.06, 0.06), INK, 1.7, 1.65, 0.07, { noOutline: true }));
  return { solid: [[0, 0, 1.2]], people: [] };
}
function sceneWorks(g, r) {
  for (let i = 0; i < 3; i++) { const b = new THREE.Group(); b.position.set(-1.4 + i * 1.4, 0, 1.0);
    for (const s of [-1, 1]) b.add(mesh(G.box(0.06, 0.9, 0.3), INK, s * 0.55, 0.45, 0));
    for (let k = 0; k < 4; k++) b.add(mesh(G.box(0.3, 0.22, 0.05), k % 2 ? '#FFFFFF' : '#E2574C', -0.45 + k * 0.3, 0.75, 0)); g.add(b); }
  for (let i = 0; i < 4; i++) { const x = -1.6 + i * 1.05; g.add(mesh(G.cone(0.18, 0.55, 10), '#F29A4A', x, 0.3, -1.2), mesh(G.cyl(0.115, 0.135, 0.09, 10), '#FFFFFF', x, 0.32, -1.2, { noOutline: true }), mesh(G.box(0.4, 0.04, 0.4), INK, x, 0.02, -1.2)); }
  g.add(mesh(G.sph(0.9, 1), '#D9C08A', 1.6, -0.2, -0.1, { s: [1, 0.6, 1] }), mesh(G.box(0.08, 1.1, 0.08), WOOD2, 1.25, 0.6, 0.15, { rz: 0.5 }), mesh(G.box(0.28, 0.06, 0.2), '#9AA3AD', 0.98, 1.05, 0.15, { rz: 0.5 }));
  g.add(mesh(G.box(1.2, 0.5, 0.7), '#F2C06B', -0.6, 0.25, -0.1), mesh(G.cyl(0.22, 0.22, 0.12, 10), INK, -1.1, 0.12, 0.28, { rz: Math.PI / 2 }));
  return { solid: [[0, 0, 1.9]], people: [{ lx: 0.6, lz: -0.3, face: Math.PI, role: 'farmer', job: 'road builder', names: ['BRUNO', 'KEMI', 'HANS'], line: 'WE ARE PAVING A PATH FOR THE NEXT ROOMS. MIND THE CONES, THEY BITE.' }] };
}

const NAMES = ['ROSA', 'TEO', 'MALIA', 'IMOGEN', 'BASTI', 'YUKI', 'NOAH', 'PRIYA', 'GRETA', 'OSKAR', 'JONAS', 'ELLIE', 'RIO', 'JUNO', 'FINN', 'AMÉLIE', 'DIEGO', 'SANA', 'BRUNO', 'KEMI', 'HANS', 'IDRIS', 'MEI', 'TOMÁS', 'AVA', 'NIKO', 'LENA', 'OMAR', 'FREYA', 'KOFI', 'INÈS', 'RAFA', 'SIGRID', 'TAJ', 'PIA', 'EMRE', 'LOTTA', 'ARJUN', 'VERA', 'JOON', 'NELL', 'MATEO', 'ZARA', 'IVO', 'HANA', 'BEN', 'AYLA', 'COSMO', 'DANA', 'ELIO'];
const SCENES = [sceneStall, sceneCafe, scenePicnic, sceneBusker, scenePainter, sceneInfo, sceneLamp, sceneScooters, sceneWorks, sceneLamp, sceneCafe, sceneStall];

export function buildFill(ctx) {
  const { root, inst, addC, npcs, seats, lands, hill, colliders, plats, doors, stations } = ctx;
  const r = rng(0.4711);
  // occupancy: colliders, platforms, instanced props (trees, benches...), existing meshes, doors and stations
  const occ = [];
  for (const c of colliders) occ.push(c.r != null ? { x: c.x, z: c.z, r: c.r + 1.6 } : { x: (c.x0 + c.x1) / 2, z: (c.z0 + c.z1) / 2, r: Math.hypot(c.x1 - c.x0, c.z1 - c.z0) / 2 + 1.6 });
  for (const p of plats) occ.push(p.circle ? { x: p.circle.x, z: p.circle.z, r: p.circle.r + 1.6 } : { x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2, r: Math.hypot(p.x1 - p.x0, p.z1 - p.z0) / 2 + 1.6 });
  for (const e of inst.t.values()) for (const m of e.list) occ.push({ x: m.elements[12], z: m.elements[14], r: 2.4 });
  for (const d of [...doors, ...stations]) occ.push({ x: d.x, z: d.z, r: 7 });
  for (const n of npcs) occ.push({ x: n.x, z: n.z, r: 2.5 });
  root.updateMatrixWorld(true);
  const bb = new THREE.Box3(), c = new THREE.Vector3(), sz = new THREE.Vector3();
  root.traverse(o => { if (!o.isMesh || !o.geometry) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); bb.getSize(sz); if (sz.x > 60 || sz.z > 60) return; bb.getCenter(c); occ.push({ x: c.x, z: c.z, r: Math.hypot(sz.x, sz.z) / 2 + 1.4 }); });
  const GS = 10, grid = new Map(); for (const o of occ) { const k0 = Math.floor((o.x - o.r) / GS), k1 = Math.floor((o.x + o.r) / GS), j0 = Math.floor((o.z - o.r) / GS), j1 = Math.floor((o.z + o.r) / GS); for (let a = k0; a <= k1; a++) for (let b = j0; b <= j1; b++) { const k = a + ',' + b; let L = grid.get(k); if (!L) grid.set(k, L = []); L.push(o); } }
  const free = (x, z, rad) => !(grid.get(Math.floor(x / GS) + ',' + Math.floor(z / GS)) || []).some(o => Math.hypot(x - o.x, z - o.z) < o.r + rad);
  const sdRR = (x, z, hx, hz, rr) => { const qx = Math.abs(x) - hx + rr, qz = Math.abs(z) - hz + rr; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - rr; };
  const placed = []; let si = 0; const out = { scenes: 0, people: 0 };
  for (const l of lands) {
    if (l.id === 'main' || l.custom) continue;
    const cand = [];
    for (let x = l.x - l.hx; x <= l.x + l.hx; x += 4.5) for (let z = l.z - l.hz; z <= l.z + l.hz; z += 4.5) {
      const jx = x + (r() - 0.5) * 2, jz = z + (r() - 0.5) * 2;
      if (sdRR(jx - l.x, jz - l.z, l.hx, l.hz, l.r) > -4) continue;
      if (free(jx, jz, 2.6)) cand.push([jx, jz]);
    }
    const want = Math.min(5, Math.max(1, Math.round(l.hx * l.hz / 420)));
    for (let k = 0, n = 0; k < cand.length && n < want; k++) {
      const [x, z] = cand[Math.floor(r() * cand.length)];
      if (placed.some(p => Math.hypot(p[0] - x, p[1] - z) < 11) || !free(x, z, 2.6)) continue;
      const y = l.id === 'forest' ? hill(x, z) : 0; if (y == null) continue;
      const ry = Math.round(r() * 4) * Math.PI / 2 + (r() - 0.5) * 0.3;
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; root.add(g);
      const spec = SCENES[si++ % SCENES.length](g, r);
      const cs = Math.cos(ry), sn = Math.sin(ry), W = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
      for (const [lx, lz, rr] of spec.solid) { const [wx, wz] = W(lx, lz); addC(wx, wz, rr); }
      for (const [lx, lz, f] of spec.seats || []) { const [wx, wz] = W(lx, lz); seats.push({ x: wx, z: wz, ry: ry + f, y }); }
      for (const [pi, p] of spec.people.entries()) {
        const [wx, wz] = W(p.lx, p.lz), name = NAMES[out.people % NAMES.length];
        const mode = p.mode === 'sitground' ? 'sit' : p.mode || 'stand';
        npcs.push({ id: `fill-${l.id}-${n}-${pi}`, role: p.role || null, name, job: p.job, x: wx, z: wz, ry: ry + p.face, y: y + (p.mode === 'sitground' ? -0.36 : p.mode === 'lie' ? 0.05 : 0), mode, line: p.line });
        if (mode === 'stand' || mode === 'dance') addC(wx, wz, 0.45);
        out.people++;
      }
      placed.push([x, z]); occ.push({ x, z, r: 4 }); n++; out.scenes++;
    }
  }
  return out;
}
