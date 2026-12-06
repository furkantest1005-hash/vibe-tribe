// World v4 islands: LAUNCH CAPE (rocket, gantry, Mission Control), CASCADE COVE (cliff, great waterfall with a
// hidden cave, Coral Bay town) and the shell of MAKER ISLE (the terrain itself is built by systems/maker.js).
// Everything is fictional: invented names, no real brands or people.
import * as THREE from 'three';
import { M, G, mesh, boxB, cyl, INK, rng, hash } from './toon.js';
import * as F from './flora.js';
import * as P from './props.js';
import { makeRocket, makeGantry, makePad } from './rocket.js';
import { makeBuilding, nameBoard } from './buildings.js';
import * as V from './vehicles.js';
import { makeJetSki } from './systems/vessels.js';

const ROCK = ['#9C968C', '#8A847B', '#B3AC9D', '#7E786F'];

export function buildExpansion(ctx) {
  const { root, inst, at, addC, addBox, addPlat, labels, anim, doors, stations, npcs, coins, seats, pickups, steps } = ctx;
  const h = ctx.h; const extra = ctx.extra = { helipads: [], radars: [], falls: null, rocket: null, zips: [], fountains: [], huts: [] };
  const tree = (key, x, z, s = 1, ry = 0, r = 0.5) => { inst.place(key, () => ({ palm: F.palm, oak: (q) => F.broadleaf(q, 1.3, 'deep'), blossom: (q) => F.broadleaf(q, 1, 'blossom'), birch: F.birch, pine: (q) => F.conifer(q, 5, 0.9), cypress: F.cypress, shrub: (q) => F.shrub(q, true), autumn: (q) => F.broadleaf(q, 1.1, 'autumn') })[key](hash(key + 'x') + 0.2), x, 0, z, ry, s); if (r) addC(x, z, r * s); };
  const npc = (id, role, name, x, z, ry, extra2 = {}) => { npcs.push({ id, role, name, x, z, ry, mode: 'stand', ...extra2 }); addC(x, z, 0.45); };
  const coinLine = (ax, az, bx, bz, n, y = 1) => { for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); coins.push({ x: ax + (bx - ax) * t, y, z: az + (bz - az) * t }); } };
  const helipad = (id, x, z, y = 0) => { const g = new THREE.Group(); g.add(cyl(6, 6.2, 0.3, '#3A4150', 0, 0, 0, { seg: 24 }), mesh(G.torus(5.2, 0.12, 4, 32), M('#F2C06B'), 0, 0.32, 0, { rx: Math.PI / 2, noOutline: true })); const Hm = M('#F4F1EA'); g.add(mesh(G.box(0.5, 0.04, 3.4), Hm, -1.1, 0.33, 0, { noOutline: true }), mesh(G.box(0.5, 0.04, 3.4), Hm, 1.1, 0.33, 0, { noOutline: true }), mesh(G.box(1.8, 0.04, 0.5), Hm, 0, 0.33, 0, { noOutline: true })); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const l = mesh(G.sph(0.14, 0), M('#7EE04A', { emissive: '#7EE04A', emissiveIntensity: 0.5, night: '#7EE04A' }), Math.cos(a) * 5.8, 0.36, Math.sin(a) * 5.8, { noOutline: true }); g.add(l); } at(g, x, z, 0, y); addPlat(x - 6, z - 6, x + 6, z + 6, y + 0.3, { circle: { x, z, r: 6 } }); extra.helipads.push({ id, x, z, y: y + 0.3 }); };
  const house = (name, x, z, ry, accent, walls, cat = 'community') => { const b = makeBuilding({ slug: `house-${name}`, name, content: { profile: { category: cat }, room: { theme: { accent, walls, sign: '#F7F3EA' } } }, votes: { tiles: 1 } }); b.group.position.set(x, 0, z); b.group.rotation.y = ry; root.add(b.group); const hw = b.w / 2, c = Math.abs(Math.sin(ry)) > 0.5; addBox(x - (c ? b.d / 2 : hw), z - (c ? hw : b.d / 2), x + (c ? b.d / 2 : hw), z + (c ? hw : b.d / 2)); return b; };

  // ======================= LAUNCH CAPE =======================
  { const X = 60, Z = -340;
    const PX = 95, PZ = -352;
    const pad = makePad(); at(pad, PX, PZ);
    addPlat(PX - 17.6, PZ - 17.6, PX + 17.6, PZ + 17.6, 2.02, { circle: { x: PX, z: PZ, r: 17.4 } });
    for (let i = 0; i < 10; i++) addPlat(PX - 3, PZ + 18 + i * 1.2, PX + 3, PZ + 19.2 + i * 1.2, 2 - i * 0.2);
    addC(PX - 24, PZ - 16, 3.4); addC(PX + 24, PZ - 16, 3.4); addC(PX + 26, PZ + 10, 2.6); addC(PX - 14, PZ - 10, 0.7); addC(PX + 14, PZ - 10, 0.7);
    const rocket = makeRocket(); rocket.position.set(PX, 2, PZ); root.add(rocket); addC(PX, PZ, 5.9);
    const gantry = makeGantry(); gantry.position.set(PX + 11, 2, PZ); root.add(gantry); addBox(PX + 8.6, PZ - 2.4, PX + 13.4, PZ + 2.4);
    extra.rocket = { obj: rocket, gantry, pad: { x: PX, z: PZ, y: 2 }, home: rocket.position.clone() };
    doors.push({ id: 'rocket', kind: 'rocket', name: 'TRIBE-1 · CREW ELEVATOR', x: PX + 11, z: PZ + 3.6, ry: 0, accent: '#E2574C', y: 2.02 });
    h.building('mission', X - 28, Z + 14, 0);
    // viewing stand (stepped seating, facing the pad)
    { const g = new THREE.Group(); for (let r = 0; r < 4; r++) { g.add(boxB(16, 0.5 + r * 0.5, 1.6, r % 2 ? '#3D7FD9' : '#F4F1EA', 0, 0, -r * 1.6)); for (let k = 0; k < 6; k++) { const sx = -6.5 + k * 2.6; seats.push({ x: X + 4 + sx, z: Z + 26 + r * 1.6, ry: Math.PI, y: 0.5 + r * 0.5 }); } }
      g.add(boxB(16.4, 0.12, 6.8, '#2E3440', 0, 3.6, -2.4), boxB(0.2, 3.6, 0.2, '#2E3440', -8, 0, 0.6), boxB(0.2, 3.6, 0.2, '#2E3440', 8, 0, 0.6));
      at(g, X + 4, Z + 26, Math.PI); for (let r = 0; r < 4; r++) addPlat(X + 4 - 8, Z + 26 + r * 1.6 - 0.8, X + 4 + 8, Z + 26 + r * 1.6 + 0.8, 0.5 + r * 0.5); }
    for (let i = 0; i < 8; i++) npcs.push({ id: `cape-fan-${i}`, role: i % 3 ? null : 'tourist', name: null, x: X + 4 - 6.5 + (i % 6) * 2.6, z: Z + 26 + Math.floor(i / 6) * 1.6 + 0.2, ry: Math.PI, y: 0.5 + Math.floor(i / 6) * 0.5, mode: i % 2 ? 'sit' : 'hop', crowd: true });
    // radar dishes (spin in systems/town.js)
    for (const [rx, rz] of [[X - 52, Z - 30], [X - 40, Z - 38]]) { const base = new THREE.Group(); base.add(cyl(0.8, 1.2, 4, '#C9CED3', 0, 0, 0, { seg: 10 })); at(base, rx, rz); addC(rx, rz, 1.3); const dish = new THREE.Group(); dish.position.set(rx, 4.4, rz); const d = new THREE.Mesh(new THREE.SphereGeometry(3.4, 20, 8, 0, Math.PI * 2, 0, 0.9), M('#F4F1EA', { side: THREE.DoubleSide })); d.rotation.x = -Math.PI / 2 - 0.5; dish.add(d, mesh(G.cyl(0.08, 0.08, 3, 5), INK, 0, 0.6, 1.2, { rx: -1.1, noOutline: true })); dish.userData.dynamic = true; root.add(dish); extra.radars.push(dish); }
    helipad('cape', X - 40, Z + 2);
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, x = X + Math.cos(a) * 60, z = Z + Math.sin(a) * 38; if (Math.hypot(x - PX, z - PZ) < 30 || Math.hypot(x - (X - 40), z - (Z + 2)) < 10) continue; tree('palm', x, z, 1 + (i % 3) * 0.15, a, 0.35); }
    h.portal('cape', 'LAUNCH CAPE', X - 6, Z + 36, Math.PI, '#3D7FD9');
    h.ferryStop('cape', 'LAUNCH CAPE', X + 70, Z + 18, X + 90, Z + 18, -1);
    npc('astro', 'astronaut', 'ASTRONAUT NOVA', PX - 6, PZ + 24, Math.PI, { quest: 'launch' });
    npc('engineer', 'engineer', 'PAD ENGINEER', PX + 8, PZ + 22, Math.PI * 0.8);
    npc('spacekid', 'kid', 'RO, AGE 9', X - 10, Z + 30, 0.4, { line: 'WHEN I GROW UP I WANT TO FIX ALIEN SPACESHIPS.' });
    h.crowd('cape', 6, X - 20, Z + 22, 12, 'walk', 3);
    coinLine(PX - 2, PZ + 30, PX - 2, PZ + 20, 5, 2.6); coinLine(X - 30, Z + 30, X + 10, Z + 30, 6);
    labels.push({ id: 'cape', text: 'LAUNCH CAPE', x: X, y: 62, z: Z });
  }

  // ======================= CASCADE COVE + CORAL BAY =======================
  { const X = -130, Z = -330, r = rng(0.77);
    const CX0 = -165, CX1 = -100, CZ0 = -372, CZ1 = -352, CH = 24, AX0 = -136, AX1 = -128, AZ = -357;
    // cliff: irregular stacked rock blocks, leaving a cave alcove behind the falls
    const cliff = new THREE.Group();
    for (let x = CX0; x < CX1; x += 5) for (let y = 0; y < CH; y += 6) {
      if (x + 5 > AX0 && x < AX1 && y < 6) continue; // alcove
      const w = 5.6 + r() * 1.2, hh = 6.4 + r() * 0.6, d = (CZ1 - CZ0) + r() * 1.6, jut = (r() - 0.5) * 1.4;
      cliff.add(mesh(G.box(1, 1, 1), ROCK[Math.floor(r() * 4)], x + 2.5, y + hh / 2, (CZ0 + CZ1) / 2 + jut, { s: [w, hh, d], ry: (r() - 0.5) * 0.08 }));
    }
    for (let i = 0; i < 26; i++) { const x = CX0 + r() * (CX1 - CX0); cliff.add(mesh(G.sph(1.6 + r() * 2, 0), ROCK[i % 4], x, CH + r() * 0.6, CZ0 + r() * 20, { s: [1.4, 0.45, 1.2] })); }
    // alcove ceiling + treasure cave walls
    cliff.add(mesh(G.box(8, 1, 6), ROCK[1], (AX0 + AX1) / 2, 6.5, AZ + 0.5), mesh(G.box(8, 0.05, 5), '#5E584F', (AX0 + AX1) / 2, 0.02, AZ + 0.5, { noOutline: true }));
    root.add(cliff);
    addPlat(CX0, CZ0, AX0, CZ1, CH); addPlat(AX1, CZ0, CX1, CZ1, CH); addPlat(AX0, CZ0, AX1, AZ - 2.5, CH); addPlat(AX0, AZ - 2.5, AX1, CZ1, CH, { under: true });
    addBox(AX0 - 0.1, AZ - 3, AX0 + 0.4, CZ1, CH - 0.1); addBox(AX1 - 0.4, AZ - 3, AX1 + 0.1, CZ1, CH - 0.1); addBox(AX0, AZ - 3.2, AX1, AZ - 2.6, CH - 0.1);
    pickups.push({ id: 'falls-chest', kind: 'chest', x: (AX0 + AX1) / 2, y: 0.1, z: AZ - 1.6 });
    // stairs up the east side of the cliff (56 steps)
    { const g = new THREE.Group(), N = 56, sx0 = CX1 + 1, sx1 = CX1 + 5;
      for (let i = 0; i < N; i++) { const z0 = -346 - i * 0.464, y = (i + 1) * (CH / N); g.add(mesh(G.box(sx1 - sx0, y, 0.5), i % 2 ? '#B3AC9D' : '#A8A196', (sx0 + sx1) / 2, y / 2, z0 - 0.23, { noOutline: i % 4 !== 0 })); addPlat(sx0, z0 - 0.464, sx1, z0, y); }
      for (let i = 0; i < N; i += 4) g.add(boxB(0.1, 1, 0.1, '#5D6672', sx1 - 0.1, (i + 1) * (CH / N), -346 - i * 0.464));
      root.add(g); addPlat(sx0 - 1.2, CZ0, sx1, -346 - N * 0.464, CH); }
    // the great falls: top river, curved sheet, pool, mist, rainbow, stream to the sea
    const fallsU = { t: { value: 0 }, day: { value: 1 } };
    const waterMat = (speed, streak, alpha) => new THREE.ShaderMaterial({ uniforms: fallsU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float t, day; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec2 p = vec2(vUv.x * ${streak.toFixed(1)}, vUv.y * 5.0 + t * ${speed.toFixed(2)});
          float s = n(p) * 0.6 + n(p * 2.3 + 7.0) * 0.4; float foam = smoothstep(0.55, 0.85, s);
          vec3 deep = mix(vec3(0.16, 0.48, 0.62), vec3(0.05, 0.12, 0.2), 1.0 - day), lite = mix(vec3(0.86, 0.97, 1.0), vec3(0.45, 0.55, 0.7), 1.0 - day);
          vec3 c = mix(deep, lite, foam * 0.9 + 0.1);
          float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
          gl_FragColor = vec4(c, (${alpha.toFixed(2)} + foam * 0.25) * edge); }` });
    { const W2 = 10, geo = new THREE.PlaneGeometry(W2, CH + 1, 10, 30), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i), v = (y + (CH + 1) / 2) / (CH + 1); p.setZ(i, (1 - v) ** 2 * 3.2 + (1 - v) * 0.6 + Math.sin(p.getX(i) * 0.9) * 0.15); p.setX(i, p.getX(i) * (1 + (1 - v) * 0.25)); }
      geo.computeVertexNormals(); const sheet = new THREE.Mesh(geo, waterMat(-3.4, 14, 0.78)); sheet.position.set((AX0 + AX1) / 2, (CH + 1) / 2 - 0.2, CZ1 + 0.6); sheet.userData.dynamic = true; sheet.userData.noOutline = true; sheet.renderOrder = 2; root.add(sheet); }
    { const geo = new THREE.PlaneGeometry(8, CZ1 - CZ0, 1, 8); geo.rotateX(-Math.PI / 2); const river = new THREE.Mesh(geo, waterMat(2.2, 6, 0.85)); river.position.set((AX0 + AX1) / 2, CH + 0.08, (CZ0 + CZ1) / 2); river.userData.dynamic = true; river.userData.noOutline = true; root.add(river); }
    const poolX = (AX0 + AX1) / 2, poolZ = -340;
    { const pool = new THREE.Mesh(new THREE.CircleGeometry(11, 40), waterMat(0.4, 3, 0.8)); pool.rotation.x = -Math.PI / 2; pool.position.set(poolX, 0.18, poolZ); pool.userData.dynamic = true; pool.userData.noOutline = true; root.add(pool);
      for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; if (Math.sin(a) < -0.55) continue; const rr = 11.2 + r() * 0.8; root.add(mesh(G.sph(1.1 + r() * 0.8, 0), ROCK[i % 4], poolX + Math.cos(a) * rr, 0.2, poolZ + Math.sin(a) * rr, { s: [1.2, 0.6, 1] })); }
      const stream = new THREE.Mesh(new THREE.PlaneGeometry(4, 56, 1, 10).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), waterMat(1.4, 3, 0.85)); stream.position.set(poolX + 39, 0.16, poolZ); stream.userData.dynamic = true; stream.userData.noOutline = true; root.add(stream);
      const br = new THREE.Group(); for (let i = 0; i < 9; i++) br.add(mesh(G.box(5.2, 0.12, 0.5), i % 2 ? '#B98757' : '#8E6440', 0, 0.42 + Math.sin(i / 8 * Math.PI) * 0.35, -2 + i * 0.5)); for (const s of [-1, 1]) br.add(boxB(0.1, 0.9, 4.6, '#8E6440', s * 2.5, 0.5, 0)); at(br, poolX + 32, poolZ, Math.PI / 2); }
    const foam = []; for (let i = 0; i < 9; i++) { const f = mesh(G.sph(1, 1), M('#F4FBFF', { transparent: true, opacity: 0.85 }), poolX + (i - 4) * 1.15, 0.3, CZ1 + 3.8 + (i % 2) * 0.8, { noOutline: true, noShadow: true }); f.userData.dynamic = true; root.add(f); foam.push(f); }
    const mistN = 220, mpos = new Float32Array(mistN * 3), mseed = new Float32Array(mistN); for (let i = 0; i < mistN; i++) mseed[i] = Math.random();
    const mgeo = new THREE.BufferGeometry(); mgeo.setAttribute('position', new THREE.BufferAttribute(mpos, 3));
    const mist = new THREE.Points(mgeo, new THREE.PointsMaterial({ color: '#FFFFFF', size: 1.6, transparent: true, opacity: 0.35, depthWrite: false })); mist.frustumCulled = false; mist.userData.dynamic = true; root.add(mist);
    const bow = new THREE.Mesh(new THREE.RingGeometry(7.5, 9, 48, 1, 0.15, Math.PI - 0.3), new THREE.ShaderMaterial({ uniforms: fallsU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float t, day; varying vec2 vP; vec3 hue(float h){ return clamp(abs(mod(h*6.0+vec3(0,4,2),6.0)-3.0)-1.0, 0.0, 1.0); } void main(){ float r = (length(vP) - 7.5) / 1.5; gl_FragColor = vec4(hue(r * 0.8), 0.22 * day * smoothstep(0.0, 0.2, r) * smoothstep(1.0, 0.8, r)); }' }));
    bow.position.set(poolX, 0.5, CZ1 + 8); bow.userData.dynamic = true; bow.userData.noOutline = true; root.add(bow);
    extra.falls = { u: fallsU, foam, mist, mseed, rainbow: bow, x: poolX, z: CZ1 + 2.2, top: CH, poolZ };
    // zipline from the cliff top to the south beach
    { const ax = CX1 - 4, az = CZ0 + 6, bx = -160, bz = -293;
      for (const [x, z, y, hh] of [[ax, az, CH, 7], [bx, bz, 0, 6]]) { const g = new THREE.Group(); g.add(boxB(0.4, hh, 0.4, '#8E6440', 0, 0, 0), boxB(2.4, 0.3, 0.3, '#8E6440', 0, hh - 0.4, 0), boxB(1.6, 0.6, 1.2, '#F2C06B', 0, 0, 0.8, { noOutline: true })); at(g, x, z, Math.atan2(bx - ax, bz - az), y); addC(x, z, 0.5, y + hh); }
      const a = new THREE.Vector3(ax, CH + 6.2, az), b = new THREE.Vector3(bx, 5.2, bz), mid = a.clone().lerp(b, 0.5); mid.y -= 4;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b); root.add(mesh(new THREE.TubeGeometry(curve, 60, 0.05, 4), INK, 0, 0, 0, { noOutline: true, noShadow: true }));
      extra.zips.push({ curve, top: { x: ax, z: az + 1.6, y: CH }, bottom: { x: bx, z: bz } });
      doors.push({ id: 'zip-falls', kind: 'zip', action: 'zip', zip: 0, name: 'ZIPLINE TO THE BEACH', x: ax, z: az + 1.8, ry: 0, accent: '#F2C06B', y: CH }); }
    helipad('cove-top', CX0 + 12, CZ0 + 10, CH);
    // ---- Coral Bay town ----
    h.building('diner', -165, -318, Math.PI / 2); h.building('petshop', -165, -298, Math.PI / 2);
    h.building('hostel', -95, -320, -Math.PI / 2); h.building('dive', -95, -299, -Math.PI / 2);
    const SQX = -130, SQZ = -308;
    { const fo = new THREE.Group(); fo.add(cyl(4, 4.3, 0.7, '#E8DDC6', 0, 0, 0, { seg: 24 }), cyl(3.5, 3.5, 0.05, '#6FD0C0', 0, 0.62, 0, { seg: 24, noOutline: true }), cyl(0.5, 0.7, 2.4, '#E8DDC6', 0, 0.6, 0, { seg: 10 }), cyl(1.4, 1.2, 0.3, '#E8DDC6', 0, 3, 0, { seg: 14 }));
      const shell = mesh(G.sph(0.7, 1), '#F29A9A', 0, 3.6, 0, { s: [1, 0.6, 1] }); fo.add(shell); at(fo, SQX, SQZ); addC(SQX, SQZ, 4.3, 0.7);
      const jet = mesh(G.cone(0.5, 2.6, 10), M('#BFF4FF', { transparent: true, opacity: 0.6 }), SQX, 4.6, SQZ, { noOutline: true, noShadow: true }); jet.userData.dynamic = true; root.add(jet); anim.jets.push(jet); extra.fountains.push({ x: SQX, z: SQZ }); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; h.bench(SQX + Math.cos(a) * 7.5, SQZ + Math.sin(a) * 7.5, a + Math.PI / 2 + Math.PI / 2); }
    const st1 = h.stall('#E86AA6'); at(st1, SQX - 12, SQZ + 10, 0.3); addBox(SQX - 13.6, SQZ + 9.2, SQX - 10.4, SQZ + 10.8);
    const st2 = h.stall('#2FA394', ['#F2C06B', '#F29A4A', '#7EE04A']); at(st2, SQX + 12, SQZ + 10, -0.3); addBox(SQX + 10.4, SQZ + 9.2, SQX + 13.6, SQZ + 10.8);
    root.add(h.stringLights(SQX - 16, SQZ - 8, SQX + 16, SQZ - 8), h.stringLights(SQX - 16, SQZ + 14, SQX + 16, SQZ + 14));
    // beach huts on the south shore
    const hutCols = ['#E2574C', '#F2C06B', '#3D7FD9', '#2FA394', '#E86AA6', '#B07BE0'];
    for (let i = 0; i < 6; i++) { const x = -168 + i * 8.5, z = -289; const g = new THREE.Group(); g.add(boxB(3.4, 2.8, 3, hutCols[i], 0, 0.3, 0), mesh(G.roof(3.8, 1.2, 3.6), '#F4F1EA', 0, 3.1, 0), boxB(1, 1.9, 0.08, '#F4F1EA', 0, 0.3, 1.52), boxB(3.6, 0.3, 3.4, '#B98757', 0, 0, 0)); at(g, x, z, Math.PI); addBox(x - 1.8, z - 1.6, x + 1.8, z + 1.6); extra.huts.push({ x, z }); }
    for (let i = 0; i < 28; i++) { const x = X - 50 + r() * 100, z = Z - 16 + r() * 60; if (Math.hypot(x - SQX, z - SQZ) < 18 || Math.hypot(x - poolX, z - poolZ) < 14 || Math.abs(z - poolZ) < 3.5 && x > poolX || Math.abs(x + 165) < 9 && z > -330 || Math.abs(x + 95) < 9 && z > -330 || z > -293 || z < -348) continue; tree(['palm', 'palm', 'blossom', 'shrub', 'oak'][i % 5], x, z, 0.9 + r() * 0.3, r() * 6, 0.4); }
    for (let i = 0; i < 10; i++) inst.place('flowers', () => P.flowerBed ? P.flowerBed(2, 1, 0.3 + i * 0.07) : new THREE.Group(), SQX - 14 + (i % 5) * 7, 0, SQZ + (i < 5 ? -12 : 18), 0);
    for (let i = 0; i < 3; i++) at(P.bike(0), SQX + 18, SQZ - 2 + i * 0.9, Math.PI / 2);
    h.portal('cove', 'CASCADE COVE', X - 48, Z + 4, Math.PI / 2, '#2FA394');
    h.ferryStop('cove', 'CORAL BAY', X + 54, Z + 22, X + 74, Z + 22, -1);
    npc('fallsguide', 'ranger', 'FALLS GUIDE', poolX + 12, poolZ + 9, -0.8, { quest: 'falls' });
    npc('busker', 'busker', 'BUSKER JULES', SQX - 6, SQZ - 4, 0.6, { mode: 'hop', line: 'THIS ONE IS CALLED "SEAGULL STOLE MY CHIPS". REQUESTS COST ONE SMILE.' });
    npc('coralmayor', 'mayor', 'MAYOR OF CORAL BAY', SQX + 5, SQZ - 6, -0.4, { quest: 'coral' });
    npc('grandpa', 'elder', 'GRANDPA OTTO', SQX + 7.5, SQZ + 7.5, -2.3, { mode: 'sit', line: 'IN MY DAY THE WATERFALL HAD A SECRET. STILL DOES, IF YOU ARE BRAVE ENOUGH TO GET WET.' });
    seats.push({ x: SQX + 7.5, z: SQZ + 7.5, ry: -2.3, y: 0 });
    h.crowd('cove', 10, SQX, SQZ, 14, 'walk', 5); h.crowd('cove', 4, -130, -296, 20, 'walk', 6);
    for (let i = 3; i < 56; i += 7) coins.push({ x: CX1 + 3, y: (i + 1) * (CH / 56) + 1, z: -346 - i * 0.464 - 0.23 });
    coinLine(poolX - 6, poolZ + 2, poolX + 6, poolZ + 2, 5, 0.9); coinLine(CX0 + 6, CZ0 + 8, CX1 - 8, CZ0 + 8, 8, CH + 1);
    labels.push({ id: 'cove', text: 'CASCADE COVE', x: X, y: 44, z: Z });
  }

  // ======================= MAKER ISLE (shell; terrain from systems/maker.js) =======================
  { const X = -460, Z = 30;
    h.building('workshop', X + 30, Z + 34, 0);
    h.portal('maker', 'MAKER ISLE', X - 24, Z + 40, 0, '#F2C06B');
    h.ferryStop('maker', 'MAKER ISLE', X + 56, Z, X + 76, Z, 1);
    npc('builder', 'builder', 'MASTER BUILDER', X + 22, Z + 42, 0.5, { quest: 'maker' });
    helipad('maker', X - 36, Z - 34);
    extra.makerSafe = [{ x: X + 30, z: Z + 34, r: 13 }, { x: X - 24, z: Z + 40, r: 8 }, { x: X + 56, z: Z, r: 6 }, { x: X - 36, z: Z - 34, r: 8 }, { x: X + 22, z: Z + 42, r: 2 }];
    labels.push({ id: 'maker', text: 'MAKER ISLE', x: X, y: 30, z: Z });
  }

  // ======================= IRONROCK PRISON (id: 'prison', 265, 270) =======================
  { const X = 265, Z = 270, r = rng(0.55);
    const CW = 74, CD = 58, WX0 = X - CW / 2, WX1 = X + CW / 2, WZ0 = Z - CD / 2, WZ1 = Z + CD / 2;
    const wall = new THREE.Group();
    // Perimeter reinforced walls (north, west, east, split south wall leaving a 12 m sally-port entrance at z = WZ1)
    wall.add(
      boxB(CW, 4.4, 1.2, '#7D848D', X, 0, WZ0),
      boxB(1.2, 4.4, CD, '#7D848D', WX0, 0, Z),
      boxB(1.2, 4.4, CD, '#7D848D', WX1, 0, Z),
      boxB((CW - 12) / 2, 4.4, 1.2, '#7D848D', WX0 + (CW - 12) / 4, 0, WZ1),
      boxB((CW - 12) / 2, 4.4, 1.2, '#7D848D', WX1 - (CW - 12) / 4, 0, WZ1),
      boxB(CW + 1.4, 0.35, 1.5, '#5D6672', X, 4.4, WZ0, { noOutline: true }),
      boxB(1.5, 0.35, CD + 1.4, '#5D6672', WX0, 4.4, Z, { noOutline: true }),
      boxB(1.5, 0.35, CD + 1.4, '#5D6672', WX1, 4.4, Z, { noOutline: true }),
      boxB(13.6, 1.2, 1.5, '#5D6672', X, 4.4, WZ1),
    );
    const gateSign = nameBoard('IRONROCK PENITENTIARY', { accent: '#F29A4A', w: 9, h: 1.2 });
    gateSign.position.set(X, 5.1, WZ1 + 0.8); wall.add(gateSign);
    // Razor-wire rollers along top wall edges
    for (let sx = WX0 + 4; sx < WX1; sx += 6) wall.add(mesh(G.torus(0.32, 0.04, 4, 10), '#4A515B', sx, 4.95, WZ0, { ry: Math.PI / 2, noOutline: true }));
    // 4 Corner Guard Watchtowers with glass cab & rotating amber beacon
    for (const [tx, tz] of [[WX0, WZ0], [WX1, WZ0], [WX0, WZ1], [WX1, WZ1]]) {
      wall.add(
        boxB(4.2, 7.6, 4.2, '#6B727A', tx, 0, tz),
        boxB(5.2, 0.35, 5.2, '#3A4150', tx, 7.6, tz),
        boxB(4.6, 2.1, 4.6, M('#BFE8F5', { transparent: true, opacity: 0.65 }), tx, 7.95, tz),
        boxB(5.6, 0.4, 5.6, '#2E3440', tx, 10.05, tz),
        mesh(G.sph(0.28, 0), M('#F29A4A', { emissive: '#F29A4A', emissiveIntensity: 1.1 }), tx, 10.65, tz, { noOutline: true }),
      );
      addBox(tx - 2.2, tz - 2.2, tx + 2.2, tz + 2.2, 8);
    }
    // Reinforced yard pavement
    wall.add(mesh(G.box(CW - 1.6, 0.06, CD - 1.6), '#9EA4AB', X, 0.03, Z, { noOutline: true, noShadow: true }));
    root.add(wall);
    addBox(WX0 - 0.6, WZ0 - 0.6, WX1 + 0.6, WZ0 + 0.6);
    addBox(WX0 - 0.6, WZ0 - 0.6, WX0 + 0.6, WZ1 + 0.6);
    addBox(WX1 - 0.6, WZ0 - 0.6, WX1 + 0.6, WZ1 + 0.6);
    addBox(WX0 - 0.6, WZ1 - 0.6, X - 6, WZ1 + 0.6);
    addBox(X + 6, WZ1 - 0.6, WX1 + 0.6, WZ1 + 0.6);

    // Enterable Multi-Cell Prison Building inside the compound
    h.building('prison', X - 12, Z - 12, 0);
    // Security guardhouse at gate entrance
    { const gh = new THREE.Group(); gh.add(boxB(3.2, 2.8, 2.8, '#E3E7EA', 0, 0, 0), mesh(G.box(2.6, 1.1, 2.9), M('#BFE8F5'), 0, 1.7, 0, { noOutline: true }), boxB(3.6, 0.25, 3.2, '#1F3A5F', 0, 2.8, 0)); at(gh, X + 8.5, WZ1 - 3.6); addBox(X + 6.9, WZ1 - 5.1, X + 10.1, WZ1 - 2.1); }
    // Prison Yard: basketball half-court & outdoor workout benches
    { const bx = X + 16, bz = Z - 8;
      root.add(mesh(G.box(12, 0.05, 11), '#C87854', bx, 0.06, bz, { noOutline: true, noShadow: true }));
      const hoop = new THREE.Group(); hoop.add(cyl(0.1, 0.1, 3.2, '#2E3440', 0, 0, 0, { seg: 6 }), boxB(1.4, 1, 0.08, '#F4F1EA', 0, 2.9, 0.3), mesh(G.torus(0.3, 0.04, 4, 12), '#E2574C', 0, 3.0, 0.75, { rx: Math.PI / 2 })); at(hoop, bx, bz - 5); addC(bx, bz - 5, 0.35);
      for (let i = 0; i < 3; i++) { const wb = new THREE.Group(); wb.add(boxB(1.6, 0.45, 0.55, '#2E3440', 0, 0, 0), cyl(0.04, 0.04, 1.8, '#9AA3AD', 0, 0.9, -0.5, { rz: Math.PI / 2, seg: 6 }), cyl(0.22, 0.22, 0.14, '#1F2630', -0.75, 0.9, -0.5, { rz: Math.PI / 2, seg: 8 }), cyl(0.22, 0.22, 0.14, '#1F2630', 0.75, 0.9, -0.5, { rz: Math.PI / 2, seg: 8 })); at(wb, X + 10 + i * 3.5, Z + 12); addC(X + 10 + i * 3.5, Z + 12, 0.9, 0.6); }
      // Outdoor cafeteria picnic tables
      for (let i = 0; i < 3; i++) { const px = X - 20 + i * 5.2, pz = Z + 12; at(P.picnic(), px, pz); addBox(px - 1.2, pz - 1, px + 1.2, pz + 1, 0.8); }
    }
    // Parked Police Cruiser + Coast Guard Patrol Boat + Helipad + Portal + Ferry Stop
    { const pc = V.policeCruiser(); at(pc, X - 14, WZ1 + 9, Math.PI / 2); addC(X - 14, WZ1 + 9, 2.2, 1.8); }
    { const pb = V.speedboat('#1D417A'); pb.position.set(X - 66, -0.7, Z - 22); pb.rotation.y = Math.PI * 0.2; root.add(pb); anim.boats.push({ obj: pb, moored: true, y: -0.7, ph: 2.1 }); }
    helipad('prison', X + 48, Z + 26);
    h.portal('prison', 'IRONROCK PRISON', X + 48, Z - 24, -Math.PI / 2, '#F29A4A');
    h.ferryStop('prison', 'IRONROCK PRISON', X - 68, Z - 10, X - 84, Z - 10, 1);
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28, px = X + Math.cos(a) * 58, pz = Z + Math.sin(a) * 44; if (Math.abs(px - (X + 48)) < 11 || Math.hypot(px - (X - 14), pz - (WZ1 + 9)) < 7) continue; tree(i % 3 ? 'pine' : 'palm', px, pz, 0.9 + r() * 0.3, a, 0.4); }
    // Warden, Guards & English-speaking Inmates + Yard Crowd
    npc('warden', 'warden', 'WARDEN VANCE', X + 5, WZ1 - 4.5, Math.PI, { quest: 'warden' });
    npc('guard-marcus', 'guard', 'GUARD MARCUS', X - 5, WZ1 - 4.5, Math.PI, { line: 'Keep clear of the perimeter wall. Visitor passes are valid for the main cellblock and courtyard.' });
    npc('guard-chen', 'guard', 'GUARD CHEN', X + 14, Z - 2, -0.8, { line: 'Quiet shift out here on the rock, though Eddie keeps trying to smuggle chess pieces from the rec yard.' });
    npc('inmate-eddie', 'prisoner', 'INMATE EDDIE', X - 20, Z + 8, 0.4, { line: 'Hey friend! Doing six months for deploying straight to production on Friday. Got any news from Vibe City?' });
    npc('inmate-leo', 'prisoner', 'INMATE LEO', X + 11, Z + 9, -0.5, { line: 'I hit the yard weights every morning. Tell the outside world the food here is actually pretty decent on Taco Tuesdays.' });
    npc('inmate-marco', 'prisoner', 'INMATE MARCO', X + 18, Z - 6, -1.2, { line: 'Pass the rock! We run a three-on-three basketball league right here every afternoon.' });
    npc('inmate-jax', 'prisoner', 'INMATE JAX', X - 12, Z + 2, 0.2, { line: 'Step inside Cellblock A if you want to see the bunks, the mess hall, and the warden desk.' });
    for (let i = 0; i < 6; i++) { const a = r() * 6.28, d = 5 + r() * 14; npcs.push({ id: `prison-crowd-${i}`, role: i % 3 === 0 ? 'guard' : 'prisoner', name: i % 3 === 0 ? `PATROL OFFICER ${i + 1}` : `INMATE #${104 + i}`, x: X + Math.cos(a) * d, z: Z + 2 + Math.sin(a) * d * 0.6, ry: a, mode: 'walk', home: { x: X, z: Z + 2, r: 16 }, crowd: false }); }
    coinLine(X - 24, WZ1 + 6, X + 24, WZ1 + 6, 8); coinLine(X - 18, Z + 16, X + 18, Z + 16, 6);
    labels.push({ id: 'prison', text: 'IRONROCK PRISON', x: X, y: 26, z: Z });
  }

  // ======================= PALM MARINA (id: 'marina', -260, -15) =======================
  { const X = -260, Z = -15, r = rng(0.31);
    h.building('yachtclub', X - 14, Z - 10, Math.PI / 4);
    // Waterfront boardwalk + flowerbeds + benches
    root.add(mesh(G.box(58, 0.08, 6), '#C9935F', X, 0.05, Z + 14, { noOutline: true, noShadow: true }));
    for (let i = 0; i < 6; i++) h.bench(X - 22 + i * 9, Z + 12, Math.PI);
    for (let i = 0; i < 8; i++) inst.place('flowers', () => P.flowerBed ? P.flowerBed(2, 1, 0.2 + i * 0.06) : new THREE.Group(), X - 24 + i * 7, 0, Z + 18, 0);
    // Two timber marina piers + moored yachts & jet ski rental showcase
    h.jetty('marina-p1', X - 16, Z + 36, X - 16, Z + 54, 3);
    h.jetty('marina-p2', X + 12, Z + 36, X + 12, Z + 54, 3);
    for (const [bx, bz, c, ry] of [[X - 22, Z + 46, '#2FA394', 0.1], [X + 6, Z + 48, '#F2C06B', -0.2]]) {
      const sb = V.sailboat(c); sb.position.set(bx, -0.7, bz); sb.rotation.y = ry; root.add(sb); anim.boats.push({ obj: sb, moored: true, y: -0.7, ph: bx });
    }
    const jsDock = makeJetSki('#E2574C'); jsDock.position.set(X - 10, -0.68, Z + 45); jsDock.rotation.y = Math.PI * 0.15; root.add(jsDock); anim.boats.push({ obj: jsDock, moored: true, y: -0.68, ph: 1.1 });
    const jsDock2 = makeJetSki('#3D7FD9'); jsDock2.position.set(X + 18, -0.68, Z + 44); jsDock2.rotation.y = -Math.PI * 0.2; root.add(jsDock2); anim.boats.push({ obj: jsDock2, moored: true, y: -0.68, ph: 2.7 });
    const mrStall = h.stall('#3D7FD9', ['#5AC8FF', '#F2C06B', '#2FA394']); at(mrStall, X + 18, Z + 2, -0.4); addBox(X + 16.4, Z + 1.2, X + 19.6, Z + 2.8);
    root.add(h.stringLights(X - 24, Z + 10, X + 24, Z + 10));
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28, px = X + Math.cos(a) * 38, pz = Z + Math.sin(a) * 28; if (Math.abs(px - (X + 28)) < 10 || Math.hypot(px - (X - 14), pz - (Z - 10)) < 12) continue; tree(i % 3 === 0 ? 'blossom' : 'palm', px, pz, 0.9 + r() * 0.35, a, 0.4); }
    helipad('marina', X + 28, Z - 14);
    h.portal('marina', 'PALM MARINA', X - 32, Z + 18, Math.PI * 0.35, '#2FA394');
    h.ferryStop('marina', 'PALM MARINA', X + 48, Z + 4, X + 66, Z + 4, 1);
    npc('coachkai', 'lifeguard', 'JET SKI COACH KAI', X - 12, Z + 34, 0, { quest: 'marina' });
    npc('skipperben', 'captain', 'SKIPPER BEN', X + 12, Z + 34, 0, { line: 'Walk near any shoreline and press F on the sea charter prompt to order a speedboat, ferry, or jet ski straight to your feet.' });
    npc('claire', 'artist', 'CLAIRE', X + 8, Z + 14, -0.7, { line: 'Palm Marina is the calmest spot in the archipelago to watch the sailboats pass.' });
    h.crowd('marina', 6, X, Z + 6, 18, 'walk', 12);
    coinLine(X - 22, Z + 14, X + 22, Z + 14, 7, 1.0);
    labels.push({ id: 'marina', text: 'PALM MARINA', x: X, y: 20, z: Z });
  }

  // ======================= EMBER PEAK (id: 'ember', 450, -340): a sleeping volcano, hot springs, a watch station =======================
  { const X = 450, Z = -340, r = rng(0.47), VX = X + 10, VZ = Z - 12;
    const lava = M('#FF6A2A', { emissive: '#FF5A1F', emissiveIntensity: 1.4, glow: true });
    const vol = new THREE.Group();
    vol.add(cyl(7.5, 25, 22, '#4A403B', 0, 0, 0, { seg: 22 }), cyl(25.5, 27, 1.2, '#3A322E', 0, 0, 0, { seg: 22, noOutline: true }));
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + r() * 0.3, d = 10 + r() * 12; vol.add(mesh(G.sph(1.6 + r() * 2.2, 0), ROCK[i % 4], Math.cos(a) * d, 22 * (1 - (d - 7.5) / 17.5) - 0.6, Math.sin(a) * d, { s: [1.3, 0.6, 1] })); }
    root.add(vol); vol.position.set(VX, 0, VZ);
    const crater = mesh(G.cyl(6.6, 6.6, 0.4, 20), lava, VX, 21.8, VZ, { noOutline: true }); crater.userData.dynamic = true; root.add(crater);
    for (const a of [0.4, 2.2, 4.1]) { const s = mesh(G.box(1.1, 0.2, 27.5), lava, VX + Math.cos(a) * 16.2, 11, VZ + Math.sin(a) * 16.2, { noOutline: true }); s.position.y = 11.3; s.lookAt(VX + Math.cos(a) * 33.7, -10.7, VZ + Math.sin(a) * 33.7); s.userData.dynamic = true; root.add(s); }
    const plumeM = M('#8A827D', { transparent: true, opacity: 0.5 });
    for (let i = 0; i < 6; i++) { const p = mesh(G.sph(3 + i * 1.3, 1), plumeM, VX + i * 1.6, 25 + i * 4.2, VZ - i * 0.8, { noOutline: true, noShadow: true }); p.userData.dynamic = true; root.add(p); anim.plume ||= []; anim.plume.push({ obj: p, y0: p.position.y, i }); }
    addC(VX, VZ, 25.5);
    // hot springs: steaming turquoise pool ringed with rocks and benches
    const SX = X - 26, SZ = Z + 16;
    root.add(mesh(G.cyl(6.4, 6.4, 0.12, 28), M('#8FE0D6', { emissive: '#5FC9BE', emissiveIntensity: 0.25 }), SX, 0.06, SZ, { noOutline: true, noShadow: true }));
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; root.add(mesh(G.sph(0.9 + r() * 0.5, 0), ROCK[i % 4], SX + Math.cos(a) * 7.1, 0.2, SZ + Math.sin(a) * 7.1, { s: [1.2, 0.6, 1] })); }
    for (let i = 0; i < 5; i++) { const st = mesh(G.sph(1.4 + i * 0.4, 1), M('#F4F1EA', { transparent: true, opacity: 0.28 }), SX - 2 + i * 1.1, 1.4 + i * 1.3, SZ + (i % 2 ? 1 : -1), { noOutline: true, noShadow: true }); st.userData.dynamic = true; root.add(st); anim.plume ||= []; anim.plume.push({ obj: st, y0: st.position.y, i: i + 10 }); }
    h.bench(SX - 10, SZ, Math.PI / 2); h.bench(SX + 10, SZ, -Math.PI / 2); h.bench(SX, SZ + 10, Math.PI);
    extra.springs = { x: SX, z: SZ, r: 6.2 };
    house('VOLCANO WATCH', X - 30, Z - 18, 0.5, '#E2574C', '#F4EFE4', 'education');
    for (let i = 0; i < 22; i++) { const a = i / 22 * 6.28, px = X + Math.cos(a) * 42, pz = Z + Math.sin(a) * 34; if (Math.hypot(px - VX, pz - VZ) < 30 || Math.hypot(px - SX, pz - SZ) < 11 || Math.hypot(px - (X + 30), pz - (Z + 24)) < 9) continue; tree(i % 4 === 0 ? 'shrub' : 'pine', px, pz, 0.8 + r() * 0.5, a, 0.4); }
    helipad('ember', X + 30, Z + 24);
    h.portal('ember', 'EMBER PEAK', X - 6, Z + 30, 0, '#FF6A2A');
    h.ferryStop('ember', 'EMBER PEAK', X - 50, Z + 6, X - 68, Z + 6, -1);
    npc('igna', 'scientist', 'DR. IGNA', SX + 4, SZ - 9, 0.4, { quest: 'springs' });
    npc('watcher', 'ranger', 'RANGER TOMAS', X - 24, Z - 10, 0.6, { line: 'The peak has been asleep for three hundred years. We still check its breathing every morning.' });
    h.crowd('ember', 5, X - 20, Z + 18, 14, 'walk', 21);
    coinLine(X - 40, Z + 24, X + 20, Z + 30, 8, 1.0);
    labels.push({ id: 'ember', text: 'EMBER PEAK', x: X, y: 34, z: Z });
  }

  // ======================= LOTUS GARDENS (id: 'lotus', -480, -300): glasshouses, koi pond, hedge maze =======================
  { const X = -480, Z = -300, r = rng(0.59);
    const glass = M('#BFEFE8', { transparent: true, opacity: 0.38 });
    for (const [gx, gz, R] of [[X - 22, Z - 16, 9], [X - 4, Z - 22, 6.5]]) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass); dome.position.set(gx, 0, gz); dome.userData.noOutline = true; dome.userData.dynamic = true; root.add(dome);
      const fr = new THREE.Group(); for (let i = 0; i < 8; i++) fr.add(mesh(G.torus(R, 0.08, 4, 20, Math.PI), '#F4F1EA', 0, 0, 0, { ry: i / 8 * Math.PI, noOutline: true })); fr.add(mesh(G.torus(R, 0.1, 4, 28), '#F4F1EA', 0, 0.1, 0, { rx: Math.PI / 2, noOutline: true })); fr.position.set(gx, 0, gz); root.add(fr);
      for (let k = 0; k < Math.round(R * 0.8); k++) { const a = r() * 6.28, d = r() * (R - 2.5); tree(k % 3 ? 'palm' : 'blossom', gx + Math.cos(a) * d, gz + Math.sin(a) * d, 0.45 + r() * 0.25, a, 0); }
      addC(gx, gz, R + 0.2);
    }
    // koi pond with lily pads, koi and a little arched footbridge
    const KX = X + 20, KZ = Z - 18;
    root.add(mesh(G.cyl(8, 8, 0.12, 30), M('#3E9DB5', { emissive: '#2C7E94', emissiveIntensity: 0.15 }), KX, 0.06, KZ, { noOutline: true, noShadow: true }));
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; root.add(mesh(G.sph(0.7 + r() * 0.3, 0), ROCK[i % 4], KX + Math.cos(a) * 8.6, 0.15, KZ + Math.sin(a) * 8.6, { s: [1.2, 0.55, 1] })); }
    for (let i = 0; i < 12; i++) { const a = r() * 6.28, d = 1.5 + r() * 5.5; root.add(mesh(G.cyl(0.55, 0.55, 0.04, 10), '#4C9A4A', KX + Math.cos(a) * d, 0.14, KZ + Math.sin(a) * d, { noOutline: true, noShadow: true })); }
    const koi = new THREE.Group(); for (let i = 0; i < 7; i++) koi.add(mesh(G.sph(0.22, 0), i % 3 ? '#F29A4A' : '#F4F1EA', Math.cos(i) * (2 + i * 0.6), 0.1, Math.sin(i) * (2 + i * 0.6), { s: [0.6, 0.35, 1.6], noOutline: true })); koi.position.set(KX, 0, KZ); koi.userData.dynamic = true; root.add(koi); anim.koi = koi;
    const br = new THREE.Group(); for (let i = 0; i < 11; i++) { const t = i / 10, y = Math.sin(t * Math.PI) * 1.3; br.add(boxB(2.2, 0.16, 1.7, '#C64B3E', 0, y + 0.1, -8 + t * 16)); } br.position.set(KX, 0, KZ); root.add(br);
    for (let i = 0; i < 11; i++) { const t = i / 10; addPlat(KX - 1.1, KZ - 8 + t * 16 - 0.8, KX + 1.1, KZ - 8 + t * 16 + 0.8, Math.sin(t * Math.PI) * 1.3 + 0.26); }
    addBox(KX - 8, KZ - 8, KX - 1.2, KZ + 8); addBox(KX + 1.2, KZ - 8, KX + 8, KZ + 8);
    // hedge maze: 7 x 7 cells, carved by a seeded depth-first search so every cell (and the centre) can be reached
    const N = 7, CS = 3.2, MX = X + 4, MZ = Z + 16, x0 = MX - N * CS / 2, z0 = MZ - N * CS / 2;
    const east = Array.from({ length: N }, () => Array(N).fill(true)), south = Array.from({ length: N }, () => Array(N).fill(true)), seen = Array.from({ length: N }, () => Array(N).fill(false));
    const stack = [[3, 3]]; seen[3][3] = true;
    while (stack.length) { const [cx, cz] = stack[stack.length - 1]; const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => { const nx = cx + dx, nz = cz + dz; return nx >= 0 && nz >= 0 && nx < N && nz < N && !seen[nx][nz]; });
      if (!opts.length) { stack.pop(); continue; } const [dx, dz] = opts[Math.floor(r() * opts.length)], nx = cx + dx, nz = cz + dz;
      if (dx === 1) east[cx][cz] = false; if (dx === -1) east[nx][nz] = false; if (dz === 1) south[cx][cz] = false; if (dz === -1) south[nx][nz] = false; seen[nx][nz] = true; stack.push([nx, nz]); }
    const hedge = new THREE.Group(), HC = '#3F8A3A', T = 0.7, HH = 1.7;
    const wall = (ax, az, bx, bz) => { const w = Math.abs(bx - ax) + T, d = Math.abs(bz - az) + T; hedge.add(boxB(w, HH, d, HC, (ax + bx) / 2 - MX, 0, (az + bz) / 2 - MZ)); addBox(Math.min(ax, bx) - T / 2, Math.min(az, bz) - T / 2, Math.max(ax, bx) + T / 2, Math.max(az, bz) + T / 2); };
    wall(x0, z0, x0 + N * CS, z0); wall(x0, z0, x0, z0 + N * CS); wall(x0 + N * CS, z0, x0 + N * CS, z0 + N * CS);
    wall(x0, z0 + N * CS, x0 + 3 * CS, z0 + N * CS); wall(x0 + 4 * CS, z0 + N * CS, x0 + N * CS, z0 + N * CS); // entrance in the middle of the south side
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { if (i < N - 1 && east[i][j]) wall(x0 + (i + 1) * CS, z0 + j * CS, x0 + (i + 1) * CS, z0 + (j + 1) * CS); if (j < N - 1 && south[i][j]) wall(x0 + i * CS, z0 + (j + 1) * CS, x0 + (i + 1) * CS, z0 + (j + 1) * CS); }
    hedge.position.set(MX, 0, MZ); root.add(hedge);
    const cen = new THREE.Group(); cen.add(cyl(0.7, 0.9, 0.8, '#F4F1EA', 0, 0, 0, { seg: 10 }), mesh(G.sph(0.45, 1), M('#F2C06B', { emissive: '#F2C06B', emissiveIntensity: 0.5 }), 0, 1.2, 0)); at(cen, MX, MZ); addC(MX, MZ, 0.8);
    coinLine(MX - 1.2, MZ + 1.2, MX + 1.2, MZ + 1.2, 3, 1.0);
    extra.mazeCenter = { x: MX, z: MZ, r: 2.2 };
    for (let i = 0; i < 20; i++) { const a = i / 20 * 6.28, px = X + Math.cos(a) * 38, pz = Z + Math.sin(a) * 32; if (Math.abs(px - (X + 30)) < 9 && Math.abs(pz - (Z + 20)) < 9) continue; tree(i % 2 ? 'blossom' : 'cypress', px, pz, 0.85 + r() * 0.3, a, 0.4); }
    for (let i = 0; i < 6; i++) inst.place('flowers', () => P.flowerBed ? P.flowerBed(2, 1, 0.3 + i * 0.05) : new THREE.Group(), X - 30 + i * 6, 0, Z + 2, 0);
    helipad('lotus', X + 30, Z + 20);
    h.portal('lotus', 'LOTUS GARDENS', X - 28, Z + 14, Math.PI * 0.2, '#E86AA6');
    h.ferryStop('lotus', 'LOTUS GARDENS', X + 46, Z - 2, X + 64, Z - 2, 1);
    npc('olu', 'farmer', 'HEAD GARDENER OLU', MX, z0 + N * CS + 3, Math.PI, { quest: 'maze' });
    npc('mei', 'artist', 'PAINTER MEI', KX - 6, KZ + 10, -0.6, { line: 'The koi only come up when it rains. I have painted them forty times and never the same.' });
    h.crowd('lotus', 5, X - 10, Z, 16, 'walk', 31);
    labels.push({ id: 'lotus', text: 'LOTUS GARDENS', x: X, y: 22, z: Z });
  }
}
