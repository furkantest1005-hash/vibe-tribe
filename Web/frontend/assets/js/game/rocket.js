// TRIBE-1: an original heavy rocket (two stages, four strap-on boosters, crew capsule with escape tower),
// its lattice launch gantry and the pad. Authored at the pad deck (y = 0), ~50 m tall.
import * as THREE from 'three';
import { M, G, mesh, boxB, cyl, INK, mergeRigid, addShell, canvasTex } from './toon.js';
import { drawPixelText, measure } from './pixelfont.js';

const WH = '#F4F1EA', BK = '#22272F', GOLD = '#E8B44C', STEEL = '#9AA3AD', RED = '#E2574C';
const lettering = (text, w = 256, h = 1024) => canvasTex(w, h, (ctx) => { ctx.clearRect(0, 0, w, h); const px = 22; let y = 40; for (const ch of text) { drawPixelText(ctx, ch, (w - measure(ch, px)) / 2, y, px, { color: '#1F2630', shadow: null }); y += 9 * px; } });

function bell(r, h) { const g = new THREE.CylinderGeometry(r * 0.35, r, h, 16, 1, true); return mesh(g, M('#3A3F48', { side: THREE.DoubleSide }), 0, 0, 0, { noOutline: true }); }
function partial(r, h, a0, len, color, y) { return mesh(new THREE.CylinderGeometry(r, r, h, 24, 1, false, a0, len), color, 0, y + h / 2, 0); }

/** The flight vehicle. userData: { flames: [Group] (engine plumes), capsule (Group), stage1 (Group), boosters (Group[]) } */
export function makeRocket() {
  const root = new THREE.Group(), stage1 = new THREE.Group(), upper = new THREE.Group(); root.add(stage1, upper);
  const R = 3;
  // ---- stage 1 ----
  stage1.add(cyl(R, R, 22, WH, 0, 1.6, 0, { seg: 32 }));
  for (const [y, a] of [[4, 0], [4, Math.PI], [16, Math.PI / 2], [16, Math.PI * 1.5]]) stage1.add(partial(R + 0.03, 3, a, Math.PI / 2, BK, y));
  stage1.add(cyl(R + 0.06, R + 0.06, 0.7, GOLD, 0, 11.6, 0, { seg: 32 }), cyl(R + 0.08, R + 0.08, 0.3, BK, 0, 1.6, 0, { seg: 32 }));
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; stage1.add(mesh(G.box(0.12, 21.6, 0.12), '#D8D3CA', Math.cos(a) * (R + 0.04), 12.6, Math.sin(a) * (R + 0.04), { noOutline: true })); }
  const name = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 6.4), new THREE.MeshBasicMaterial({ map: lettering('TRIBE'), transparent: true })); name.position.set(0, 9.5, R + 0.08); name.userData.noOutline = true; stage1.add(name);
  const flagC = canvasTex(128, 80, (ctx) => { ctx.fillStyle = '#7EE04A'; ctx.fillRect(0, 0, 128, 80); ctx.fillStyle = '#1F2630'; ctx.beginPath(); ctx.moveTo(30, 14); ctx.lineTo(64, 66); ctx.lineTo(98, 14); ctx.lineTo(84, 14); ctx.lineTo(64, 46); ctx.lineTo(44, 14); ctx.fill(); });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.25), new THREE.MeshBasicMaterial({ map: flagC })); flag.position.set(0, 18.4, R + 0.08); flag.userData.noOutline = true; stage1.add(flag);
  stage1.add(cyl(R + 0.25, R + 0.25, 0.5, '#5D6672', 0, 0.9, 0, { seg: 24 }), cyl(R * 0.9, R + 0.2, 0.8, '#3A3F48', 0, 0.2, 0, { seg: 24 }));
  const flames = [];
  const plume = (x, z, r, h) => { const f = new THREE.Group(); f.position.set(x, -0.6, z); const o = mesh(G.cone(r * 1.2, h, 14), M('#FFB648', { glow: true, transparent: true, opacity: 0.85 }), 0, -h / 2, 0, { rx: Math.PI, noOutline: true, noShadow: true }); const c = mesh(G.cone(r * 0.6, h * 0.55, 12), M('#FFF6D8', { glow: true }), 0, -h * 0.27, 0, { rx: Math.PI, noOutline: true, noShadow: true }); f.add(o, c); f.visible = false; f.userData.dynamic = true; flames.push(f); return f; };
  for (const [x, z] of [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) { const b = bell(0.85, 1.7); b.position.set(x, -0.05, z); stage1.add(b); stage1.add(plume(x, z, 0.75, 9)); }
  // ---- four strap-on boosters ----
  const boosters = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4, bx = Math.cos(a) * 4.35, bz = Math.sin(a) * 4.35, b = new THREE.Group(); b.position.set(bx, 0, bz);
    b.add(cyl(1.3, 1.3, 16, WH, 0, 1.2, 0, { seg: 18 }), mesh(G.cone(1.3, 3.6, 18), WH, 0, 19, 0), cyl(1.33, 1.33, 0.5, BK, 0, 13, 0, { seg: 18 }), cyl(1.33, 1.33, 0.5, RED, 0, 15.5, 0, { seg: 18 }));
    const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(1.9, -0.3); fin.lineTo(1.9, 1.6); fin.lineTo(0, 4); const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.14, bevelEnabled: false }); fg.translate(1.1, 0, -0.07); const fm = mesh(fg, RED, 0, 1.4, 0, { ry: -a }); b.add(fm);
    const bb = bell(0.6, 1.2); bb.position.y = 0.6; b.add(bb); b.add(plume(0, 0, 0.55, 7)); b.children[b.children.length - 1].position.y = 0;
    for (const y of [3, 15]) { const st = mesh(G.box(1.4, 0.25, 0.25), STEEL, -Math.cos(a) * 0.9, y, -Math.sin(a) * 0.9, { ry: -a, noOutline: true }); b.add(st); }
    stage1.add(b); boosters.push(b);
  }
  // ---- interstage + stage 2 ----
  upper.add(cyl(R, R + 0.02, 1.4, BK, 0, 23.6, 0, { seg: 32 }), cyl(R, R, 10, WH, 0, 25, 0, { seg: 32 }), cyl(R + 0.05, R + 0.05, 0.4, GOLD, 0, 30, 0, { seg: 32 }));
  for (const a of [0, Math.PI]) upper.add(partial(R + 0.03, 2, a + Math.PI / 4, Math.PI / 2, BK, 32));
  // ---- crew capsule (windows, hatch, RCS quads) + escape tower ----
  const capsule = new THREE.Group(); capsule.position.y = 35; upper.add(capsule);
  capsule.add(cyl(R, R, 0.6, '#C9CED3', 0, 0, 0, { seg: 32 }), mesh(new THREE.CylinderGeometry(1.25, R, 5.4, 32), WH, 0, 3.3, 0));
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; const w = mesh(G.cyl(0.32, 0.32, 0.1, 14), M('#8FD3FF', { emissive: '#5AB8FF', emissiveIntensity: 0.6, night: '#9FE0FF' }), Math.cos(a) * 2.3, 2.6, Math.sin(a) * 2.3, { noOutline: true }); w.lookAt(Math.cos(a) * 10, 2.6 + 2.6, Math.sin(a) * 10); w.rotateX(Math.PI / 2); capsule.add(w); }
  capsule.add(mesh(G.box(1.1, 1.5, 0.12), '#C9CED3', 0, 2.2, 2.55, { rx: -0.33 }));
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; capsule.add(mesh(G.box(0.4, 0.4, 0.4), '#5D6672', Math.cos(a) * 2.75, 1.2, Math.sin(a) * 2.75, { noOutline: true })); }
  const tower = new THREE.Group(); tower.position.y = 6; capsule.add(tower);
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; tower.add(mesh(G.box(0.12, 4.2, 0.12), RED, Math.cos(a) * 0.55, 2.1, Math.sin(a) * 0.55, { rz: Math.cos(a) * 0.1, rx: -Math.sin(a) * 0.1, noOutline: true })); }
  tower.add(cyl(0.5, 0.5, 2.4, RED, 0, 4.2, 0, { seg: 12 }), mesh(G.cone(0.5, 1.6, 12), RED, 0, 7.4, 0), cyl(0.05, 0.05, 1.2, BK, 0, 8.2, 0, { seg: 4 }));
  // merge rigid parts per group to keep draw calls low (flames stay separate: dynamic)
  [stage1, upper, capsule, tower, ...boosters].forEach(mergeRigid); addShell(root, 0.05);
  root.traverse(o => { if (o.isMesh && o.material.side === THREE.DoubleSide) o.userData.noOutline = true; });
  root.userData = { flames, capsule, stage1, upper, boosters, dynamic: true, height: 50 };
  return root;
}

/** Lattice service tower with crew access arm, elevator car and aviation lights. */
export function makeGantry(h = 52) {
  const g = new THREE.Group(), w = 4.4, col = '#C64B3E', brace = '#A7402F';
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(boxB(0.35, h, 0.35, col, x * w / 2, 0, z * w / 2));
  for (let y = 3; y < h; y += 3) {
    for (const [x, z, ry] of [[0, -1, 0], [0, 1, 0], [-1, 0, Math.PI / 2], [1, 0, Math.PI / 2]]) {
      g.add(boxB(w, 0.22, 0.22, col, x * w / 2, y, z * w / 2, { ry, noOutline: true }));
      const d = mesh(G.box(0.14, Math.hypot(w, 3), 0.14), brace, x * w / 2, y - 1.5, z * w / 2, { ry, noOutline: true }); d.rotation.z = (y / 3) % 2 ? Math.atan2(w, 3) : -Math.atan2(w, 3); if (ry) { d.rotation.set(Math.atan2(w, 3) * ((y / 3) % 2 ? 1 : -1), 0, 0); } g.add(d);
    }
    if (y % 12 === 0) g.add(boxB(w + 1.6, 0.18, w + 1.6, '#5D6672', 0, y, 0, { noOutline: true }));
  }
  // crew access arm toward the capsule hatch (rocket sits at -x)
  const arm = new THREE.Group(); arm.position.set(-w / 2, 36.6, 0); arm.add(boxB(4.6, 0.2, 1.8, '#5D6672', -2.3, 0, 0), boxB(4.6, 2.4, 0.08, col, -2.3, 0.2, -0.9, { noOutline: true }), boxB(4.6, 2.4, 0.08, col, -2.3, 0.2, 0.9, { noOutline: true }), boxB(1.6, 2.6, 2.2, WH, -4.8, 0, 0)); g.add(arm);
  for (const y of [12, 24]) { const um = mesh(G.box(4.4, 0.3, 0.3), '#3A3F48', -w / 2 - 2.2, y, 0.8, { noOutline: true }); g.add(um); }
  g.add(cyl(0.12, 0.05, 8, STEEL, 0, h, 0, { seg: 6 }));
  const lights = [];
  for (const y of [h - 0.2, 26]) for (const [x, z] of [[-1, -1], [1, 1]]) { const l = mesh(G.sph(0.25, 0), M('#FF4B40', { emissive: '#FF3B30', emissiveIntensity: 1.6 }), x * w / 2, y + 0.4, z * w / 2, { noOutline: true }); l.userData.dynamic = true; l.userData.blink = true; g.add(l); lights.push(l); }
  const car = new THREE.Group(); car.add(boxB(2.2, 2.6, 2.2, '#F2C06B', 0, 0, 0), mesh(G.box(1.4, 1.6, 0.05), M('#BFE8F5', { emissive: '#BFE8F5', emissiveIntensity: 0.3 }), 0, 1.4, 1.11, { noOutline: true })); car.userData.dynamic = true; g.add(car);
  g.userData.car = car; g.userData.w = w; return g;
}

/** Concrete pad with a flame trench, ramp and lightning masts. Deck at y = 2. */
export function makePad() {
  const g = new THREE.Group();
  g.add(mesh(G.cyl(18, 19, 2, 8), '#C9C3B5', 0, 1, 0, { ry: Math.PI / 8 }), mesh(G.cyl(17.6, 17.6, 0.04, 8), '#B3AC9D', 0, 2.02, 0, { ry: Math.PI / 8, noOutline: true }));
  g.add(boxB(5.2, 0.05, 30, '#2E3440', 0, 2.0, 0, { noOutline: true }), boxB(40, 0.06, 0.6, '#F2C06B', 0, 2.03, 9, { noOutline: true }));
  for (let i = 0; i < 10; i++) g.add(boxB(6, 2 - i * 0.2, 1.2, '#C9C3B5', 0, 0, 18.6 + i * 1.2, { noOutline: true })); // ramp: 2.0 m at the pad edge down to 0.2 m
  for (const [x, z] of [[-14, -10], [14, -10]]) { g.add(cyl(0.4, 0.6, 30, '#9AA3AD', x, 2, z, { seg: 8 }), cyl(0.06, 0.06, 6, '#3A3F48', x, 32, z, { seg: 4 })); }
  const tank = (x, z, c) => { g.add(mesh(G.sph(3.2, 2), c, x, 5.6, z), cyl(0.25, 0.25, 2.4, '#5D6672', x - 1.8, 2, z - 1.8, { seg: 6 }), cyl(0.25, 0.25, 2.4, '#5D6672', x + 1.8, 2, z + 1.8, { seg: 6 })); };
  tank(-24, -16, WH); tank(24, -16, '#DDE3E8');
  g.add(cyl(2.4, 2.4, 6, '#DDE3E8', 26, 0, 10, { seg: 16 }), cyl(0.5, 0.5, 18, '#9AA3AD', 26, 0, 10, { seg: 8 }), mesh(G.sph(3.4, 2), '#F4F1EA', 26, 21, 10, { s: [1, 0.8, 1] }));
  return g;
}
