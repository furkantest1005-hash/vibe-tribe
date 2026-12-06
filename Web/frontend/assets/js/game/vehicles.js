// Vessels and aircraft. All authored facing +z (bow / nose toward +z), origin at the waterline / ground.
import * as THREE from 'three';
import { M, G, mesh, boxB, cyl, canvasTex, INK, mergeRigid, addShell } from './toon.js';
import { drawPixelText, measure } from './pixelfont.js';

const W = '#F4F1EA', DK = '#2E3440', MT = '#5D6672';
const GL = () => M('#A9DCEB', { emissive: '#FFD98A', emissiveIntensity: 0, night: '#FFD98A' });
const finish = (g, outline = true) => {
  const groups = []; g.traverse(o => { if (o.isGroup && o !== g) groups.push(o); }); groups.forEach(mergeRigid); mergeRigid(g);
  g.traverse(o => { if (o.isMesh && (o.material.isMeshBasicMaterial || o.material.side === THREE.DoubleSide)) o.userData.noOutline = true; });
  if (outline) addShell(g, 0.05); g.userData.dynamic = true; return g;
};
const extr = (pts, depth, mirror = false) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(mirror ? -x : x, y))); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); };
function hullShape(len, beam, depth, color, { stern = 0.8 } = {}) {
  const s = new THREE.Shape(); const L = len / 2;
  s.moveTo(-beam / 2 * stern, -L); s.lineTo(beam / 2 * stern, -L); s.quadraticCurveTo(beam / 2, -L + len * 0.2, beam / 2, 0); s.quadraticCurveTo(beam / 2, L * 0.6, 0, L); s.quadraticCurveTo(-beam / 2, L * 0.6, -beam / 2, 0); s.quadraticCurveTo(-beam / 2, -L + len * 0.2, -beam / 2 * stern, -L);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.2, bevelSegments: 1, curveSegments: 8 });
  g.rotateX(Math.PI / 2); g.translate(0, depth - 0.6, 0); // deck on top, keel below water
  return mesh(g, color, 0, 0, 0);
}
const nameTex = (text, bg = W, fg = INK) => canvasTex(512, 96, (ctx) => { ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 96); let px = 8; while (measure(text, px) > 480) px--; drawPixelText(ctx, text, (512 - measure(text, px)) / 2, (96 - 7 * px) / 2, px, { color: fg, shadow: null }); });

export function sailboat(color = '#E2574C') {
  const g = new THREE.Group();
  g.add(hullShape(5.5, 2, 1.3, color), boxB(1.7, 0.08, 4.2, '#B98757', 0, 0.62, -0.2), boxB(1.95, 0.1, 5.2, W, 0, 0.5, 0, { noOutline: true }));
  // cabin coachroof, sliding companionway hatch, side portholes & cockpit benches + helm tiller
  g.add(boxB(1.12, 0.5, 1.55, W, 0, 0.66, -0.15),
    boxB(0.62, 0.1, 0.68, '#B98757', 0, 1.16, 0.15, { noOutline: true }),
    mesh(G.box(0.92, 0.22, 0.05), GL(), 0, 0.98, 0.62, { noOutline: true }),
    boxB(0.36, 0.26, 1.3, W, -0.62, 0.58, -1.65), boxB(0.36, 0.26, 1.3, W, 0.62, 0.58, -1.65), // cockpit seats
    boxB(0.08, 0.07, 0.95, '#8E6440', 0, 0.92, -2.05, { rx: 0.12 }), // tiller arm
    boxB(0.08, 0.72, 0.42, color, 0, 0.02, -2.55, { noOutline: true }), // rudder blade
    cyl(0.05, 0.06, 1.05, MT, 0, 0.78, 2.75, { rx: Math.PI / 2 - 0.15, seg: 6 }), // bowsprit
    boxB(0.32, 0.08, 0.32, '#8E6440', 0, 0.72, 1.45, { noOutline: true })); // foredeck hatch
  // mast, boom, spreaders, forestay/backstay & masthead vane
  g.add(cyl(0.07, 0.07, 6.6, '#8E6440', 0, 0.7, 0.5, { seg: 6 }),
    boxB(0.08, 0.08, 2.85, '#8E6440', 0, 1.6, -0.92),
    boxB(1.25, 0.04, 0.05, MT, 0, 4.35, 0.5, { noOutline: true }), // spreaders
    mesh(G.cyl(0.015, 0.015, 5.9, 4), MT, 0, 3.8, 1.75, { rx: -0.44, noOutline: true }), // forestay
    mesh(G.cyl(0.015, 0.015, 6.2, 4), MT, 0, 4.0, -1.0, { rx: 0.46, noOutline: true })); // backstay
  for (const s of [-1, 1]) {
    g.add(boxB(0.04, 0.04, 4.4, MT, s * 0.92, 1.05, -0.1, { noOutline: true }),
      boxB(0.06, 0.18, 0.34, GL(), s * 0.57, 0.96, -0.15, { noOutline: true }), // cabin portholes
      cyl(0.08, 0.09, 0.12, MT, s * 0.78, 0.85, -1.35, { seg: 8, noOutline: true })); // sheet winches
    for (let i = 0; i < 4; i++) g.add(boxB(0.04, 0.42, 0.04, MT, s * 0.92, 0.64, -2 + i * 1.3, { noOutline: true }));
  }
  // billowed sails: triangles subdivided and pushed out along x by a parabola
  const billow = (A, B, C, depth, n = 6) => { const pos = []; const P = (u, v) => { const w = 1 - u - v; const p = new THREE.Vector3().addScaledVector(A, w).addScaledVector(B, u).addScaledVector(C, v); p.x += depth * 4 * u * w * (1 - v * 0.6) + depth * 2.5 * v * w; return p; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) { const a = P(i / n, j / n), b = P((i + 1) / n, j / n), c = P(i / n, (j + 1) / n); pos.push(a, b, c); if (j < n - i - 1) { const d = P((i + 1) / n, (j + 1) / n); pos.push(b, d, c); } }
    const geo = new THREE.BufferGeometry().setFromPoints(pos); geo.computeVertexNormals(); return geo; };
  const sail = new THREE.Mesh(billow(new THREE.Vector3(0, 1.7, 0.45), new THREE.Vector3(0, 7.1, 0.45), new THREE.Vector3(0, 1.7, -2.2), 0.45), M(W, { side: THREE.DoubleSide }));
  const jib = new THREE.Mesh(billow(new THREE.Vector3(0, 6.6, 0.55), new THREE.Vector3(0, 1.2, 2.6), new THREE.Vector3(0, 1.2, 0.6), 0.3), M(color, { side: THREE.DoubleSide }));
  g.add(sail, jib, mesh(G.box(0.05, 0.06, 2.6), color, 0.02, 4.2, -0.35, { rx: 0.9, noOutline: true }), mesh(G.box(0.02, 0.3, 0.6), '#F2C06B', 0, 7.1, 0.2, { noOutline: true }));
  return finish(g);
}
export function speedboat(color = '#3D7FD9') {
  const g = new THREE.Group(); g.add(hullShape(6.6, 2.5, 1.15, W), boxB(2.25, 0.28, 5.4, color, 0, 0.48, -0.2, { noOutline: true }));
  // cabin floor, sculpted dash + backlit gauge pod + throttle lever, twin bolstered helm seats + aft sunpad + swim platform
  g.add(boxB(1.9, 0.15, 3.0, '#B98757', 0, 0.56, -0.35, { noOutline: true }),
    boxB(1.9, 0.58, 1.35, '#3A4150', 0, 0.6, 0.55),
    boxB(0.56, 0.18, 0.24, DK, -0.45, 1.18, 0.9, { rx: -0.25, noOutline: true }), // dash gauge binnacle
    mesh(G.box(0.46, 0.1, 0.04), M('#7EE8FF', { emissive: '#38B8E0', emissiveIntensity: 0.7 }), -0.45, 1.2, 0.79, { rx: -0.25, noOutline: true }),
    cyl(0.025, 0.025, 0.22, MT, -0.14, 1.05, 0.58, { rx: 0.35, noOutline: true }), // chrome throttle
    mesh(G.torus(0.18, 0.03, 5, 12), DK, -0.45, 1.08, 0.72, { rx: 0.4, noOutline: true }),
    mesh(G.box(1.85, 0.54, 0.1), GL(), 0, 1.34, 1.2, { rx: -0.6, noOutline: true }),
    mesh(G.box(1.95, 0.07, 0.09), DK, 0, 1.56, 1.05, { noOutline: true }),
    boxB(2.15, 0.12, 0.65, '#B98757', 0, 0.44, -3.15), // stern swim platform
    boxB(1.72, 0.24, 1.1, '#E8E1D4', 0, 0.68, -2.05, { noOutline: true }), // aft sunpad
    boxB(1.9, 0.12, 0.12, MT, 0, 1.98, -0.6), boxB(0.1, 0.85, 0.12, MT, -0.92, 1.15, -0.4), boxB(0.1, 0.85, 0.12, MT, 0.92, 1.15, -0.4)); // wakeboard arch
  for (const s of [-1, 1]) g.add(
    boxB(0.58, 0.75, 0.62, DK, s * 0.46, 0.42, -3.05), boxB(0.52, 0.36, 0.58, W, s * 0.46, 1.18, -3.05, { noOutline: true }),
    boxB(0.14, 0.72, 0.2, DK, s * 0.46, -0.2, -3.28), boxB(0.68, 0.52, 0.62, '#E8E1D4', s * 0.5, 0.58, -0.9), boxB(0.68, 0.56, 0.12, '#E8E1D4', s * 0.5, 1.0, -1.2, { noOutline: true }),
    cyl(0.14, 0.16, 0.28, DK, s * 0.68, 1.96, -0.6, { rx: Math.PI / 2, seg: 8, noOutline: true }), // tower speakers
    boxB(0.18, 0.05, 0.06, MT, s * 1.06, 0.78, -2.4, { noOutline: true }), // stern cleats
    cyl(0.04, 0.04, 0.5, MT, s * 1.02, 0.7, 1.8, { seg: 5, noOutline: true }));
  g.add(boxB(2.45, 0.14, 5.0, '#F4F1EA', 0, 0.22, 0, { noOutline: true }),
    mesh(G.sph(0.09, 0), M('#FF4B40', { emissive: '#FF3B30', emissiveIntensity: 1.2 }), -1.16, 0.88, 2.0, { noOutline: true }),
    mesh(G.sph(0.09, 0), M('#3BE06A', { emissive: '#2BD05A', emissiveIntensity: 1.2 }), 1.16, 0.88, 2.0, { noOutline: true }),
    cyl(0.04, 0.04, 0.9, MT, 0, 1.98, -0.6, { seg: 5, noOutline: true }), mesh(G.sph(0.08, 0), M('#FFF2B0', { glow: true }), 0, 2.9, -0.6, { noOutline: true }));
  return finish(g);
}
export function fishingBoat(color = '#4C9A4A') {
  const g = new THREE.Group(); g.add(hullShape(8, 3, 1.6, color), boxB(2.6, 0.1, 6.6, '#B98757', 0, 0.98, 0));
  g.add(boxB(2, 2, 2, W, 0, 1, -1.5), mesh(G.roof(2.3, 0.6, 2.3), '#E2574C', 0, 3, -1.5), mesh(G.box(1.6, 0.6, 0.1), GL(), 0, 2.3, -0.48, { noOutline: true }));
  g.add(cyl(0.08, 0.08, 4, MT, 0, 1, 1.6, { seg: 5 }), boxB(0.06, 0.06, 3.5, MT, 0, 4.6, 2.6, { rx: 0.7 }));
  for (let i = 0; i < 4; i++) g.add(mesh(G.sph(0.25, 0), i % 2 ? '#F29A4A' : W, -1.4, 1.3, -2.5 + i * 1.3, { noOutline: true }));
  return finish(g);
}
export function ferry(name = 'TRIBE FERRY', color = '#F2C06B') {
  const g = new THREE.Group(), L = 24;
  g.add(hullShape(L, 7.6, 2.3, W, { stern: 0.95 }), boxB(7.8, 0.55, L * 0.9, color, 0, 0.95, 0, { noOutline: true }));
  g.add(boxB(6.2, 2.7, 12.6, W, 0, 1.65, -1.5), boxB(7.4, 0.12, 4.8, '#B98757', 0, 1.55, 7.2, { noOutline: true }),
    boxB(5.2, 0.14, 1.7, '#4B5563', 0, 1.48, 10.6, { rx: 0.24, noOutline: true }), // bow car ramp
    boxB(5.2, 0.14, 1.7, '#4B5563', 0, 1.48, -10.8, { rx: -0.22, noOutline: true })); // stern boarding ramp
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.add(mesh(G.box(0.1, 1.1, 1.35), GL(), s * 3.12, 2.95, -6.5 + i * 2, { noOutline: true }));
  // Bridge wheelhouse + interior helm console + wing bridges + radar mast + smokestacks + bow anchor winch
  g.add(boxB(6.6, 0.26, 13.0, color, 0, 4.3, -1.5), boxB(3.8, 1.7, 3.2, W, 0, 4.55, 2.2), boxB(6.8, 0.35, 1.1, W, 0, 5.1, 2.2),
    boxB(2.2, 0.65, 0.45, DK, 0, 4.75, 3.35, { noOutline: true }), // bridge helm console
    mesh(G.box(1.9, 0.24, 0.05), M('#7EE8FF', { emissive: '#38B8E0', emissiveIntensity: 0.55 }), 0, 5.2, 3.55, { noOutline: true }),
    mesh(G.box(3.5, 0.72, 0.1), GL(), 0, 5.5, 3.82, { noOutline: true }),
    boxB(2.2, 0.12, 1.6, DK, 0, 6.26, 2.2), cyl(0.1, 0.14, 2.1, MT, 0, 6.3, 2.0, { seg: 6 }),
    boxB(2.1, 0.06, 0.08, MT, 0, 7.45, 2.0, { noOutline: true }), // mast yardarm
    mesh(G.sph(0.11, 0), M('#FFD260', { glow: true }), 0, 8.4, 2.0, { noOutline: true }), // masthead light
    boxB(1.4, 0.55, 1.2, MT, 0, 1.6, 9.5), mesh(G.torus(0.28, 0.08, 6, 10), DK, -1.5, 0.9, 9.8, { ry: Math.PI / 2, noOutline: true }),
    mesh(G.torus(0.28, 0.08, 6, 10), DK, 1.5, 0.9, 9.8, { ry: Math.PI / 2, noOutline: true }));
  // Upper sun-deck wooden passenger benches + life-vest lockers
  for (const bx of [-1.75, 1.75]) for (const bz of [-1.5, -4.0, -6.2]) {
    g.add(boxB(1.5, 0.35, 0.65, '#B98757', bx, 4.55, bz), boxB(1.5, 0.38, 0.1, '#8E6440', bx, 4.9, bz - 0.28, { noOutline: true }));
  }
  const radar = mesh(G.box(1.6, 0.14, 0.28), W, 0, 7.9, 2.0); radar.userData.dynamic = true; radar.userData.noOutline = true; g.add(radar);
  g.add(cyl(0.6, 0.72, 2.3, color, -0.9, 4.55, -4.6, { seg: 12 }), cyl(0.62, 0.62, 0.4, DK, -0.9, 6.85, -4.6, { seg: 12 }),
    cyl(0.6, 0.72, 2.3, color, 0.9, 4.55, -4.6, { seg: 12 }), cyl(0.62, 0.62, 0.4, DK, 0.9, 6.85, -4.6, { seg: 12 }));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) g.add(boxB(0.06, 0.95, 0.06, DK, s * 3.2, 4.55, -7.6 + i * 1.9));
    g.add(boxB(0.06, 0.06, 13.0, DK, s * 3.2, 5.45, -1.5),
      cyl(0.26, 0.26, 0.85, '#F29A4A', s * 2.85, 4.75, 0.2, { rx: Math.PI / 2, seg: 8 }), // inflatable liferaft canister
      boxB(0.35, 0.55, 0.35, MT, s * 3.0, 5.45, 2.2, { noOutline: true }), // bridge wing gyro repeater
      mesh(G.sph(0.14, 0), M(s < 0 ? '#FF4B40' : '#3BE06A', { glow: true }), s * 3.45, 5.5, 2.5, { noOutline: true }));
  }
  for (const z of [-6, 3]) for (const s of [-1, 1]) g.add(mesh(G.torus(0.35, 0.1, 6, 12), '#E2574C', s * 3.35, 2.9, z, { ry: Math.PI / 2, noOutline: true }));
  const plate = new THREE.Mesh(G.plane(5.2, 0.95), new THREE.MeshBasicMaterial({ map: nameTex(name, color) })); plate.position.set(0, 3.6, 4.86); plate.userData.dynamic = true; plate.userData.noOutline = true;
  const deck = new THREE.Group(); deck.position.set(0, 4.55, -5.5); deck.name = 'deck';
  g.add(plate, deck);
  const out = finish(g); out.userData.deck = deck; out.userData.radar = radar; return out;
}
export function cargoShip(color = '#2F5F8A') {
  const g = new THREE.Group(), L = 60;
  g.add(hullShape(L, 13, 5, color, { stern: 0.98 }), boxB(13.2, 0.6, L * 0.92, '#C64B3E', 0, -0.6, 0, { noOutline: true }));
  const cols = ['#E2574C', '#3D7FD9', '#F2C06B', '#4C9A4A', '#F29A4A', '#B07BE0', W];
  for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) for (let h = 0; h < 2 + ((r + c) % 2); h++) g.add(boxB(2.9, 2.5, 6, cols[(r * 3 + c * 5 + h) % cols.length], -4.5 + c * 3, 4.4 + h * 2.5, -12 + r * 6.3));
  g.add(boxB(11, 8, 6, W, 0, 4.4, -24), boxB(12, 0.4, 7, DK, 0, 12.4, -24), mesh(G.box(10, 1.2, 0.1), GL(), 0, 11, -20.95, { noOutline: true }));
  for (let f = 0; f < 3; f++) for (const s of [-1, 1]) g.add(mesh(G.box(0.1, 0.8, 3), GL(), s * 5.53, 6 + f * 2, -24, { noOutline: true }));
  g.add(boxB(2.6, 5, 2.6, '#E2574C', 0, 12.8, -26.5), boxB(2.8, 0.8, 2.8, DK, 0, 17.8, -26.5));
  g.add(cyl(0.15, 0.15, 9, MT, 0, 4.4, 24, { seg: 5 }));
  // detail pass: boot-top stripe, bridge wings with nav lights, lifeboats, deck cranes, rails, anchors, funnel band, name boards
  g.add(boxB(13.3, 0.35, L * 0.94, '#1F2630', 0, -0.05, 0, { noOutline: true }), boxB(15.4, 0.3, 1.8, W, 0, 11.7, -21.4), boxB(2.7, 0.7, 2.7, color, 0, 16.2, -26.5, { noOutline: true }));
  for (const s of [-1, 1]) {
    g.add(mesh(G.sph(0.18, 0), M(s < 0 ? '#FF4B40' : '#3BE06A', { glow: true }), s * 7.6, 12.2, -21.4, { noOutline: true }));
    g.add(mesh(G.sph(1, 1), '#F29A4A', s * 6.1, 7.4, -24.5, { s: [0.9, 0.75, 2.6] }), boxB(0.12, 1.6, 0.12, MT, s * 6.1, 7.2, -22.4, { noOutline: true }), boxB(0.12, 1.6, 0.12, MT, s * 6.1, 7.2, -26.6, { noOutline: true }));
    for (let i = 0; i < 20; i++) g.add(boxB(0.07, 1, 0.07, MT, s * 6.35, 4.4, -28 + i * 2.95, { noOutline: true }));
    g.add(boxB(0.07, 0.07, 57, MT, s * 6.35, 5.4, 1.5, { noOutline: true }), boxB(0.5, 0.9, 0.9, DK, s * 4.6, 2.6, 26.5, { noOutline: true }));
    const nb = new THREE.Mesh(G.plane(9, 1.3), new THREE.MeshBasicMaterial({ map: nameTex('TRIBE TRADER', color, W) })); nb.position.set(s * 6.62, 2.8, 20); nb.rotation.y = s * Math.PI / 2; nb.userData.dynamic = true; nb.userData.noOutline = true; g.add(nb);
  }
  for (const z of [-18, 23.5]) { const cr = new THREE.Group(); cr.position.set(0, 4.4, z); cr.add(cyl(0.7, 0.8, 3.2, '#F2C06B', 0, 0, 0, { seg: 10 }), boxB(1.6, 1.3, 1.6, '#F2C06B', 0, 3.2, 0), mesh(G.box(1.2, 0.5, 0.06), GL(), 0, 4, 0.82, { noOutline: true }), mesh(G.box(0.45, 0.45, 9), '#F2C06B', 0, 6, z < 0 ? 3.2 : -3.2, { rx: z < 0 ? -0.5 : 0.5 }), cyl(0.03, 0.03, 4, DK, 0, 4.2, z < 0 ? 7 : -7, { seg: 3, noOutline: true })); g.add(cr); }
  g.add(mesh(G.sph(0.2, 0), M('#FFFFFF', { glow: true }), 0, 13.5, 24, { noOutline: true }), mesh(G.sph(0.2, 0), M('#FFFFFF', { glow: true }), 0, 18.6, -26.5, { noOutline: true }));
  return finish(g);
}
export function cruiseShip() {
  const g = new THREE.Group(), L = 80;
  g.add(hullShape(L, 16, 6, '#1F2D4A', { stern: 0.95 }), boxB(16.2, 1.2, L * 0.9, W, 0, 4.2, 0, { noOutline: true }));
  for (let d = 0; d < 5; d++) {
    const len = 60 - d * 8, w = 14 - d * 0.6;
    g.add(boxB(w, 2.4, len, W, 0, 5.4 + d * 2.4, -4 + d * 1.5));
    for (const s of [-1, 1]) g.add(mesh(G.box(0.1, 0.9, len - 2), GL(), s * (w / 2 + 0.02), 6.8 + d * 2.4, -4 + d * 1.5, { noOutline: true }));
    g.add(boxB(w + 0.2, 0.18, len + 0.2, '#3D7FD9', 0, 7.7 + d * 2.4, -4 + d * 1.5, { noOutline: true }));
  }
  g.add(cyl(2.2, 2.6, 6, '#3D7FD9', 0, 17.4, -14, { seg: 14 }), cyl(2.25, 2.25, 1.2, DK, 0, 23.4, -14, { seg: 14 }));
  g.add(boxB(8, 0.3, 10, '#62C2E6', 0, 17.4, 6, { noOutline: true }), boxB(9, 0.8, 11, W, 0, 16.7, 6));
  // detail pass: lit porthole rows, lifeboats on davits, balcony dividers, bridge with wings, radar mast,
  // funnel bands, water slide spiral, sun loungers around the pool, name boards on the bow
  for (const s of [-1, 1]) {
    for (const y of [1.6, 2.9]) g.add(mesh(G.box(0.1, 0.32, L * 0.78), GL(), s * 8.08, y, 0, { noOutline: true }));
    for (let i = 0; i < 8; i++) { const z = -28 + i * 6.6; g.add(mesh(G.sph(1, 1), '#F29A4A', s * 7.4, 6.6, z, { s: [0.75, 0.6, 2.2] }), boxB(1.3, 0.12, 3.8, W, s * 7.4, 7.1, z, { noOutline: true }), boxB(0.1, 2.2, 0.1, MT, s * 7.2, 5.4, z - 1.6, { noOutline: true }), boxB(0.1, 2.2, 0.1, MT, s * 7.2, 5.4, z + 1.6, { noOutline: true })); }
    for (let d = 1; d < 4; d++) { const len = 60 - d * 8, w = 14 - d * 0.6; for (let i = 0; i < Math.floor(len / 2.4); i++) g.add(boxB(0.5, 2.2, 0.08, W, s * (w / 2 + 0.25), 5.4 + d * 2.4, -4 + d * 1.5 - len / 2 + 1.2 + i * 2.4, { noOutline: true })); }
    g.add(mesh(G.sph(0.22, 0), M(s < 0 ? '#FF4B40' : '#3BE06A', { glow: true }), s * 8.8, 15.2, 18.6, { noOutline: true }));
    const nb = new THREE.Mesh(G.plane(10, 1.4), new THREE.MeshBasicMaterial({ map: nameTex('ISLAND STAR', '#1F2D4A', W) })); nb.position.set(s * 8.12, 3.6, 28); nb.rotation.y = s * Math.PI / 2; nb.userData.dynamic = true; nb.userData.noOutline = true; g.add(nb);
  }
  g.add(boxB(17.4, 0.3, 1.6, W, 0, 14.9, 18.6), mesh(G.box(12.6, 0.9, 0.1), GL(), 0, 13.9, 17.5, { noOutline: true }));
  g.add(cyl(0.18, 0.22, 7, MT, 0, 17.4, 12, { seg: 6 }), boxB(3.2, 0.2, 0.4, W, 0, 23.2, 12), mesh(G.sph(0.2, 0), M('#FFFFFF', { glow: true }), 0, 24.6, 12, { noOutline: true }));
  g.add(cyl(2.27, 2.27, 0.5, '#F2C06B', 0, 21.4, -14, { seg: 14, noOutline: true }), cyl(2.3, 2.3, 0.3, W, 0, 22.2, -14, { seg: 14, noOutline: true }));
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 4; g.add(mesh(G.box(1.1, 0.25, 0.9), '#E2574C', 3.6 + Math.cos(a) * 1.6, 17.6 + (28 - i) * 0.16, -2 + Math.sin(a) * 1.6, { ry: -a, noOutline: true })); }
  g.add(cyl(0.12, 0.12, 4.6, MT, 3.6, 17.4, -2, { seg: 5, noOutline: true }));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.add(boxB(0.7, 0.18, 1.7, i % 2 ? '#F2C06B' : W, s * 3.4, 17.5, 2.2 + i * 1.6, { noOutline: true }));
  for (let i = 0; i < 4; i++) g.add(cyl(0.05, 0.05, 1.4, MT, -3 + i * 2, 17.5, 11.4, { seg: 4, noOutline: true }), mesh(G.cone(0.9, 0.4, 8), i % 2 ? '#E2574C' : '#3D7FD9', -3 + i * 2, 19, 11.4, { noOutline: true }));
  return finish(g);
}
export function tugboat() { const g = new THREE.Group(); g.add(hullShape(7, 3.4, 1.8, '#E2574C'), boxB(2.4, 1.8, 2.6, W, 0, 1.1, 0), mesh(G.roof(2.6, 0.5, 2.8), DK, 0, 2.9, 0), cyl(0.35, 0.4, 1.5, DK, 0, 2.9, -1.2, { seg: 8 })); for (const s of [-1, 1]) g.add(mesh(G.torus(0.3, 0.12, 6, 10), DK, s * 1.75, 0.9, 0, { ry: Math.PI / 2, noOutline: true })); return finish(g); }

// ---------- air (completely rebuilt multi-part airliner & bush prop plane) ----------
export function airliner(livery = '#3D7FD9') {
  const g = new THREE.Group();
  const silver = '#C8D1DB';
  // Fuselage main barrel + tapered radome nose + sculpted APU tail cone
  const barrel = new THREE.CylinderGeometry(1.78, 1.78, 22, 18); barrel.rotateX(Math.PI / 2); g.add(mesh(barrel, W, 0, 0, -0.5));
  const noseDome = new THREE.SphereGeometry(1.78, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2); noseDome.rotateX(Math.PI / 2); noseDome.scale(1, 0.92, 2.35); g.add(mesh(noseDome, W, 0, -0.08, 10.5));
  const tailCone = new THREE.CylinderGeometry(1.78, 0.45, 7.5, 16); tailCone.rotateX(Math.PI / 2); g.add(mesh(tailCone, W, 0, 0.28, -15.2));
  g.add(
    // Cockpit anti-glare mask + 6-pane wraparound flight deck windshield + dual wipers + pitot probes
    mesh(G.box(2.05, 0.54, 0.14), GL(), 0, 0.72, 13.05, { rx: -0.52, noOutline: true }),
    mesh(G.box(0.08, 0.56, 0.16), DK, 0, 0.72, 13.08, { rx: -0.52, noOutline: true }),
    boxB(0.04, 0.34, 0.05, DK, -0.52, 0.72, 13.14, { rz: 0.25, noOutline: true }),
    boxB(0.04, 0.34, 0.05, DK, 0.52, 0.72, 13.14, { rz: -0.25, noOutline: true }),
    mesh(G.box(0.86, 0.44, 0.12), GL(), -1.18, 0.68, 12.4, { ry: -0.68, rx: -0.22, noOutline: true }),
    mesh(G.box(0.86, 0.44, 0.12), GL(), 1.18, 0.68, 12.4, { ry: 0.68, rx: -0.22, noOutline: true }),
    boxB(3.48, 0.42, 22.8, livery, 0, -0.48, -0.8, { noOutline: true }), // livery cheatline
    boxB(2.4, 0.7, 11.5, '#D8DEE6', 0, -1.9, 0.2), // wing-box belly fairing
    mesh(G.sph(0.55, 1), W, 0, 1.82, 2.5, { s: [0.85, 0.35, 1.9] }), // SATCOM radome hump
    cyl(0.03, 0.05, 1.1, MT, 0, 1.8, -5.2, { seg: 5 }), // dorsal VHF blade
    cyl(0.025, 0.04, 0.7, MT, 0, -1.95, 7.2, { seg: 5, noOutline: true }), // belly UHF blade
    mesh(G.cyl(0.45, 0.3, 0.8, 10), DK, 0, 0.45, -19.2, { rx: Math.PI / 2 }), // APU exhaust
    mesh(G.sph(0.18, 0), M('#FF3B30', { glow: true }), 0, 2.02, -1.2, { noOutline: true }), // dorsal strobe
    mesh(G.sph(0.16, 0), M('#FF3B30', { glow: true }), 0, -2.02, -1.2, { noOutline: true }), // ventral strobe
  );
  // Twin nose pitot probes & wing-root landing lights
  for (const s of [-1, 1]) {
    g.add(boxB(0.18, 0.05, 0.36, silver, s * 1.48, -0.22, 12.6, { noOutline: true }),
      mesh(G.sph(0.16, 0), M('#FFF2B8', { emissive: '#FFE490', emissiveIntensity: 0.9 }), s * 2.2, -0.58, 3.25, { noOutline: true }));
  }
  // Passenger cabin illuminated windows + doors fore & aft + overwing emergency exits
  for (let i = 0; i < 18; i++) for (const s of [-1, 1]) g.add(mesh(G.box(0.06, 0.34, 0.28), GL(), s * 1.76, 0.42, -9.8 + i * 1.15, { noOutline: true }));
  for (const dz of [9.6, -10.8]) for (const s of [-1, 1]) g.add(mesh(G.box(0.08, 1.45, 0.76), '#DDE3E8', s * 1.75, 0.08, dz, { noOutline: true }), mesh(G.box(0.09, 0.3, 0.2), GL(), s * 1.76, 0.45, dz, { noOutline: true }));
  for (const dz of [-0.6, 0.6]) for (const s of [-1, 1]) g.add(mesh(G.box(0.08, 0.95, 0.52), '#DDE3E8', s * 1.76, 0.22, dz, { noOutline: true }));
  // Swept supercritical wings, slats, flap-track canoes, winglets & high-bypass turbofans
  const wingPts = [[0, 2.9], [17.8, -3.6], [17.8, -4.9], [0, -2.7]];
  for (const mir of [false, true]) {
    const sx = mir ? -1 : 1;
    const wg = extr(wingPts, 0.38, mir); wg.rotateX(Math.PI / 2); g.add(mesh(wg, '#E4E9EE', sx * 1.15, -0.45, 0.3));
    g.add(mesh(G.box(0.24, 2.2, 1.35), livery, sx * 18.8, 0.58, -4.15, { rz: sx * -0.25, rx: -0.34 })); // scimitar winglet
    for (const fx of [4.2, 8.6, 12.8, 15.8]) g.add(mesh(G.cone(0.2, 2.4, 8), silver, sx * fx, -0.84, -2.1 - fx * 0.19, { rx: -Math.PI / 2, noOutline: true }));
    // Twin underwing turbofan engines with silver intake lip, fan disc, radial blades, nose spinner & core nozzle
    const ex = sx * 6.6;
    g.add(
      boxB(0.34, 1.05, 3.1, '#B3BAC2', ex, -1.15, 0.7),
      cyl(1.02, 0.96, 3.8, W, ex, -1.9, 1.3, { rx: Math.PI / 2, seg: 16 }),
      cyl(1.02, 1.02, 0.42, livery, ex, -1.9, 0.3, { rx: Math.PI / 2, seg: 16, noOutline: true }),
      cyl(1.04, 1.04, 0.38, silver, ex, -1.9, 3.22, { rx: Math.PI / 2, seg: 16 }),
      boxB(0.08, 0.45, 0.9, silver, ex + sx * 1.06, -1.9, 1.2, { rz: sx * -0.4, noOutline: true }), // nacelle vortex chine
      cyl(0.84, 0.84, 0.14, DK, ex, -1.9, 3.16, { rx: Math.PI / 2, seg: 14, noOutline: true }),
      mesh(G.cone(0.28, 0.65, 10), W, ex, -1.9, 3.35, { rx: Math.PI / 2, noOutline: true }),
      cyl(0.68, 0.44, 1.1, DK, ex, -1.9, -1.0, { rx: Math.PI / 2, seg: 12 }),
    );
  }
  const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(-4.8, 0); fin.lineTo(-7.2, 7.2); fin.lineTo(-4.2, 7.2); fin.closePath();
  const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.34, bevelEnabled: false }); fg.rotateY(-Math.PI / 2); g.add(mesh(fg, livery, 0.17, 0.72, -10.8));
  for (const mir of [false, true]) { const tg = extr([[0, 1.1], [5.8, -1.6], [5.8, -2.7], [0, -1.6]], 0.26, mir); tg.rotateX(Math.PI / 2); g.add(mesh(tg, '#E4E9EE', mir ? -0.95 : 0.95, 0.55, -14.8)); }
  // 4-wheel bogie main gear + twin nose gear with hydraulic struts
  const gear = new THREE.Group(); gear.name = 'gear';
  for (const [x, z, main] of [[0, 10.6, false], [-2.8, -1.2, true], [2.8, -1.2, true]]) {
    gear.add(boxB(0.24, 1.65, 0.24, silver, x, -3.15, z), boxB(0.36, 0.42, 0.1, '#B3BAC2', x, -2.4, z + 0.24));
    const axles = main ? [-0.45, 0.45] : [0];
    for (const az of axles) for (const wx of [-0.36, 0.36]) gear.add(cyl(main ? 0.5 : 0.4, main ? 0.5 : 0.4, 0.28, DK, x + wx, -3.3, z + az, { rz: Math.PI / 2, seg: 12 }), cyl(0.24, 0.24, 0.3, silver, x + wx, -3.3, z + az, { rz: Math.PI / 2, seg: 10, noOutline: true }));
  }
  g.add(gear);
  const blinkR = mesh(G.sph(0.28, 0), M('#FF4B40', { emissive: '#FF3B30', emissiveIntensity: 1.5 }), 18.8, 1.1, -4.15, { noOutline: true }), blinkG = mesh(G.sph(0.28, 0), M('#3BE06A', { emissive: '#2BD05A', emissiveIntensity: 1.5 }), -18.8, 1.1, -4.15, { noOutline: true });
  blinkR.userData.dynamic = blinkG.userData.dynamic = true; blinkR.userData.blink = blinkG.userData.blink = true; g.add(blinkR, blinkG);
  const out = finish(g); out.userData.gear = gear; return out;
}
export function propPlane(color = '#E2574C') {
  const g = new THREE.Group();
  const silver = '#C8D1DB';
  // Sculpted fuselage barrel + tapered tail boom + vented nose cowling + exhaust stacks
  const cabin = new THREE.CylinderGeometry(0.86, 0.72, 3.6, 12); cabin.rotateX(Math.PI / 2); g.add(mesh(cabin, color, 0, 0.05, 0.9));
  const tailBoom = new THREE.CylinderGeometry(0.72, 0.26, 4.0, 12); tailBoom.rotateX(Math.PI / 2); g.add(mesh(tailBoom, W, 0, 0.14, -2.85));
  g.add(
    // Swept dorsal high wing with trim stripes, flaps & airfoil wingtips
    boxB(12.2, 0.22, 2.05, W, 0, 0.78, 0.8), boxB(12.3, 0.09, 0.34, color, 0, 0.86, -0.05, { noOutline: true }),
    mesh(G.sph(0.45, 1), color, -6.2, 0.86, 0.8, { s: [0.9, 0.3, 2.3] }),
    mesh(G.sph(0.45, 1), color, 6.2, 0.86, 0.8, { s: [0.9, 0.3, 2.3] }),
    // Horizontal stabilizer + elevator & swept vertical fin + rudder
    boxB(4.6, 0.14, 1.2, W, 0, 0.28, -4.45), boxB(4.6, 0.06, 0.25, color, 0, 0.32, -4.98, { noOutline: true }),
    boxB(0.16, 2.0, 1.35, color, 0, 0.28, -4.4, { rx: -0.18 }),
    // Wraparound cockpit glass canopy + mullions + twin seats, yokes & instrument panel
    mesh(G.box(1.42, 0.68, 1.65), GL(), 0, 0.65, 1.2, { noOutline: true }),
    boxB(0.08, 0.7, 0.08, DK, 0, 0.65, 2.0, { rx: -0.25, noOutline: true }),
    boxB(1.12, 0.42, 0.45, DK, 0, 0.38, 1.35, { noOutline: true }),
    boxB(0.36, 0.45, 0.18, DK, -0.32, 0.56, 0.7, { noOutline: true }), // pilot seat
    boxB(0.36, 0.45, 0.18, DK, 0.32, 0.56, 0.7, { noOutline: true }),  // copilot seat
    mesh(G.box(0.88, 0.14, 0.04), M('#7EE8FF', { emissive: '#38B8E0', emissiveIntensity: 0.65 }), 0, 0.62, 1.15, { noOutline: true }), // avionics strip
    // Radially vented engine cowling + cooling gills + twin landing lights + radio mast
    cyl(0.62, 0.82, 1.35, silver, 0, 0.02, 3.35, { rx: Math.PI / 2, seg: 12 }),
    cyl(0.66, 0.66, 0.22, DK, 0, 0.02, 3.92, { rx: Math.PI / 2, seg: 12, noOutline: true }),
    boxB(1.38, 0.18, 0.36, DK, 0, -0.22, 3.05, { noOutline: true }), // cowl cooling louver
    mesh(G.sph(0.11, 0), M('#FFF2B8', { emissive: '#FFE490', emissiveIntensity: 0.9 }), -0.34, -0.26, 3.88, { noOutline: true }),
    mesh(G.sph(0.11, 0), M('#FFF2B8', { emissive: '#FFE490', emissiveIntensity: 0.9 }), 0.34, -0.26, 3.88, { noOutline: true }),
    cyl(0.03, 0.03, 0.9, MT, 0, 1.05, -0.8, { seg: 5, noOutline: true }),
    boxB(0.04, 0.16, 0.32, MT, -3.1, 0.62, 1.65, { noOutline: true }), // wing pitot tube
    boxB(0.28, 0.14, 0.22, color, 0, 0.98, -4.65, { noOutline: true }), // rudder beacon housing
    mesh(G.sph(0.09, 0), M('#FF3B30', { glow: true }), 0, 1.08, -4.65, { noOutline: true }),
  );
  // 3-blade tapered propeller + polished spinner cone
  const prop = new THREE.Group(); prop.position.set(0, 0.02, 4.18);
  for (let i = 0; i < 3; i++) {
    const bl = mesh(G.box(0.18, 1.55, 0.06), DK, 0, 0, 0, { noOutline: true });
    bl.rotation.z = i * (Math.PI * 2 / 3); bl.position.set(-Math.sin(bl.rotation.z) * 0.72, Math.cos(bl.rotation.z) * 0.72, 0);
    prop.add(bl);
  }
  prop.add(mesh(G.cone(0.32, 0.68, 12), silver, 0, 0, 0.24, { rx: Math.PI / 2 }));
  prop.userData.dynamic = true; prop.name = 'prop'; g.add(prop);
  for (const s of [-1, 1]) g.add(
    mesh(G.cyl(0.05, 0.05, 2.8, 6), silver, s * 2.2, -0.05, 0.8, { rz: s * -0.58, noOutline: true }), // wing struts
    cyl(0.06, 0.06, 0.9, silver, s * 0.45, -0.45, 2.8, { rx: Math.PI / 2, seg: 6, noOutline: true }), // exhaust stacks
    // Aerodynamic wheel pants + oleo main gear + nav lights
    boxB(0.12, 1.2, 0.14, DK, s * 1.15, -1.65, 1.25),
    mesh(G.sph(0.32, 1), color, s * 1.15, -1.68, 1.25, { s: [0.55, 0.7, 1.45] }),
    cyl(0.32, 0.32, 0.22, DK, s * 1.15, -1.78, 1.25, { rz: Math.PI / 2, seg: 10 }),
    mesh(G.sph(0.11, 0), M(s < 0 ? '#FF4B40' : '#3BE06A', { glow: true }), s * 6.2, 0.88, 0.8, { noOutline: true }),
  );
  g.add(boxB(0.08, 0.55, 0.12, silver, 0, -0.55, -4.4), cyl(0.18, 0.18, 0.14, DK, 0, -0.82, -4.45, { rz: Math.PI / 2, seg: 8 }));
  const out = finish(g); out.userData.prop = prop; return out;
}

// ---------- ground vehicles (city car, police cruiser, ambulance) ----------
export function cityCar(color = '#3D7FD9') {
  const g = new THREE.Group();
  g.add(
    boxB(1.96, 0.62, 4.2, color, 0, 0.34, 0),
    boxB(1.74, 0.56, 2.1, color, 0, 0.96, -0.15),
    mesh(G.box(1.56, 0.48, 0.12), GL(), 0, 1.24, 0.95, { rx: -0.45, noOutline: true }),
    mesh(G.box(1.52, 0.42, 0.12), GL(), 0, 1.24, -1.25, { rx: 0.48, noOutline: true }),
    mesh(G.box(1.78, 0.44, 1.45), GL(), 0, 1.22, -0.15, { noOutline: true }),
    boxB(2.02, 0.16, 0.22, DK, 0, 0.28, 2.08), boxB(2.02, 0.16, 0.22, DK, 0, 0.28, -2.08), // bumpers
    boxB(1.1, 0.22, 0.08, DK, 0, 0.46, 2.12, { noOutline: true }), // grille
  );
  for (const s of [-1, 1]) {
    g.add(
      mesh(G.box(0.28, 0.16, 0.08), M('#FFF6CC', { glow: true }), s * 0.68, 0.66, 2.12, { noOutline: true }),
      mesh(G.box(0.28, 0.16, 0.08), M('#FF4B40', { glow: true }), s * 0.68, 0.66, -2.12, { noOutline: true }),
      boxB(0.18, 0.12, 0.1, color, s * 1.02, 1.04, 0.72), // mirrors
    );
    for (const wz of [-1.28, 1.28]) g.add(cyl(0.36, 0.36, 0.24, DK, s * 0.96, 0.16, wz, { rz: Math.PI / 2, seg: 12 }), cyl(0.2, 0.2, 0.26, '#D8DEE6', s * 0.96, 0.16, wz, { rz: Math.PI / 2, seg: 10, noOutline: true }));
  }
  return finish(g);
}
export function policeCruiser() {
  const g = new THREE.Group();
  g.add(
    boxB(2.02, 0.64, 4.4, '#1F2630', 0, 0.34, 0),
    boxB(1.8, 0.58, 2.2, W, 0, 0.98, -0.15),
    boxB(2.06, 0.58, 1.55, W, 0, 0.37, -0.15, { noOutline: true }), // white patrol doors
    mesh(G.box(1.62, 0.48, 0.12), GL(), 0, 1.26, 1.0, { rx: -0.45, noOutline: true }),
    mesh(G.box(1.84, 0.44, 1.55), GL(), 0, 1.24, -0.15, { noOutline: true }),
    boxB(1.5, 0.36, 0.25, '#2E3440', 0, 0.38, 2.26), // push bar
    boxB(1.3, 0.14, 0.28, DK, 0, 1.58, -0.1),
    mesh(G.box(0.55, 0.16, 0.24), M('#3D7FD9', { glow: true }), -0.34, 1.72, -0.1, { noOutline: true }),
    mesh(G.box(0.55, 0.16, 0.24), M('#FF3B30', { glow: true }), 0.34, 1.72, -0.1, { noOutline: true }),
  );
  for (const s of [-1, 1]) {
    g.add(mesh(G.box(0.28, 0.16, 0.08), M('#FFF6CC', { glow: true }), s * 0.7, 0.68, 2.22, { noOutline: true }), mesh(G.box(0.28, 0.16, 0.08), M('#FF4B40', { glow: true }), s * 0.7, 0.68, -2.22, { noOutline: true }));
    for (const wz of [-1.32, 1.32]) g.add(cyl(0.37, 0.37, 0.26, DK, s * 0.98, 0.16, wz, { rz: Math.PI / 2, seg: 12 }), cyl(0.2, 0.2, 0.28, '#D8DEE6', s * 0.98, 0.16, wz, { rz: Math.PI / 2, seg: 10, noOutline: true }));
  }
  return finish(g);
}
export function ambulance() {
  const g = new THREE.Group();
  g.add(
    boxB(2.15, 0.68, 1.9, W, 0, 0.36, 1.45),
    boxB(1.98, 0.62, 1.45, W, 0, 1.04, 1.25),
    mesh(G.box(1.8, 0.54, 0.12), GL(), 0, 1.36, 2.02, { rx: -0.35, noOutline: true }),
    // medical patient box + red stripe + star of life / cross
    boxB(2.3, 1.76, 3.2, W, 0, 0.36, -0.95),
    boxB(2.34, 0.24, 3.24, '#E2574C', 0, 0.92, -0.95, { noOutline: true }),
    boxB(2.34, 0.12, 3.24, '#3D7FD9', 0, 0.78, -0.95, { noOutline: true }),
    // lightbar front & rear
    mesh(G.box(0.7, 0.18, 0.26), M('#FF3B30', { glow: true }), -0.45, 2.22, 0.45, { noOutline: true }),
    mesh(G.box(0.7, 0.18, 0.26), M('#FFFFFF', { glow: true }), 0, 2.22, 0.45, { noOutline: true }),
    mesh(G.box(0.7, 0.18, 0.26), M('#FF3B30', { glow: true }), 0.45, 2.22, 0.45, { noOutline: true }),
  );
  for (const s of [-1, 1]) {
    g.add(
      boxB(0.06, 0.72, 0.22, '#E2574C', s * 1.17, 1.25, -0.95, { noOutline: true }),
      boxB(0.06, 0.22, 0.72, '#E2574C', s * 1.17, 1.5, -0.95, { noOutline: true }),
      mesh(G.box(0.3, 0.18, 0.08), M('#FFF6CC', { glow: true }), s * 0.74, 0.72, 2.42, { noOutline: true }),
    );
    for (const wz of [-1.75, 1.45]) g.add(cyl(0.4, 0.4, 0.28, DK, s * 1.08, 0.18, wz, { rz: Math.PI / 2, seg: 12 }), cyl(0.22, 0.22, 0.3, '#D8DEE6', s * 1.08, 0.18, wz, { rz: Math.PI / 2, seg: 10, noOutline: true }));
  }
  return finish(g);
}
/** Banner towed by a plane: our own text. */
export function banner(text = 'VIBE TRIBE · OPEN A ROOM') {
  const tex = canvasTex(1024, 128, (ctx) => { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, 1024, 128); ctx.strokeStyle = '#1F2630'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, 1016, 120); let px = 12; while (measure(text, px) > 960) px--; drawPixelText(ctx, text, (1024 - measure(text, px)) / 2, (128 - 7 * px) / 2, px, { color: '#1F2630', shadow: '#7EE04A' }); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(24, 3, 12, 1), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); m.rotation.y = Math.PI / 2; m.userData.dynamic = true; return m;
}
/** Hot air balloon: teardrop envelope of 16 scalloped gores in one of three patterns, inner burner glow
 *  (visible at night), skirt, crown ring, wicker basket with leather rim, burner rig, tanks, cables, sandbags. */
export function balloon(colors = ['#E2574C', '#F2C06B']) {
  const g = new THREE.Group(), GORES = 16, SUB = 3, BANDS = 22, H = 12, MOUTH = 4.6;
  const prof = (t) => t > 0.6 ? 5.2 * Math.sqrt(Math.max(0, 1 - ((t - 0.6) / 0.4) ** 2)) : 1.25 + 3.95 * Math.pow(Math.sin(t / 0.6 * Math.PI / 2), 1.25);
  const seed = (colors.join('').charCodeAt(1) + colors.join('').length) % 3, third = seed === 2 ? '#F4F1EA' : colors[0];
  const pat = (gi, bi) => seed === 0 ? gi % 2 : seed === 1 ? (bi > 8 && bi < 15 ? 2 + ((gi + (bi > 11 ? 1 : 0)) % 2) : gi % 2) : ((gi + Math.floor(bi / 4)) % 2) * (bi > 5 ? 1 : 0) + (bi <= 5 ? 2 : 0);
  const cols = [colors[0], colors[1], third, seed === 1 ? '#1F2630' : colors[1]];
  const buckets = cols.map(() => ({ p: [], n: [] }));
  const pt = (gi, si, bi) => { const t = bi / BANDS, a = (gi + si / SUB) / GORES * Math.PI * 2, scal = 1 + 0.035 * Math.sin(si / SUB * Math.PI) * Math.sin(t * Math.PI), r = prof(t) * scal, y = MOUTH + t * H;
    const e = 0.002, dr = (prof(Math.min(1, t + e)) - prof(Math.max(0, t - e))) / (2 * e), dy = H; const L = Math.hypot(dy, dr) || 1; const nx = dy / L, ny = -dr / L;
    return [Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a) * nx, ny, Math.sin(a) * nx]; };
  for (let gi = 0; gi < GORES; gi++) for (let bi = 0; bi < BANDS; bi++) for (let si = 0; si < SUB; si++) {
    const A = pt(gi, si, bi), B = pt(gi, si + 1, bi), C2 = pt(gi, si, bi + 1), D = pt(gi, si + 1, bi + 1), bk = buckets[pat(gi, bi)];
    for (const v of [A, C2, B, B, C2, D]) { bk.p.push(v[0], v[1], v[2]); bk.n.push(v[3], v[4], v[5]); }
  }
  buckets.forEach((bk, i) => { if (!bk.p.length) return; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(bk.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(bk.n, 3)); const m = new THREE.Mesh(geo, M(cols[i], { side: THREE.DoubleSide })); m.castShadow = true; m.userData.noOutline = true; g.add(m); });
  { const lp = []; for (let i = 0; i <= 24; i++) { const t = i / 24; lp.push(new THREE.Vector2(prof(t) + 0.07, MOUTH + t * H + (i === 24 ? 0.07 : 0))); } const sh = new THREE.Mesh(new THREE.LatheGeometry(lp, 32), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })); sh.userData.noOutline = true; g.add(sh); }
  // load tapes along the gore seams + crown ring + skirt
  for (let gi = 0; gi < GORES; gi++) { const pts = []; for (let bi = 0; bi <= BANDS; bi += 2) { const v = pt(gi, 0, bi); pts.push(new THREE.Vector3(v[0] * 1.004, v[1], v[2] * 1.004)); } g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.035, 3), DK, 0, 0, 0, { noOutline: true, noShadow: true })); }
  g.add(mesh(G.torus(0.55, 0.12, 6, 16), DK, 0, MOUTH + H - 0.02, 0, { rx: Math.PI / 2 }));
  const skirt = new THREE.CylinderGeometry(1.3, 1.05, 1.3, 16, 1, true); g.add(mesh(skirt, M(colors[1], { side: THREE.DoubleSide }), 0, MOUTH - 0.6, 0, { noOutline: true }));
  // inner glow lit by the burner
  const glowM = new THREE.MeshBasicMaterial({ color: '#FFB25A', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide });
  const glow = new THREE.Mesh(new THREE.SphereGeometry(4.6, 18, 12), glowM); glow.position.y = MOUTH + 5.5; glow.scale.set(1, 1.25, 1); glow.userData.dynamic = true; glow.userData.noOutline = true; g.add(glow);
  // cables from basket corners to the mouth
  const cable = (x0, y0, z0, x1, y1, z1) => { const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), L = a.distanceTo(b); const m = mesh(G.cyl(0.025, 0.025, L, 4), DK, 0, 0, 0, { noOutline: true, noShadow: true }); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); g.add(m); };
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8, cx = Math.sign(Math.cos(a)) * 0.78, cz = Math.sign(Math.sin(a)) * 0.78; cable(cx, 1.15, cz, Math.cos(a) * 1.05, MOUTH - 1.2, Math.sin(a) * 1.05); }
  // wicker basket: woven bands, corner posts, padded leather rim
  const wick = ['#B5844F', '#9C6C3C'];
  for (let i = 0; i < 5; i++) g.add(boxB(1.62 - (i % 2) * 0.02, 0.22, 1.62 - (i % 2) * 0.02, wick[i % 2], 0, i * 0.22, 0, { noOutline: i > 0 }));
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) g.add(cyl(0.07, 0.07, 1.25, '#6E4B2E', x, 0, z, { seg: 6 }));
  for (const [w, d, x, z] of [[1.8, 0.16, 0, 0.82], [1.8, 0.16, 0, -0.82], [0.16, 1.8, 0.82, 0], [0.16, 1.8, -0.82, 0]]) g.add(boxB(w, 0.16, d, '#5A3A26', x, 1.1, z));
  // burner rig + twin burners + coils
  for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) cable(x, 1.2, z, x * 0.45, 2.35, z * 0.45);
  g.add(boxB(0.75, 0.08, 0.75, MT, 0, 2.3, 0)); for (const s of [-1, 1]) g.add(cyl(0.17, 0.2, 0.4, '#C9D1D8', s * 0.18, 2.38, 0, { seg: 10 }), mesh(G.torus(0.2, 0.04, 5, 12), '#8D969E', s * 0.18, 2.62, 0, { rx: Math.PI / 2, noOutline: true }));
  for (const s of [-1, 1]) g.add(cyl(0.22, 0.22, 0.9, s > 0 ? '#3D7FD9' : '#E2574C', s * 0.45, 0.15, -0.45, { seg: 10 }));
  for (let i = 0; i < 6; i++) { const side = i % 4, k = (Math.floor(i / 4) * 2 - 1) * 0.35; const x = side === 0 ? 0.9 : side === 1 ? -0.9 : k, z = side === 2 ? 0.9 : side === 3 ? -0.9 : k; g.add(mesh(G.sph(0.14, 0), '#C8B48A', x, 0.65, z, { s: [1, 1.3, 1], noOutline: true })); }
  const flame = mesh(G.cone(0.32, 1.3, 10), M('#FFC45A', { emissive: '#FF8A2A', emissiveIntensity: 2.4 }), 0, 3.25, 0, { noOutline: true, noShadow: true }); flame.userData.dynamic = true; g.add(flame);
  const core = mesh(G.cone(0.15, 0.8, 8), M('#BFE6FF', { glow: true }), 0, -0.15, 0, { noOutline: true, noShadow: true }); flame.add(core);
  flame.onBeforeRender = () => { const k = Math.max(0, Math.min(1, (flame.scale.x - 0.55) / 0.8)); glowM.opacity = 0.06 + k * 0.32; };
  const out = finish(g); out.userData.flame = flame; out.userData.glow = glow; return out;
}export function seagull() {
  const g = new THREE.Group(); const m = M(W), d = M('#8A939C');
  const body = new THREE.Mesh(G.sph(0.22, 0), m); body.scale.set(0.8, 0.7, 1.6); g.add(body);
  const wl = new THREE.Group(), wr = new THREE.Group(); wl.add(new THREE.Mesh(G.box(0.9, 0.04, 0.32), d).translateX(-0.45)); wr.add(new THREE.Mesh(G.box(0.9, 0.04, 0.32), d).translateX(0.45)); g.add(wl, wr);
  g.userData = { wl, wr }; return g;
}
