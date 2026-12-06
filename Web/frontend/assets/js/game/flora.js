// Vegetation v2: sculpted foliage clumps (noise-displaced, smooth-shaded, ink shell), jagged pine tiers,
// serrated palm fronds, flared trunks with branches, and a shared wind uniform that sways every leaf
// material in the vertex shader (works for merged statics and InstancedMesh alike).
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, G, mesh, cyl, INK, rng } from './toon.js';

export const wind = { value: 0 };
/** Advance the wind clock (called once per frame by the world). */
export const tickFlora = (t) => { wind.value = t; };

const swayed = new WeakSet();
/** Toon material with vertex wind sway. amp: metres of sway at full gust. */
export function leaf(color, amp = 0.07, side = THREE.FrontSide) {
  const m = M(color, { leaf: amp, side });
  if (swayed.has(m)) return m; swayed.add(m);
  m.onBeforeCompile = (s) => {
    s.uniforms.uWind = wind;
    s.vertexShader = 'uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        wp = modelMatrix * wp;
        float g = sin(uWind * 1.3 + wp.x * 0.11 + wp.z * 0.07) * 0.7 + sin(uWind * 3.1 + wp.x * 0.6 + wp.y * 0.8) * 0.3;
        transformed.x += g * ${amp.toFixed(3)}; transformed.z += g * ${(amp * 0.7).toFixed(3)}; transformed.y += sin(uWind * 4.0 + wp.z * 0.9) * ${(amp * 0.25).toFixed(3)}; }`);
  };
  m.customProgramCacheKey = () => `leaf${amp}`;
  return m;
}
const inkBack = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

// ---------- geometry ----------
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const n3 = (x, y, z, s) => Math.sin(x * 2.9 + s) * Math.sin(y * 3.3 + s * 1.7) * Math.sin(z * 2.6 + s * 2.3) + 0.5 * Math.sin(x * 6.1 - s) * Math.sin(z * 5.7 + y * 2.1 + s);

/** A lumpy foliage clump (unit radius). Variants are cached; the flat-ish underside reads as a canopy. */
function clumpGeo(v) {
  return once(`clump${v}`, () => {
    let g = new THREE.IcosahedronGeometry(1, 1); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4);
    const p = g.attributes.position, s = v * 1.913 + 0.4;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const r = 1 + n3(x, y, z, s) * 0.16 + Math.sin(x * 5 + y * 4 + s) * 0.05;
      x *= r; y *= r; z *= r; if (y < -0.25) y = -0.25 + (y + 0.25) * 0.55;
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals(); return g;
  });
}
function shellGeo(v) { return once(`shell${v}`, () => { const g = clumpGeo(v).clone(); const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.05, p.getY(i) + n.getY(i) * 0.05, p.getZ(i) + n.getZ(i) * 0.05); return g; }); }

/** Jagged pine tier: a cone whose skirt alternates long and short boughs, drooping at the tips. */
function tierGeo(r, h, seg = 14) {
  return once(`tier${r}|${h}|${seg}`, () => {
    const g = new THREE.ConeGeometry(r, h, seg, 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rr = Math.hypot(x, z); if (rr < 1e-3) continue;
      const a = Math.atan2(z, x), k = Math.round(a / (Math.PI * 2 / seg)), longB = (k & 1) === 0;
      const atRim = y < -h / 2 + 1e-3, mid = Math.abs(y) < 1e-3;
      let f = 1, dy = 0; if (atRim) { f = longB ? 1.12 : 0.74; dy = longB ? -0.18 : 0.1; } else if (mid) { f = longB ? 1.05 : 0.9; }
      p.setXYZ(i, x * f, y + dy, z * f);
    }
    g.computeVertexNormals(); return g;
  });
}

/** Serrated, V-folded palm frond, length 1 along +z, arching down. */
function frondGeo(v) {
  return once(`frond${v}`, () => {
    const N = 12, pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, z = u, y = Math.sin(u * Math.PI * 0.75) * 0.22 - u * u * 0.55 - v * 0.05 * u;
      const w = Math.sin(Math.min(1, u * 1.15) * Math.PI) * (i % 2 ? 0.2 : 0.13) * (1 - u * 0.25);
      pos.push(0, y + 0.02, z, -w, y - w * 0.45, z + 0.03, w, y - w * 0.45, z + 0.03);
    }
    for (let i = 0; i < N; i++) { const a = i * 3, b = a + 3; idx.push(a, b, a + 1, b, b + 1, a + 1, a, a + 2, b, b, a + 2, b + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  });
}

// ---------- palettes ----------
export const PAL = {
  green: ['#3C7F43', '#559F4C', '#79BD5C'],
  deep: ['#2F6B3C', '#43874A', '#63A653'],
  lime: ['#5E9E3F', '#7DBB4C', '#A5D466'],
  autumn: ['#B5542C', '#DA7F35', '#F0B048'],
  blossom: ['#D97CA4', '#EEA2C2', '#FBD0E1'],
  birch: ['#6FA845', '#8FC152', '#C2DD6A'],
  pine: ['#2C5F3A', '#3B7A47', '#4F9555'],
};

const bark = (c = '#7A5434') => M(c);
function clump(g, v, x, y, z, s, color, sy = 0.85) {
  const m = new THREE.Mesh(clumpGeo(v % 6), leaf(color)); m.position.set(x, y, z); m.scale.set(s, s * sy, s); m.rotation.y = v * 1.3; m.castShadow = true; m.receiveShadow = true; m.userData.noOutline = true;
  const sh = new THREE.Mesh(shellGeo(v % 6), leaf(INK_BACK_KEY, 0.07, THREE.BackSide)); sh.userData.noOutline = true; sh.castShadow = false; m.add(sh);
  g.add(m); return m;
}
// the shell has to sway with its clump, so it uses a swayed ink material too
const INK_BACK_KEY = INK;

/** Tapered trunk with root flares; returns the top height. */
function trunk(g, r, h, lean, color, seed) {
  const k = rng(seed + 0.71);
  const t = mesh(G.cyl(r * 0.62, r, h, 9), bark(color), 0, h / 2, 0, { rz: lean }); g.add(t);
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + k(); const f = mesh(G.cone(r * 0.55, r * 2.2, 5), bark(color), Math.cos(a) * r * 0.9, r * 0.6, Math.sin(a) * r * 0.9, { noOutline: true }); f.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); g.add(f); }
  return { x: Math.sin(-lean) * h, y: h };
}
function branch(g, x0, y0, z0, len, ry, tilt, r, color) {
  const b = new THREE.Group(); b.position.set(x0, y0, z0); b.rotation.set(0, ry, 0); g.add(b);
  const m = mesh(G.cyl(r * 0.5, r, len, 6), bark(color), 0, len / 2, 0); const piv = new THREE.Group(); piv.rotation.z = -tilt; piv.add(m); b.add(piv);
  const tip = new THREE.Vector3(0, len, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), -tilt).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry); return tip.add(new THREE.Vector3(x0, y0, z0));
}

// ---------- species ----------
/** Broadleaf tree. pal: key of PAL. ~5 m tall at scale 1. */
export function broadleaf(seed = 0.5, scale = 1, pal = 'green') {
  const r = rng(seed + 0.13), g = new THREE.Group(), cols = PAL[pal] || PAL.green, h = 2.1 + r() * 0.7, lean = (r() - 0.5) * 0.12;
  const top = trunk(g, 0.26, h, lean, '#6E4B30', seed);
  const cx = top.x, cy = h + 0.9;
  const ends = []; for (let i = 0; i < 3; i++) ends.push(branch(g, top.x * 0.7, h * 0.72, 0, 1.3 + r() * 0.5, i / 3 * Math.PI * 2 + r(), 0.75 + r() * 0.3, 0.12, '#6E4B30'));
  const n = 9 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, el = (r() - 0.25) * 1.4, d = 0.9 + r() * 0.8;
    const x = cx + Math.cos(a) * d * Math.cos(el * 0.6), y = cy + Math.sin(el) * 1.0 + 0.4, z = Math.sin(a) * d * Math.cos(el * 0.6);
    const tone = y > cy + 0.9 ? 2 : y > cy ? 1 : 0;
    clump(g, Math.floor(r() * 6), x, y, z, 0.75 + r() * 0.5, cols[tone]);
  }
  for (const e of ends) clump(g, Math.floor(r() * 6), e.x, e.y + 0.1, e.z, 0.7 + r() * 0.25, cols[0]);
  clump(g, 2, cx, cy + 1.25, 0, 0.95, cols[2]);
  g.scale.setScalar(scale); return g;
}
/** Conifer with jagged drooping tiers. tiers 4-7. */
export function conifer(seed = 0.5, tiers = 5, scale = 1) {
  const r = rng(seed + 0.31), g = new THREE.Group(), cols = PAL.pine;
  g.add(cyl(0.14, 0.24, 1.2 + tiers * 0.15, '#5E4130', 0, 0, 0, { seg: 7 }));
  const base = 0.9 + tiers * 0.08;
  for (let i = 0; i < tiers; i++) {
    const k = i / (tiers - 1), rad = (1.55 + tiers * 0.1) * (1 - k * 0.78), hh = 1.45 - k * 0.35;
    const t = new THREE.Mesh(tierGeo(+rad.toFixed(2), +hh.toFixed(2)), leaf(cols[i === tiers - 1 ? 2 : i % 2 ? 1 : 0], 0.05)); t.position.y = base + i * (1.05 - k * 0.25) + hh / 2; t.rotation.y = r() * 6.28; t.castShadow = t.receiveShadow = true; g.add(t);
  }
  g.add(mesh(G.cone(0.12, 0.5, 5), leaf(cols[2], 0.05), 0, base + tiers * (1.05 - 0.25) + 0.75, 0, { noOutline: true }));
  g.scale.setScalar(scale); return g;
}
/** Coconut palm: ringed, curving trunk; 9 serrated fronds + 3 young upright ones; coconuts. */
export function palm(seed = 0.4, scale = 1) {
  const r = rng(seed), g = new THREE.Group(), n = 9, lean = 0.22 + r() * 0.22, dir = r() * Math.PI * 2;
  const holder = new THREE.Group(); holder.rotation.y = dir; g.add(holder);
  let x = 0, y = 0, ang = 0;
  for (let i = 0; i < n; i++) {
    const rt = 0.17 - i * 0.008, segH = 0.78;
    const seg = mesh(G.cyl(rt, rt + 0.035, segH, 8), M(i % 2 ? '#A57A50' : '#8C6440'), x, y + segH / 2, 0, { rz: -ang });
    holder.add(seg, mesh(G.cyl(rt + 0.05, rt + 0.03, 0.08, 8), M('#6E4E33'), x, y + 0.04, 0, { rz: -ang, noOutline: true }));
    x += Math.sin(ang) * segH; y += Math.cos(ang) * segH; ang += lean * 0.16 * (1 - i / n);
  }
  const crown = new THREE.Group(); crown.position.set(x, y, 0); holder.add(crown);
  crown.add(mesh(G.sph(0.32, 1), M('#7C5A36'), 0, 0, 0, { s: [1, 0.7, 1] }));
  const cols = ['#3E8C4C', '#4FA05A', '#5FB25F'];
  for (let i = 0; i < 9; i++) {
    const f = new THREE.Mesh(frondGeo(i % 3), leaf(cols[i % 3], 0.09, THREE.DoubleSide)); f.userData.noOutline = true; f.castShadow = true;
    const len = 2.6 + r() * 0.8; f.scale.set(len * 0.9, len, len); f.rotation.order = 'YXZ'; f.rotation.y = i / 9 * Math.PI * 2 + r() * 0.3; f.rotation.x = -0.15 + r() * 0.35; crown.add(f);
  }
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(frondGeo(0), leaf('#7CC363', 0.06, THREE.DoubleSide)); f.userData.noOutline = true; f.scale.setScalar(1.4); f.rotation.order = 'YXZ'; f.rotation.y = i * 2.1; f.rotation.x = -0.95; crown.add(f); }
  for (let i = 0; i < 4; i++) crown.add(mesh(G.sph(0.16, 1), '#5B4024', Math.cos(i * 1.6) * 0.24, -0.25, Math.sin(i * 1.6) * 0.24));
  g.scale.setScalar(scale); return g;
}
/** Birch: slender white trunk with bark marks, light airy crown. */
export function birch(seed = 0.2, scale = 1) {
  const r = rng(seed + 0.5), g = new THREE.Group(), h = 3.4 + r() * 0.6, cols = PAL.birch;
  g.add(mesh(G.cyl(0.1, 0.16, h, 8), M('#ECE9E1'), 0, h / 2, 0, { rz: (r() - 0.5) * 0.08 }));
  for (let i = 0; i < 7; i++) g.add(mesh(G.box(0.12 + r() * 0.08, 0.05, 0.05), INK, 0, 0.5 + i * 0.45, 0, { ry: r() * 6.28, noOutline: true, s: [1, 1, 3.4] }));
  const ends = []; for (let i = 0; i < 3; i++) ends.push(branch(g, 0, h * 0.62 + i * 0.25, 0, 1.0 + r() * 0.4, i * 2.2 + r(), 0.6, 0.06, '#DAD5CB'));
  for (let i = 0; i < 8; i++) { const a = r() * 6.28, d = r() * 0.9; clump(g, Math.floor(r() * 6), Math.cos(a) * d, h + 0.2 + r() * 1.6, Math.sin(a) * d, 0.55 + r() * 0.3, cols[Math.floor(r() * 3)], 1.05); }
  for (const e of ends) clump(g, 3, e.x, e.y, e.z, 0.5, cols[1]);
  g.scale.setScalar(scale); return g;
}
/** Hedge bush; flowers adds blossoms. */
export function shrub(seed = 0.3, flowers = false) {
  const r = rng(seed + 0.9), g = new THREE.Group(), cols = PAL.green;
  for (let i = 0; i < 5; i++) clump(g, i, (r() - 0.5) * 1.1, 0.42 + r() * 0.2, (r() - 0.5) * 0.7, 0.45 + r() * 0.2, cols[i % 3]);
  if (flowers) { const fc = ['#F4F1EA', '#E86AA6', '#F2C06B'][Math.floor(r() * 3)]; for (let i = 0; i < 9; i++) { const a = r() * 6.28; g.add(mesh(G.sph(0.07, 0), fc, Math.cos(a) * 0.55, 0.55 + r() * 0.35, Math.sin(a) * 0.45, { noOutline: true, noShadow: true })); } }
  return g;
}
/** Tall Italian cypress. */
export function cypress(seed = 0.6, scale = 1) {
  const r = rng(seed), g = new THREE.Group(); g.add(cyl(0.1, 0.14, 0.6, '#5E4130', 0, 0, 0, { seg: 6 }));
  for (let i = 0; i < 6; i++) clump(g, i, (r() - 0.5) * 0.1, 0.9 + i * 0.75, 0, 0.62 - i * 0.07, PAL.deep[i > 3 ? 2 : i % 2], 1.6);
  g.scale.setScalar(scale); return g;
}

// ---------- coin ----------
let coinGeoCache = null;
/** Gold coin: lathe rim + raised star on both faces (one merged geometry; face along ±z). */
export function coinGeometry() {
  if (coinGeoCache) return coinGeoCache;
  const prof = [[0, 0.045], [0.29, 0.045], [0.315, 0.062], [0.39, 0.068], [0.42, 0.045], [0.42, -0.045], [0.39, -0.068], [0.315, -0.062], [0.29, -0.045], [0, -0.045]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.LatheGeometry(prof, 16).toNonIndexed(); body.rotateX(Math.PI / 2);
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.085 : 0.2; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } s.closePath();
  const star = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
  const a = star.clone(); a.translate(0, 0, 0.042); const b = star.clone(); b.rotateY(Math.PI); b.translate(0, 0, -0.042);
  const parts = [body, a, b].map(gg => { const q = gg.index ? gg.toNonIndexed() : gg; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; });
  const out = new THREE.BufferGeometry(); const n = parts.reduce((t, p) => t + p.attributes.position.count, 0);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0; for (const p of parts) { P.set(p.attributes.position.array, o * 3); N.set(p.attributes.normal.array, o * 3); o += p.attributes.position.count; }
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.computeBoundingSphere();
  return (coinGeoCache = out);
}
/** Polished gold that reflects a studio environment (needs a PMREM env map from the renderer). */
export function coinMaterial(renderer) {
  const m = new THREE.MeshStandardMaterial({ color: '#FFC845', metalness: 1, roughness: 0.26, emissive: '#8A5400', emissiveIntensity: 0.32 });
  if (renderer) import('three/addons/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => { const pm = new THREE.PMREMGenerator(renderer); m.envMap = pm.fromScene(new RoomEnvironment(), 0.03).texture; m.envMapIntensity = 1.4; m.needsUpdate = true; pm.dispose(); }).catch(() => {});
  return m;
}
