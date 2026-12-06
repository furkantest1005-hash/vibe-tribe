// Toon look shared by the whole world: 3-step cel shading, thin ink outlines, and static batching
// (props are authored as normal meshes, then merged per material so the city renders in a few draw calls).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const INK = '#1F2630';

const grad = (() => { const d = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();

const mats = new Map();
/** Cached toon material. opts: emissive, emissiveIntensity, transparent, opacity, side, glow (unlit) */
export function M(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`;
  if (mats.has(key)) return mats.get(key);
  let m;
  if (opts.glow) m = new THREE.MeshBasicMaterial({ color, transparent: !!opts.transparent, opacity: opts.opacity ?? 1, side: opts.side ?? THREE.FrontSide });
  else {
    m = new THREE.MeshToonMaterial({ color, gradientMap: grad, transparent: !!opts.transparent, opacity: opts.opacity ?? 1, side: opts.side ?? THREE.FrontSide });
    if (opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.emissiveIntensity ?? 0.6; }
  }
  m.userData.key = key; m.userData.night = opts.night; // night: emissive colour switched on at night (windows, lamps)
  mats.set(key, m);
  return m;
}
export const allMaterials = () => mats.values();

// shared geometry cache
const geos = new Map();
const cacheGeo = (key, make) => { if (!geos.has(key)) geos.set(key, make()); return geos.get(key); };
export const G = {
  box: (w, h, d) => cacheGeo(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d)),
  cyl: (rt, rb, h, s = 12) => cacheGeo(`c${rt}|${rb}|${h}|${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)),
  sph: (r, d = 1) => cacheGeo(`s${r}|${d}`, () => new THREE.IcosahedronGeometry(r, d)),
  cone: (r, h, s = 8) => cacheGeo(`k${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s)),
  torus: (r, t, rs = 8, ts = 24, arc = Math.PI * 2) => cacheGeo(`t${r}|${t}|${rs}|${ts}|${arc}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc)),
  plane: (w, h) => cacheGeo(`p${w}|${h}`, () => new THREE.PlaneGeometry(w, h)),
  roof: (w, h, d) => cacheGeo(`r${w}|${h}|${d}`, () => { // gabled prism, ridge along x
    const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return g; }),
  halfCyl: (r, len, s = 14) => cacheGeo(`h${r}|${len}|${s}`, () => { const g = new THREE.CylinderGeometry(r, r, len, s, 1, false, 0, Math.PI); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI / 2); return g; }), // axis along z, dome up
};
const edgeCache = new WeakMap();
const edgesOf = (geo) => { let e = edgeCache.get(geo); if (!e) { e = new THREE.EdgesGeometry(geo, 28); edgeCache.set(geo, e); } return e; };

/** Mesh helper: m(geo, color|material, x, y, z, {ry, rx, rz, s, noOutline, noShadow}) */
export function mesh(geo, mat, x = 0, y = 0, z = 0, o = {}) {
  const me = new THREE.Mesh(geo, typeof mat === 'string' ? M(mat) : mat);
  me.position.set(x, y, z);
  if (o.ry) me.rotation.y = o.ry; if (o.rx) me.rotation.x = o.rx; if (o.rz) me.rotation.z = o.rz;
  if (o.s) typeof o.s === 'number' ? me.scale.setScalar(o.s) : me.scale.set(...o.s);
  me.castShadow = !o.noShadow; me.receiveShadow = true;
  if (o.noOutline) me.userData.noOutline = true;
  return me;
}
export const box = (w, h, d, c, x, y, z, o) => mesh(G.box(w, h, d), c, x, y, z, o);       // y = bottom
export const boxB = (w, h, d, c, x, y, z, o) => mesh(G.box(w, h, d), c, x, y + h / 2, z, o); // positioned by base
export const cyl = (rt, rb, h, c, x, y, z, o = {}) => mesh(G.cyl(rt, rb, h, o.seg || 12), c, x, y + h / 2, z, o);

const vtxToonMat = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: grad, vertexColors: true });
/** Procedural surface detail for every baked (vertex-colour) mesh, computed in the shader from world position: soft mottling
 *  + fine grain on up-facing ground (stronger on grass), and plank/brick courses with staggered joints on light walls.
 *  No image files, no extra draw calls; the fine detail fades out where it would shimmer (screen-space derivatives). */
export const PROC = { on: { value: 1 } };
function patchProcedural(mat) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uProcOn = PROC.on;
    sh.vertexShader = 'varying vec3 vProcPos;\nvarying vec3 vProcN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vProcN = normalize(mat3(modelMatrix) * objectNormal);')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vProcPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vProcPos;\nvarying vec3 vProcN;\nuniform float uProcOn;\n' +
      'float procHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' +
      'float procNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(procHash(i), procHash(i + vec2(1.0, 0.0)), f.x), mix(procHash(i + vec2(0.0, 1.0)), procHash(i + vec2(1.0, 1.0)), f.x), f.y); }\n' +
      sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  if (uProcOn > 0.5) {
    vec3 c = diffuseColor.rgb; float up = smoothstep(0.55, 0.9, vProcN.y);
    float grass = smoothstep(0.02, 0.12, c.g - max(c.r, c.b));
    float fineFade = 1.0 - smoothstep(0.35, 1.2, length(fwidth(vProcPos.xz * 6.0)));
    float mottle = procNoise(vProcPos.xz * 0.22) * 0.6 + procNoise(vProcPos.xz * 0.9) * 0.4;
    float grain = procHash(floor(vProcPos.xz * 6.0)) - 0.5;
    float ground = (mottle - 0.5) * (0.09 + grass * 0.1) + grain * 0.06 * fineFade;
    float lum = dot(c, vec3(0.299, 0.587, 0.114));
    float wall = step(abs(vProcN.y), 0.25) * smoothstep(0.45, 0.6, lum);
    float cy = vProcPos.y * 3.0; float row = floor(cy);
    float along = dot(vProcPos.xz, abs(vProcN.x) > abs(vProcN.z) ? vec2(0.0, 1.0) : vec2(1.0, 0.0)) * 1.6 + mod(row, 2.0) * 0.5;
    float course = (1.0 - smoothstep(0.0, 0.07, fract(cy))) + (1.0 - smoothstep(0.0, 0.05, fract(along))) * 0.6;
    float wallDet = -0.075 * clamp(course, 0.0, 1.0) * wall * fineFade + (procHash(vec2(row, floor(along))) - 0.5) * 0.04 * wall;
    diffuseColor.rgb *= 1.0 + ground * up + wallDet;
  }`);
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|proc';
  mat.needsUpdate = true;
  return mat;
}
patchProcedural(vtxToonMat);
function fillColorAttr(g, col) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const canVtxBake = (mat) => mat && mat.isMeshToonMaterial && !mat.transparent && !mat.map && !mat.userData?.night && !((mat.emissiveIntensity ?? 1) > 0 && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0.001) && (mat.side === undefined || mat.side === THREE.FrontSide);

/** Collects static meshes and merges them per material (all plain opaque toon colours into 1–2 vertex-colour draw calls!), plus one merged outline per batch. */
/** Map hover lift for baked (merged) buildings: every vertex carries a float 'lift' id; the vertex shader raises the
 *  vertices whose id matches LIFT.id by LIFT.amt. Costs no draw calls (one uniform pair shared by all batched materials). */
export const LIFT = { id: { value: -1 }, amt: { value: 0 } };
const liftPatched = new WeakSet();
export function patchLift(mat) {
  if (!mat || liftPatched.has(mat)) return mat; liftPatched.add(mat);
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uLiftId = LIFT.id; sh.uniforms.uLiftAmt = LIFT.amt;
    sh.vertexShader = 'attribute float lift;\nuniform float uLiftId;\nuniform float uLiftAmt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  if (lift > 0.5 && abs(lift - uLiftId) < 0.5) transformed.y += uLiftAmt;');
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|lift';
  mat.needsUpdate = true;
  return mat;
}
const tagLift = (g, id) => { g.setAttribute('lift', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(id || 0), 1)); return g; };

export class Batch {
  constructor({ lift = false } = {}) { this.groups = new Map(); this.vtxS = []; this.vtxN = []; this.lines = []; this.lift = lift; }
  addMesh(o, mat, g, worldMat) {
    if (this.lift) tagLift(g, o.userData.liftId);
    const flat = (g.boundingBox ? (g.boundingBox.max.y - g.boundingBox.min.y) : 1) < 0.16 && (g.boundingBox ? g.boundingBox.min.y : 1) < 0.25;
    const cast = Boolean(o.castShadow && !flat);
    if (canVtxBake(mat)) {
      fillColorAttr(g, mat.color);
      (cast ? this.vtxS : this.vtxN).push(g);
    } else {
      const key = mat.uuid;
      if (!this.groups.has(key)) this.groups.set(key, { mat, geos: [], shadow: false });
      const gr = this.groups.get(key);
      gr.geos.push(g);
      gr.shadow ||= cast;
    }
    if (!o.userData.noOutline && !mat.transparent) { const e = edgesOf(o.geometry).clone().applyMatrix4(worldMat); if (this.lift) tagLift(e, o.userData.liftId); this.lines.push(e); }
  }
  bake(root) {
    root.updateMatrixWorld(true);
    const visit = (o, fn) => { if (o.userData.dynamic) return; fn(o); for (const c of o.children) visit(c, fn); }; // skip whole dynamic subtrees
    visit(root, (o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
      g.applyMatrix4(o.matrixWorld); g.computeBoundingBox();
      this.addMesh(o, o.material, g, o.matrixWorld);
    });
  }
  build({ outline = true } = {}) {
    const out = new THREE.Group(), shadowMeshes = [];
    for (const [geos, shadow] of [[this.vtxS, true], [this.vtxN, false]]) {
      for (let i = 0; i < geos.length; i += 4000) {
        const merged = mergeGeometries(geos.slice(i, i + 4000), false);
        const me = new THREE.Mesh(merged, this.lift ? patchLift(vtxToonMat) : vtxToonMat); me.castShadow = shadow; me.receiveShadow = true; me.matrixAutoUpdate = false; out.add(me);
        if (shadow) shadowMeshes.push(me);
      }
    }
    for (const { mat, geos, shadow } of this.groups.values()) {
      for (let i = 0; i < geos.length; i += 4000) {
        const merged = mergeGeometries(geos.slice(i, i + 4000), false);
        const me = new THREE.Mesh(merged, this.lift ? patchLift(mat) : mat); me.castShadow = shadow; me.receiveShadow = true; me.matrixAutoUpdate = false; out.add(me);
        if (shadow) shadowMeshes.push(me);
      }
    }
    if (outline && this.lines.length) {
      for (let i = 0; i < this.lines.length; i += 20000) {
        const l = new THREE.LineSegments(mergeGeometries(this.lines.slice(i, i + 20000), false), this.lift ? patchLift(lineMat) : lineMat);
        l.matrixAutoUpdate = false; l.renderOrder = 1; out.add(l);
      }
    }
    out.userData.shadowMeshes = shadowMeshes;
    return out;
  }
}
export const lineMat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.78 });

/** Bake a large static world root into coarse spatial chunks so draw calls stay low with full visibility. */
export function bakeGroupChunked(root, chunkSize = 520, opts) {
  root.updateMatrixWorld(true);
  const batches = new Map(), dynByChunk = new Map();
  const getBatch = (kx, kz) => { const k = `${kx},${kz}`; let b = batches.get(k); if (!b) { b = { kx, kz, batch: new Batch({ lift: !!opts?.lift }) }; batches.set(k, b); } return b; };
  const cTmp = new THREE.Vector3();
  const visit = (o) => {
    if (o.userData.dynamic) {
      o.getWorldPosition(cTmp);
      const k = `${Math.floor(cTmp.x / chunkSize)},${Math.floor(cTmp.z / chunkSize)}`;
      if (!dynByChunk.has(k)) dynByChunk.set(k, []);
      dynByChunk.get(k).push(o);
      return;
    }
    if (o.isMesh) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
      g.applyMatrix4(o.matrixWorld); g.computeBoundingBox();
      g.boundingBox.getCenter(cTmp);
      getBatch(Math.floor(cTmp.x / chunkSize), Math.floor(cTmp.z / chunkSize)).batch.addMesh(o, o.material, g, o.matrixWorld);
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  const out = new THREE.Group(), chunks = [];
  for (const [k, { kx, kz, batch }] of batches) {
    const grp = batch.build(opts);
    for (const d of dynByChunk.get(k) || []) { const m = d.matrixWorld.clone(); d.removeFromParent(); m.decompose(d.position, d.quaternion, d.scale); grp.add(d); }
    dynByChunk.delete(k);
    out.add(grp);
    chunks.push({ grp, x: (kx + 0.5) * chunkSize, z: (kz + 0.5) * chunkSize, shadowMeshes: grp.userData.shadowMeshes || [] });
  }
  for (const [k, list] of dynByChunk) {
    const [kx, kz] = k.split(',').map(Number);
    const grp = new THREE.Group();
    for (const d of list) { const m = d.matrixWorld.clone(); d.removeFromParent(); m.decompose(d.position, d.quaternion, d.scale); grp.add(d); }
    out.add(grp);
    chunks.push({ grp, x: (kx + 0.5) * chunkSize, z: (kz + 0.5) * chunkSize, shadowMeshes: [] });
  }
  out.userData.chunks = chunks;
  return out;
}

/** Bake a group authored at the origin: static meshes become a few merged meshes + one outline,
 *  objects flagged userData.dynamic are kept (re-parented with their transform relative to root). */
export function bakeGroup(root, opts) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const b = new Batch(); b.bake(root);
  const out = b.build(opts);
  if (!root.matrixWorld.equals(new THREE.Matrix4())) out.children.forEach(c => { c.geometry.applyMatrix4(inv); });
  const keep = [];
  const walk = (o) => { for (const c of o.children) { if (c.userData.dynamic) keep.push(c); else walk(c); } };
  walk(root);
  for (const k of keep) { const m = inv.clone().multiply(k.matrixWorld); k.removeFromParent(); m.decompose(k.position, k.quaternion, k.scale); out.add(k); }
  out.userData = { ...root.userData, shadowMeshes: out.userData.shadowMeshes || [] };
  return out;
}

/** Merge the direct mesh children of a rigid group (using vertex-colour toon batching for opaque parts). Cuts draw calls for characters & vehicles. */
export function mergeRigid(group) {
  const by = new Map(), vtxS = [], vtxN = [];
  for (const c of [...group.children]) if (c.isMesh && !c.userData.dynamic && !Array.isArray(c.material)) {
    c.updateMatrix(); const g = (c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone()); for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(c.matrix);
    if (canVtxBake(c.material)) {
      fillColorAttr(g, c.material.color);
      (c.castShadow ? vtxS : vtxN).push(g);
    } else {
      const key = c.material.uuid + (c.userData.noOutline ? 'n' : 'o');
      if (!by.has(key)) by.set(key, { mat: c.material, geos: [], noOutline: !!c.userData.noOutline, shadow: c.castShadow });
      by.get(key).geos.push(g);
    }
    group.remove(c);
  }
  for (const [geos, shadow] of [[vtxS, true], [vtxN, false]]) if (geos.length) { const m = new THREE.Mesh(mergeGeometries(geos, false), vtxToonMat); m.castShadow = shadow; m.receiveShadow = true; group.add(m); }
  for (const { mat, geos, noOutline, shadow } of by.values()) { const m = new THREE.Mesh(mergeGeometries(geos, false), mat); m.castShadow = shadow; m.receiveShadow = true; m.userData.noOutline = noOutline; group.add(m); }
  return group;
}
/** Outline shell: smooth normals (welded vertices) pushed out by t. */
export function hullGeometry(geo, t) {
  // keep the triangle index: without it consecutive vertices were read as triangles (wrong shells, NaN on cylinders)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', geo.attributes.position.clone()); if (geo.index) g.setIndex(geo.index.clone());
  const w = mergeVertices(g, 1e-4); w.computeVertexNormals();
  const p = w.attributes.position, n = w.attributes.normal;
  for (let i = 0; i < p.count; i++) { let nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i); if (!(nx * nx + ny * ny + nz * nz > 1e-8)) { nx = 0; ny = 0; nz = 0; } p.setXYZ(i, p.getX(i) + nx * t, p.getY(i) + ny * t, p.getZ(i) + nz * t); }
  return w;
}
export function addShell(root, t = 0.03) {
  const list = []; root.traverse(o => { if (o.isMesh && !o.userData.noOutline && !o.userData.hull) list.push(o); });
  for (const o of list) { const h = new THREE.Mesh(hullGeometry(o.geometry, t), hullMat); h.userData.hull = true; o.add(h); }
  return root;
}
/** Flatten a prop template into minimal merged geometries (opaque toon colours baked into vertex colours). */
function flatten(group) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert(), by = new Map();
  group.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || o.userData.hull) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
    const useVtx = canVtxBake(o.material);
    if (useVtx) fillColorAttr(g, o.material.color);
    const mat = useVtx ? vtxToonMat : o.material;
    const key = mat.uuid + (o.userData.noOutline ? 'n' : 'o');
    if (!by.has(key)) by.set(key, { mat, geos: [], outline: !o.userData.noOutline && !mat.transparent, shadow: o.castShadow }); by.get(key).geos.push(g);
  });
  return [...by.values()].map(p => ({ ...p, geo: mergeGeometries(p.geos, false) }));
}
/** Instanced props: templates are built once, placements are chunked spatially so frustum & distance culling works. */
const NO_SHADOW_KEYS = new Set(['grass', 'flowers', 'wheat', 'cabbage', 'pumpkin', 'towel', 'shell', 'mushroom', 'runwayLight', 'sunflower', 'bench', 'bin', 'fence', 'crate', 'barrel', 'log', 'bike']);
export class Instancer {
  constructor(chunk = 480) { this.t = new Map(); this.chunk = chunk; this.count = 0; }
  place(key, make, x, y, z, ry = 0, s = 1) {
    let e = this.t.get(key); if (!e) { e = { key, make, list: [] }; this.t.set(key, e); }
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
    e.list.push(m); this.count++; return m;
  }
  build({ outline = true, hull = 0.05 } = {}) {
    const out = new THREE.Group(), tmp = new THREE.Vector3(), chunkGrps = new Map();
    const getChunk = (k, kx, kz) => {
      let c = chunkGrps.get(k);
      if (!c) { c = { grp: new THREE.Group(), x: (kx + 0.5) * this.chunk, z: (kz + 0.5) * this.chunk, shadowMeshes: [] }; chunkGrps.set(k, c); out.add(c.grp); }
      return c;
    };
    for (const { key, make, list } of this.t.values()) {
      const parts = flatten(make());
      const smallShadow = NO_SHADOW_KEYS.has(key);
      const chunks = new Map();
      for (const m of list) { tmp.setFromMatrixPosition(m); const kx = Math.floor(tmp.x / this.chunk), kz = Math.floor(tmp.z / this.chunk), k = `${kx},${kz}`; if (!chunks.has(k)) chunks.set(k, { kx, kz, ms: [] }); chunks.get(k).ms.push(m); }
      for (const [k, { kx, kz, ms }] of chunks) {
        const ch = getChunk(k, kx, kz);
        for (const p of parts) {
          const im = new THREE.InstancedMesh(p.geo, p.mat, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m));
          im.castShadow = p.shadow && !smallShadow; im.receiveShadow = true; im.computeBoundingSphere(); ch.grp.add(im);
          if (im.castShadow) ch.shadowMeshes.push(im);
          if (outline && p.outline) { p.hullGeo ??= hullGeometry(p.geo, hull); const hm = new THREE.InstancedMesh(p.hullGeo, hullMat, ms.length); ms.forEach((m, i) => hm.setMatrixAt(i, m)); hm.computeBoundingSphere(); ch.grp.add(hm); }
        }
      }
    }
    out.userData.chunks = [...chunkGrps.values()];
    return out;
  }
}
/** Inverted-hull outline for dynamic objects (characters, boats). */
const hullMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
export function addHull(root, thickness = 0.035) {
  const list = []; root.traverse(o => { if (o.isMesh && !o.userData.noOutline && !o.userData.hull) list.push(o); });
  for (const o of list) { const h = new THREE.Mesh(o.geometry, hullMat); h.userData.hull = true; h.scale.setScalar(1 + thickness / Math.max(0.15, o.geometry.boundingSphere?.radius || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere.radius))); o.add(h); }
  return root;
}

/** Canvas texture helper. draw(ctx, w, h) */
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function shade(hex, f) { const c = new THREE.Color(hex); c.multiplyScalar(f); return `#${c.getHexString()}`; }
export function hash(str) { let h = 2166136261; for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; }
export function rng(seed) { let s = Math.floor(seed * 2 ** 31) || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
