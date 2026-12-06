// Maker Isle build toolkit (B). The island's ground is a 1 m heightfield you can sculpt and paint; the
// catalogue places buildings, nature, props, vehicles, NPCs and dogs. Undo/redo, saved in this browser.
import * as THREE from 'three';
import { M, G, mesh, boxB, cyl } from '../toon.js';
import * as F from '../flora.js';
import * as PR from '../props.js';
import * as V from '../vehicles.js';
import { createCharacter, npcOutfit } from '../character.js';
import { makeDog, BREEDS, BREED_KEYS } from '../dog.js';
import { sdRR } from '../worldgen.js';
import * as K from './kit.js';

const KEY = 'vt.maker.v1';
const PAINT = [['grass', '#6FBF4A'], ['meadow', '#8ED062'], ['sand', '#EAD9A6'], ['rock', '#9A968E'], ['path', '#C9B79A'], ['snow', '#F4F7FA'], ['soil', '#7A5A3C'], ['clay', '#C9774E']];
const win = (x, y, z, ry = 0) => mesh(G.box(0.8, 0.9, 0.06), M('#9FD8F0', { emissive: '#FFD58A', emissiveIntensity: 0.05, night: '#FFD58A' }), x, y, z, { ry, noOutline: true });
function house(wall, roof, w = 5, d = 4, h = 3.2) { const g = new THREE.Group(); g.add(boxB(w, h, d, wall, 0, 0, 0), mesh(G.roof(w + 0.5, 1.8, d + 0.6), roof, 0, h, 0), boxB(1, 1.9, 0.08, '#6E4B30', 0, 0, d / 2 + 0.02), win(-w / 4 - 0.3, 1.8, d / 2 + 0.04), win(w / 4 + 0.3, 1.8, d / 2 + 0.04), boxB(0.6, 1.4, 0.6, '#9A968E', w / 3, h + 0.4, -d / 4)); return g; }
const BUILD = {
  cottage: () => house('#F4E6C8', '#C9574C'),
  bluehouse: () => house('#BFD9F2', '#2E4A7A', 6, 4.5),
  shop: () => { const g = house('#F4F1EA', '#2FA394', 6, 5, 3.6); for (let i = 0; i < 6; i++) g.add(mesh(G.box(1, 0.08, 1.4), i % 2 ? '#F4F1EA' : '#E2574C', -2.5 + i, 2.7, 3.1, { rx: 0.4, noOutline: true })); return g; },
  tower: () => { const g = new THREE.Group(); g.add(cyl(2.2, 2.4, 9, '#D8D3CA', 0, 0, 0, { seg: 14 }), mesh(G.cone(2.8, 3.4, 14), '#5D3A9C', 0, 10.7, 0)); for (let i = 0; i < 3; i++) g.add(win(0, 2.5 + i * 2.6, 2.25)); return g; },
  barn: () => { const g = house('#B8463C', '#F4F1EA', 7, 6, 4); g.add(boxB(2.6, 2.8, 0.1, '#F4F1EA', 0, 0, 3.02)); return g; },
  villa: () => { const g = new THREE.Group(); g.add(boxB(8, 3, 6, '#F4F1EA', 0, 0, 0), boxB(5, 2.8, 5, '#E8E4DC', -1.2, 3, -0.4), boxB(8.4, 0.2, 6.4, '#5D6672', 0, 3, 0), boxB(5.4, 0.2, 5.4, '#5D6672', -1.2, 5.8, -0.4), mesh(G.box(6, 2, 0.06), M('#8FD3FF', { emissive: '#2C7FBF', emissiveIntensity: 0.15, night: '#FFD58A' }), 0.5, 1.4, 3.03, { noOutline: true })); return g; },
  hut: () => { const g = new THREE.Group(); g.add(boxB(3.4, 2.8, 3, '#F29A4A', 0, 0.3, 0), mesh(G.roof(3.8, 1.2, 3.6), '#F4F1EA', 0, 3.1, 0), boxB(1, 1.9, 0.08, '#F4F1EA', 0, 0.3, 1.52), boxB(3.6, 0.3, 3.4, '#B98757', 0, 0, 0)); return g; },
  greenhouse: () => { const g = new THREE.Group(); g.add(boxB(6, 2.6, 4, M('#CFF4E6', { transparent: true, opacity: 0.45 }), 0, 0, 0), mesh(G.roof(6.2, 1.4, 4.2), M('#CFF4E6', { transparent: true, opacity: 0.45 }), 0, 2.6, 0)); for (let x = -3; x <= 3; x += 1.5) g.add(boxB(0.1, 2.6, 0.1, '#F4F1EA', x, 0, 2), boxB(0.1, 2.6, 0.1, '#F4F1EA', x, 0, -2)); for (let i = 0; i < 4; i++) g.add(F.shrub(i * 0.3, true)); g.children.slice(-4).forEach((s, i) => s.position.set(-2 + i * 1.3, 0, 0)); return g; },
  castle: () => { const g = new THREE.Group(); g.add(cyl(2.6, 2.8, 8, '#B9B3A6', 0, 0, 0, { seg: 12 })); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.add(boxB(0.8, 1, 0.8, '#B9B3A6', Math.cos(a) * 2.4, 8, Math.sin(a) * 2.4)); } g.add(boxB(1.2, 2.2, 0.1, '#6E4B30', 0, 0, 2.75), cyl(0.05, 0.05, 3, '#2E3440', 0, 8, 0, { seg: 4 }), mesh(G.box(1.2, 0.7, 0.04), '#7EE04A', 0.6, 10.5, 0)); return g; },
  cafe: () => { const g = house('#F2C06B', '#6E4B30', 5, 4); g.add(PR.umbrellaTable('#2FA394')); g.children[g.children.length - 1].position.set(-1.5, 0, 4); g.add(PR.umbrellaTable('#E86AA6')); g.children[g.children.length - 1].position.set(1.8, 0, 4.2); return g; },
  windmill: () => { const g = new THREE.Group(); g.add(cyl(1.6, 2.2, 7, '#F4F1EA', 0, 0, 0, { seg: 10 }), mesh(G.cone(1.9, 2, 10), '#6E4B30', 0, 8, 0)); const r = new THREE.Group(); r.position.set(0, 6.6, 1.9); for (let i = 0; i < 4; i++) r.add(mesh(G.box(0.5, 4.6, 0.08), '#E8DCC8', Math.cos(i * Math.PI / 2) * 2.3, Math.sin(i * Math.PI / 2) * 2.3, 0, { rz: i * Math.PI / 2 + Math.PI / 2 })); r.userData.dynamic = true; r.userData.spin = 0.6; g.add(r); return g; },
  lighthouse: () => { const l = PR.lighthouse(); l.scale.setScalar(0.5); const g = new THREE.Group(); g.add(l); return g; },
};
const NATURE = {
  oak: (s) => F.broadleaf(s, 1, 'green'), deeptree: (s) => F.broadleaf(s, 1.1, 'deep'), blossom: (s) => F.broadleaf(s, 0.9, 'blossom'), autumn: (s) => F.broadleaf(s, 1, 'autumn'), limetree: (s) => F.broadleaf(s, 0.9, 'lime'),
  pine: (s) => F.conifer(s, 5, 0.9), palm: (s) => F.palm(s, 1), birch: (s) => F.birch(s, 1), cypress: (s) => F.cypress(s, 1), shrub: (s) => F.shrub(s, false), flowershrub: (s) => F.shrub(s, true),
  rock: (s) => PR.rock(s, 1), boulder: (s) => PR.rock(s, 2.6), flowerbed: (s) => PR.flowerBed(3, 1.4, s), planter: (s) => PR.planter(2, 1, s),
  stones: (s) => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const r = PR.rock(s + i, 0.5 + (i % 3) * 0.3); r.position.set(Math.cos(i * 1.3) * 1.2, 0, Math.sin(i * 1.3) * 1.2); g.add(r); } return g; },
};
const PROPS = {
  bench: () => PR.bench(0), lamp: () => PR.lamp(), bike: () => PR.bike(0), picnic: () => PR.picnic(), parasol: () => PR.umbrellaTable('#E2574C'), fence: () => PR.fence(4), cone: () => PR.cone(), bin: () => PR.bin(), hydrant: () => PR.hydrant(), mailbox: () => PR.mailbox(), fountain: () => PR.fountain(),
  rowboat: () => PR.boat('#3D7FD9'),
  campfire: () => { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(mesh(G.sph(0.25, 0), '#8C8A80', Math.cos(a) * 0.7, 0.1, Math.sin(a) * 0.7)); } g.add(mesh(G.box(0.15, 0.15, 1.2), '#6E4B30', 0, 0.15, 0, { ry: 0.5 }), mesh(G.box(0.15, 0.15, 1.2), '#6E4B30', 0, 0.2, 0, { ry: -0.6 }), mesh(G.cone(0.35, 0.9, 6), M('#FFB648', { glow: true }), 0, 0.6, 0, { noOutline: true })); return g; },
  tent: () => { const g = new THREE.Group(); g.add(mesh(G.cone(2.2, 2.4, 4), '#2FA394', 0, 1.2, 0, { ry: Math.PI / 4 }), mesh(G.box(0.8, 1.2, 0.05), '#1F2630', 0, 0.6, 1.5, { noOutline: true })); return g; },
  stall: () => { const g = new THREE.Group(); g.add(boxB(3, 1, 1.4, '#B98757', 0, 0, 0), cyl(0.05, 0.05, 2.6, '#2E3440', -1.4, 0, 0.6, { seg: 4 }), cyl(0.05, 0.05, 2.6, '#2E3440', 1.4, 0, 0.6, { seg: 4 })); for (let i = 0; i < 5; i++) g.add(mesh(G.box(0.62, 0.06, 1.8), i % 2 ? '#F4F1EA' : '#7EE04A', -1.24 + i * 0.62, 2.6, 0.2, { rx: 0.2, noOutline: true })); for (let i = 0; i < 4; i++) g.add(mesh(G.sph(0.18, 1), ['#E2574C', '#F29A4A', '#F2C06B', '#5FAE57'][i], -1 + i * 0.66, 1.15, 0)); return g; },
  flag: () => { const g = new THREE.Group(); g.add(cyl(0.06, 0.06, 6, '#D8D3CC', 0, 0, 0, { seg: 6 }), mesh(G.box(1.8, 1.1, 0.04), '#7EE04A', 0.9, 5.3, 0)); return g; },
  statue: () => { const g = new THREE.Group(); g.add(boxB(1.6, 1.2, 1.6, '#B9B3A6', 0, 0, 0)); const c = createCharacter({ ...npcOutfit('statue'), skin: '#C9C3B5', top_color: '#C9C3B5', bottom_color: '#C9C3B5', hair_color: '#C9C3B5', hat_color: '#C9C3B5', shoes_color: '#C9C3B5', bag_color: '#C9C3B5' }, { detail: 'lo', scale: 1.4 }); c.root.position.y = 1.2; c.emote('point', 1e9); c.update(0.5, {}); g.add(c.root); return g; },
  well: () => { const g = new THREE.Group(); g.add(cyl(1, 1.1, 1, '#9A968E', 0, 0, 0, { seg: 12 }), cyl(0.85, 0.85, 0.05, '#2B6A8A', 0, 0.9, 0, { seg: 12 }), boxB(0.12, 2.2, 0.12, '#6E4B30', -0.9, 0, 0), boxB(0.12, 2.2, 0.12, '#6E4B30', 0.9, 0, 0), mesh(G.roof(2.4, 0.8, 1.6), '#C9574C', 0, 2.2, 0, { ry: Math.PI / 2 })); return g; },
  pond: () => { const g = new THREE.Group(); g.add(mesh(new THREE.CircleGeometry(3, 24), M('#4FA8D8', { emissive: '#2C7FBF', emissiveIntensity: 0.15 }), 0, 0.06, 0, { rx: -Math.PI / 2, noOutline: true })); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; g.add(PR.rock(i * 0.1, 0.4)); g.children[g.children.length - 1].position.set(Math.cos(a) * 3.1, 0, Math.sin(a) * 3.1); } return g; },
  swing: () => { const g = new THREE.Group(); for (const x of [-1.2, 1.2]) g.add(mesh(G.box(0.12, 2.8, 0.12), '#E2574C', x, 1.3, 0, { rz: x > 0 ? 0.12 : -0.12 })); g.add(mesh(G.box(2.8, 0.12, 0.12), '#E2574C', 0, 2.7, 0), mesh(G.box(0.6, 0.06, 0.3), '#2E3440', 0, 0.7, 0), cyl(0.01, 0.01, 2, '#2E3440', -0.28, 0.7, 0, { seg: 3 }), cyl(0.01, 0.01, 2, '#2E3440', 0.28, 0.7, 0, { seg: 3 })); return g; },
};
const VEH = { sailboat: () => V.sailboat('#E2574C'), fishing: () => V.fishingBoat('#4C9A4A'), tug: () => V.tugboat(), balloon: () => V.balloon(['#B07BE0', '#F2C06B']), plane: () => V.propPlane('#3D7FD9') };
const ROLES = ['tourist', 'chef', 'builder', 'farmer', 'fisher', 'artist', 'kid', 'busker', 'jogger', 'elder', 'officer', 'firefighter', 'astronaut', 'diver', 'dj', 'mayor'];
const ICON = { cottage: '🏠', bluehouse: '🏡', shop: '🏪', tower: '🗼', barn: '🛖', villa: '🏢', hut: '⛱', greenhouse: '🌿', castle: '🏰', cafe: '☕', windmill: '🌬', lighthouse: '🗼', oak: '🌳', deeptree: '🌲', blossom: '🌸', autumn: '🍂', limetree: '🌳', pine: '🌲', palm: '🌴', birch: '🌳', cypress: '🌲', shrub: '🌱', flowershrub: '🌼', rock: '🪨', boulder: '🪨', flowerbed: '🌷', planter: '🪴', stones: '🪨', bench: '🪑', lamp: '💡', bike: '🚲', picnic: '🧺', parasol: '⛱', fence: '🚧', cone: '🔶', bin: '🗑', hydrant: '🚒', mailbox: '📮', fountain: '⛲', rowboat: '🛶', campfire: '🔥', tent: '⛺', stall: '🛒', flag: '🚩', statue: '🗿', well: '🪣', pond: '💧', swing: '🎠', sailboat: '⛵', fishing: '🚤', tug: '🚢', balloon: '🎈', plane: '🛩' };
const RAD = { cottage: 3, bluehouse: 3.4, shop: 3.6, tower: 2.4, barn: 4.2, villa: 4.6, hut: 2, greenhouse: 3.4, castle: 2.8, cafe: 3, windmill: 2.2, lighthouse: 2.5, fountain: 2.4, well: 1.2, tent: 1.8, stall: 1.6, statue: 1, boulder: 1.8, swing: 1.4 };

export function createMaker(core, game) {
  K.style();
  const land = core.LANDS.find(l => l.id === 'maker'); if (!land) return null;
  const st = core.st, WY = core.WATER_Y;
  const X0 = land.x - land.hx, Z0 = land.z - land.hz, NX = land.hx * 2 + 1, NZ = land.hz * 2 + 1;
  const safe = core.gen.extra?.makerSafe || [];
  const inSafe = (x, z, pad = 0) => safe.some(s => Math.hypot(x - s.x, z - s.z) < s.r + pad);
  const sd = (x, z) => sdRR(x - land.x, z - land.z, land.hx, land.hz, land.r);
  const H = new Float32Array(NX * NZ), C = new Uint8Array(NX * NZ);
  // default terrain: gentle meadows, flat where the workshop / portal / pier / helipad stand
  const base = () => { for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + i, z = Z0 + j, d = sd(x, z); const k = j * NX + i; let h = 0.25 + Math.sin(x * 0.11) * Math.cos(z * 0.09) * 0.35 + Math.sin(x * 0.04 + z * 0.05) * 0.4; if (inSafe(x, z, 4)) h *= Math.min(1, Math.max(0, (Math.min(...safe.map(s => Math.hypot(x - s.x, z - s.z) - s.r)) ) / 4)); h = Math.max(0, h); const edge = K.clamp(-d / 7, 0, 1); H[k] = h * edge; C[k] = d > -4 ? 2 : (Math.sin(x * 0.3) * Math.cos(z * 0.27) > 0.75 ? 1 : 0); } };
  base();
  const save = (() => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } })();
  const b64 = (arr) => { const u = new Uint8Array(arr.buffer); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  const unb64 = (s, T) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new T(u.buffer); };
  if (save?.h && save.nx === NX && save.nz === NZ) { try { H.set(unb64(save.h, Float32Array)); C.set(unb64(save.c, Uint8Array)); } catch { base(); } }

  // ---- terrain mesh
  const geo = new THREE.PlaneGeometry(NX - 1, NZ - 1, NX - 1, NZ - 1); geo.rotateX(-Math.PI / 2); geo.translate(X0 + (NX - 1) / 2, 0, Z0 + (NZ - 1) / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const palette = PAINT.map(p => new THREE.Color(p[1]));
  // PlaneGeometry vertex order: rows along z (top to bottom after rotation), columns along x
  const vIndex = (i, j) => j * NX + i;
  function refresh(i0 = 0, j0 = 0, i1 = NX - 1, j1 = NZ - 1) {
    for (let j = Math.max(0, j0); j <= Math.min(NZ - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(NX - 1, i1); i++) {
      const k = j * NX + i, v = vIndex(i, j), x = X0 + i, z = Z0 + j, d = sd(x, z); const h = d > 0.5 ? -1.6 : H[k]; pos.setY(v, h);
      const c = palette[C[k]], shade = 0.92 + Math.min(0.16, h * 0.02) + ((i * 7 + j * 13) % 5) * 0.012; col[v * 3] = c.r * shade; col[v * 3 + 1] = c.g * shade; col[v * 3 + 2] = c.b * shade; }
    pos.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.computeVertexNormals();
  }
  refresh();
  const terrain = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ vertexColors: true })); terrain.receiveShadow = true; terrain.userData.noOutline = true; core.scene.add(terrain);
  const hAt = (x, z) => { const fx = K.clamp(x - X0, 0, NX - 1.001), fz = K.clamp(z - Z0, 0, NZ - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j; const a = H[j * NX + i], b = H[j * NX + i + 1], c = H[(j + 1) * NX + i], d = H[(j + 1) * NX + i + 1]; return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w; };
  core.addGround((x, z) => (Math.abs(x - land.x) <= land.hx && Math.abs(z - land.z) <= land.hz && sd(x, z) <= 0.5 ? hAt(x, z) : null));

  // ---- placed objects
  const objs = []; // { k, cat, x, z, ry, s, obj, npc?, dog? , r }
  const ALL = { ...Object.fromEntries(Object.entries(BUILD).map(([k, f]) => [k, { cat: 'build', f }])), ...Object.fromEntries(Object.entries(NATURE).map(([k, f]) => [k, { cat: 'nature', f }])), ...Object.fromEntries(Object.entries(PROPS).map(([k, f]) => [k, { cat: 'props', f }])), ...Object.fromEntries(Object.entries(VEH).map(([k, f]) => [k, { cat: 'veh', f }])), ...Object.fromEntries(ROLES.map(r => ['npc:' + r, { cat: 'npc', role: r }])), ...Object.fromEntries(BREED_KEYS.map(b => ['dog:' + b, { cat: 'dog', breed: b }])) };
  function spawn(o) {
    const def = ALL[o.k]; if (!def) return null; const y = hAt(o.x, o.z);
    if (def.cat === 'npc') { const c = createCharacter(npcOutfit('mk' + o.x + o.z, null, def.role), { detail: 'hi', scale: def.role === 'kid' ? 0.75 : 1 }); c.root.position.set(o.x, y + 0.08, o.z); c.root.rotation.y = o.ry; core.scene.add(c.root); const n = { id: 'mk' + Math.random(), name: def.role.toUpperCase(), role: def.role, mode: 'walk', char: c, x: o.x, z: o.z, home: { x: o.x, z: o.z, r: 5 }, sp: 1.1, tx: o.x, tz: o.z, wait: Math.random() * 3, baseRy: o.ry }; core.npcs.push(n); o.obj = c.root; o.npc = n; }
    else if (def.cat === 'dog') { const d = makeDog(def.breed); d.root.position.set(o.x, y, o.z); d.root.rotation.y = o.ry; core.scene.add(d.root); o.obj = d.root; o.dog = { d, home: { x: o.x, z: o.z }, x: o.x, z: o.z, tx: o.x, tz: o.z, wait: 0, face: o.ry }; }
    else { const g = def.f((Math.abs(o.x * 13.7 + o.z * 7.1) % 1) || 0.4); g.position.set(o.x, def.cat === 'veh' && o.k !== 'balloon' && o.k !== 'plane' ? Math.max(y, WY + 0.1) : y, o.z); g.rotation.y = o.ry; g.scale.setScalar(o.s || 1); core.scene.add(g); o.obj = g; o.r = (RAD[o.k] || 0) * (o.s || 1); }
    objs.push(o); return o;
  }
  function despawn(o) { core.scene.remove(o.obj); if (o.npc) { const i = core.npcs.indexOf(o.npc); if (i >= 0) core.npcs.splice(i, 1); } const i = objs.indexOf(o); if (i >= 0) objs.splice(i, 1); }
  core.addCollide((x, z, r) => { for (const o of objs) { if (!o.r) continue; const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + r; if (d < m && d > 1e-4) { x = o.x + dx / d * m; z = o.z + dz / d * m; } } return [x, z]; });
  (save?.objs || []).forEach(o => spawn({ ...o }));
  let saveT = 0; const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify({ nx: NX, nz: NZ, h: b64(H), c: b64(C), objs: objs.map(({ k, x, z, ry, s }) => ({ k, x, z, ry, s })) })); } catch (e) { K.alert(core.container, 'Could not save the island (browser storage full?)', '', 2); } }, 400); };

  // ---- tools
  const TERRAIN = [
    ['raise', '⬆', 'Raise'], ['lower', '⬇', 'Lower'], ['dig', '⛏', 'Dig a pit'], ['hill', '⛰', 'Hill'], ['crater', '🕳', 'Crater'], ['flatten', '▭', 'Flatten'], ['smooth', '〰', 'Smooth'], ['plateau', '🟫', 'Plateau (+3 m)'], ['terrace', '🪜', 'Terraces'], ['rough', '🌋', 'Roughen'], ['sea', '🌊', 'Level to sea'], ['reset', '♻', 'Reset ground'],
  ];
  const tools = [...TERRAIN.map(([id, ic, nm]) => ({ id: 't:' + id, cat: 'terrain', ic, nm })), ...PAINT.map(([id, c]) => ({ id: 'p:' + PAINT.findIndex(p => p[0] === id), cat: 'paint', ic: '🎨', nm: 'Paint ' + id, color: c })),
    ...Object.keys(BUILD).map(k => ({ id: k, cat: 'build', ic: ICON[k], nm: k })), ...Object.keys(NATURE).map(k => ({ id: k, cat: 'nature', ic: ICON[k], nm: k })), ...Object.keys(PROPS).map(k => ({ id: k, cat: 'props', ic: ICON[k], nm: k })), ...Object.keys(VEH).map(k => ({ id: k, cat: 'veh', ic: ICON[k], nm: k })),
    ...ROLES.map(r => ({ id: 'npc:' + r, cat: 'npc', ic: '🧑', nm: r })), ...BREED_KEYS.map(b => ({ id: 'dog:' + b, cat: 'dog', ic: '🐕', nm: BREEDS[b].name })),
    { id: 'x:move', cat: 'edit', ic: '✋', nm: 'Move (pick, then place)' }, { id: 'x:rotate', cat: 'edit', ic: '↻', nm: 'Rotate object' }, { id: 'x:delete', cat: 'edit', ic: '🧽', nm: 'Delete object' }, { id: 'x:clone', cat: 'edit', ic: '⧉', nm: 'Copy object' }];
  const CATS = [['terrain', 'Terrain'], ['paint', 'Paint'], ['build', 'Buildings'], ['nature', 'Nature'], ['props', 'Props'], ['veh', 'Vehicles'], ['npc', 'People'], ['dog', 'Dogs'], ['edit', 'Edit']];
  const COUNT = tools.length; // real number of tools in the catalog (undo, redo and clear are extra actions, not counted)
  let open = false, tool = tools[0], cat = 'terrain', brush = 4, ry = 0, size = 1, carry = null, ui = null;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48), new THREE.MeshBasicMaterial({ color: '#7EE04A', transparent: true, opacity: 0.9, depthTest: false })); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 10; ring.visible = false; core.scene.add(ring);
  const undo = [], redo = [];
  function snapshot(i0, j0, i1, j1) { const s = { i0: Math.max(0, i0), j0: Math.max(0, j0), i1: Math.min(NX - 1, i1), j1: Math.min(NZ - 1, j1) }; const n = (s.i1 - s.i0 + 1) * (s.j1 - s.j0 + 1); s.h = new Float32Array(n); s.c = new Uint8Array(n); let q = 0; for (let j = s.j0; j <= s.j1; j++) for (let i = s.i0; i <= s.i1; i++) { s.h[q] = H[j * NX + i]; s.c[q++] = C[j * NX + i]; } return s; }
  function restore(s) { const now = snapshot(s.i0, s.j0, s.i1, s.j1); let q = 0; for (let j = s.j0; j <= s.j1; j++) for (let i = s.i0; i <= s.i1; i++) { H[j * NX + i] = s.h[q]; C[j * NX + i] = s.c[q++]; } refresh(s.i0, s.j0, s.i1, s.j1); return now; }
  function pushUndo(op) { undo.push(op); if (undo.length > 60) undo.shift(); redo.length = 0; }
  function doUndo(stackA, stackB) { const op = stackA.pop(); if (!op) { game.audio.sfx.nope?.(); return; } game.audio.sfx.undo();
    if (op.type === 'terrain') stackB.push({ type: 'terrain', s: restore(op.s) });
    else if (op.type === 'place') { despawn(op.o); stackB.push({ type: 'unplace', o: op.o }); }
    else if (op.type === 'unplace') { spawn(op.o); stackB.push({ type: 'place', o: op.o }); }
    else if (op.type === 'move') { const { o, from } = op, to = { x: o.x, z: o.z, ry: o.ry }; Object.assign(o, from); despawn(o); spawn(o); stackB.push({ type: 'move', o, from: to }); }
    persist(); }
  let stroke = null, flatH = 0;
  function sculpt(p, dt, first) {
    const R = brush, ci = Math.round(p.x - X0), cj = Math.round(p.z - Z0), r = Math.ceil(R) + 1;
    if (first) { stroke = { type: 'terrain', s: snapshot(ci - 24, cj - 24, ci + 24, cj + 24) }; flatH = hAt(p.x, p.z); }
    const id = tool.id.slice(2); const isPaint = tool.cat === 'paint';
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (i < 0 || j < 0 || i >= NX || j >= NZ) continue; const x = X0 + i, z = Z0 + j, d = Math.hypot(x - p.x, z - p.z); if (d > R) continue; if (sd(x, z) > -1) continue; if (!isPaint && inSafe(x, z, 1.5)) continue;
      // grow the undo snapshot if the stroke leaves it
      if (stroke && (i < stroke.s.i0 || i > stroke.s.i1 || j < stroke.s.j0 || j > stroke.s.j1)) { const big = snapshot(Math.min(i, stroke.s.i0) - 8, Math.min(j, stroke.s.j0) - 8, Math.max(i, stroke.s.i1) + 8, Math.max(j, stroke.s.j1) + 8); // keep original values inside the old box
        let q = 0; for (let jj = stroke.s.j0; jj <= stroke.s.j1; jj++) for (let ii = stroke.s.i0; ii <= stroke.s.i1; ii++) { const qq = (jj - big.j0) * (big.i1 - big.i0 + 1) + (ii - big.i0); big.h[qq] = stroke.s.h[q]; big.c[qq] = stroke.s.c[q++]; } stroke.s = big; }
      const k = j * NX + i, f = Math.pow(1 - d / R, 1.5), s = dt * 6 * f;
      if (isPaint) { if (f > 0.15) C[k] = Number(id); continue; }
      const h = H[k];
      if (id === 'raise') H[k] = Math.min(18, h + s * 1.2); else if (id === 'lower') H[k] = Math.max(-4, h - s * 1.2); else if (id === 'dig') H[k] = Math.max(-4, h - s * 3);
      else if (id === 'hill') H[k] = Math.min(18, h + s * 2.5 * f); else if (id === 'crater') { const rr = d / R; H[k] = Math.max(-4, Math.min(18, h + s * (rr < 0.7 ? -2.4 : 2.4))); }
      else if (id === 'flatten') H[k] = h + (flatH - h) * Math.min(1, s * 2); else if (id === 'plateau') H[k] = h + (flatH + 3 - h) * Math.min(1, s * 2) * (f > 0.3 ? 1 : 0.3);
      else if (id === 'smooth') { let a = 0, n = 0; for (let b = -1; b <= 1; b++) for (let c2 = -1; c2 <= 1; c2++) { const kk = (j + b) * NX + (i + c2); if (kk >= 0 && kk < H.length) { a += H[kk]; n++; } } H[k] = h + (a / n - h) * Math.min(1, s * 2); }
      else if (id === 'terrace') H[k] = h + (Math.round(h) - h) * Math.min(1, s * 2); else if (id === 'rough') H[k] = Math.min(18, Math.max(-4, h + (Math.random() - 0.5) * s * 1.5));
      else if (id === 'sea') H[k] = h + (-1.4 - h) * Math.min(1, s * 2); else if (id === 'reset') H[k] = h + (0.25 - h) * Math.min(1, s * 2);
    }
    refresh(ci - r, cj - r, ci + r, cj + r);
    for (const o of objs) if (Math.hypot(o.x - p.x, o.z - p.z) < R + 1) { const y = hAt(o.x, o.z); if (o.npc) o.npc.char.root.position.y = y + 0.08; else if (o.dog) o.obj.position.y = y; else o.obj.position.y = ALL[o.k].cat === 'veh' && o.k !== 'balloon' && o.k !== 'plane' ? Math.max(y, WY + 0.1) : y; }
  }
  function nearestObj(p, max = 3) { let best = null, bd = max; for (const o of objs) { const d = Math.hypot(o.x - p.x, o.z - p.z) - (o.r || 0) * 0.6; if (d < bd) { bd = d; best = o; } } return best; }
  function apply(p) {
    if (tool.cat === 'edit') {
      const id = tool.id.slice(2);
      if (id === 'move') { if (!carry) { const o = nearestObj(p); if (!o) return K.alert(core.container, 'Click an object to pick it up', 'info', 1.4); carry = { o, from: { x: o.x, z: o.z, ry: o.ry } }; o.obj.visible = false; game.audio.sfx.pickup(); K.alert(core.container, 'Now click where it should go', 'info', 1.6); return; }
        const o = carry.o; despawn(o); o.x = p.x; o.z = p.z; spawn(o); pushUndo({ type: 'move', o, from: carry.from }); carry = null; game.audio.sfx.build(); persist(); return; }
      const o = nearestObj(p); if (!o) return K.alert(core.container, 'No object here', 'info', 1.2);
      if (id === 'rotate') { const from = { x: o.x, z: o.z, ry: o.ry }; o.ry += Math.PI / 4; o.obj.rotation.y = o.ry; pushUndo({ type: 'move', o, from }); game.audio.sfx.click?.(); }
      if (id === 'delete') { despawn(o); pushUndo({ type: 'unplace', o }); game.audio.sfx.dig(); }
      if (id === 'clone') { const c = spawn({ k: o.k, x: o.x + 3, z: o.z + 1, ry: o.ry, s: o.s }); if (c) pushUndo({ type: 'place', o: c }); game.audio.sfx.build(); }
      persist(); return;
    }
    if (inSafe(p.x, p.z, 0) && (tool.cat === 'build' || tool.cat === 'veh')) return K.alert(core.container, 'Keep the workshop, portal, pier and helipad clear', 'info', 1.6);
    if (objs.length >= 400) return K.alert(core.container, 'This island is full (400 objects). Delete something first.', '', 2);
    const o = spawn({ k: tool.id, x: p.x, z: p.z, ry, s: size }); if (!o) return; pushUndo({ type: 'place', o }); game.audio.sfx.build(); core.dust(p.x, p.z, tool.cat === 'build' ? 0.6 : 0.2, hAt(p.x, p.z)); persist();
    game.unlock?.('maker'); game.progress?.('maker');
    if (objs.length >= 25) game.unlock?.('architect');
  }
  const saveFlags = {};
  // ---- pointer: left button builds while the toolkit is open (camera: right-drag)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hit(e) { const r = core.renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, core.camera); const h = ray.intersectObject(terrain, false)[0]; if (!h) return null; if (sd(h.point.x, h.point.z) > -1) return null; return h.point; }
  let down = null, lastT = 0;
  const cv = core.renderer.domElement;
  core.addClick(() => open && core.mode === 'walk'); // while building, a click never selects a room or walks the player
  cv.parentElement.addEventListener('pointerdown', (e) => { if (!open || e.button !== 0 || e.target !== cv || core.mode !== 'walk') return; const p = hit(e); if (!p) return; e.stopPropagation(); e.preventDefault(); cv.setPointerCapture?.(e.pointerId);
    if (tool.cat === 'terrain' || tool.cat === 'paint') { down = { id: e.pointerId }; lastT = performance.now(); sculpt(p, 0.05, true); game.audio.sfx[tool.cat === 'paint' ? 'click' : 'dig']?.(); } else apply(p); }, true);
  cv.parentElement.addEventListener('pointermove', (e) => { if (!open) return; const p = hit(e); ring.visible = !!p && core.mode === 'walk'; if (p) { ring.position.set(p.x, p.y + 0.15, p.z); const rr = tool.cat === 'terrain' || tool.cat === 'paint' ? brush : Math.max(0.8, (RAD[tool.id] || 1) * size); ring.scale.setScalar(rr); ring.material.color.set(tool.cat === 'edit' ? '#F2C06B' : tool.cat === 'paint' ? tool.color : '#7EE04A'); }
    if (down && down.id === e.pointerId && p) { e.stopPropagation(); const now = performance.now(); sculpt(p, Math.min(0.08, (now - lastT) / 1000), false); lastT = now; } }, true);
  const up = (e) => { if (down && down.id === e.pointerId) { down = null; if (stroke) { pushUndo(stroke); stroke = null; persist(); } e.stopPropagation(); } };
  cv.parentElement.addEventListener('pointerup', up, true); cv.parentElement.addEventListener('pointercancel', up, true);

  // ---- UI
  function paintUi() {
    if (!ui) return; const list = tools.filter(t => t.cat === cat);
    ui.innerHTML = `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><b style="font:900 13px system-ui;letter-spacing:.1em;color:#7EE04A;margin-right:6px">MAKER TOOLKIT · ${COUNT} TOOLS</b>${CATS.map(([id, nm]) => `<button class="sx-btn${id === cat ? ' go' : ''}" data-cat="${id}">${nm}</button>`).join('')}
      <span style="flex:1"></span><button class="sx-btn" data-act="undo" title="Ctrl+Z">↶ Undo</button><button class="sx-btn" data-act="redo" title="Ctrl+Y">↷ Redo</button><button class="sx-btn" data-act="clear">Clear island</button><button class="sx-btn" data-act="close">Close (B)</button></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px;max-height:150px;overflow:auto">${list.map(t => `<button class="sx-btn${t === tool ? ' go' : ''}" data-tool="${t.id}" style="padding:6px;text-align:center;font-size:11.5px;text-transform:capitalize">${t.color ? `<i style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${t.color};vertical-align:-2px"></i>` : t.ic} ${t.nm}</button>`).join('')}</div>
      <div style="display:flex;gap:14px;align-items:center;margin-top:8px;font-size:12px;opacity:.9">${tool.cat === 'terrain' || tool.cat === 'paint' ? `<label>Brush ${brush} m <input type="range" min="1" max="12" step="1" value="${brush}" data-k="brush"></label>` : tool.cat !== 'edit' ? `<label>Size ${size.toFixed(1)}× <input type="range" min="0.5" max="2.5" step="0.1" value="${size}" data-k="size"></label><span>Rotation ${Math.round(ry * 180 / Math.PI)}° (R)</span>` : ''}
      <span style="opacity:.7">Left-click: ${tool.cat === 'terrain' || tool.cat === 'paint' ? 'hold & drag to sculpt' : 'place'} · Right-drag: camera · ${objs.length}/400 objects · saved in this browser</span></div>`;
  }
  function openUi() {
    if (open) return; const inside = sd(st.x, st.z) < 30; if (!inside) { K.alert(core.container, 'The toolkit works on MAKER ISLE (west). Take the portal or ferry there, then press B.', 'info', 3); return; }
    open = true; ui = K.el('div', 'sx-panel'); ui.style.cssText = 'left:50%;right:auto;top:auto;bottom:14px;transform:translateX(-50%);width:min(980px,96vw)'; core.container.append(ui); paintUi();
    ui.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; game.audio.sfx.click?.(); if (b.dataset.cat) { cat = b.dataset.cat; tool = tools.find(t => t.cat === cat); } if (b.dataset.tool) tool = tools.find(t => t.id === b.dataset.tool); const a = b.dataset.act; if (a === 'undo') doUndo(undo, redo); if (a === 'redo') doUndo(redo, undo); if (a === 'close') closeUi(); if (a === 'clear') clearAll(); if (carry && tool.id !== 'x:move') { carry.o.obj.visible = true; carry = null; } paintUi(); });
    ui.addEventListener('input', (e) => { const k = e.target.dataset.k; if (k === 'brush') brush = Number(e.target.value); if (k === 'size') size = Number(e.target.value); paintUi(); });
    ui.addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  function closeUi() { open = false; ui?.remove(); ui = null; ring.visible = false; if (carry) { carry.o.obj.visible = true; carry = null; } }
  function clearAll() { if (!confirm('Clear Maker Isle? This removes every object you placed and resets the ground. (Undo will not bring it back.)')) return; [...objs].forEach(despawn); base(); refresh(); undo.length = redo.length = 0; persist(); }
  K.onKeys(core, (k, e) => {
    if (k === 'b' && (core.mode === 'walk')) { open ? closeUi() : openUi(); return; }
    if (!open) return; if (k === 'r') { ry += Math.PI / 4; paintUi(); } if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); doUndo(undo, redo); } if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); doUndo(redo, undo); } if (k === '[') { brush = Math.max(1, brush - 1); paintUi(); } if (k === ']') { brush = Math.min(12, brush + 1); paintUi(); }
  });
  core.addSystem({ update(dt, t) {
    if (open && (core.mode !== 'walk' || sd(st.x, st.z) > 60)) closeUi();
    for (const o of objs) { if (o.dog) { const D = o.dog; D.wait -= dt; if (D.wait <= 0) { const a = Math.random() * 6.28; D.tx = D.home.x + Math.cos(a) * 4; D.tz = D.home.z + Math.sin(a) * 4; D.wait = K.rnd(2, 6); } const dx = D.tx - D.x, dz = D.tz - D.z, d = Math.hypot(dx, dz); let sp = 0; if (d > 0.3) { sp = 1.4; D.x += dx / d * sp * dt; D.z += dz / d * sp * dt; D.face += K.angDiff(D.face, Math.atan2(dx, dz)) * Math.min(1, dt * 6); } o.obj.position.set(D.x, hAt(D.x, D.z), D.z); o.obj.rotation.y = D.face; D.d.update(dt, { speed: sp, wag: 1 }); }
      else if (!o.npc) o.obj.traverse?.(c => { if (c.userData.spin) c.rotation.z += dt * c.userData.spin; }); }
  } });
  return { open: openUi, close: closeUi, get isOpen() { return open; }, count: COUNT, catalog: tools.length, get placed() { return objs.length; }, categories: CATS.length };
}
