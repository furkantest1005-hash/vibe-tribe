// Street furniture and landmarks. Every builder returns a THREE.Group positioned at the origin (y = ground).
import * as THREE from 'three';
import { M, G, mesh, boxB, cyl, canvasTex, shade, INK, rng } from './toon.js';
import { drawPixelText, measure } from './pixelfont.js';
import * as F from './flora.js';

export const C = {
  grass: '#A9D98B', grass2: '#94CC79', path: '#E9E4D6', stone: '#C9C3B5', stone2: '#B3AC9D', asphalt: '#6E7480', curb: '#D6D1C4',
  wood: '#B98757', wood2: '#8E6440', metal: '#5D6672', dark: '#2E3440', white: '#F4F1EA', cream: '#EFE6D2', leaf: '#5FAE57', leaf2: '#4C9A4A',
  lime: '#7EE04A', teal: '#2FA394', water: '#6FD0C0', red: '#E2574C', orange: '#F29A4A', gold: '#F2C06B', blue: '#3D7FD9', sign: '#3F7BC4',
};
const grp = (...kids) => { const g = new THREE.Group(); kids.flat().filter(Boolean).forEach(k => g.add(k)); return g; };

export function lamp() {
  const head = mesh(G.box(0.5, 0.42, 0.5), M('#FFE7A8', { emissive: '#FFD27A', emissiveIntensity: 0.15, night: '#FFD27A' }), 0, 3.35, 0);
  head.userData.lampHead = true;
  return grp(cyl(0.22, 0.26, 0.3, C.dark, 0, 0, 0), cyl(0.07, 0.08, 3.1, C.dark, 0, 0.2, 0, { seg: 6 }), head, boxB(0.62, 0.12, 0.62, C.dark, 0, 3.56, 0), mesh(G.cone(0.34, 0.3, 4), C.dark, 0, 3.8, 0, { ry: Math.PI / 4 }));
}
export function bench(rot = 0) {
  const g = grp(boxB(2, 0.1, 0.6, C.wood, 0, 0.45, 0), boxB(2, 0.5, 0.1, C.wood, 0, 0.6, -0.28, { rx: -0.12 }),
    boxB(0.1, 0.45, 0.5, C.dark, -0.85, 0, 0), boxB(0.1, 0.45, 0.5, C.dark, 0.85, 0, 0), boxB(0.08, 0.55, 0.08, C.dark, -0.85, 0.5, -0.3), boxB(0.08, 0.55, 0.08, C.dark, 0.85, 0.5, -0.3));
  g.rotation.y = rot; return g;
}
// trees and shrubs live in flora.js (sculpted clumps + wind sway); these wrappers keep the old call sites
export function tree(seed = 0.5, scale = 1) { const r = rng(seed + 0.4)(); return F.broadleaf(seed, scale * 0.95, r > 0.9 ? 'blossom' : r > 0.8 ? 'lime' : 'green'); }
export function pine(seed = 0.5) { return F.conifer(seed, 5, 0.85); }
export function bush(seed = 0.3) { return F.shrub(seed, rng(seed + 2)() > 0.6); }
export function planter(w = 2, d = 1, seed = 0.4) {
  const r = rng(seed), g = grp(boxB(w, 0.55, d, C.stone, 0, 0, 0), boxB(w - 0.2, 0.08, d - 0.2, '#6B4E36', 0, 0.5, 0, { noOutline: true }));
  const cols = [C.red, C.gold, '#F7F3EA', '#B07BE0', C.orange];
  for (let i = 0; i < w * 2; i++) { const x = -w / 2 + 0.3 + r() * (w - 0.6), z = -d / 2 + 0.25 + r() * (d - 0.5); g.add(cyl(0.02, 0.02, 0.35, C.leaf2, x, 0.55, z, { seg: 4, noOutline: true })); g.add(mesh(G.sph(0.11, 0), cols[i % cols.length], x, 0.95, z, { noOutline: true })); }
  g.add(mesh(G.sph(0.32, 0), C.leaf, -w / 2 + 0.35, 0.75, 0)); return g;
}
export function cone() { return grp(boxB(0.5, 0.06, 0.5, C.dark, 0, 0, 0), mesh(G.cone(0.2, 0.7, 8), C.orange, 0, 0.41, 0), mesh(G.cyl(0.13, 0.15, 0.1, 8), C.white, 0, 0.42, 0, { noOutline: true })); }
export function bin() { return grp(cyl(0.3, 0.26, 0.85, '#4A7D5A', 0, 0, 0, { seg: 10 }), cyl(0.33, 0.33, 0.08, C.dark, 0, 0.85, 0, { seg: 10 })); }
export function hydrant() { return grp(cyl(0.18, 0.2, 0.65, C.red, 0, 0, 0, { seg: 8 }), mesh(G.sph(0.18, 1), C.red, 0, 0.68, 0), boxB(0.5, 0.12, 0.12, C.red, 0, 0.35, 0)); }
export function mailbox() { return grp(cyl(0.05, 0.05, 0.9, C.dark, 0, 0, 0, { seg: 6 }), boxB(0.4, 0.4, 0.55, C.blue, 0, 0.9, 0), mesh(G.halfCyl(0.2, 0.55, 8), C.blue, 0, 1.3, 0, { ry: Math.PI / 2 })); }
export function bike(rot = 0) {
  const g = new THREE.Group(), R = 0.34;
  for (const wx of [-0.56, 0.56]) {
    g.add(mesh(G.torus(R, 0.045, 8, 20), C.dark, wx, 0.38, 0));
    g.add(mesh(G.torus(R - 0.04, 0.02, 6, 16), '#D8DEE6', wx, 0.38, 0, { noOutline: true }));
    g.add(cyl(0.05, 0.05, 0.1, C.metal, wx, 0.33, 0, { rz: Math.PI / 2, seg: 8, noOutline: true }));
    for (let i = 0; i < 4; i++) g.add(mesh(G.box(0.015, R * 1.85, 0.015), '#B8C2CC', wx, 0.38, 0, { rz: i * Math.PI / 4, noOutline: true, noShadow: true }));
  }
  // diamond frame + fork + chainstay
  g.add(
    mesh(G.cyl(0.03, 0.03, 0.62, 6), C.teal, 0.05, 0.72, 0, { rz: Math.PI / 2 - 0.08 }),
    mesh(G.cyl(0.03, 0.03, 0.72, 6), C.teal, 0.12, 0.56, 0, { rz: -0.78 }),
    mesh(G.cyl(0.03, 0.03, 0.54, 6), C.teal, -0.2, 0.6, 0, { rz: 0.25 }),
    mesh(G.cyl(0.025, 0.025, 0.45, 6), C.teal, -0.35, 0.44, 0, { rz: 1.2 }),
    mesh(G.cyl(0.025, 0.025, 0.48, 6), C.metal, 0.46, 0.62, 0, { rz: 0.34 }),
    // crankset & pedals
    mesh(G.cyl(0.11, 0.11, 0.04, 12), C.metal, -0.1, 0.38, 0.04, { rx: Math.PI / 2, noOutline: true }),
    boxB(0.05, 0.03, 0.24, C.dark, -0.1, 0.36, 0, { noOutline: true }),
    // saddle + handlebars + grips + headlamp + basket
    cyl(0.022, 0.022, 0.22, C.metal, -0.26, 0.75, 0, { seg: 6, noOutline: true }),
    boxB(0.28, 0.07, 0.16, C.wood2, -0.28, 0.94, 0),
    boxB(0.05, 0.05, 0.54, C.metal, 0.36, 0.96, 0),
    cyl(0.032, 0.032, 0.12, C.dark, 0.36, 0.94, -0.25, { rx: Math.PI / 2, seg: 6, noOutline: true }),
    cyl(0.032, 0.032, 0.12, C.dark, 0.36, 0.94, 0.25, { rx: Math.PI / 2, seg: 6, noOutline: true }),
    mesh(G.sph(0.06, 0), M('#FFE9A8', { emissive: '#FFD27A', emissiveIntensity: 0.7 }), 0.48, 0.88, 0, { noOutline: true }),
    boxB(0.24, 0.18, 0.28, C.wood, 0.52, 0.68, 0),
  );
  g.rotation.y = rot; return g;
}
export function picnic() { return grp(boxB(1.8, 0.08, 0.9, C.wood, 0, 0.72, 0), boxB(1.8, 0.06, 0.3, C.wood, 0, 0.42, 0.65), boxB(1.8, 0.06, 0.3, C.wood, 0, 0.42, -0.65), boxB(0.08, 0.72, 1.6, C.wood2, -0.7, 0, 0, { rx: 0 }), boxB(0.08, 0.72, 1.6, C.wood2, 0.7, 0, 0)); }
export function umbrellaTable(color = C.red) { return grp(picnic(), cyl(0.04, 0.04, 2.4, C.white, 0, 0.7, 0, { seg: 6 }), mesh(G.cone(1.4, 0.6, 8), color, 0, 3.1, 0)); }
export function rock(seed = 0.2, s = 1) { const r = rng(seed); return mesh(G.sph(0.8, 0), r() > 0.5 ? C.stone : C.stone2, 0, 0.3 * s, 0, { s: [s * (1 + r() * 0.5), s * (0.6 + r() * 0.4), s * (1 + r() * 0.4)], ry: r() * 3 }); }
export function fence(len = 4) { const g = new THREE.Group(); for (let x = 0; x <= len; x += 1) g.add(boxB(0.12, 0.9, 0.12, C.wood, x - len / 2, 0, 0)); g.add(boxB(len, 0.08, 0.06, C.wood, 0, 0.75, 0), boxB(len, 0.08, 0.06, C.wood, 0, 0.4, 0)); return g; }
export function flowerBed(w = 3, d = 1.4, seed = 0.6) {
  const r = rng(seed), g = grp(boxB(w, 0.15, d, '#7A5A3E', 0, 0, 0, { noOutline: true }));
  const cols = [C.red, C.gold, '#FFFFFF', '#C98BEB', C.orange, '#F78FB3'];
  for (let i = 0; i < w * d * 3; i++) { const x = (r() - 0.5) * (w - 0.3), z = (r() - 0.5) * (d - 0.3); g.add(cyl(0.015, 0.015, 0.3, C.leaf2, x, 0.12, z, { seg: 3, noOutline: true, noShadow: true })); g.add(mesh(G.sph(0.1, 0), cols[i % cols.length], x, 0.45, z, { noOutline: true, noShadow: true })); }
  return g;
}

// ---------- signs ----------
export function signTexture(text, { bg = C.sign, fg = '#FFFFFF', arrow = 0, w = 512, h = 128, border = INK } = {}) {
  return canvasTex(w, h, (ctx) => {
    ctx.fillStyle = border; ctx.fillRect(0, 0, w, h); ctx.fillStyle = bg; ctx.fillRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(6, 6, w - 12, 10);
    const label = (arrow < 0 ? '< ' : '') + text + (arrow > 0 ? ' >' : '');
    let px = 10; while (measure(label, px) > w - 40 && px > 3) px--;
    drawPixelText(ctx, label, (w - measure(label, px)) / 2, (h - 7 * px) / 2, px, { color: fg, shadow: 'rgba(0,0,0,.35)' });
  });
}
/** Blue street signpost with up to three direction blades. blades: [{text, dir: ±1, ry}] */
export function signpost(blades) {
  const g = grp(cyl(0.08, 0.09, 4, C.dark, 0, 0, 0, { seg: 6 }), mesh(G.sph(0.12, 0), C.dark, 0, 4.05, 0));
  blades.slice(0, 3).forEach((b, i) => {
    const tex = signTexture(b.text, { arrow: b.dir });
    const blade = new THREE.Mesh(G.box(2.4, 0.55, 0.08), [M(C.sign), M(C.sign), M(C.sign), M(C.sign), new THREE.MeshBasicMaterial({ map: tex }), new THREE.MeshBasicMaterial({ map: tex })]);
    blade.position.set(b.dir * 1.0, 3.6 - i * 0.7, 0); blade.castShadow = true;
    const holder = new THREE.Group(); holder.rotation.y = b.ry || 0; holder.add(blade); holder.userData.dynamic = true; blade.userData.dynamic = true;
    g.add(holder);
  });
  return g;
}

/** Billboard on stilts: our own layout (big letter tile + headline + small print). */
export function billboard({ letter = 'V', title = 'Claim a plot', sub = 'every member gets a building', tile = C.lime, tileInk = '#FFFFFF' } = {}) {
  const tex = canvasTex(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#F7F3EA'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = tile; ctx.fillRect(0, 0, 300, h);
    ctx.fillStyle = tileInk; ctx.font = '900 300px "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(letter, 150, h / 2 + 12);
    ctx.textAlign = 'left'; ctx.fillStyle = '#1F2630'; ctx.font = '800 84px "Segoe UI", system-ui, sans-serif';
    const words = title.split(' '); let line = '', y = 150; for (const wd of words) { if (ctx.measureText(line + wd).width > 640) { ctx.fillText(line, 340, y); line = ''; y += 92; } line += wd + ' '; } ctx.fillText(line, 340, y);
    ctx.fillStyle = tile; ctx.fillRect(340, y + 40, 120, 14);
    ctx.fillStyle = '#4A5561'; ctx.font = '600 40px "Segoe UI", system-ui, sans-serif'; ctx.fillText(sub, 340, y + 110);
    ctx.fillStyle = '#1F2630'; ctx.fillRect(w - 230, 30, 200, 52); drawPixelText(ctx, 'VIBE TRIBE', w - 218, 42, 4, { color: '#FFFFFF', shadow: null });
  });
  const face = new THREE.Mesh(G.plane(7.6, 3.8), new THREE.MeshBasicMaterial({ map: tex })); face.position.set(0, 6.4, 0.26); face.userData.dynamic = true; face.userData.billboard = true;
  const g = grp(boxB(8.2, 4.4, 0.4, C.dark, 0, 4.2, 0), face,
    boxB(0.3, 4.4, 0.3, C.dark, -2.6, 0, 0), boxB(0.3, 4.4, 0.3, C.dark, 2.6, 0, 0), boxB(6, 0.15, 0.15, C.dark, 0, 2.3, 0, { rz: 0.5 }), boxB(6, 0.15, 0.15, C.dark, 0, 2.3, 0, { rz: -0.5 }),
    boxB(8.6, 0.15, 1.2, C.metal, 0, 4.05, 0.6));
  for (const x of [-2.8, 0, 2.8]) { g.add(boxB(0.12, 0.12, 0.9, C.dark, x, 8.65, 0.3)); g.add(boxB(0.4, 0.22, 0.3, '#FFE7A8', x, 8.55, 0.85)); }
  g.add(face);
  return g;
}

// ---------- landmarks ----------
/** Plaza gate: stone arch with a coloured keystone, lanterns and a name board. The opening can host the portal. */
export function arch(name = 'VIBE TRIBE', accent = C.lime) {
  const g = new THREE.Group(), R = 4.2, n = 9;
  for (const x of [-R, R]) { g.add(boxB(1.9, 1.0, 1.9, C.stone2, x, 0, 0)); g.add(boxB(1.6, 4.2, 1.6, C.stone, x, 1.0, 0)); g.add(boxB(1.8, 0.3, 1.8, C.stone2, x, 5.2, 0)); }
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (i + 0.5) / n, x = Math.cos(a) * R, y = 5.5 + Math.sin(a) * R;
    const key = i === Math.floor(n / 2);
    g.add(mesh(G.box(key ? 1.5 : 1.35, 1.25, key ? 1.9 : 1.6), key ? M(accent) : M(i % 2 ? C.stone : '#D3CDBF'), x, y, 0, { rz: a - Math.PI / 2 }));
  }
  const board = new THREE.Mesh(G.box(4.2, 1.1, 0.2), [M(C.wood2), M(C.wood2), M(C.wood2), M(C.wood2), new THREE.MeshBasicMaterial({ map: signTexture(name, { bg: '#F7F3EA', fg: '#1F2630', border: '#5B4330' }) }), M(C.wood2)]);
  board.position.set(0, 7.0, 0.5); board.userData.dynamic = true; g.add(board);
  g.add(boxB(0.06, 1.2, 0.06, C.dark, -1.6, 7.5, 0.5), boxB(0.06, 1.2, 0.06, C.dark, 1.6, 7.5, 0.5));
  for (const x of [-R, R]) { const l = mesh(G.box(0.45, 0.6, 0.45), M('#FFE7A8', { emissive: '#FFD27A', emissiveIntensity: 0.2, night: '#FFD27A' }), x, 3.3, 1.0); l.userData.lampHead = true; g.add(l, boxB(0.55, 0.12, 0.55, C.dark, x, 3.62, 1.0)); }
  // flag poles on top
  for (const x of [-R, R]) { g.add(cyl(0.05, 0.05, 2.2, C.dark, x, 5.5, 0, { seg: 5 })); g.add(boxB(1.3, 0.8, 0.05, accent, x + 0.68, 6.8, 0)); }
  return g;
}
export function fountain() {
  const g = grp(cyl(2.6, 2.8, 0.6, C.stone, 0, 0, 0, { seg: 20 }), cyl(2.25, 2.25, 0.08, C.water, 0, 0.52, 0, { seg: 20, noOutline: true }),
    cyl(0.4, 0.55, 1.4, C.stone2, 0, 0.5, 0, { seg: 10 }), cyl(1.1, 0.9, 0.3, C.stone, 0, 1.8, 0, { seg: 14 }), cyl(0.9, 0.9, 0.05, C.water, 0, 2.05, 0, { seg: 14, noOutline: true }));
  const jet = mesh(G.cone(0.25, 1.2, 8), M('#CFF3EE', { transparent: true, opacity: 0.75 }), 0, 2.7, 0, { noOutline: true, noShadow: true }); jet.userData.dynamic = true; jet.userData.jet = true; g.add(jet);
  return g;
}
export function lighthouse() {
  const g = new THREE.Group();
  g.add(cyl(3.2, 3.6, 1.2, C.stone2, 0, 0, 0, { seg: 14 }));
  for (let i = 0; i < 5; i++) g.add(cyl(1.75 - i * 0.12, 1.8 - i * 0.12, 2, i % 2 ? C.white : C.red, 0, 1.2 + i * 2, 0, { seg: 14 }));
  g.add(cyl(1.6, 1.6, 0.3, C.dark, 0, 11.2, 0, { seg: 14 }));
  const lens = mesh(G.cyl(0.9, 0.9, 1.4, 12), M('#FFF2B0', { emissive: '#FFE08A', emissiveIntensity: 0.5, night: '#FFE08A' }), 0, 12.2, 0); lens.userData.lampHead = true; g.add(lens);
  g.add(mesh(G.cone(1.4, 1.2, 12), C.red, 0, 13.5, 0), cyl(0.05, 0.05, 0.8, C.dark, 0, 14.1, 0, { seg: 4 }));
  for (let a = 0; a < 12; a++) g.add(boxB(0.06, 0.6, 0.06, C.dark, Math.cos(a / 12 * Math.PI * 2) * 1.55, 11.5, Math.sin(a / 12 * Math.PI * 2) * 1.55));
  g.add(boxB(0.9, 1.6, 0.1, C.dark, 0, 1.2, 1.78));
  return g;
}
/** Plank bridge from a to b (Vector2 on the xz plane) at deck height h, gentle arch. */
export function bridge(ax, az, bx, bz, { width = 3.2, h = 0.6, rise = 0.8 } = {}) {
  const g = new THREE.Group(), dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), ang = Math.atan2(dx, dz);
  const n = Math.ceil(len / 0.55);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, y = h + Math.sin(t * Math.PI) * rise;
    g.add(mesh(G.box(width, 0.14, 0.48), i % 3 === 1 ? C.wood2 : C.wood, 0, y, (t - 0.5) * len, { rx: Math.cos(t * Math.PI) * -rise * Math.PI / len }));
  }
  const posts = Math.ceil(len / 3);
  for (let i = 0; i <= posts; i++) {
    const t = i / posts, z = (t - 0.5) * len, y = h + Math.sin(t * Math.PI) * rise;
    for (const s of [-1, 1]) { g.add(boxB(0.22, y + 1.1 + 2, 0.22, C.wood2, s * width / 2, -2, z)); }
  }
  for (const s of [-1, 1]) for (let i = 0; i < posts; i++) {
    const t0 = i / posts, t1 = (i + 1) / posts, y0 = h + Math.sin(t0 * Math.PI) * rise + 1.0, y1 = h + Math.sin(t1 * Math.PI) * rise + 1.0;
    const seg = len / posts; g.add(mesh(G.box(0.1, 0.1, seg), C.wood, s * width / 2, (y0 + y1) / 2, ((t0 + t1) / 2 - 0.5) * len, { rx: -Math.atan2(y1 - y0, seg) }));
  }
  g.position.set((ax + bx) / 2, 0, (az + bz) / 2); g.rotation.y = ang;
  g.userData.deck = { ax, az, bx, bz, width, h, rise, len };
  return g;
}
export function boat(color = C.red) {
  const g = new THREE.Group();
  const hull = mesh(G.box(1.6, 0.7, 4), color, 0, 0.35, 0); g.add(hull);
  g.add(mesh(G.cone(0.8, 1.4, 4), color, 0, 0.35, 2.6, { rx: Math.PI / 2, ry: Math.PI / 4, s: [1, 1, 0.45] }));
  g.add(boxB(1.4, 0.1, 3.6, C.wood, 0, 0.7, 0), cyl(0.06, 0.06, 4, C.wood2, 0, 0.7, 0.3, { seg: 5 }));
  const sail = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1, 0.5), new THREE.Vector3(0, 4.6, 0.4), new THREE.Vector3(0, 1, -1.6)]), M('#FFFFFF', { side: THREE.DoubleSide }));
  sail.geometry.computeVertexNormals(); g.add(sail);
  g.userData.dynamic = true;
  return g;
}
export function crosswalk(len = 4, across = 0) { // stripes along x, length len
  const g = new THREE.Group(); for (let i = 0; i < 5; i++) g.add(mesh(G.box(0.5, 0.03, len), C.white, -1.2 + i * 0.6, 0.02, 0, { noOutline: true, noShadow: true }));
  g.rotation.y = across; return g;
}
export function portalRing(accent = C.lime) {
  const swirl = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { t: { value: 0 }, a: { value: 1 }, c1: { value: new THREE.Color('#E6FAF3') }, c2: { value: new THREE.Color(accent) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float t; uniform float a; uniform vec3 c1; uniform vec3 c2;
      void main(){ vec2 p = vUv - 0.5; p.y *= 1.0; float r = length(p) * 2.0; float ang = atan(p.y, p.x);
        float s = sin(ang * 6.0 + r * 10.0 - t * 3.0) * 0.5 + 0.5;
        vec3 c = mix(c1, c2, s * (1.0 - r * 0.6)); c = mix(c, vec3(1.0), smoothstep(0.4, 0.0, r) * 0.9);
        gl_FragColor = vec4(c, a * smoothstep(1.0, 0.85, r) * 0.95); }`,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48), swirl); disc.userData.dynamic = true; disc.userData.portal = swirl;
  return disc;
}
