// The web version of the Vibe Tribe world (three.js, runs in this browser). Modes:
//   'walk'    third-person walking (WASD / click / joystick), talk, sit, swim, emotes
//   'inside'  a walkable 3D interior (separate scene) of the building you entered
//   'ride'    ferry, scenic flight, balloon or big-wheel ride along a path
//   'map'     isometric overview with pan/zoom, pick buildings and free plots
//   'cine'    camera driven by the intro
import * as THREE from 'three';
import { M, G, mesh, bakeGroup, bakeGroupChunked, allMaterials, lineMat, INK, LIFT } from './toon.js';
import { generate, LANDS, WATER_Y, HALF, sdLand, BRIDGES, PIER } from './worldgen.js';
import { makeBuilding } from './buildings.js';
import { createCharacter, npcOutfit, ROLE_LOOKS } from './character.js';
import { pixelCanvas } from './pixelfont.js';
import * as P from './props.js';
import * as V from './vehicles.js';
import { createSky, paletteAt, sunDirAt } from './sky.js';
import { createPost } from './post.js';
import { buildInterior } from './interior.js';
import { coinGeometry, coinMaterial, tickFlora } from './flora.js';

const PLANET_R = 3000, FLAT = 700;
export const EVENTS = [
  { id: 'fireworks', name: 'FIREWORKS', where: 'TRIBE SQUARE', at: 0, x: 0, z: 0, r: 120, reward: 25 },
  { id: 'concert', name: 'LIVE CONCERT', where: 'FESTIVAL ISLE', at: 3, x: -250, z: 180, r: 60, reward: 25 },
  { id: 'race', name: 'BOAT RACE', where: 'AROUND THE CITY', at: 6, x: 0, z: 0, r: 140, reward: 20 },
  { id: 'balloons', name: 'BALLOON FESTIVAL', where: 'WINDMILL FARM', at: 9, x: 250, z: -190, r: 90, reward: 20 },
  { id: 'airshow', name: 'AIR SHOW', where: 'TRIBE SKYPORT', at: 12, x: 330, z: 62, r: 130, reward: 20 },
];
const EV_PERIOD = 15, EV_LEN = 2.5; // minutes
/** Shared schedule from the UTC clock, so every visitor sees the same event at the same time. */
export function eventState(now = Date.now()) {
  const m = (now / 60000) % EV_PERIOD; let live = null, next = null, best = Infinity;
  for (const e of EVENTS) { const into = (m - e.at + EV_PERIOD) % EV_PERIOD; if (into < EV_LEN) live = { ...e, left: (EV_LEN - into) * 60, key: `${e.id}-${Math.floor((now / 60000 - into) / EV_PERIOD)}` }; const until = (e.at - m + EV_PERIOD) % EV_PERIOD; if (until > 0 && until < best) { best = until; next = { ...e, in: until * 60 }; } }
  return { live, next };
}

function waterGeometry(rings = 42, segs = 64, R = 9000) {
  const pos = [0, 0, 0], idx = [];
  for (let i = 1; i <= rings; i++) { const rho = R * Math.pow(i / rings, 2.3), drop = rho > FLAT ? (rho - FLAT) ** 2 / (2 * PLANET_R) : 0; for (let j = 0; j < segs; j++) { const a = j / segs * Math.PI * 2; pos.push(Math.cos(a) * rho, -drop, Math.sin(a) * rho); } }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + (j + 1) % segs, 1 + j);
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < segs; j++) { const a = 1 + i * segs + j, b = 1 + i * segs + (j + 1) % segs, c = a + segs, d = b + segs; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const smooth = (k) => k * k * (3 - 2 * k);

export function createWorld(container, opts = {}) {
  const noop = () => {};
  const { onSelect = noop, onHover = noop, onPlot = noop, onDistrict = noop, onProximity = noop, onTalk = noop, onEnter = noop, onStep = noop, onSound = noop, onCoin = noop, onPickup = noop, onItem = noop, onRideEnd = noop, onInside = noop, onAmbience = noop, onEvent = noop, onMode = noop, onNpcLine = noop } = opts;
  let worldData = opts.world;

  // ---------- renderer ----------
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; renderer.info.autoReset = false; // counted per frame across all post passes
  renderer.domElement.className = 'world-gl';
  container.append(renderer.domElement);
  const labelLayer = document.createElement('div'); labelLayer.className = 'world-labels'; container.append(labelLayer);

  const scene = new THREE.Scene();
  const persp = new THREE.PerspectiveCamera(50, 1, 0.3, 30000);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  let camera = persp;
  const post = createPost(renderer, scene, persp);
  let quality = localStorage.getItem('vt.quality') || 'high';

  // ---------- sky, sea, light ----------
  const sky = createSky(scene);
  const landVec = LANDS.map(l => new THREE.Vector4(l.x, l.z, l.hx, l.hz)), landR = LANDS.map(l => l.r);
  const waterU = { t: { value: 0 }, deep: { value: new THREE.Color() }, shallow: { value: new THREE.Color() }, foam: { value: new THREE.Color() }, fogC: { value: new THREE.Color() }, skyC: { value: new THREE.Color() }, sunC: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3() }, lands: { value: landVec }, landR: { value: landR }, fogNear: { value: 300 }, fogFar: { value: 1400 }, glint: { value: 1 }, rough: { value: 0 }, rainK: { value: 0 } };
  const water = new THREE.Mesh(waterGeometry(), new THREE.ShaderMaterial({
    uniforms: waterU,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; uniform float t, fogNear, fogFar, glint, rough, rainK; uniform vec3 deep, shallow, foam, sunDir, fogC, skyC, sunC; uniform vec4 lands[${LANDS.length}]; uniform float landR[${LANDS.length}];
      float sdRR(vec2 p, vec2 h, float r){ vec2 q = abs(p) - (h - r); return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main(){
        vec2 p = vW.xz; float d = 1e9;
        for (int i = 0; i < ${LANDS.length}; i++) d = min(d, sdRR(p - lands[i].xy, lands[i].zw, landR[i]));
        float camD = length(vW - cameraPosition);
        vec3 c = mix(deep, shallow, smoothstep(38.0, 4.0, d));
        float fade = 1.0 - smoothstep(100.0, 460.0, camD);
        vec2 g = vec2(0.0);
        if (fade > 0.01) {
          g += vec2(0.16, 0.05) * cos(dot(p, vec2(0.16, 0.05)) + t * 1.1) * 0.6;
          g += vec2(-0.07, 0.19) * cos(dot(p, vec2(-0.07, 0.19)) + t * 1.5) * 0.45;
          g += vec2(0.31, -0.22) * cos(dot(p, vec2(0.31, -0.22)) - t * 2.1) * 0.22;
          // rough sea (rain, storm): bigger swell, choppy short waves on top
          g *= 1.0 + rough * 1.6;
          g += vec2(0.83, 0.41) * cos(dot(p, vec2(0.83, 0.41)) + t * 3.3) * 0.12 * rough;
          g += vec2(-0.52, 0.97) * cos(dot(p, vec2(-0.52, 0.97)) - t * 3.9) * 0.1 * rough;
        }
        vec3 n = normalize(vec3(-g.x * fade, 1.0, -g.y * fade));
        c = mix(c, c * vec3(0.62, 0.7, 0.74), rough * 0.55);
        vec3 v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        c = mix(c, skyC, fres * 0.55);
        if (fade > 0.01) {
          vec3 h = normalize(normalize(sunDir) + v); float spec = pow(max(dot(n, h), 0.0), 220.0) * glint;
          c += sunC * spec * 1.6;
          float w = sin(p.x * 0.16 + t * 0.8 + sin(p.y * 0.09 + t * 0.4) * 2.2) * sin(p.y * 0.19 - t * 0.6 + sin(p.x * 0.07) * 2.0);
          c = mix(c, foam, step(0.88 - rough * 0.16, w) * (0.2 + rough * 0.45) * fade);
          // raindrop rings close to the camera: one drop per 1.6 m cell, each ring expands and fades
          if (rainK > 0.01 && camD < 70.0) {
            vec2 cell = floor(p / 1.6), f = fract(p / 1.6) - 0.5;
            float hsh = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453), hs2 = fract(hsh * 17.13);
            float ph = fract(t * 0.85 + hsh);
            float ring = 1.0 - smoothstep(0.0, 0.045, abs(length(f - vec2(hs2 - 0.5, hsh - 0.5) * 0.4) - ph * 0.45));
            c = mix(c, foam, ring * (1.0 - ph) * 0.55 * rainK * (1.0 - smoothstep(30.0, 70.0, camD)));
          }
        }
        if (d < 40.0) {
          float f1 = 1.0 - smoothstep(0.25 + rough * 0.5, 0.55 + rough * 1.1, abs(d - 6.2 - sin(t * 1.4) * (0.7 + rough * 1.2)));
          float f2 = (1.0 - smoothstep(0.15, 0.4, abs(d - 9.5 - sin(t * 1.4 + 1.7) * 1.0))) * 0.55;
          c = mix(c, foam, max(f1, f2));
        }
        c = mix(c, fogC, smoothstep(fogNear, fogFar, camD));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  water.position.y = WATER_Y; scene.add(water);

  const hemi = new THREE.HemisphereLight('#fff', '#888', 1.2); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff', 2.2);
  const sunDir = new THREE.Vector3(-0.55, 0.78, 0.42).normalize();
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 500 });
  scene.add(sun, sun.target);
  scene.fog = new THREE.Fog('#DDF2EE', 260, 1300);

  // ---------- archipelago ----------
  const gen = generate(worldData);
  // map hover lift for civic buildings and free plots: tag their (soon merged) meshes with a lift id before baking
  const civicDoorOk = (d) => !(!d.kind || d.kind === 'atlas' || d.kind === 'vessel' || d.kind === 'vehicle' || d.id === 'lighthouse-down');
  const liftCenters = [];
  for (const d of gen.doors) if (civicDoorOk(d)) liftCenters.push({ id: liftCenters.length + 1, x: d.x - Math.sin(d.ry || 0) * 5.2, z: d.z - Math.cos(d.ry || 0) * 5.2, y: d.y ?? 0, r: 5.4, civic: true });
  for (const [j, p] of gen.plots.entries()) liftCenters.push({ id: 1000 + j, x: p.x, z: p.z, y: p.y ?? 0, r: 5.1, plot: p });
  { const bb = new THREE.Box3(), c = new THREE.Vector3(), sz = new THREE.Vector3(); gen.root.updateMatrixWorld(true); let tagged = 0;
    const visit = (o) => { if (o.userData.dynamic) return;
      if (o.isMesh && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); bb.getCenter(c); bb.getSize(sz);
        if (sz.x < 14 && sz.z < 14) for (const L of liftCenters) {
          if (Math.abs(c.x - L.x) > L.r || Math.abs(c.z - L.z) > L.r || bb.min.y < L.y - 0.6) continue;
          if (L.civic && sz.y < 0.2 && bb.min.y < L.y + 0.3) continue; // leave the ground slab / pavement on the ground
          if (L.plot && bb.min.y > L.y + 1.8) continue;
          o.userData.liftId = L.id; tagged++; break;
        } }
      for (const ch of o.children) visit(ch); };
    visit(gen.root); liftCenters.tagged = tagged; }
  const statics = bakeGroupChunked(gen.root, 520, { lift: true }); scene.add(statics);
  const liftAnim = { id: -1, want: -1, amt: 0, v: 0 };
  scene.add(gen.instanced);
  scene.add(gen.portal);
  const anim = gen.anim;
  statics.traverse(o => { if (o.userData.bobber) anim.bobbers.includes(o) || anim.bobbers.push(o); });
  const buildings = gen.buildings.map(b => placeBuilding(b));
  function placeBuilding(b) {
    const baked = bakeGroup(b.built.group);
    const by = b.y ?? 0;
    baked.position.set(b.x, by, b.z); baked.rotation.y = b.ry; scene.add(baked);
    baked.traverse(o => { if (o.userData.flag) anim.flags.push(o); if (o.userData.sock) anim.socks.push(o); if (o.userData.blink) anim.blinks.push(o); if (o.userData.bob) anim.bobs.push(o); if (o.userData.spin) anim.spins.push(o); });
    const hoverBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(b.built.w + 0.6, b.built.h + 0.6, b.built.d + 0.6)), new THREE.LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.95 }));
    hoverBox.position.set(0, b.built.h / 2, b.built.dz || 0); hoverBox.visible = false; baked.add(hoverBox);
    const host = createCharacter(npcOutfit(b.room.slug, b.room.content?.room?.theme?.accent), { scale: 1, detail: 'lo' });
    host.root.position.set(b.npc.x, by + 0.08, b.npc.z); host.root.rotation.y = b.npc.ry; scene.add(host.root);
    return { ...b, baked, host, baseRy: b.npc.ry, drop: null, shadowMeshes: baked.userData.shadowMeshes || [], hoverBox };
  }
  const plots = gen.plots, doors = gen.doors, stations = gen.stations, seats = gen.seats;
  const plotBoxes = new Map(); // white outline for free plots in map mode
  for (const [j, p] of gen.plots.entries()) { const hb = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(10.2, 1.6, 10.2)), new THREE.LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.95 })); hb.position.set(p.x, (p.y ?? 0) + 0.8, p.z); hb.visible = false; scene.add(hb); plotBoxes.set(p, { hb, liftId: 1000 + j, y: (p.y ?? 0) + 0.8 }); }
  const civicMapPick = [];
  for (const d of doors) {
    if (!d.kind || d.kind === 'atlas' || d.kind === 'vessel' || d.kind === 'vehicle' || d.id === 'lighthouse-down') continue;
    const bx = d.x - Math.sin(d.ry || 0) * 5.2, bz = d.z - Math.cos(d.ry || 0) * 5.2;
    const hBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(10.6, 8.6, 10.6)), new THREE.LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.95 }));
    hBox.position.set(bx, (d.y ?? 0) + 4.3, bz); hBox.rotation.y = d.ry || 0; hBox.visible = false; scene.add(hBox);
    civicMapPick.push({ door: d, x: bx, z: bz, y: d.y ?? 0, hoverBox: hBox, name: d.name, kind: d.kind, liftId: civicMapPick.length + 1 });
  }
  // extension hooks: systems (weather, sea life, vehicles, space, maker isle...) add ground, blockers and colliders
  const extGround = [], extBlock = [], extCollide = [], systems = [];
  { const g0 = gen.groundAt, b0 = gen.blockedAt, c0 = gen.collide;
    gen.groundAt = (x, z, y = Infinity) => { let b = g0(x, z, y); for (const f of extGround) { const h = f(x, z, y); if (h != null && (b == null || h > b)) b = h; } return b; };
    gen.blockedAt = (x, z, y) => b0(x, z, y) || extBlock.some(f => f(x, z, y));
    gen.collide = (x, z, r = 0.4, y = 0) => { let p = c0(x, z, r, y); for (const f of extCollide) p = f(p[0], p[1], r, y); return p; }; }
  for (const s of stations) if (s.type === 'portal') { const d = Math.hypot(s.x, s.z); s.island = LANDS.reduce((a, l) => (Math.hypot(s.x - l.x, s.z - l.z) < Math.hypot(s.x - a.x, s.z - a.z) ? l : a), LANDS[0]).id; }

  // ---------- NPCs ----------
  const FIRST = ['ALEX', 'MAYA', 'LEO', 'CHLOE', 'SAM', 'NORA', 'JULES', 'KAI', 'ZOE', 'OWEN', 'RUBY', 'MILO', 'ARIA', 'ETHAN', 'SOFIA', 'LIAM', 'ELENA', 'MARCO', 'HUGO', 'NINA', 'MAX', 'CLARA'];
  const JOBS = ['barista', 'photographer', 'architect', 'courier', 'musician', 'chef', 'florist', 'surfboard shaper', 'drone pilot', 'marine biologist', 'journalist', 'baker', 'botanist', 'programmer'];
  const npcs = gen.npcs.map((n, i) => {
    const look = n.role ? npcOutfit(n.id, null, n.role) : npcOutfit(n.id + i);
    const vr = ((i * 9301 + 49297) % 233280) / 233280; // deterministic body variety
    if (!n.role && n.crowd && !look.hold) look.hold = ['coffee', 'phone', null, null, 'balloon', null, 'camera', null][Math.floor(vr * 8)] || undefined;
    if (!n.role && vr > 0.86) { look.hair_color = '#E8E4DC'; look.hold = 'cane'; }
    const genName = n.name || FIRST[i % FIRST.length];
    const genJob = n.job || n.role || JOBS[i % JOBS.length];
    const isCitizen = !n.name;
    const c = createCharacter(look, { detail: n.crowd ? 'lo' : 'hi', scale: n.role === 'kid' ? 0.75 : n.scale || 1, girth: n.role ? 1 : 0.86 + vr * 0.3, tall: n.role ? 1 : 0.92 + ((vr * 7) % 1) * 0.16 });
    const y0 = n.y ?? (gen.groundAt(n.x, n.z) ?? 0);
    c.root.position.set(n.x, y0 + 0.08, n.z); c.root.rotation.y = n.ry; scene.add(c.root);
    return { ...n, name: genName, job: genJob, citizen: isCitizen, char: c, y: y0, vx: 0, vz: 0, tx: n.x, tz: n.z, wait: Math.random() * 3, baseRy: n.ry, sp: 1.3 + Math.random() * 0.6, ph: Math.random() * 10, streetDir: Math.random() > 0.5 ? 1 : -1 };
  });
  const critters = gen.critters.map(c => { let o; if (c.kind === 'duck') { o = new THREE.Group(); o.add(mesh(G.sph(0.22, 0), '#F4F1EA', 0, 0.15, 0, { s: [1, 0.8, 1.4] }), mesh(G.sph(0.12, 0), '#4C9A4A', 0, 0.35, 0.22), mesh(G.cone(0.05, 0.14, 4), '#F29A4A', 0, 0.33, 0.38, { rx: Math.PI / 2 })); } else o = farmAnimalMesh(c.kind); o.position.set(c.x, c.y ?? 0, c.z); scene.add(o); return { ...c, obj: o, tx: c.x, tz: c.z, wait: Math.random() * 4 }; });
  function farmAnimalMesh(kind) { const g = new THREE.Group(), sheep = kind === 'sheep'; g.add(mesh(sheep ? G.sph(0.6, 1) : G.box(1, 0.8, 1.8), '#F4F1EA', 0, 0.95, 0, { s: sheep ? [1, 0.85, 1.35] : 1 })); if (!sheep) g.add(mesh(G.box(0.5, 0.45, 0.04), INK, 0.51, 1.0, 0.1, { ry: Math.PI / 2, noOutline: true }), mesh(G.box(0.4, 0.35, 0.04), INK, -0.51, 1.1, -0.4, { ry: Math.PI / 2, noOutline: true })); g.add(mesh(G.box(0.45, 0.45, 0.55), sheep ? INK : '#F4F1EA', 0, 1.2, sheep ? 0.9 : 1.1)); for (const [x, z] of [[-0.3, -0.5], [0.3, -0.5], [-0.3, 0.5], [0.3, 0.5]]) g.add(mesh(G.box(0.16, 0.6, 0.16), INK, x, 0.3, z)); return g; }

  // ---------- coins + pickups ----------
  const coinGeo = coinGeometry(), coinMat = coinMaterial(renderer);
  const coins = new THREE.InstancedMesh(coinGeo, coinMat, gen.coins.length); coins.castShadow = true; coins.frustumCulled = false; scene.add(coins);
  const coinTaken = new Map(); // index -> time taken (respawn after 8 min)
  const cm4 = new THREE.Matrix4(), cq = new THREE.Quaternion(), cs = new THREE.Vector3(1, 1, 1), cp = new THREE.Vector3(), yAx = new THREE.Vector3(0, 1, 0);
  const pickups = gen.pickups.map(p => { const g = new THREE.Group(); if (p.kind === 'mushroom') { g.add(mesh(G.cyl(0.1, 0.12, 0.35, 6), '#F4F1EA', 0, 0.17, 0), mesh(G.sph(0.32, 1), M('#7EE8FF', { emissive: '#5AC8FF', emissiveIntensity: 1.2 }), 0, 0.42, 0, { s: [1, 0.6, 1] })); } else g.add(mesh(G.sph(0.55, 1), '#F29A4A', 0, 0.42, 0, { s: [1.2, 0.85, 1.2] }), mesh(G.cyl(0.06, 0.08, 0.25, 5), '#5B4330', 0, 0.85, 0)); g.position.set(p.x, p.y, p.z); scene.add(g); return { ...p, obj: g, taken: false }; });

  // ---------- life on the sea and in the sky ----------
  const life = { ferries: [], ships: [], sail: [], speed: [], planes: [], balloons: [], gulls: [], birds: [] };
  const ferryStops = stations.filter(s => s.type === 'ferry');
  const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0; return Math.hypot(x - (ax + dx * t), z - (az + dz * t)); };
  const waterClear = (x, z, pad = 16) => {
    if (sdLand(x, z) < pad) return false;
    for (const b of BRIDGES) if (segDist(x, z, b.a[0], b.a[1], b.b[0], b.b[1]) < pad + b.w / 2) return false;
    if (segDist(x, z, 0, PIER.z0, 0, PIER.z1) < pad + PIER.w / 2) return false;
    for (const is of gen.farIslets || []) if (Math.hypot(x - is.x, z - is.z) < is.r + pad) return false;
    // real shoreline: beaches, piers and plazas reach past the sdLand coast; keep the padding off them too
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, r = Math.min(pad, 6); const g = gen.groundAt(x + Math.cos(a) * r, z + Math.sin(a) * r, 4); if (g != null && g > WATER_Y - 0.25) return false; }
    return true;
  };
  const segClear = (ax, az, bx, bz, pad = 15) => {
    const n = Math.max(10, Math.ceil(Math.hypot(bx - ax, bz - az) / 8));
    for (let k = 0; k <= n; k++) { const t = k / n; if (!waterClear(ax + (bx - ax) * t, az + (bz - az) * t, pad)) return false; }
    return true;
  };
  // 16 m water navigation grid for A* routing around all islands, bridges, pier and islets
  const WG = { x0: -680, z0: -640, step: 16, nx: 86, nz: 71 };
  const wBlocked = new Uint8Array(WG.nx * WG.nz);
  for (let j = 0; j < WG.nz; j++) for (let i = 0; i < WG.nx; i++) if (!waterClear(WG.x0 + i * WG.step, WG.z0 + j * WG.step, 16)) wBlocked[j * WG.nx + i] = 1;
  const snapWaterCell = (wx, wz) => {
    let bi = Math.max(0, Math.min(WG.nx - 1, Math.round((wx - WG.x0) / WG.step))), bj = Math.max(0, Math.min(WG.nz - 1, Math.round((wz - WG.z0) / WG.step)));
    if (!wBlocked[bj * WG.nx + bi]) return [bi, bj];
    for (let r = 1; r < 14; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const ni = bi + di, nj = bj + dj;
      if (ni >= 0 && ni < WG.nx && nj >= 0 && nj < WG.nz && !wBlocked[nj * WG.nx + ni]) return [ni, nj];
    }
    return [bi, bj];
  };
  const routeWaterPoints = (ax, az, bx, bz, pad = 12) => {
    const pts = [new THREE.Vector3(ax, 0, az)];
    if (!segClear(ax, az, bx, bz, pad)) {
      const [si, sj] = snapWaterCell(ax, az), [gi, gj] = snapWaterCell(bx, bz);
      const N = WG.nx * WG.nz, start = sj * WG.nx + si, goal = gj * WG.nx + gi;
      const gScore = new Float32Array(N).fill(1e9), fScore = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
      gScore[start] = 0; fScore[start] = Math.hypot(gi - si, gj - sj);
      const open = [start];
      while (open.length) {
        let bestK = 0; for (let k = 1; k < open.length; k++) if (fScore[open[k]] < fScore[open[bestK]]) bestK = k;
        const cur = open.splice(bestK, 1)[0];
        if (cur === goal) break;
        closed[cur] = 1;
        const ci = cur % WG.nx, cj = (cur / WG.nx) | 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = ci + di, nj = cj + dj;
          if (ni < 0 || ni >= WG.nx || nj < 0 || nj >= WG.nz) continue;
          const nb = nj * WG.nx + ni;
          if (closed[nb] || wBlocked[nb]) continue;
          if (di && dj && (wBlocked[cj * WG.nx + ni] || wBlocked[nj * WG.nx + ci])) continue;
          const ng = gScore[cur] + Math.hypot(di, dj);
          if (ng < gScore[nb]) { prev[nb] = cur; gScore[nb] = ng; fScore[nb] = ng + Math.hypot(gi - ni, gj - nj); if (!open.includes(nb)) open.push(nb); }
        }
      }
      if (prev[goal] !== -1) {
        const raw = []; let c = goal;
        while (c !== -1 && c !== start) { raw.push(new THREE.Vector3(WG.x0 + (c % WG.nx) * WG.step, 0, WG.z0 + ((c / WG.nx) | 0) * WG.step)); c = prev[c]; }
        raw.reverse();
        const full = [pts[0], ...raw, new THREE.Vector3(bx, 0, bz)]; let anchor = 0;
        while (anchor < full.length - 1) {
          let far = anchor + 1;
          for (let j = full.length - 1; j > anchor + 1; j--) if (segClear(full[anchor].x, full[anchor].z, full[j].x, full[j].z, Math.max(8, pad - 1))) { far = j; break; }
          if (far < full.length - 1) pts.push(full[far]);
          anchor = far;
        }
      }
    }
    pts.push(new THREE.Vector3(bx, 0, bz));
    return pts;
  };
  const routeBetween = (a, b) => {
    const A = new THREE.Vector3(a.boat.x, 0, a.boat.z), B = new THREE.Vector3(b.boat.x, 0, b.boat.z);
    const Ao = A.clone().add(new THREE.Vector3(a.out.x * 26, 0, a.out.z * 26)), Bo = B.clone().add(new THREE.Vector3(b.out.x * 26, 0, b.out.z * 26));
    const mid = routeWaterPoints(Ao.x, Ao.z, Bo.x, Bo.z, 15);
    return new THREE.CatmullRomCurve3([A, ...mid, B], false, 'centripetal');
  };
  for (let i = 0; i < 2; i++) { const f = V.ferry(i ? 'ISLAND HOPPER' : 'TRIBE FERRY', i ? '#2FA394' : '#F2C06B'); scene.add(f); life.ferries.push({ obj: f, leg: i * 3, t: 0, wait: 0, curve: null, len: 1 }); }
  const tugLoop = new THREE.CatmullRomCurve3([[175, -85], [150, -210], [-20, -255], [-170, -245], [-190, -100], [-180, 90], [-145, 225], [0, 235], [150, 220], [220, 140], [450, 145], [475, 25], [370, -65], [220, -55]].map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  { const cs = V.cargoShip(); scene.add(cs); life.ships.push({ obj: cs, r: 780, ph: 0.5, sp: 0.0045, y: WATER_Y }); const cr = V.cruiseShip(); scene.add(cr); life.ships.push({ obj: cr, r: 700, ph: 3.2, sp: -0.005, y: WATER_Y }); const tg = V.tugboat(); scene.add(tg); life.ships.push({ obj: tg, curve: tugLoop, u: 0.1, sp: 0.004, y: WATER_Y }); }
  { const spots = [[150, 120, 26], [-150, -60, 22], [70, -190, 30], [-120, 110, 20], [160, -100, 24], [-30, 260, 30], [420, -60, 30]]; const cols = ['#E2574C', '#3D7FD9', '#F2C06B', '#2FA394', '#FFFFFF', '#E86AA6', '#B07BE0']; spots.forEach(([x, z, r], i) => { const b = V.sailboat(cols[i]); scene.add(b); life.sail.push({ obj: b, x, z, r, ph: i * 1.7, sp: 0.05 + (i % 3) * 0.012 }); }); const fb = V.fishingBoat(); scene.add(fb); life.sail.push({ obj: fb, x: 85, z: 110, r: 16, ph: 0, sp: 0.03 }); }
  const raceLoop = new THREE.CatmullRomCurve3([[0, 225], [-145, 215], [-170, 75], [-155, -135], [-45, -175], [95, -165], [185, -80], [340, -55], [475, 35], [440, 155], [220, 160], [115, 220]].map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  for (let i = 0; i < 4; i++) { const b = V.speedboat(['#E2574C', '#3D7FD9', '#F2C06B', '#2FA394'][i]); scene.add(b); life.speed.push({ obj: b, u: i * 0.012, sp: 0.016 + i * 0.0008, wake: makeWake() }); }
  function makeWake() { const n = 18, list = []; const mat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.5, depthWrite: false }); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 12), mat.clone()); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); list.push({ m, t: 9 }); } return { list, i: 0, acc: 0 }; }
  function stepWake(w, x, z, dt, on) { w.acc += dt; if (on && w.acc > 0.08) { w.acc = 0; const e = w.list[w.i++ % w.list.length]; e.m.position.set(x, WATER_Y + 0.05, z); e.t = 0; e.m.visible = true; } for (const e of w.list) { if (!e.m.visible) continue; e.t += dt; const k = e.t / 1.4; e.m.scale.setScalar(0.8 + k * 3); e.m.material.opacity = Math.max(0, 0.55 * (1 - k)); if (k >= 1) e.m.visible = false; } }
  { const a = V.airliner('#3D7FD9'); scene.add(a); life.planes.push({ kind: 'airliner', obj: a, t: 30 }); const pp = V.propPlane('#F2C06B'), bn = V.banner('VIBE TRIBE · NINE ISLANDS · COME BUILD'); bn.position.set(0, 0, -16); pp.add(bn); scene.add(pp); life.planes.push({ kind: 'banner', obj: pp, ph: 0 }); }
  { const cols = [['#E2574C', '#F2C06B'], ['#3D7FD9', '#F4F1EA'], ['#2FA394', '#F2C06B']]; for (let i = 0; i < 3; i++) { const b = V.balloon(cols[i]); scene.add(b); life.balloons.push({ obj: b, ph: i * 2.1, cx: 200 + i * 40, cz: -140 + i * 30 }); } }
  { for (let i = 0; i < 14; i++) { const g = V.seagull(); scene.add(g); const hub = [[0, 166], [114, 0], [-104, 32]][i % 3]; life.gulls.push({ obj: g, cx: hub[0], cz: hub[1], r: 14 + Math.random() * 22, h: 10 + Math.random() * 12, ph: Math.random() * 6.28, sp: 0.35 + Math.random() * 0.25 }); }
    const bm = M(INK); for (let i = 0; i < 16; i++) { const g = new THREE.Group(); const wl = new THREE.Mesh(G.box(0.9, 0.06, 0.3), bm), wr = wl.clone(); wl.position.x = -0.42; wr.position.x = 0.42; g.add(wl, wr, new THREE.Mesh(G.box(0.18, 0.14, 0.5), bm)); const hub = [[0, 0], [-270, -170], [-250, 190], [250, -190]][i % 4]; g.userData = { wl, wr, r: 18 + Math.random() * 30, h: 24 + Math.random() * 16, ph: Math.random() * 6.28, sp: 0.18 + Math.random() * 0.12, cx: hub[0], cz: hub[1] }; scene.add(g); life.birds.push(g); } }

  // ---------- live events ----------
  const fx = createFireworks(scene, (x, y, z) => onSound('firework', { pos: [x, y, z] }));
  const evBalloons = []; { const cols = [['#E86AA6', '#F4F1EA'], ['#7EE04A', '#2E3440'], ['#F29A4A', '#3D7FD9'], ['#F2C06B', '#B07BE0'], ['#E2574C', '#F4F1EA'], ['#5AC8FF', '#F2C06B'], ['#B07BE0', '#7EE04A'], ['#F4F1EA', '#E2574C']]; for (let i = 0; i < 8; i++) { const b = V.balloon(cols[i]); b.visible = false; scene.add(b); evBalloons.push({ obj: b, x: 230 + (i % 4) * 16, z: -170 + Math.floor(i / 4) * 18, ph: i }); } }
  const airshow = []; for (let i = 0; i < 3; i++) { const p = V.propPlane(['#E2574C', '#F4F1EA', '#3D7FD9'][i]); p.visible = false; scene.add(p); airshow.push({ obj: p, off: (i - 1) * 7, trail: makeTrail() }); }
  function makeTrail() { const n = 260, pos = new Float32Array(n * 3).fill(-9999), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#FFFFFF', size: 2.6, transparent: true, opacity: 0.75, depthWrite: false })); pts.frustumCulled = false; scene.add(pts); return { pts, pos, i: 0, acc: 0, n }; }
  let eventNow = { live: null, next: null }, eventKey = null;

  // ---------- player ----------
  let outfit = opts.outfit || {};
  let player = createCharacter(outfit, { detail: 'hero' });
  scene.add(player.root);
  const P0 = gen.spawn;
  const st = { x: P0.x, y: 0.1, z: P0.z, vy: 0, ground: true, yaw: Math.PI, pitch: 0.32, dist: 9.5, face: 0, speed: 0, target: null, stepAcc: 0, jumps: 0, swim: false, sit: null, buffs: {} };
  player.root.position.set(st.x, st.y, st.z);

  // ---------- labels (DOM, positioned each frame) ----------
  const labels = gen.labels.map(l => {
    const el = document.createElement(l.room ? 'button' : 'div'); el.className = `wlabel ${l.room ? 'room' : l.civic ? 'civic' : 'place'}`;
    el.append(pixelCanvas(l.text.toUpperCase().slice(0, 20), 3, { color: '#1F2630', shadow: null }));
    if (l.room) { el.type = 'button'; el.setAttribute('aria-label', `${l.text}: open`); el.addEventListener('click', (e) => { e.stopPropagation(); const b = buildings.find(x => x.room.slug === l.id); if (b) select(b); }); }
    labelLayer.append(el); return { ...l, el, v: new THREE.Vector3(l.x, l.y, l.z) };
  });
  const plotLabels = plots.map(p => { const el = document.createElement('button'); el.type = 'button'; el.className = 'wlabel plot'; el.textContent = '+ OPEN A ROOM HERE'; el.addEventListener('click', (e) => { e.stopPropagation(); onPlot(p); }); labelLayer.append(el); return { el, v: new THREE.Vector3(p.x, 3, p.z), p }; });
  const tags = []; // walk-mode name tags for hosts and named NPCs
  for (const b of buildings) { const el = document.createElement('div'); el.className = 'wtag'; el.textContent = b.room.name; labelLayer.append(el); tags.push({ el, get x() { return b.npc.x; }, get z() { return b.npc.z; }, y: 2.25, vis: () => b.host.root.visible, ref: b }); }
  for (const n of npcs) if (n.name && !n.citizen) { const el = document.createElement('div'); el.className = `wtag npc${n.quest ? ' quest' : ''}`; el.textContent = n.name; labelLayer.append(el); tags.push({ el, get x() { return n.char.root.position.x; }, get z() { return n.char.root.position.z; }, get y() { return n.char.root.position.y + 2.3; }, vis: () => n.char.root.visible, ref: n }); }
  const bubble = document.createElement('div'); bubble.className = 'wbubble hidden'; labelLayer.append(bubble);
  let bubbleUntil = 0;
  // ---------- bumps, punches & ragdolls: NPC speech bubbles + reactions ----------
  const npcBubbles = Array.from({ length: 4 }, () => { const el = document.createElement('div'); el.className = 'wbubble npcb hidden'; labelLayer.append(el); return { el, n: null, until: 0 }; });
  function npcSay(n, text, sec = 2.6) {
    const b = npcBubbles.find(x => x.n === n) || npcBubbles.find(x => performance.now() > x.until) || npcBubbles[0];
    b.n = n; b.until = performance.now() + sec * 1000; b.el.textContent = text; b.el.classList.remove('hidden');
    b.el.style.animation = 'none'; void b.el.offsetWidth; b.el.style.animation = '';
    n.char.talk(Math.min(2.2, sec * 0.7));
    if (Math.hypot(n.char.root.position.x - st.x, n.char.root.position.z - st.z) < 18) onNpcLine(text, n.role || n.job || n.name || '');
  }
  const LINES = {
    bumpFall: ["Whoa, watch where you're walking!", 'Hey! Careful there!', 'Ouch! Eyes on the road, speedy!', 'Easy, speed racer!', 'Did you just bodycheck me?!'],
    bumpStagger: ['Hey, easy!', 'Oops! Excuse you!', 'Careful!', 'Whoa there!', 'Mind the gap, buddy!'],
    punchFall: ['Ow! What was that for?!', "That's it, I'm calling Vibe PD!", 'Rude! Totally rude!', 'You hit like a seagull. Still hurts though.', 'Not cool, stranger. Not cool.'],
    punchStagger: ['Hey! Hands off!', 'Ouch!', "What's your problem?", 'Keep your fists to yourself!', 'Watch it!'],
  };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const fight = { cool: 0, combo: 0, lastHit: 0, side: 1, hits: 0, downs: 0, last: null };
  const knockEnv = { collide: (x, z, r, y) => gen.collide(x, z, r, y), ground: (x, z, y) => gen.groundAt(x, z, y), thump: (k) => onSound('thump', { pos: [st.x, st.y, st.z], k }) };
  const KNOCKABLE = new Set(['walk', 'street', 'stand', 'dance', 'hop', 'fish']);
  function knockNpc(n, dx, dz, strength, cause) {
    const c = n.char; if (!c.root.visible || !KNOCKABLE.has(n.mode)) return false;
    n.chat = 0; n.chatWith = null; n.talking = 0;
    const fall = strength >= 5.5;
    if (fall) fight.downs++;
    c.knock(dx, dz, strength, { env: knockEnv, onUp: (kind) => {
      const p = c.root.position; n.tx = p.x; n.tz = p.z; n.wait = 1.2;
      n.faceT = 1.6; // turn to the player and complain
      npcSay(n, pick(LINES[(cause === 'punch' ? 'punch' : 'bump') + (kind === 'fall' ? 'Fall' : 'Stagger')]));
      if (cause === 'punch' && kind === 'fall' && (n.mode === 'walk' || n.mode === 'street') && Math.random() < 0.6) { // back off and keep a distance
        const d = Math.hypot(p.x - st.x, p.z - st.z) || 1; n.tx = p.x + (p.x - st.x) / d * 8; n.tz = p.z + (p.z - st.z) / d * 8; n.wait = 0; n.fleeT = 4; n.faceT = 0.6;
        setTimeout(() => c.emote('shrug', 1.2), 700);
      } else c.emote(cause === 'punch' ? 'guard' : 'shrug', 1.4);
    } });
    if (!fall) c.emote('stagger', 0.6);
    return true;
  }
  /** R: punch. Alternating hands; a third hit within 1.2 s (or a sprinting punch) knocks the target down. */
  function punch() {
    if (!(mode === 'walk' || mode === 'inside') || fight.cool > 0 || st.sit || st.swim || !st.ground) return false;
    fight.cool = 0.42; const now = performance.now() / 1000;
    fight.combo = now - fight.lastHit < 1.2 ? fight.combo + 1 : 1; fight.side = -fight.side;
    onSound('whiff', { pos: [st.x, st.y + 1.4, st.z] });
    player.strike(fight.side, () => {
      if (mode !== 'walk') return;
      const fx = Math.sin(st.face), fz = Math.cos(st.face); let best = null, bd = 1e9;
      for (const n of npcs) {
        const q = n.char.root.position, dx = q.x - st.x, dz = q.z - st.z, d = Math.hypot(dx, dz);
        if (d > 1.75 || d < 0.05 || !n.char.root.visible || n.char.down || Math.abs(q.y - st.y) > 1.2) continue;
        if ((dx * fx + dz * fz) / d < 0.55) continue; // must be in front (about ±56°)
        if (d < bd) { bd = d; best = n; }
      }
      if (!best) { fight.last = { hit: false, t: now }; return; }
      const q = best.char.root.position, d = Math.hypot(q.x - st.x, q.z - st.z) || 1;
      const strong = fight.combo >= 3 || st.speed > 7;
      const ok = knockNpc(best, (q.x - st.x) / d, (q.z - st.z) / d, strong ? 7.5 : 3.6, 'punch');
      fight.lastHit = now; fight.hits++; fight.last = { hit: ok, t: now, down: strong, name: best.name };
      onSound('punch', { pos: [q.x, q.y + 1.2, q.z], strong });
      if (strong) fight.combo = 0;
    });
    return true;
  }

  // ---------- state ----------
  let mode = 'cine', paused = false, inputOn = true, selected = null, district = null, hourOffset = Number(localStorage.getItem('vt.hourOffset') || 0), hourLock = null;
  const mapView = { x: 0, z: 0, zoom: 1, yaw: Math.PI / 4 };
  const cine = { pos: new THREE.Vector3(0, 300, 300), look: new THREE.Vector3(), fov: 50 };
  let blend = null, inside = null, ride = null, warp = 0, flash = 0, ext = null;
  const interiors = new Map();
  const keys = new Set();
  const stick = { x: 0, y: 0 };
  let wantJump = false, jumpBuf = 0, coyote = 0; // jump buffer + coyote time: a press a moment early or late still counts

  function resize() {
    const w = container.clientWidth || innerWidth, h = container.clientHeight || innerHeight;
    renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    post.setSize(w, h);
    persp.aspect = w / h; persp.updateProjectionMatrix(); updateOrtho();
  }
  function updateOrtho() {
    const w = container.clientWidth || innerWidth, h = container.clientHeight || innerHeight, a = w / h;
    const half = 78 / mapView.zoom * (a < 1 ? 1.5 : 1);
    ortho.left = -half * a; ortho.right = half * a; ortho.top = half; ortho.bottom = -half; ortho.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  // dynamic resolution: when frames come slower than ~40 fps (GPU-bound on big or high-DPI screens), render fewer pixels;
  // when there is headroom again, step back up. Bloom switches off only as a last resort.
  let resScale = 1, slowMs = 0, fastMs = 0, lastTs = 0, autoBloomOff = false;
  const basePR = () => quality === 'low' ? 1 : Math.min(devicePixelRatio || 1, quality === 'high' ? 1.25 : 1);
  function applyPR() { const pr = Math.max(0.5, basePR() * resScale); renderer.setPixelRatio(pr); post.composer.setPixelRatio(pr); resize(); }
  function adaptRes() {
    const now = performance.now(), raw = lastTs ? now - lastTs : 16.7; lastTs = now;
    if (raw > 250 || document.visibilityState !== 'visible') return; // tab switch or hitch: ignore
    if (raw > 25) { slowMs += raw; fastMs = 0; } else { slowMs = Math.max(0, slowMs - raw * 0.5); if (raw < 18) fastMs += raw; }
    if (slowMs > 1500) { slowMs = 0; if (resScale > 0.6) { resScale = Math.max(0.6, resScale - 0.15); applyPR(); } else if (!autoBloomOff && quality === 'high') { autoBloomOff = true; post.bloom.enabled = false; } }
    else if (fastMs > 8000) { fastMs = 0; if (autoBloomOff) { autoBloomOff = false; post.bloom.enabled = quality === 'high'; } else if (resScale < 1) { resScale = Math.min(1, resScale + 0.1); applyPR(); } }
  }
  function setQuality(q) { quality = q; localStorage.setItem('vt.quality', q); post.setQuality(q); resScale = 1; autoBloomOff = false; post.composer.setPixelRatio(Math.max(0.5, basePR())); renderer.setPixelRatio(Math.max(0.5, basePR())); renderer.shadowMap.enabled = q !== 'low'; sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } renderer.shadowMap.needsUpdate = true; resize(); }
  setQuality(quality);

  // ---------- input ----------
  const isTyping = (e) => e.target?.closest?.('input, textarea, select, [contenteditable]');
  function onKeyDown(e) {
    if (!inputOn || isTyping(e)) return;
    const k = e.key.toLowerCase(); keys.add(k);
    if (mode === 'walk' || mode === 'inside') {
      if (k === ' ') { wantJump = true; e.preventDefault(); }
      if (k === 'e') talkNearest();
      if (k === 'f') useNearest();
      if (k === 'q') wave();
      if (k === 'r' && !e.repeat) punch();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { st.target = null; if (st.sit) standUp(); player.stopEmote(); if (k.startsWith('arrow')) e.preventDefault(); }
    }
  }
  const onKeyUp = (e) => keys.delete(e.key.toLowerCase());
  addEventListener('keydown', onKeyDown); addEventListener('keyup', onKeyUp);
  const onBlur = () => keys.clear(); addEventListener('blur', onBlur);

  const el = renderer.domElement; el.style.touchAction = 'none';
  const ptrs = new Map(); let drag = null, pinch = null;
  el.addEventListener('pointerdown', (e) => {
    if (!inputOn) return; el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: mapView.zoom, dist: st.dist }; drag = null; }
    else drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0 };
  });
  el.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) { hover(e); return; }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const k = Math.hypot(a.x - b.x, a.y - b.y) / pinch.d; if (mode === 'map') { mapView.zoom = THREE.MathUtils.clamp(pinch.zoom * k, 0.25, 4); updateOrtho(); } else st.dist = THREE.MathUtils.clamp(pinch.dist / k, 4, 22); return; }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (mode === 'walk' || mode === 'ride' || mode === 'inside') { st.yaw -= dx * 0.006; st.pitch = THREE.MathUtils.clamp(st.pitch + dy * 0.004, 0.05, 1.3); }
    else if (mode === 'ext') { if (ext?.onDrag) ext.onDrag(dx, dy); else { st.yaw -= dx * 0.006; st.pitch = THREE.MathUtils.clamp(st.pitch + dy * 0.004, -0.6, 1.45); } }
    else if (mode === 'map') {
      const s = (ortho.top - ortho.bottom) / el.clientHeight, c = Math.cos(mapView.yaw), sn = Math.sin(mapView.yaw);
      const wx = -dx * s, wz = -dy * s / Math.sin(0.62);
      mapView.x += wx * c + wz * sn; mapView.z += -wx * sn + wz * c;
      mapView.x = THREE.MathUtils.clamp(mapView.x, -540, 480); mapView.z = THREE.MathUtils.clamp(mapView.z, -420, 300);
    }
  });
  const endPtr = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (drag && drag.moved < 8 && e.type === 'pointerup') click(e); if (ptrs.size === 0) drag = null; };
  el.addEventListener('pointerup', endPtr); el.addEventListener('pointercancel', endPtr);
  el.addEventListener('wheel', (e) => {
    if (!inputOn) return; e.preventDefault();
    if (mode === 'map') { mapView.zoom = THREE.MathUtils.clamp(mapView.zoom * Math.exp(-e.deltaY * 0.0012), 0.25, 4); updateOrtho(); }
    else st.dist = THREE.MathUtils.clamp(st.dist * Math.exp(e.deltaY * 0.001), 4, mode === 'ride' || mode === 'ext' ? 60 : 22);
  }, { passive: false });

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmpBox = new THREE.Box3(), hitP = new THREE.Vector3();
  function setRay(e) { const r = el.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); }
  function pickAt(e) {
    setRay(e); let best = null, bd = Infinity;
    for (const b of buildings) {
      tmpBox.min.set(b.box.x0, 0, b.box.z0); tmpBox.max.set(b.box.x1, b.built.h, b.box.z1);
      if (ray.ray.intersectBox(tmpBox, hitP)) { const d = hitP.distanceTo(ray.ray.origin); if (d < bd) { bd = d; best = { b, p: hitP.clone() }; } }
      tmpBox.min.set(b.npc.x - 0.6, 0, b.npc.z - 0.6); tmpBox.max.set(b.npc.x + 0.6, 2, b.npc.z + 0.6);
      if (ray.ray.intersectBox(tmpBox, hitP)) { const d = hitP.distanceTo(ray.ray.origin) - 2; if (d < bd) { bd = d; best = { b, npc: true, p: hitP.clone() }; } }
    }
    if (mode === 'walk') for (const n of npcs) { if (!n.name || !n.char.root.visible) continue; const p = n.char.root.position; tmpBox.min.set(p.x - 0.6, p.y, p.z - 0.6); tmpBox.max.set(p.x + 0.6, p.y + 2, p.z + 0.6); if (ray.ray.intersectBox(tmpBox, hitP)) { const d = hitP.distanceTo(ray.ray.origin) - 2; if (d < bd) { bd = d; best = { n, p: hitP.clone() }; } } }
    if (mode === 'map' || mode === 'walk') for (const c of civicMapPick) {
      tmpBox.min.set(c.x - 5.4, c.y, c.z - 5.4); tmpBox.max.set(c.x + 5.4, c.y + 8.6, c.z + 5.4);
      if (ray.ray.intersectBox(tmpBox, hitP)) { const d = hitP.distanceTo(ray.ray.origin); if (d < bd) { bd = d; best = { civic: c, p: hitP.clone() }; } }
    }
    for (const p of plots) { tmpBox.min.set(p.x - 5, 0, p.z - 5); tmpBox.max.set(p.x + 5, 1.5, p.z + 5); if (ray.ray.intersectBox(tmpBox, hitP)) { const d = hitP.distanceTo(ray.ray.origin); if (d < bd) { bd = d; best = { plot: p }; } } }
    return best;
  }
  function groundHit(e, y = 0) { setRay(e); const t = -(ray.ray.origin.y - y) / ray.ray.direction.y; if (!(t > 0)) return null; return ray.ray.at(t, new THREE.Vector3()); }
  const clickHooks = [];
  function pickInsideAt(e) {
    if (!inside) return null;
    setRay(e); let best = null, bd = Infinity;
    for (const it of inside.items || []) {
      const r = Math.max(1.15, (it.r || 1.6) * 0.68), h = it.exit ? 2.8 : 2.3;
      tmpBox.min.set(it.x - r, 0, it.z - r); tmpBox.max.set(it.x + r, h, it.z + r);
      if (ray.ray.intersectBox(tmpBox, hitP)) { const d = hitP.distanceTo(ray.ray.origin); if (d < bd) { bd = d; best = { item: it, p: hitP.clone() }; } }
    }
    for (const c of inside.chars || []) {
      tmpBox.min.set(c.x - 0.7, 0, c.z - 0.7); tmpBox.max.set(c.x + 0.7, 2.0, c.z + 0.7);
      if (ray.ray.intersectBox(tmpBox, hitP)) { const d = hitP.distanceTo(ray.ray.origin) - 0.5; if (d < bd) { bd = d; best = { ichar: c, p: hitP.clone() }; } }
    }
    return best;
  }
  function click(e) {
    for (const f of clickHooks) if (f(e, { ray, setRay, groundHit, mode }) === true) return;
    if (mode === 'ext') { ext?.onClick?.(e, { ray, setRay, groundHit }); return; }
    if (mode === 'inside') {
      const ih = pickInsideAt(e);
      if (ih?.item) {
        const reach = (ih.item.r || 1.8) + 1.35;
        if (!ih.item.exit || Math.hypot(st.x - ih.item.x, st.z - ih.item.z) < reach) {
          st.face = Math.atan2(ih.item.x - st.x, ih.item.z - st.z); player.root.rotation.y = st.face;
          useItem(ih.item); return;
        }
        st.target = { x: ih.item.x, z: ih.item.z, thenItem: ih.item }; ping(ih.item.x, ih.item.z, inside.scene); return;
      }
      if (ih?.ichar) {
        if (Math.hypot(st.x - ih.ichar.x, st.z - ih.ichar.z) < 3.4) { ih.ichar.char.talk(1.6); ih.ichar.char.wave(1.2); onTalk({ kind: 'inside', npc: ih.ichar, interior: inside }); return; }
        st.target = { x: ih.ichar.x, z: ih.ichar.z + 1.4, thenInsideNpc: ih.ichar }; ping(st.target.x, st.target.z, inside.scene); return;
      }
      const g = groundHit(e, 0); if (g && inside.groundAt(g.x, g.z) != null) { st.target = { x: g.x, z: g.z }; ping(g.x, g.z, inside.scene); } return;
    }
    const hit = pickAt(e);
    if (mode === 'map') {
      if (hit?.b) { if (selected === hit.b) enterBuilding(hit.b); else select(hit.b); }
      else if (hit?.civic) {
        if (selected === hit.civic && hit.civic.door) { enterDoor(hit.civic.door); return; }
        selected = hit.civic; mapView.tx = hit.civic.x; mapView.tz = hit.civic.z; if (mapView.zoom < 1.65) { mapView.zoom = 1.65; updateOrtho(); } onSelect(null, hit.civic);
      } else if (hit?.plot) { selPlot = hit.plot; onPlot(hit.plot); } else { selected = null; selPlot = null; onSelect(null); } return;
    }
    if (mode !== 'walk') return;
    if (hit?.n) { const d = Math.hypot(st.x - hit.n.char.root.position.x, st.z - hit.n.char.root.position.z); if (d < 3.6) { talkToNpc(hit.n); return; } st.target = { x: hit.n.char.root.position.x, z: hit.n.char.root.position.z + 1.4, thenNpc: hit.n }; ping(st.target.x, st.target.z); return; }
    if (hit?.b) {
      const b = hit.b, d = Math.hypot(st.x - b.npc.x, st.z - b.npc.z), dDoor = Math.hypot(st.x - b.door.x, st.z - b.door.z);
      if (hit.npc) { if (d < 3.4) { talkTo(b); return; } st.target = { x: b.door.x + (b.npc.x - b.door.x) * 0.4, z: b.door.z + (b.npc.z - b.door.z) * 0.4, then: b }; ping(st.target.x, st.target.z); return; }
      if (dDoor < 3.4) { enterBuilding(b); return; }
      onSelect(b.room, b);
      st.target = { x: b.door.x, z: b.door.z, thenEnter: b }; ping(st.target.x, st.target.z); return;
    }
    if (hit?.civic) {
      const c = hit.civic;
      const dDoor = c.door ? Math.hypot(st.x - c.door.x, st.z - c.door.z) : 999;
      if (dDoor < 3.4 && c.door) { enterDoor(c.door); return; }
      onSelect(null, c);
      if (c.door) { st.target = { x: c.door.x, z: c.door.z }; ping(c.door.x, c.door.z); }
      return;
    }
    if (hit?.plot) { onPlot(hit.plot); return; }
    const g = groundHit(e, st.y);
    if (g && gen.groundAt(g.x, g.z) != null) { st.target = { x: g.x, z: g.z }; ping(g.x, g.z); }
  }
  let hoverB = null, hoverCivic = null, hoverPlot = null, selPlot = null, lastHoverRef = null;
  function hover(e) {
    if (mode === 'inside') { hoverB = null; hoverCivic = null; hoverPlot = null; el.style.cursor = (inputOn && e.pointerType !== 'touch' && pickInsideAt(e)) ? 'pointer' : 'default'; return; }
    if (mode === 'cine' || mode === 'ext' || !inputOn || e.pointerType === 'touch' || mode === 'ride') { hoverB = null; hoverCivic = null; hoverPlot = null; return; }
    const h = pickAt(e);
    hoverB = (mode === 'map' && h?.b) ? h.b : null;
    hoverCivic = (mode === 'map' && h?.civic) ? h.civic : null;
    hoverPlot = (mode === 'map' && h?.plot) ? h.plot : null;
    el.style.cursor = h ? 'pointer' : mode === 'map' ? 'grab' : 'default';
    if (mode === 'map') {
      const ref = hoverB || hoverCivic || h?.plot || null;
      if (ref !== lastHoverRef) { lastHoverRef = ref; onHover({ b: hoverB, civic: hoverCivic, plot: h?.plot || null, clientX: e.clientX, clientY: e.clientY }); }
      else if (ref) onHover({ b: hoverB, civic: hoverCivic, plot: h?.plot || null, clientX: e.clientX, clientY: e.clientY });
    } else if (lastHoverRef) { lastHoverRef = null; onHover(null); }
  }
  const pingMesh = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.55, 24), new THREE.MeshBasicMaterial({ color: P.C.lime, transparent: true, depthWrite: false }));
  pingMesh.rotation.x = -Math.PI / 2; pingMesh.visible = false; scene.add(pingMesh); let pingT = 0;
  function ping(x, z, sc = scene) { sc.add(pingMesh); pingMesh.position.set(x, ((mode === 'inside' ? inside.groundAt(x, z) : gen.groundAt(x, z, st.y + 1)) ?? 0) + 0.12, z); pingMesh.visible = true; pingT = 0; }
  function select(b) { selected = b; if (mode === 'map') { mapView.tx = b.x; mapView.tz = b.z; if (mapView.zoom < 1.65) { mapView.zoom = 1.65; updateOrtho(); } } onSelect(b.room, b); }

  // ---------- interaction ----------
  let near = { talk: null, door: null, station: null, seat: null, item: null };
  function talkNearest() { if (near.talk?.host) talkTo(near.talk.b); else if (near.talk?.npc) talkToNpc(near.talk.npc); else if (near.talk?.ichar) { const c = near.talk.ichar; c.char.talk(1.6); c.char.wave(1.2); onTalk({ kind: 'inside', npc: c, interior: inside }); } }
  function useNearest() {
    if (mode === 'inside') { if (near.item) useItem(near.item); else if (near.seat) sitOn(near.seat); return; }
    if (near.door) { if (near.door.b) enterBuilding(near.door.b); else enterDoor(near.door.d); }
    else if (near.station) onItem({ type: 'station', station: near.station });
    else if (near.seat) sitOn(near.seat);
  }
  function talkTo(b) { b.host.talk(1.6); b.host.wave(1.2); onTalk({ kind: 'host', room: b.room, b }); }
  function talkToNpc(n) { n.char.talk(1.8); n.char.wave(1.2); n.talking = 3; onTalk({ kind: 'npc', npc: n }); }
  function wave() { player.wave(2.2); say('HI!', 2.2); }
  function say(text, sec = 2.5) { bubble.textContent = text; bubble.classList.remove('hidden'); bubbleUntil = performance.now() + sec * 1000; }
  function sitOn(s) { st.sit = s; st.target = null; st.x = s.x; st.z = s.z; st.face = s.ry; st.y = s.y; st.vy = 0; player.stopEmote(); onSound('sit'); }
  function standUp() { if (!st.sit) return; const s = st.sit; st.sit = null; st.x = s.x + Math.sin(s.ry) * 0.8; st.z = s.z + Math.cos(s.ry) * 0.8; st.y = (curGround(st.x, st.z, st.y + 1) ?? st.y); }
  function useItem(it) { if (it.exit) { exitInside(); return; } if (it.type === 'climb') { climbLighthouse(); return; } onItem({ type: it.type, item: it, interior: inside }); }

  // ---------- interiors ----------
  function interiorFor(spec) { const k = spec.id; if (!interiors.has(k)) interiors.set(k, buildInterior(spec)); return interiors.get(k); }
  function enterBuilding(b) { enterSpec({ id: 'room-' + b.room.slug, kind: 'member', name: b.room.name, accent: b.room.content?.room?.theme?.accent, room: b.room }, { x: b.door.x, z: b.door.z, ry: b.ry }); onEnter(b.room); }
  function enterDoor(d) {
    if (d.action) { onItem({ type: d.action, door: d }); return; }
    if (d.id === 'lighthouse-down') { const base = doors.find(x => x.id === 'lighthouse'); if (base) { onSound('stairs'); enterSpec({ id: base.id, kind: base.kind, name: base.name, accent: base.accent }, base); } return; }
    enterSpec({ id: d.id, kind: d.kind, name: d.name, accent: d.accent }, d);
  }
  function enterSpec(spec, door) {
    const I = interiorFor(spec); inside = I; inside.door = door; inside.spec = spec;
    st.out = { x: door.x, z: door.z, y: door.y ?? (gen.groundAt(door.x, door.z, st.y + 1) ?? 0), face: (door.ry ?? 0) };
    scene.remove(player.root); I.scene.add(player.root);
    st.x = I.spawn.x; st.z = I.spawn.z; st.y = 0; st.vy = 0; st.face = I.spawn.face; st.target = null; st.sit = null; st.swim = false;
    st.yaw = Math.PI * 0.18; st.pitch = 0.78; st.dist = Math.max(I.W, I.D) * 0.95 + 2;
    blend = null; camera = persp; persp.fov = 50; persp.updateProjectionMatrix();
    mode = 'inside'; container.dataset.mode = 'inside'; warp = 0.15; insideCam(0, true); onSound('door'); onInside(I); onMode('inside');
  }
  function exitInside(toGallery = false) {
    if (!inside) return; const I = inside; I.scene.remove(player.root); I.scene.remove(pingMesh); scene.add(player.root);
    if (toGallery && gen.gallery) { const g = gen.gallery; st.x = g.x; st.z = g.z + (g.r0 + g.r1) / 2; st.y = g.y; st.face = 0; st.yaw = 0.2; st.pitch = 0.25; st.dist = 9; }
    else { const o = st.out; st.x = o.x + Math.sin(o.face) * 0.9; st.z = o.z + Math.cos(o.face) * 0.9; st.y = o.y; st.face = o.face; st.yaw = o.face + Math.PI; st.pitch = 0.3; st.dist = 9.5; }
    st.vy = 0; st.target = null; st.sit = null; inside = null; mode = 'walk'; container.dataset.mode = 'walk'; warp = 0.35; walkCam(0, true); onSound('door'); onInside(null); onMode('walk');
  }
  function climbLighthouse() { onSound('stairs'); exitInside(true); say('WHAT A VIEW!', 2.5); onItem({ type: 'gallery' }); }

  // ---------- walking ----------
  const tmpV = new THREE.Vector3();
  const curGround = (x, z, y) => mode === 'inside' ? inside.groundAt(x, z, y) : gen.groundAt(x, z, y);
  const curBlocked = (x, z, y) => mode === 'inside' ? inside.blockedAt(x, z, y) : gen.blockedAt(x, z, y);
  const curCollide = (x, z, r, y) => mode === 'inside' ? inside.collide(x, z, r, y) : gen.collide(x, z, r, y);
  function walk(dt) {
    let ix = 0, iz = 0;
    if (keys.has('w') || keys.has('arrowup') || keys.has('z')) iz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) iz += 1;
    if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
    if (keys.has('d') || keys.has('arrowright')) ix += 1;
    ix += stick.x; iz += stick.y;
    let len = Math.hypot(ix, iz), wx = 0, wz = 0;
    if (len > 0.08) {
      st.target = null; if (st.sit) standUp(); if (len > 1) { ix /= len; iz /= len; len = 1; }
      const s = Math.sin(st.yaw), c = Math.cos(st.yaw); wx = ix * c + iz * s; wz = -ix * s + iz * c;
    } else if (st.target) {
      const dx = st.target.x - st.x, dz = st.target.z - st.z, d = Math.hypot(dx, dz);
      const reach = st.target.thenItem ? (st.target.thenItem.r || 1.8) + 0.9 : st.target.thenEnter ? 2.6 : 0.35;
      if (d < reach) {
        const { then, thenNpc, thenItem, thenInsideNpc, thenEnter } = st.target; st.target = null;
        if (thenItem) useItem(thenItem);
        else if (thenEnter) enterBuilding(thenEnter);
        else if (thenInsideNpc) { thenInsideNpc.char.talk(1.6); thenInsideNpc.char.wave(1.2); onTalk({ kind: 'inside', npc: thenInsideNpc, interior: inside }); }
        if (then && Math.hypot(st.x - then.npc.x, st.z - then.npc.z) < 3.6) talkTo(then);
        if (thenNpc && Math.hypot(st.x - thenNpc.char.root.position.x, st.z - thenNpc.char.root.position.z) < 3.6) talkToNpc(thenNpc);
      }
      else { wx = dx / d; wz = dz / d; len = 1; }
    }
    const now = performance.now();
    const fast = st.buffs.speed > now, high = st.buffs.jump > now;
    if (st.sit) { player.root.position.set(st.x, st.y + 0.08, st.z); player.root.rotation.y = st.face; player.update(dt, { sit: true }); proximity(); return; }
    const run = keys.has('shift') || Math.hypot(stick.x, stick.y) > 0.92 || (st.target && Math.hypot(st.target.x - st.x, st.target.z - st.z) > 14);
    const swimSp = (st.buffs.swim > now ? 6 : 4.2);
    // brisker on foot: 5.6 m/s walk, 10.5 m/s sprint (indoors a little calmer); quick to start, quicker to stop
    const sp = len > 0.08 ? (st.swim ? swimSp : (run ? (mode === 'inside' ? 7.6 : 10.5) : (mode === 'inside' ? 4.8 : 5.6)) * (fast ? 1.45 : 1)) * Math.min(1, len) : 0;
    const sp0 = st.speed;
    st.speed += (sp - st.speed) * Math.min(1, dt * (sp > st.speed ? (st.ground || st.swim ? 15 : 6) : 18));
    st.accel = (st.speed - sp0) / Math.max(dt, 1e-3);
    const mx = wx * st.speed * dt, mz = wz * st.speed * dt;
    if (st.speed > 0.05 && (wx || wz)) {
      const steps = Math.max(1, Math.ceil(Math.hypot(mx, mz) / 0.45)), smx = mx / steps, smz = mz / steps;
      const okAt = (x, z) => { if (curBlocked(x, z, st.y)) return false; const g = curGround(x, z, st.y); if (g == null) return mode !== 'inside' && Math.hypot(x, z) < 1200; return g - st.y < 0.75 || st.swim && g < 0.3; };
      for (let step = 0; step < steps; step++) {
        let [nx, nz] = curCollide(st.x + smx, st.z + smz, 0.42, st.y);
        if (okAt(nx, nz)) { st.x = nx; st.z = nz; }
        else {
          const [ax, az] = curCollide(st.x + smx, st.z, 0.42, st.y);
          const [bx, bz] = curCollide(st.x, st.z + smz, 0.42, st.y);
          if (okAt(ax, az)) { st.x = ax; st.z = az; }
          else if (okAt(bx, bz)) { st.x = bx; st.z = bz; }
          else {
            [st.x, st.z] = curCollide(st.x, st.z, 0.42, st.y);
            const tgt = st.target; st.target = null;
            if (tgt?.thenItem && Math.hypot(st.x - tgt.thenItem.x, st.z - tgt.thenItem.z) < (tgt.thenItem.r || 1.8) + 1.35) useItem(tgt.thenItem);
            else if (tgt?.thenEnter && Math.hypot(st.x - tgt.thenEnter.door.x, st.z - tgt.thenEnter.door.z) < 3.6) enterBuilding(tgt.thenEnter);
            break;
          }
        }
      }
      const want = Math.atan2(wx, wz); let d = want - st.face; d = Math.atan2(Math.sin(d), Math.cos(d)); const df = d * Math.min(1, dt * 20); st.face += df; st.turn = df / Math.max(dt, 1e-3);
      st.stepAcc += st.speed * dt; if (st.stepAcc > (st.swim ? 1.6 : run ? 1.35 : 1.0) && (st.ground || st.swim)) { st.stepAcc = 0; onStep(st.swim ? 'swim' : (mode === 'inside' ? 'wood' : gen.surfaceAt(st.x, st.z, st.y)), run); }
    } else {
      [st.x, st.z] = curCollide(st.x, st.z, 0.42, st.y); st.turn = 0;
    }
    let g = curGround(st.x, st.z, st.y + 0.3);
    if (wantJump) jumpBuf = 0.14;
    // water: swim when there is no ground (or the ground is the sea floor slope)
    const inWater = mode !== 'inside' && (g == null || (g < -0.3 && gen.groundAt(st.x, st.z, st.y + 0.3) <= -0.3 && sdLand(st.x, st.z) > 1.8));
    if (inWater && st.y <= WATER_Y - 0.5) { if (!st.swim) { onSound('splash', { pos: [st.x, 0, st.z] }); st.swim = true; } }
    if (st.swim && !inWater) st.swim = false;
    if (st.swim) {
      const target = WATER_Y - 1.05 + Math.sin(now / 400) * 0.05; st.vy = 0; st.y += (target - st.y) * Math.min(1, dt * 6); st.ground = false; st.jumps = 0;
      if (wantJump) { st.vy = 6; st.y = WATER_Y - 0.4; st.swim = false; onStep('jump'); player.update(0, { air: true, vy: 6 }); }
    } else {
      if (g == null) g = -6;
      if (jumpBuf > 0) {
        if (st.ground || (coyote > 0 && st.jumps === 0)) { st.vy = high ? 11.8 : 9.3; st.ground = false; st.jumps = 1; coyote = 0; jumpBuf = 0; onStep('jump'); }
        else if (st.jumps === 1 && mode !== 'inside' && wantJump) { st.vy = high ? 10.2 : 8.4; st.jumps = 2; jumpBuf = 0; player.flip(); onStep('jump2'); }
      }
      st.vy -= 28 * dt; st.y += st.vy * dt;
      if (st.y <= g) { if (!st.ground) { const hard = st.vy < -6; if (hard) { onStep('land', st.vy < -14); if (st.vy < -10 && mode === 'walk') dust(st.x, st.z, 0.25, g); } } st.y = g; st.vy = 0; st.ground = true; st.jumps = 0; }
      else if (st.y > g + 0.05) st.ground = false;
      coyote = st.ground ? 0.12 : Math.max(0, coyote - dt);
    }
    wantJump = false; jumpBuf = Math.max(0, jumpBuf - dt);
    player.root.position.set(st.x, st.y + 0.08, st.z); player.root.rotation.y = st.face;
    player.update(dt, { speed: st.speed, air: !st.ground && !st.swim, vy: st.vy, swim: st.swim, turn: st.turn || 0, accel: st.accel || 0 });
    if (mode === 'inside') { if (st.z > inside.exitZ) exitInside(); else if (inside.kind === 'lighthouse' && st.y > 5.7) climbLighthouse(); proximity(); return; }
    proximity();
    const dist = gen.districtAt(st.x, st.z);
    if (dist.id !== district?.id) { district = dist; onDistrict(dist); }
  }
  function proximity() {
    let talk = null, td = 3.2, door = null, dd = 2.8, station = null, sd = 3.2, seat = null, seatD = 1.6, item = null, id = Infinity;
    if (mode === 'inside') {
      for (const c of inside.chars) { const d = Math.hypot(st.x - c.x, st.z - c.z); if (d < td) { td = d; talk = { ichar: c, name: c.name }; } }
      for (const it of inside.items) { const d = Math.hypot(st.x - it.x, st.z - it.z); if (d < it.r && d < id) { id = d; item = it; } }
      for (const s of inside.seats) { const d = Math.hypot(st.x - s.x, st.z - s.z); if (d < seatD) { seatD = d; seat = s; } }
    } else {
      for (const b of buildings) { const d = Math.hypot(st.x - b.npc.x, st.z - b.npc.z); if (d < td) { td = d; talk = { host: true, b, name: b.room.name }; } const d2 = Math.hypot(st.x - b.door.x, st.z - b.door.z); if (d2 < dd) { dd = d2; door = { b, name: b.room.name }; } }
      for (const n of npcs) { if (!n.name) continue; const p = n.char.root.position; const d = Math.hypot(st.x - p.x, st.z - p.z); if (d < td && Math.abs(p.y - st.y) < 2) { td = d; talk = { npc: n, name: n.name }; } }
      for (const d of doors) { const k = Math.hypot(st.x - d.x, st.z - d.z); const reach = d.interactR ?? dd; if (k < reach && (d.interactR ? (!door || k < dd) : k < dd) && Math.abs((d.y ?? gen.groundAt(d.x, d.z, st.y + 1) ?? 0) - st.y) < 2.0) { dd = k; door = { d, name: d.name }; } }
      for (const s of stations) { const k = Math.hypot(st.x - s.x, st.z - s.z); if (k < sd && st.y < 5) { sd = k; station = s; } }
      if (gen.gallery && st.y > gen.gallery.y - 1) { const g = gen.gallery; door = { d: { id: 'lighthouse-down', kind: 'lighthouse', name: 'LIGHTHOUSE', x: g.x, z: g.z + 1, ry: 0, accent: '#E2574C', y: 1.85 }, name: 'GO BACK DOWN' }; }
      for (const s of seats) { const k = Math.hypot(st.x - s.x, st.z - s.z); if (k < seatD && Math.abs(s.y - st.y) < 1) { seatD = k; seat = s; } }
    }
    if (st.sit) seat = null;
    const nn = { talk, door, station, seat, item };
    if (nn.talk?.ichar !== near.talk?.ichar || nn.talk?.b !== near.talk?.b || nn.talk?.npc !== near.talk?.npc || nn.door?.b !== near.door?.b || nn.door?.d?.id !== near.door?.d?.id || nn.station !== near.station || nn.seat !== near.seat || nn.item !== near.item) { near = nn; onProximity(near); }
  }

  // ---------- rides ----------
  function startRide(kind, opt = {}) {
    if (st.sit) standUp();
    let vehicle, curve, dur, seat = new THREE.Vector3(), hide = false, camMode = 'chase', spinWheel = null;
    if (kind === 'ferry') {
      const a = stations.find(s => s.id === opt.from), b = stations.find(s => s.id === opt.to); if (!a || !b) return false;
      vehicle = V.ferry('TRIBE FERRY', '#F2C06B'); scene.add(vehicle); curve = routeBetween(a, b); dur = Math.max(16, curve.getLength() / 16); seat.set(0, 4.45, -3.5); ride = { to: b };
    } else if (kind === 'flight') {
      vehicle = V.propPlane('#E2574C'); scene.add(vehicle); const rw = gen.runway, y = 0.05; hide = true;
      const pts = [[rw.x0 + 6, 1.7, rw.z], [rw.x0 + 60, 1.7, rw.z], [rw.x0 + 120, 14, rw.z], [rw.x1 + 40, 60, rw.z - 40], [300, 95, -220], [120, 90, -80], [0, 85, 20], [-150, 95, -140], [-280, 110, -170], [-280, 95, 120], [-120, 80, 170], [60, 70, 190], [200, 60, 140], [rw.x0 - 60, 30, rw.z], [rw.x0 + 10, 4, rw.z], [rw.x0 + 70, 1.7, rw.z], [rw.x0 + 100, 1.7, rw.z]];
      curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'); dur = 80; ride = { back: stations.find(s => s.id === 'flight') };
    } else if (kind === 'balloon') {
      const s = stations.find(x => x.id === 'balloon'); vehicle = s.balloon; const sx = vehicle.position.x, sz = vehicle.position.z;
      curve = new THREE.CatmullRomCurve3([[sx, 0.2, sz], [sx - 10, 25, sz - 6], [sx - 50, 70, sz + 10], [sx - 110, 85, sz + 60], [sx - 120, 70, sz + 130], [sx - 60, 55, sz + 110], [sx - 10, 25, sz + 30], [sx, 0.2, sz]].map(p => new THREE.Vector3(...p))); dur = 70; seat.set(0, 0.2, 0); camMode = 'orbit'; ride = { back: s, balloon: true };
    } else if (kind === 'wheel') {
      const s = stations.find(x => x.id === 'wheel'); spinWheel = s.wheel; vehicle = null; dur = 40; camMode = 'wheel'; ride = { back: s, wheel: s.wheel };
    } else return false;
    Object.assign(ride, { kind, vehicle, curve, dur, t: 0, seat, hide, camMode, spinWheel, from: { x: st.x, z: st.z } });
    player.root.visible = !hide; mode = 'ride'; container.dataset.mode = 'ride'; st.pitch = 0.35; st.dist = kind === 'flight' ? 22 : kind === 'ferry' ? 26 : 30; st.yaw = 0;
    onSound(kind === 'ferry' ? 'horn' : kind === 'flight' ? 'engine' : kind === 'balloon' ? 'burner' : 'ride'); onMode('ride');
    return true;
  }
  const rp = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function stepRide(dt, t) {
    const R = ride; R.t += dt; const k = Math.min(1, R.t / R.dur);
    if (R.curve) {
      const u = R.kind === 'flight' ? k : smooth(k); R.curve.getPointAt(Math.min(0.999, u), rp); R.curve.getTangentAt(Math.min(0.999, u), rt);
      const v = R.vehicle; v.position.copy(rp); if (R.kind === 'ferry') v.position.y = WATER_Y + 0.15 + Math.sin(t * 1.3) * 0.12;
      if (R.kind !== 'balloon') { v.rotation.set(0, Math.atan2(rt.x, rt.z), 0); if (R.kind === 'flight') { v.rotation.x = -Math.asin(THREE.MathUtils.clamp(rt.y, -0.5, 0.5)); const turn = (R.prevYaw ?? v.rotation.y) - v.rotation.y; v.rotation.z = THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) * 25, -0.7, 0.7); R.prevYaw = v.rotation.y; v.userData.prop.rotation.z += dt * 40; } else v.rotation.z = Math.sin(t * 1.1) * 0.03; }
      else { v.rotation.y += dt * 0.08; v.userData.flame.scale.setScalar(0.8 + Math.random() * 0.5); if (Math.random() < dt * 0.6) onSound('burner'); }
      if (!R.hide) { v.updateMatrixWorld(); const wp = R.seat.clone().applyMatrix4(v.matrixWorld); st.x = wp.x; st.y = wp.y; st.z = wp.z; player.root.position.copy(wp); player.root.rotation.y = v.rotation.y; player.update(dt, { speed: 0 }); if (R.kind === 'ferry' && Math.random() < dt * 0.15) player.emote('point', 1.6); }
      if (R.kind === 'ferry') stepWake(R.wake ??= makeWake(), rp.x - rt.x * 11, rp.z - rt.z * 11, dt, true);
    } else if (R.wheel) {
      const w = R.wheel.userData.wheel; w.rotation.z = (R.w0 ??= w.rotation.z) + smooth(k) * Math.PI * 2; const car = R.wheel.userData.cars[0]; car.updateMatrixWorld(); const wp = new THREE.Vector3(0, -2.4, 0).applyMatrix4(car.matrixWorld); car.quaternion.copy(w.quaternion).invert();
      st.x = wp.x; st.y = wp.y; st.z = wp.z; player.root.position.copy(wp); player.root.rotation.y = R.wheel.rotation.y + Math.PI / 2; player.update(dt, { sit: true });
    }
    if (k >= 1) endRide();
  }
  function endRide(skipped = false) {
    const R = ride; if (!R) return; ride = null; player.root.visible = true;
    if (R.kind === 'ferry') { const b = R.to; setTimeout(() => { scene.remove(R.vehicle); R.wake?.list.forEach(e => scene.remove(e.m)); }, skipped ? 0 : 6000); if (skipped) { scene.remove(R.vehicle); } st.x = b.x; st.z = b.z; st.y = 0.19; st.face = Math.atan2(-b.out.x, -b.out.z); }
    else if (R.kind === 'flight') { scene.remove(R.vehicle); const s = R.back; st.x = s.x; st.z = s.z + 2; st.y = 0; st.face = 0; }
    else if (R.kind === 'balloon') { R.vehicle.position.copy(R.curve.getPointAt(0)); R.vehicle.rotation.set(0, 0, 0); const s = R.back; st.x = s.x; st.z = s.z; st.y = 0; }
    else if (R.wheel) { const s = R.back; st.x = s.x - 1.5; st.z = s.z; st.y = 0; }
    st.vy = 0; st.yaw = st.face + Math.PI; st.pitch = 0.3; st.dist = 9.5; mode = 'walk'; container.dataset.mode = 'walk'; warp = 0.3; walkCam(0, true); onRideEnd(R.kind, R.to?.id || R.back?.id); onMode('walk');
  }
  function portalTo(id, opt = {}) {
    // prefer the portal: ferry stops can share an island id ('beach'), and they have no facing
    const s = stations.find(x => x.type === 'portal' && (x.id === 'portal-' + id || x.id === id)) || stations.find(x => x.id === id && Number.isFinite(x.face)); if (!s) return;
    const tx = s.arch ? 0 : s.x + Math.sin(s.face) * 3.0, tz = s.arch ? 17 : s.z + Math.cos(s.face) * 3.0, tface = s.arch ? 0 : s.face;
    if (skyTravelFn && !opt.instant && mode === 'walk') {
      for (const f of portalHooks) f('out', s, { x: st.x, y: st.y, z: st.z });
      skyTravelFn({ id: s.id, name: s.name || id, x: tx, z: tz, face: tface });
      return;
    }
    flash = 1; onSound('warp'); fovAdd = 24; for (const f of portalHooks) f('out', s, { x: st.x, y: st.y, z: st.z });
    setTimeout(() => { for (const f of portalHooks) f('in', s, { x: tx, z: tz }); if (st.sit) standUp(); st.x = tx; st.z = tz; st.y = (gen.groundAt(st.x, st.z, 30) ?? 0); st.vy = 0; st.face = tface; st.yaw = st.face + Math.PI; st.swim = false; walkCam(0, true); player.emote('spin', 0.9); }, 180);
  }

  // ---------- camera ----------
  const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3(), lookTmp = new THREE.Vector3();
  function walkCam(dt, snap) {
    const head = tmpV.set(st.x, st.y + (st.swim ? 0.6 : 1.5), st.z);
    const cp = Math.cos(st.pitch);
    const want = lookTmp.set(head.x + Math.sin(st.yaw) * cp * st.dist, head.y + Math.sin(st.pitch) * st.dist, head.z + Math.cos(st.yaw) * cp * st.dist);
    if (mode !== 'inside') { const gy = gen.groundAt(want.x, want.z); want.y = Math.max(want.y, (gy ?? WATER_Y) + 0.8); }
    if (snap) { camPos.copy(want); camTarget.copy(head); } else { camPos.lerp(want, Math.min(1, dt * 7)); camTarget.lerp(head, Math.min(1, dt * 10)); }
    persp.position.copy(camPos); persp.lookAt(camTarget);
  }
  function insideCam(dt, snap) {
    const I = inside, cx = THREE.MathUtils.clamp(st.x, I.W * 0.3, I.W * 0.7), cz = THREE.MathUtils.clamp(st.z, I.D * 0.35, I.D * 0.75);
    const head = tmpV.set(cx * 0.5 + st.x * 0.5, 1.2 + Math.max(0, st.y) * 0.85, cz * 0.5 + st.z * 0.5);
    const yaw = THREE.MathUtils.clamp(st.yaw, -0.2, Math.PI / 2 - 0.15), pitch = THREE.MathUtils.clamp(st.pitch, 0.45, 1.2); st.yaw = yaw; st.pitch = pitch;
    const d = THREE.MathUtils.clamp(st.dist, 7, 22), cpp = Math.cos(pitch);
    const want = lookTmp.set(head.x + Math.sin(yaw) * cpp * d, head.y + Math.sin(pitch) * d, head.z + Math.cos(yaw) * cpp * d);
    if (snap) { camPos.copy(want); camTarget.copy(head); } else { camPos.lerp(want, Math.min(1, dt * 6)); camTarget.lerp(head, Math.min(1, dt * 8)); }
    persp.position.copy(camPos); persp.lookAt(camTarget);
  }
  function rideCam(dt) {
    const R = ride; let focus;
    if (R.camMode === 'wheel') { focus = R.wheel.position.clone().setY(R.wheel.userData.wheel.position.y); const out = new THREE.Vector3(Math.cos(R.wheel.rotation.y), 0, -Math.sin(R.wheel.rotation.y)).multiplyScalar(48); const want = focus.clone().add(out).setY(focus.y + 6); camPos.lerp(want, Math.min(1, dt * 2)); camTarget.lerp(focus, Math.min(1, dt * 3)); }
    else {
      focus = R.vehicle.position.clone(); focus.y += R.kind === 'balloon' ? 6 : 3;
      const yaw = R.camMode === 'orbit' ? st.yaw + R.t * 0.12 : R.vehicle.rotation.y + Math.PI + st.yaw;
      const cpp = Math.cos(st.pitch), want = new THREE.Vector3(focus.x + Math.sin(yaw) * cpp * st.dist, focus.y + Math.sin(st.pitch) * st.dist, focus.z + Math.cos(yaw) * cpp * st.dist);
      want.y = Math.max(want.y, WATER_Y + 2); camPos.lerp(want, Math.min(1, dt * 3)); camTarget.lerp(focus, Math.min(1, dt * 5));
    }
    persp.position.copy(camPos); persp.lookAt(camTarget);
  }
  function mapCam(dt) {
    if (mapView.tx != null) { mapView.x += (mapView.tx - mapView.x) * Math.min(1, dt * 4); mapView.z += (mapView.tz - mapView.z) * Math.min(1, dt * 4); if (Math.hypot(mapView.tx - mapView.x, mapView.tz - mapView.z) < 0.2) mapView.tx = mapView.tz = null; }
    const elv = 0.62, D = 1400;
    ortho.position.set(mapView.x + Math.sin(mapView.yaw) * Math.cos(elv) * D, Math.sin(elv) * D, mapView.z + Math.cos(mapView.yaw) * Math.cos(elv) * D);
    ortho.lookAt(mapView.x, 0, mapView.z);
  }

  // ---------- intro hooks ----------
  const drops = [];
  const dustMat = new THREE.MeshBasicMaterial({ color: '#F4EBDD', transparent: true, depthWrite: false });
  function dust(x, z, size = 1, y = 0) {
    const ringM = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.4, 32), dustMat.clone()); ringM.rotation.x = -Math.PI / 2; ringM.position.set(x, y + 0.3, z); scene.add(ringM);
    const puffs = []; for (let i = 0; i < 10; i++) { const p = new THREE.Mesh(G.sph(1, 0), M('#F4EBDD')); const a = i / 10 * Math.PI * 2; p.position.set(x + Math.cos(a) * 4 * size, y + 0.5, z + Math.sin(a) * 4 * size); p.userData.v = new THREE.Vector3(Math.cos(a) * 7, 2 + Math.random() * 2, Math.sin(a) * 7).multiplyScalar(size); p.scale.setScalar(0.9 * size); scene.add(p); puffs.push(p); }
    drops.push({ fx: true, t: 0, ringM, puffs, size });
  }
  let labelsHidden = false;
  const highlight = new Set(); // directory search results: outlined on the map
  function setBuildingsHidden(hidden) { for (const b of buildings) { b.baked.visible = !hidden; b.host.root.visible = !hidden; } labelsHidden = hidden; }
  function dropBuilding(i, { height = 90, onLand } = {}) { const b = buildings[i]; if (!b) return; b.baked.visible = true; b.host.root.visible = false; b.baked.position.y = height; b.drop = { vy: -20, phase: 'fall', t: 0, onLand }; }
  function stepDrops(dt) {
    for (const b of buildings) {
      const d = b.drop; if (!d) continue; d.t += dt;
      if (d.phase === 'fall') { d.vy -= 120 * dt; b.baked.position.y += d.vy * dt; const s = 1 + Math.min(0.25, -d.vy * 0.002); b.baked.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
        const by = b.y ?? 0;
        if (b.baked.position.y <= by) { b.baked.position.y = by; d.phase = 'squash'; d.t = 0; dust(b.x, b.z, 1, by); d.onLand?.(b); shake = Math.max(shake, 0.6); } }
      else if (d.phase === 'squash') { const k = d.t / 0.55; const s = 1 - Math.sin(Math.min(1, k) * Math.PI * 2.5) * 0.22 * (1 - Math.min(1, k)); b.baked.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); if (k >= 1) { b.baked.scale.set(1, 1, 1); b.drop = null; b.host.root.visible = true; b.host.wave(1.5); } }
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.t += dt; const k = d.t / 1.1;
      d.ringM.scale.setScalar(1 + k * 9 * d.size); d.ringM.material.opacity = Math.max(0, 0.8 * (1 - k));
      for (const p of d.puffs) { p.position.addScaledVector(p.userData.v, dt); p.userData.v.multiplyScalar(1 - dt * 2.5); p.scale.setScalar(Math.max(0.01, (0.9 + k * 1.4) * d.size * (1 - k))); }
      if (k >= 1) { scene.remove(d.ringM); d.ringM.material.dispose(); d.puffs.forEach(p => scene.remove(p)); drops.splice(i, 1); }
    }
  }
  let portalAnim = null;
  function raisePortal(dur = 2.2) { gen.portal.visible = true; portalAnim = { t: 0, t0: performance.now(), dur }; gen.portal.scale.setScalar(0.01); }
  let shake = 0, fovAdd = 0, skyTravelFn = null; const portalHooks = [];
  function exitExt(to) {
    if (!ext) return; const E = ext; ext = null; E.exit?.(to);
    if (mode === 'ext') { mode = 'walk'; container.dataset.mode = 'walk'; if (!player.root.parent) scene.add(player.root); player.root.visible = true; st.vy = 0; st.target = null; walkCam(0, true); warp = 0.3; onMode('walk'); }
  }

  // ---------- time of day ----------
  const hourNow = () => hourLock != null ? hourLock : ((Date.now() / 60000 + hourOffset) % 24 + 24) % 24; // one game hour per real minute
  let pal = paletteAt(12), lastPalH = -1, nightK = 0;
  const bloomOut = { s: 0.3, th: 0.86 };
  function applyTime(force = false) {
    const h = hourNow(); if (!force && Math.abs(h - lastPalH) < 0.02) return; lastPalH = h;
    pal = paletteAt(h); sunDir.copy(sunDirAt(h));
    waterU.deep.value.copy(pal.deep); waterU.shallow.value.copy(pal.shallow); waterU.foam.value.copy(pal.foam); waterU.fogC.value.copy(pal.fog); waterU.skyC.value.copy(pal.horizon); waterU.sunC.value.copy(pal.sun); waterU.sunDir.value.copy(sunDir); waterU.glint.value = sunDir.y > 0 ? 1 : 0.35;
    sun.color.copy(pal.sun); sun.intensity = pal.sunI; hemi.color.copy(pal.hemiSky); hemi.groundColor.copy(pal.hemiGround); hemi.intensity = pal.hemiI;
    scene.fog.color.copy(pal.fog);
    nightK = pal.lights;
    for (const m of allMaterials()) if (m.userData.night) { m.userData.dayI ??= m.emissiveIntensity; m.emissive.set(m.userData.night); m.emissiveIntensity = m.userData.dayI + (0.55 - m.userData.dayI) * nightK; }
    if (anim.lighthouse) anim.lighthouse.userData.beam.uniforms.k.value = 0.12 + nightK * 0.45;
    lineMat.opacity = 0.78 - nightK * 0.23;
    bloomOut.s = 0.14 + pal.bloom * 0.20; bloomOut.th = 1.06 - nightK * 0.10; post.grade.uniforms.warm.value = Math.max(0, 1 - Math.abs(h - 18.6) / 1.6) + Math.max(0, 1 - Math.abs(h - 6.4) / 1.2);
    container.classList.toggle('night', nightK > 0.6);
  }

  // ---------- loop ----------
  const clock = new THREE.Clock(); let raf = 0, fps = 60, fpsAcc = 0, fpsN = 0, ambAcc = 0, evAcc = 0, frameN = 0, lastShadowSpan = -1, coinsInit = false;
  const proj = new THREE.Vector3();
  function frame() {
    raf = requestAnimationFrame(frame);
    if (paused) { lastTs = 0; return; }
    frameN++; adaptRes();
    // safety net: a bad teleport target (NaN) would blank the screen for good; put the player back on Tribe Square
    if (!Number.isFinite(st.x) || !Number.isFinite(st.z) || !Number.isFinite(st.y)) { console.warn('[world] invalid player position, resetting to Tribe Square'); st.x = 0; st.z = 17; st.y = (gen.groundAt(0, 17, 30) ?? 0) + 0.05; st.vy = 0; st.target = null; player.root.position.set(st.x, st.y, st.z); }
    const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
    fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
    waterU.t.value = t; applyTime();
    evAcc += dt; if (evAcc > 0.5) { evAcc = 0; eventNow = eventState(); const key = eventNow.live?.key || null; if (key !== eventKey) { eventKey = key; onEvent(eventNow); } }
    tickFlora(t);
    if (![st.x, st.y, st.z, st.yaw, st.face].every(Number.isFinite)) {
      if (mode === 'inside') exitInside();
      st.x = 0; st.z = 17; st.y = (gen.groundAt(0, 17) ?? 0) + 0.05;
      st.vy = 0; st.yaw = Math.PI; st.face = 0; st.swim = false; st.sit = null; st.target = null;
      player.root.position.set(st.x, st.y + 0.08, st.z); player.root.rotation.y = st.face;
      walkCam(0, true);
    }
    if (mode === 'walk' || mode === 'inside') walk(dt);
    else if (mode === 'ride') stepRide(dt, t);
    else if (mode === 'ext') ext.update(dt, t);
    else player.update(dt, { speed: 0 });

    if (mode === 'inside') { inside.update(dt, t, st.x, st.z); insideCam(dt, false); }
    else if (mode !== 'ext' || ext.world) stepWorld(dt, t);
    for (const s of systems) s.update?.(dt, t);
    if (mode === 'ext') { camera = ext.camera; ext.after?.(dt, t); }

    if (pingMesh.visible) { pingT += dt; pingMesh.scale.setScalar(1 + pingT * 2); pingMesh.material.opacity = Math.max(0, 1 - pingT * 1.4); if (pingT > 0.8) pingMesh.visible = false; }
    if (shake > 0) { shake = Math.max(0, shake - dt * 1.8); const s = shake * shake * 0.6; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; }
    warp = Math.max(0, warp - dt); flash = Math.max(0, flash - dt * 1.6); post.grade.uniforms.flash.value = Math.max(flash, warp * 1.6) * 0.9;
    post.grade.uniforms.vig.value = mode === 'inside' ? 0.45 : 0.32;
    // indoors the warm point light pushes white surfaces past the outdoor threshold: bloom only the real light sources there
    post.bloom.strength = mode === 'inside' ? 0.08 : bloomOut.s; post.bloom.threshold = mode === 'inside' ? 1.05 : bloomOut.th;
    // shadow pass throttled to every 2nd frame for higher GPU throughput (map/teleports force update via needsUpdate)
    if (renderer.shadowMap.enabled && (mode === 'map' || (frameN & 1) === 0)) renderer.shadowMap.needsUpdate = true;
    renderer.info.reset(); post.render(mode === 'inside' ? inside.scene : mode === 'ext' && ext.scene ? ext.scene : scene, camera, dt);
    placeLabels(t);
    ambAcc += dt; if (ambAcc > 0.25) { ambAcc = 0; onAmbience(ambience()); }
  }
  function stepWorld(dt, t) {
    // distance-cull spatial static & instanced chunks, plus shadow casters beyond 115m
    const walkLike = mode === 'walk' || mode === 'ext';
    const fxX = walkLike ? st.x : mode === 'map' ? mapView.x : camera.position.x;
    const fxZ = walkLike ? st.z : mode === 'map' ? mapView.z : camera.position.z;
    for (const c of statics.userData.chunks || []) {
      const d = Math.hypot(fxX - c.x, fxZ - c.z);
      c.grp.visible = true;
      const sh = mode !== 'map' && d < 85; for (const m of c.shadowMeshes) m.castShadow = sh;
    }
    for (const c of gen.instanced.userData.chunks || []) {
      const d = Math.hypot(fxX - c.x, fxZ - c.z);
      c.grp.visible = true;
      const sh = mode !== 'map' && d < 85; for (const m of c.shadowMeshes) m.castShadow = sh;
    }
    // one civic building or plot at a time rises on a spring (shader lift, no extra draw calls); members use their own spring below
    { const hc = mode === 'map' ? (hoverCivic || (civicMapPick.includes(selected) ? selected : null)) : null, hp = mode === 'map' ? (hoverPlot || (!hc ? selPlot : null)) : null;
      liftAnim.want = hc ? hc.liftId : hp ? plotBoxes.get(hp)?.liftId ?? -1 : -1;
      const ddt = Math.min(dt, 1 / 30);
      if (liftAnim.want !== liftAnim.id) { liftAnim.v += ((0 - liftAnim.amt) * 260 - liftAnim.v * 26) * ddt; liftAnim.amt += liftAnim.v * ddt; if (liftAnim.amt < 0.03) { liftAnim.id = liftAnim.want; liftAnim.amt = 0; liftAnim.v = 0; } }
      else { const tg = liftAnim.id > 0 ? 1.05 : 0; liftAnim.v += ((tg - liftAnim.amt) * 170 - liftAnim.v * 15) * ddt; liftAnim.amt += liftAnim.v * ddt; }
      LIFT.id.value = liftAnim.id; LIFT.amt.value = liftAnim.id > 0 ? liftAnim.amt : 0;
      for (const c of civicMapPick) { const on = mode === 'map' && (hoverCivic === c || selected === c); c.hoverBox.visible = on; if (on) c.hoverBox.position.y = c.y + 4.3 + (liftAnim.id === c.liftId ? liftAnim.amt : 0); }
      for (const [p, o] of plotBoxes) { const on = mode === 'map' && (hoverPlot === p || selPlot === p); o.hb.visible = on; if (on) o.hb.position.y = o.y + (liftAnim.id === o.liftId ? liftAnim.amt : 0); } }
    // render all buildings immediately across the whole map; only toggle castShadow by distance (<80m); pop hovered building + white outline in map mode
    for (const b of buildings) {
      const d = Math.hypot(st.x - b.npc.x, st.z - b.npc.z);
      const isHov = mode === 'map' && (hoverB === b || selected === b);
      const isHl = mode === 'map' && highlight.size > 0 && highlight.has(b.room.slug);
      if (b.hoverBox) { b.hoverBox.visible = isHov || isHl; b.hoverBox.material.opacity = isHov ? 1 : 0.45 + Math.sin(performance.now() / 260) * 0.3; }
      if (!b.drop) { const ddt = Math.min(dt, 1 / 30), tg = (b.y ?? 0) + (isHov ? 1.05 : 0); b.liftV = (b.liftV || 0) + ((tg - b.baked.position.y) * 170 - (b.liftV || 0) * 15) * ddt; b.baked.position.y += b.liftV * ddt; }
      b.baked.visible = true;
      if (mode === 'map') { for (const m of b.shadowMeshes) m.castShadow = true; }
      else { const sh = d < 80; for (const m of b.shadowMeshes) m.castShadow = sh; }
      const h = b.host;
      if (mode === 'walk' && d > 72) { h.root.visible = false; continue; }
      if (mode === 'map') { h.root.visible = false; continue; }
      if (!b.drop) h.root.visible = true;
      if (!h.root.visible) continue;
      if (d > 60 && mode === 'walk') continue;
      h.root.traverse(m => { if (m.isMesh && !m.userData.hull) m.castShadow = d < 32; });
      const want = d < 7 && mode === 'walk' ? Math.atan2(st.x - b.npc.x, st.z - b.npc.z) : b.baseRy;
      let dr = want - h.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); h.root.rotation.y += dr * Math.min(1, dt * 5);
      h.update(dt, {});
    }
    stepNpcs(dt, t); stepLife(dt, t); stepEvents(dt, t);
    // coins: initialize matrices once, then spin nearby coins within 105m for fast GPU upload
    if (mode !== 'map') {
      const cr = t * 2.6; const now = Date.now(); let dirty = !coinsInit;
      for (let i = 0; i < gen.coins.length; i++) {
        const c = gen.coins[i];
        const nearC = !coinsInit || (Math.abs(st.x - c.x) < 105 && Math.abs(st.z - c.z) < 105);
        if (!nearC) continue;
        const tk = coinTaken.get(i); const gone = tk && now - tk < 8 * 60000;
        cp.set(c.x, gone ? -50 : c.y + Math.sin(t * 2 + i) * 0.12, c.z);
        cq.setFromAxisAngle(yAx, cr + i * 0.3); cm4.compose(cp, cq, cs); coins.setMatrixAt(i, cm4);
        dirty = true;
        if (!gone && (mode === 'walk' || mode === 'ride') && Math.abs(st.x - c.x) < 1.1 && Math.abs(st.z - c.z) < 1.1 && Math.abs(st.y + 0.9 - c.y) < 1.3) { coinTaken.set(i, now); onCoin(1, c); }
      }
      coinsInit = true;
      if (dirty) coins.instanceMatrix.needsUpdate = true;
    }
    coins.visible = mode !== 'map';
    for (const p of pickups) { if (p.taken) continue; const dP = Math.hypot(st.x - p.x, st.z - p.z); p.obj.visible = mode !== 'map' && dP < 180; if (!p.obj.visible) continue; p.obj.rotation.y = t; p.obj.position.y = p.y + Math.abs(Math.sin(t * 2 + p.x)) * 0.15; if (dP < 1.3 && Math.abs(st.y - p.y) < 1.5 && mode === 'walk') { if (onPickup(p) !== false) { p.taken = true; p.obj.visible = false; } } }
    // ambient anim
    for (const j of anim.jets) j.scale.set(1, 0.85 + Math.sin(t * 6) * 0.15, 1);
    for (let i = 0; i < anim.flags.length; i++) anim.flags[i].rotation.y = Math.sin(t * 3 + i) * 0.25;
    for (const s of anim.socks) s.rotation.y = Math.sin(t * 0.7) * 0.4;
    for (const b of anim.blinks) b.visible = Math.sin(t * 4) > -0.2;
    for (let i = 0; i < anim.bobs.length; i++) { const b = anim.bobs[i]; b.userData.baseY ??= b.position.y; b.position.y = b.userData.baseY + Math.sin(t * 2.2 + i) * 0.2; }
    for (const s of (anim.spins || [])) s.rotation.y += dt * 1.1;
    for (const m of anim.markers) { m.position.y = 4 + Math.sin(t * 2.4 + m.userData.ph) * 0.35; m.rotation.y = t * 1.4; }
    for (const b of anim.bobbers) { b.position.y = -0.8 + Math.sin(t * 1.6 + b.position.x) * 0.15; b.rotation.z = Math.sin(t * 1.2 + b.position.z) * 0.1; }
    for (const b of anim.boats) { b.obj.position.y = b.y + Math.sin(t * 1.5 + b.ph) * 0.1; b.obj.rotation.z = Math.sin(t * 1.2 + b.ph) * 0.04; }
    if (anim.plume) for (const p of anim.plume) { p.obj.position.y = p.y0 + Math.sin(t * 0.4 + p.i) * 0.8; p.obj.scale.setScalar(1 + Math.sin(t * 0.5 + p.i * 1.3) * 0.08); }
    if (anim.koi) anim.koi.rotation.y = t * 0.25;
    for (const f of anim.fires) for (const fl of f.userData.flames) fl.scale.set(1 + Math.sin(t * 13 + fl.userData.flame) * 0.12, 0.85 + Math.sin(t * 9 + fl.userData.flame * 2) * 0.2, 1);
    for (const b of anim.tethered) { if (ride?.balloon && ride.vehicle === b.obj) continue; b.obj.position.y = b.y + 0.3 + Math.sin(t * 0.8 + b.ph) * 0.3; b.obj.rotation.y = Math.sin(t * 0.3 + b.ph) * 0.2; b.obj.userData.flame.scale.setScalar(0.6 + Math.max(0, Math.sin(t * 2 + b.ph)) * 0.6); }
    if (anim.lighthouse) anim.lighthouse.userData.lamp.rotation.y = t * 0.9;
    if (anim.windmill) anim.windmill.userData.rotor.rotation.z = t * 0.7;
    if (anim.wheel && !ride?.wheel) anim.wheel.userData.wheel.rotation.z = t * 0.06;
    if (anim.wheel) { const w = anim.wheel.userData.wheel; for (const c of anim.wheel.userData.cars) c.rotation.z = -w.rotation.z; }
    if (anim.carousel) { anim.carousel.userData.top.rotation.y = t * 0.6; anim.carousel.userData.horses.forEach((h, i) => { h.position.y = 1.2 + Math.sin(t * 3 + i * 1.3) * 0.35; }); }
    for (const p of anim.portals) { p.U.t.value = t; p.disc.rotation.z = 0; const dPor = Math.hypot(st.x - p.pts.parent.position.x, st.z - p.pts.parent.position.z); if (dPor < 190 || mode === 'map') { const arr = p.pts.geometry.attributes.position.array, s = p.pts.userData.seeds; for (let i = 0; i < s.length; i++) { const k = (s[i] + t * 0.25) % 1, a = s[i] * 40 + t * 2.4 * (1 - k * 0.5), r = p.pts.userData.R * (1.15 - k); arr[i * 3] = Math.cos(a) * r; arr[i * 3 + 1] = p.pts.userData.cy + Math.sin(a) * r; arr[i * 3 + 2] = Math.sin(k * 9) * 0.3; } p.pts.geometry.attributes.position.needsUpdate = true; } p.pillar.material.uniforms.k.value = 0.12 + nightK * 0.18; }
    if (anim.stage) { const live = eventNow.live?.id === 'concert'; anim.stage.userData.lights.forEach((L, i) => { L.rotation.z = Math.sin(t * (live ? 2.2 : 0.6) + i) * (live ? 0.7 : 0.25); L.rotation.x = Math.cos(t * (live ? 1.7 : 0.4) + i * 2) * 0.35; L.userData.cone.visible = live || nightK > 0.5; }); }
    if (gen.portal.material.uniforms) gen.portal.material.uniforms.t.value = t;
    if (portalAnim) { portalAnim.t = (performance.now() - portalAnim.t0) / 1000; const k = Math.min(1, portalAnim.t / portalAnim.dur), e = 1 - Math.pow(1 - k, 3); gen.portal.scale.setScalar(Math.max(0.01, e * (1 + Math.sin(k * Math.PI) * 0.12))); gen.portal.position.y = -3 + e * 7.9; if (k >= 1) portalAnim = null; }
    for (const b of buildings) if (b.baked.userData.clock) { const now2 = new Date(); const hr = (now2.getHours() % 12 + now2.getMinutes() / 60) / 12 * Math.PI * 2, mn = now2.getMinutes() / 60 * Math.PI * 2; for (const c of b.baked.userData.clock) { c.h.rotation.z = -hr; c.m.rotation.z = -mn; } }
    for (const c of critters) { const o = c.obj; if (mode === 'walk' && Math.hypot(st.x - o.position.x, st.z - o.position.z) > 130) { o.visible = false; continue; } o.visible = mode !== 'map'; c.wait -= dt; if (c.wait < 0) { const a = Math.random() * 6.28, d = Math.random() * c.home.r; c.tx = c.home.x + Math.cos(a) * d; c.tz = c.home.z + Math.sin(a) * d; c.wait = 3 + Math.random() * 6; } const dx = c.tx - o.position.x, dz = c.tz - o.position.z, d = Math.hypot(dx, dz); if (d > 0.2) { const sp = c.kind === 'duck' ? 0.5 : 0.7; o.position.x += dx / d * sp * dt; o.position.z += dz / d * sp * dt; o.rotation.y = Math.atan2(dx, dz); o.position.y = (c.y ?? 0) + Math.abs(Math.sin(t * 6)) * 0.04; } }
    stepDrops(dt);

    // camera
    if (mode === 'walk') { camera = persp; walkCam(dt, false); }
    else if (mode === 'inside') { camera = persp; }
    else if (mode === 'map') { camera = ortho; mapCam(dt); }
    else if (mode === 'ride') { camera = persp; rideCam(dt); }
    else if (mode === 'ext') { camera = ext.camera || persp; }
    else { camera = persp; persp.position.copy(cine.pos); persp.lookAt(cine.look); if (persp.fov !== cine.fov) { persp.fov = cine.fov; persp.updateProjectionMatrix(); } }
    if (blend) { blend.t += dt; const k = Math.min(1, blend.t / blend.dur), e = k * k * (3 - 2 * k); persp.position.lerpVectors(blend.fromPos, persp.position, e); const q = persp.quaternion.clone(); persp.quaternion.slerpQuaternions(blend.fromQ, q, e); if (k >= 1) blend = null; }
    fovAdd = Math.max(0, fovAdd - dt * 30);
    if (mode !== 'cine' && mode !== 'ext' && persp.fov !== 50 + fovAdd && camera === persp) { persp.fov = 50 + fovAdd; persp.updateProjectionMatrix(); }
    const camH = camera.position.y;
    const focus = mode === 'walk' ? tmpV.set(st.x, 0, st.z) : mode === 'map' ? tmpV.set(mapView.x, 0, mapView.z) : mode === 'ride' ? tmpV.copy(camTarget).setY(0) : tmpV.copy(cine.look).setY(0);
    const span = mode === 'map' ? 95 / Math.min(1.6, mapView.zoom) : mode === 'cine' || mode === 'ride' ? 110 : 55;
    if (lastShadowSpan !== span) { lastShadowSpan = span; Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span }); sun.shadow.camera.updateProjectionMatrix(); }
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sunDir.y > 0.05 ? sunDir : tmpV.set(-sunDir.x, Math.max(0.3, -sunDir.y), -sunDir.z).normalize(), 260);
    const far = mode === 'map' ? 99999 : Math.max(1500, camH * 6);
    scene.fog.near = mode === 'map' ? 99999 : Math.max(320, camH * 1.5); scene.fog.far = far;
    waterU.fogNear.value = scene.fog.near; waterU.fogFar.value = far;
    sky.apply(pal, sunDir, camera.position, t);
    sky.clouds.setClear(mapView.x, mapView.z, mode === 'map' ? 260 / Math.min(1, mapView.zoom) : 0);
  }
  // pedestrians: a coarse grid (3 m cells) of visible walkers, for local avoidance and the odd chat between two of them
  const walkGrid = new Map(), gk = (x, z) => Math.floor(x / 3) * 4099 + Math.floor(z / 3);
  const TALK_EMOTES = ['shrug', 'point', 'think', 'clap'];
  function neighbours(n, p, fn) { const cx = Math.floor(p.x / 3), cz = Math.floor(p.z / 3); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = walkGrid.get((cx + i) * 4099 + cz + j); if (a) for (const m of a) if (m !== n) fn(m, m.char.root.position); } }
  function stepNpcs(dt, t) {
    fight.cool = Math.max(0, fight.cool - dt);
    const showCrowd = mode !== 'map';
    walkGrid.clear();
    if (mode === 'walk' || mode === 'ride') for (const m of npcs) if ((m.mode === 'walk' || m.mode === 'street') && m.char.root.visible) { const q = m.char.root.position, k = gk(q.x, q.z); let a = walkGrid.get(k); if (!a) walkGrid.set(k, a = []); a.push(m); }
    const lateNight = nightK > 0.55;
    for (const n of npcs) {
      const c = n.char, p = c.root.position, d = Math.hypot(st.x - p.x, st.z - p.z);
      if (mode === 'map') { c.root.visible = false; continue; }
      // at night about half of the crowd goes home (only out of sight, so nobody vanishes in front of you)
      if (n.crowd && (n.mode === 'walk' || n.mode === 'street')) { n.nightHome ??= Math.random() < 0.5; if (lateNight && n.nightHome && d > 30) { c.root.visible = false; continue; } }
      const far = (mode === 'walk' || mode === 'ride') ? d > (n.crowd ? 44 : 76) : mode === 'cine' ? Math.hypot(camera.position.x - p.x, camera.position.z - p.z) > 200 : !showCrowd && n.crowd;
      c.root.visible = !far; if (far && n.mode !== 'street') continue;
      if (c.root.visible && (frameN & 7) === 0) { const shOn = d < 32; c.root.traverse(m => { if (m.isMesh && !m.userData.hull) m.castShadow = shOn; }); }
      if (c.ragdoll) { c.update(dt, {}); continue; }
      if (mode === 'walk' && d < 0.85 && st.speed > 4.6 && KNOCKABLE.has(n.mode) && !(n.bumpCool > 0)) { // ran into someone
        const fx = Math.sin(st.face), fz = Math.cos(st.face), ex = p.x - st.x, ez = p.z - st.z, e = Math.hypot(ex, ez) || 1;
        if ((ex * fx + ez * fz) / e > 0.35) { n.bumpCool = 2.5; const s = st.speed * 0.75; if (knockNpc(n, fx * 0.7 + ex / e * 0.3, fz * 0.7 + ez / e * 0.3, s, 'bump')) { st.speed *= s >= 5.5 ? 0.45 : 0.7; onSound('thump', { pos: [p.x, p.y + 1, p.z], k: s / 8 }); } }
      }
      if (n.bumpCool > 0) n.bumpCool -= dt;
      if (n.faceT > 0) { n.faceT -= dt; const want = Math.atan2(st.x - p.x, st.z - p.z); let dr = want - c.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); c.root.rotation.y += dr * Math.min(1, dt * 6); if (!n.fleeT) { c.update(dt, {}); continue; } }
      let speed = 0;
      if (n.talking > 0) { n.talking -= dt; const want = Math.atan2(st.x - p.x, st.z - p.z); let dr = want - c.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); c.root.rotation.y += dr * Math.min(1, dt * 5); }
      else if (n.chat > 0 && n.chatWith) { // two pedestrians stopped for a chat: face each other and gesture
        n.chat -= dt; const q = n.chatWith.char.root.position, want = Math.atan2(q.x - p.x, q.z - p.z); let dr = want - c.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); c.root.rotation.y += dr * Math.min(1, dt * 5);
        if (!c.emoting && Math.random() < dt * 0.7) c.emote(TALK_EMOTES[Math.floor(Math.random() * TALK_EMOTES.length)], 1.3);
        if (n.chat <= 0 || d < 1.4) { n.chat = 0; n.chatWith = null; n.chatCool = 25 + Math.random() * 30; n.wait = 0; }
      }
      else if (n.mode === 'walk' || n.mode === 'street') {
        n.wait -= dt;
        if (n.wait <= 0 && Math.hypot(n.tx - p.x, n.tz - p.z) < 0.4) {
          if (n.mode === 'street') { // walk the street grid / promenade: pick a neighbouring point along a street line
            const ax = Math.round(p.x / 16) * 16, az = Math.round(p.z / 16) * 16; const along = Math.random() > 0.5; const step = (Math.random() > 0.5 ? 1 : -1) * 16; n.tx = THREE.MathUtils.clamp(along ? p.x + step : ax + 2.6, -60, 60); n.tz = THREE.MathUtils.clamp(along ? az + 2.6 : p.z + step, -60, 60);
          } else { const h = n.home || { x: n.x, z: n.z, r: 10 }; for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28, r = Math.random() * h.r; const x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r; if (gen.groundAt(x, z, 1) != null && !gen.blockedAt(x, z, 0)) { n.tx = x; n.tz = z; break; } } }
          n.wait = 1 + Math.random() * 4;
        }
        const dx = n.tx - p.x, dz = n.tz - p.z, dd = Math.hypot(dx, dz);
        n.chatCool = (n.chatCool ?? Math.random() * 20) - dt;
        if (n.fleeT > 0) n.fleeT = Math.max(0, n.fleeT - dt); const spd = n.sp * (n.fleeT > 0 ? 2.3 : 1);
        if (dd > 0.4 && n.wait <= 0.0001 || dd > 0.4) { let nx = p.x + dx / dd * spd * dt, nz = p.z + dz / dd * spd * dt;
          // local avoidance: step around the player and other pedestrians instead of walking through them
          let rx = 0, rz = 0;
          if (mode === 'walk' && d < 1.7 && d > 0.01) { const k = (1.7 - d) / d; rx += (p.x - st.x) * k; rz += (p.z - st.z) * k; }
          neighbours(n, p, (m, q) => { const ex = p.x - q.x, ez = p.z - q.z, e = Math.hypot(ex, ez); if (e < 1.1 && e > 0.01) { const k = (1.1 - e) / e; rx += ex * k; rz += ez * k; }
            else if (e < 1.8 && n.chatCool <= 0 && (m.chatCool ?? 0) <= 0 && !m.chat && Math.random() < dt * 0.25) { n.chat = m.chat = 3 + Math.random() * 3; n.chatWith = m; m.chatWith = n; } });
          if (rx || rz) { const sx = -dz / dd, sz = dx / dd, side = Math.sign(rx * sx + rz * sz) || 1; nx += (rx * 2.2 + sx * side * 0.6 * Math.min(1, Math.hypot(rx, rz))) * dt; nz += (rz * 2.2 + sz * side * 0.6 * Math.min(1, Math.hypot(rx, rz))) * dt; }
          [nx, nz] = gen.collide(nx, nz, 0.35, 0); if (Math.hypot(nx - p.x, nz - p.z) < n.sp * dt * 0.3) { n.tx = p.x; n.tz = p.z; } p.x = nx; p.z = nz; speed = spd; const want = Math.atan2(dx, dz); let dr = want - c.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); c.root.rotation.y += dr * Math.min(1, dt * 6); p.y = (gen.groundAt(p.x, p.z, p.y + 0.5) ?? 0) + 0.08; }
        if (d < 2.2 && mode === 'walk' && !(n.fleeT > 0)) { n.tx = p.x; n.tz = p.z; n.wait = 1.5; const want = Math.atan2(st.x - p.x, st.z - p.z); c.root.rotation.y += Math.atan2(Math.sin(want - c.root.rotation.y), Math.cos(want - c.root.rotation.y)) * Math.min(1, dt * 4); if (!n.greeted) { n.greeted = true; c.wave(1.2); } } else if (d > 6) n.greeted = false;
      } else if (n.mode === 'dance') { if (!c.emoting) c.emote(Math.random() > 0.3 ? 'dance' : 'cheer', 3 + Math.random() * 3); }
      else if (n.mode === 'hop') { if (!c.emoting && Math.random() < dt * 0.6) c.emote(['cheer', 'clap', 'spin'][Math.floor(Math.random() * 3)], 1.6); }
      else if (n.mode === 'sit' || n.mode === 'lie') { /* seated idle */ }
      else if (n.mode === 'fish') { if (!c.emoting && Math.random() < dt * 0.1) c.emote('point', 2); }
      else if (n.mode === 'stand') { const want = d < 7 && mode === 'walk' ? Math.atan2(st.x - p.x, st.z - p.z) : n.baseRy; let dr = want - c.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); c.root.rotation.y += dr * Math.min(1, dt * 4); if (!c.emoting && Math.random() < dt * 0.05) c.emote(['think', 'shrug', 'clap'][Math.floor(Math.random() * 3)], 2); }
      c.update(dt, { speed, sit: n.mode === 'sit' || n.mode === 'lie' });
      if (n.mode === 'lie') c.root.rotation.x = -Math.PI / 2 * 0.9, p.y = 0.25;
    }
  }
  function stepLife(dt, t) {
    // ferries shuttle between random stops with wave heave, bow trim & subtle wake when nearby
    for (const f of life.ferries) {
      if (!f.curve || f.t >= 1) { if (f.wait > 0) { f.wait -= dt; continue; } const a = ferryStops[f.leg % ferryStops.length], b = ferryStops[(f.leg + 1 + Math.floor(Math.random() * (ferryStops.length - 1))) % ferryStops.length]; f.leg = ferryStops.indexOf(b); f.curve = routeBetween(a, b); f.len = f.curve.getLength(); f.t = 0; }
      f.t += dt * 12 / f.len; const u = smooth(Math.min(1, f.t)); f.curve.getPointAt(u, rp); f.curve.getTangentAt(u, rt);
      const waveY = Math.sin(t * 1.4 + f.leg) * 0.16, trim = Math.sin(u * Math.PI) * -0.04 + Math.cos(t * 1.9 + f.leg) * 0.025;
      f.obj.position.set(rp.x, WATER_Y + 0.15 + waveY, rp.z); f.obj.rotation.set(trim, Math.atan2(rt.x, rt.z), Math.sin(t * 1.15 + f.leg) * 0.045);
      if (f.t >= 1) { f.wait = 8; onSound('horn', { pos: [rp.x, 0, rp.z] }); }
    }
    for (const s of life.ships) {
      const pitch = Math.sin(t * 0.9 + s.ph) * 0.02, roll = Math.cos(t * 0.7 + s.ph) * 0.03;
      if (s.curve) { s.u = (s.u + dt * s.sp) % 1; s.curve.getPointAt(s.u, rp); s.curve.getTangentAt(s.u, rt); s.obj.position.set(rp.x, s.y + Math.sin(t * 0.8 + s.u * 8) * 0.18, rp.z); s.obj.rotation.set(pitch, Math.atan2(rt.x, rt.z), roll); }
      else { s.ph += dt * s.sp; const vx = -Math.sin(s.ph) * s.r * 1.1 * s.sp, vz = Math.cos(s.ph) * s.r * s.sp; s.obj.position.set(Math.cos(s.ph) * s.r * 1.1, s.y + Math.sin(t * 0.6 + s.r) * 0.24, Math.sin(s.ph) * s.r); s.obj.rotation.set(pitch, Math.atan2(vx, vz), roll); }
    }
    for (const s of life.sail) { s.ph += dt * s.sp; s.obj.position.set(s.x + Math.cos(s.ph) * s.r, WATER_Y + 0.05 + Math.sin(t * 1.7 + s.r + s.ph) * 0.15, s.z + Math.sin(s.ph) * s.r); s.obj.rotation.set(Math.sin(t * 2.1 + s.ph) * 0.04, -s.ph, Math.sin(t * 1.4 + s.r) * 0.07 + 0.1); }
    const racing = eventNow.live?.id === 'race';
    life.speed.forEach((b, i) => { b.u = (b.u + dt * b.sp * (racing ? 2.4 + i * 0.05 : 0.5)) % 1; raceLoop.getPointAt(b.u, rp); raceLoop.getTangentAt(b.u, rt); const off = (i - 1.5) * 3; b.obj.position.set(rp.x + rt.z * off, WATER_Y + 0.2 + (racing ? Math.abs(Math.sin(t * 6 + i)) * 0.18 : Math.sin(t * 2.5 + i) * 0.08), rp.z - rt.x * off); b.obj.rotation.set(racing ? -0.1 : -0.04, Math.atan2(rt.x, rt.z), Math.sin(t * 2.2 + i) * 0.07); stepWake(b.wake, b.obj.position.x - rt.x * 3, b.obj.position.z - rt.z * 3, dt, true); });
    for (const p of life.planes) {
      if (p.kind === 'airliner') { // land, roll, take off again on a 70 s loop
        p.t = (p.t + dt) % 70; const rw = gen.runway, k = p.t, o = p.obj; let x, y, pitch = 0;
        if (k < 20) { const u = k / 20; x = rw.x1 + 420 - u * 420; y = 70 * (1 - u) ** 1.4 + 3.55; pitch = 0.08; o.userData.gear.visible = u > 0.4; }
        else if (k < 32) { const u = (k - 20) / 12; x = rw.x1 - u * u * 0 - (rw.x1 - rw.x0 - 30) * (1 - (1 - u) ** 2); y = 3.55; o.userData.gear.visible = true; }
        else if (k < 40) { x = rw.x0 + 30; y = 3.55; }
        else { const u = (k - 40) / 30; x = rw.x0 + 30 + u * u * 900; y = 3.55 + Math.max(0, (u - 0.18)) * 260; pitch = u > 0.18 ? -0.18 : 0; o.userData.gear.visible = y < 30; }
        o.position.set(x, y, rw.z); o.rotation.set(pitch, k < 40 ? -Math.PI / 2 : Math.PI / 2, 0); o.visible = true;
        if (k > 40 && k < 41) onSound('jet', { pos: [x, y, rw.z] });
      } else if (p.kind === 'banner') { p.ph += dt * 0.035; const r = 330; p.obj.position.set(30 + Math.cos(p.ph) * r * 1.1, 85 + Math.sin(p.ph * 3) * 6, Math.sin(p.ph) * r * 0.8); p.obj.rotation.set(0, -p.ph + Math.PI, 0.25); p.obj.userData.prop.rotation.z += dt * 40; }
    }
    for (const b of life.balloons) { b.ph += dt * 0.02; b.obj.position.set(b.cx + Math.cos(b.ph) * 60, 60 + Math.sin(b.ph * 2.3) * 15, b.cz + Math.sin(b.ph * 0.7) * 50); b.obj.userData.flame.scale.setScalar(0.5 + Math.max(0, Math.sin(t * 1.5 + b.ph * 10)) * 0.8); }
    for (const g of life.gulls) { g.ph += dt * g.sp; g.obj.position.set(g.cx + Math.cos(g.ph) * g.r, g.h + Math.sin(g.ph * 2.2) * 2, g.cz + Math.sin(g.ph) * g.r); g.obj.rotation.y = -g.ph; const f = Math.sin(t * 7 + g.r) * 0.55; g.obj.userData.wl.rotation.z = f; g.obj.userData.wr.rotation.z = -f; if (Math.random() < dt * 0.01) onSound('gull', { pos: [g.obj.position.x, g.h, g.obj.position.z] }); }
    for (const b of life.birds) { const u = b.userData; u.ph += dt * u.sp; b.position.set(u.cx + Math.cos(u.ph) * u.r, u.h + Math.sin(u.ph * 3) * 1.5, u.cz + Math.sin(u.ph) * u.r); b.rotation.y = -u.ph; const f = Math.sin(t * 9 + u.r) * 0.6; u.wl.rotation.z = f; u.wr.rotation.z = -f; }
  }
  function stepEvents(dt, t) {
    const live = eventNow.live, id = live?.id;
    fx.update(dt);
    if (id === 'fireworks' && Math.random() < dt * 2.2) fx.launch(-30 + Math.random() * 60, -30 + Math.random() * 60, 60 + Math.random() * 40);
    if (id === 'concert' && Math.random() < dt * 0.7) fx.launch(-250 + (Math.random() - 0.5) * 40, 168 + Math.random() * 10, 30 + Math.random() * 20, true);
    evBalloons.forEach((b, i) => { const on = id === 'balloons'; if (on && !b.obj.visible) { b.obj.visible = true; b.rise = -i * 4; } if (!on) { b.obj.visible = false; return; } b.rise += dt * 1.6; const y = Math.max(0.2, b.rise); b.obj.position.set(b.x + Math.sin(t * 0.1 + i) * Math.min(40, y * 0.4), y, b.z + Math.cos(t * 0.13 + i) * Math.min(40, y * 0.3)); b.obj.userData.flame.scale.setScalar(0.5 + Math.random() * 0.6); if (y > 160) b.rise = 0; });
    airshow.forEach((a, i) => {
      const on = id === 'airshow'; a.obj.visible = on; if (!on) { a.trail.pts.visible = false; return; } a.trail.pts.visible = true;
      const u = t * 0.22, cx = 330, cz = 40; const x = cx + Math.sin(u) * 120, z = cz + Math.sin(u * 2) * 60, y = 70 + Math.sin(u * 3) * 25;
      const nx = cx + Math.sin(u + 0.02) * 120, nz = cz + Math.sin((u + 0.02) * 2) * 60, ny = 70 + Math.sin((u + 0.02) * 3) * 25;
      const yaw = Math.atan2(nx - x, nz - z); a.obj.position.set(x + Math.cos(yaw) * a.off, y - Math.abs(a.off) * 0.3, z - Math.sin(yaw) * a.off); a.obj.rotation.set(-(ny - y) * 0.6, yaw, Math.sin(u * 2) * 0.8); a.obj.userData.prop.rotation.z += dt * 40;
      a.trail.acc += dt; if (a.trail.acc > 0.03) { a.trail.acc = 0; const k = a.trail.i++ % a.trail.n; a.trail.pos.set([a.obj.position.x - Math.sin(yaw) * 4, a.obj.position.y, a.obj.position.z - Math.cos(yaw) * 4], k * 3); a.trail.pts.geometry.attributes.position.needsUpdate = true; }
    });
  }
  function ambience() {
    if (mode === 'inside') return { inside: inside.kind, night: nightK };
    if (mode === 'ext' && ext.ambience) return ext.ambience();
    const x = mode === 'map' ? mapView.x : st.x, z = mode === 'map' ? mapView.z : st.z, y = mode === 'map' ? 200 : st.y;
    let crowd = 0; for (const n of npcs) if (n.char.root.visible) { const d = Math.hypot(n.char.root.position.x - x, n.char.root.position.z - z); if (d < 25) crowd += 1 - d / 25; }
    return { shore: Math.max(0, sdLand(x, z)), coast: Math.abs(sdLand(x, z)), height: Math.max(0, y), fountain: Math.hypot(x, z), crowd, night: nightK, district: district?.id, swim: st.swim, ride: ride?.kind, map: mode === 'map', event: eventNow.live?.id, eventNear: eventNow.live ? Math.hypot(x - eventNow.live.x, z - eventNow.live.z) : 9999, stage: Math.hypot(x + 250, z - 168), lighthouse: Math.hypot(x + 107, z - 29), farm: Math.hypot(x - 250, z + 190), forest: Math.hypot(x + 270, z + 170) };
  }
  const setLbl = (o, disp, tf) => {
    if (o._d !== disp) { o._d = disp; o.el.style.display = disp; }
    if (disp !== 'none' && o._t !== tf) { o._t = tf; o.el.style.transform = tf; }
  };
  function placeLabels() {
    const w = el.clientWidth, h = el.clientHeight;
    const showMap = mode === 'map' && !labelsHidden, showTags = mode === 'walk';
    for (const l of labels) {
      if (!showMap || (l.civic && mapView.zoom < 0.9) || (l.room && mapView.zoom < 0.55)) { setLbl(l, 'none', ''); continue; }
      proj.copy(l.v).project(camera); if (proj.z > 1 || Math.abs(proj.x) > 1.2 || Math.abs(proj.y) > 1.2) { setLbl(l, 'none', ''); continue; }
      const tx = ((proj.x * 0.5 + 0.5) * w).toFixed(1), ty = ((-proj.y * 0.5 + 0.5) * h).toFixed(1);
      setLbl(l, '', `translate(${tx}px, ${ty}px) translate(-50%, -100%)`);
      const sel = selected?.room?.slug === l.id; if (l._s !== sel) { l._s = sel; l.el.classList.toggle('sel', sel); }
    }
    for (const l of plotLabels) {
      if (!showMap || mapView.zoom < 1.5) { setLbl(l, 'none', ''); continue; }
      proj.copy(l.v).project(camera);
      const tx = ((proj.x * 0.5 + 0.5) * w).toFixed(1), ty = ((-proj.y * 0.5 + 0.5) * h).toFixed(1);
      setLbl(l, '', `translate(${tx}px, ${ty}px) translate(-50%, -50%)`);
    }
    for (const tg of tags) {
      const d = Math.hypot(st.x - tg.x, st.z - tg.z);
      if (!showTags || d > 16 || !tg.vis()) { setLbl(tg, 'none', ''); continue; }
      proj.set(tg.x, tg.y, tg.z).project(camera); if (proj.z > 1) { setLbl(tg, 'none', ''); continue; }
      const tx = ((proj.x * 0.5 + 0.5) * w).toFixed(1), ty = ((-proj.y * 0.5 + 0.5) * h).toFixed(1);
      setLbl(tg, '', `translate(${tx}px, ${ty}px) translate(-50%, -100%)`);
      const op = String(+Math.min(1, (16 - d) / 4).toFixed(2)); if (tg._op !== op) { tg._op = op; tg.el.style.opacity = op; }
      const nr = near.talk?.b === tg.ref || near.talk?.npc === tg.ref; if (tg._nr !== nr) { tg._nr = nr; tg.el.classList.toggle('near', nr); }
    }
    for (const b of npcBubbles) {
      if (!b.n) continue;
      const q = b.n.char.root.position;
      if (performance.now() > b.until || mode === 'map' || !b.n.char.root.visible) { b.el.classList.add('hidden'); b.n = null; continue; }
      proj.set(q.x, q.y + 2.35 * (b.n.char.root.scale.y || 1), q.z).project(camera);
      if (proj.z > 1) { b.el.style.visibility = 'hidden'; continue; } b.el.style.visibility = '';
      b.el.style.transform = `translate(${((proj.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-proj.y * 0.5 + 0.5) * h).toFixed(1)}px) translate(-50%, -100%)`;
    }
    if (performance.now() > bubbleUntil) bubble.classList.add('hidden');
    if (!bubble.classList.contains('hidden')) { proj.set(st.x, st.y + 2.5, st.z).project(camera); bubble.style.transform = `translate(${((proj.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-proj.y * 0.5 + 0.5) * h).toFixed(1)}px) translate(-50%, -100%)`; }
  }
  anim.markers.forEach((m, i) => { m.userData.ph = i; });
  applyTime(true);
  frame();

  // ---------- API ----------
  function setMode(m, { instant = false } = {}) {
    if (m === mode) return;
    if (mode === 'inside' && m !== 'inside') exitInside();
    if (mode === 'ride') endRide(true);
    if (mode === 'ext' && m !== 'ext') exitExt();
    const prev = mode; mode = m;
    if (m === 'walk' && !instant) { blend = { fromPos: (prev === 'map' ? persp.position.copy(ortho.position).setLength(Math.min(260, ortho.position.length())) : persp.position).clone(), fromQ: (prev === 'map' ? ortho.quaternion : persp.quaternion).clone(), t: 0, dur: 1.1 }; walkCam(0, true); }
    if (m === 'walk' && instant) walkCam(0, true);
    if (m === 'map') { mapView.x = prev === 'walk' ? st.x : 0; mapView.z = prev === 'walk' ? st.z : 0; mapView.zoom = prev === 'walk' ? 1.1 : 0.42; updateOrtho(); }
    container.dataset.mode = m; el.style.cursor = m === 'map' ? 'grab' : 'default';
    if (m === 'walk') district = null;
    onMode(m);
  }
  return {
    scene, renderer, gen, buildings, plots, stations, doors, npcs, cine, player: () => player, camera: () => camera, state: st, events: EVENTS,
    get mode() { return mode; }, setMode,
    get night() { return nightK > 0.6; }, setNight(on) { hourLock = null; const h = hourNow(); const want = on ? 22 : 12; hourOffset += ((want - h) % 24 + 24) % 24; localStorage.setItem('vt.hourOffset', String(hourOffset % 1440)); applyTime(true); },
    get hour() { return hourNow(); }, skipTime(hours) { hourOffset += hours; localStorage.setItem('vt.hourOffset', String(hourOffset % 1440)); applyTime(true); }, lockHour(h) { hourLock = h; applyTime(true); },
    get event() { return eventNow; }, get inside() { return inside; }, get ride() { return ride; },
    setQuality, get quality() { return quality; },
    setPaused(p) { paused = p; if (!p) clock.getDelta(); },
    get resScale() { return resScale; },
    setInput(on) { inputOn = on; if (!on) { keys.clear(); stick.x = stick.y = 0; } },
    setStick(x, y) { stick.x = x; stick.y = y; },
    jump() { wantJump = true; }, wave, say, punch,
    fightState() { return { cool: fight.cool, coolMax: 0.42, combo: fight.combo, hits: fight.hits, downs: fight.downs, last: fight.last }; },
    knockNpc(i, dx, dz, s, cause = 'bump') { const n = npcs[i]; return n ? knockNpc(n, dx, dz, s, cause) : false; }, talkNearest, useNearest, enterNearest: useNearest, emote(name, sec) { if (st.sit) standUp(); player.emote(name, sec); },
    sit() { if (near.seat) sitOn(near.seat); }, standUp,
    get near() { return near; },
    buff(kind, sec) { st.buffs[kind] = performance.now() + sec * 1000; }, get buffs() { return st.buffs; },
    teleport(x, z, face = st.face, yaw = face + Math.PI) { if (inside) exitInside(); st.x = x; st.z = z; st.y = (gen.groundAt(x, z, 30) ?? 0) + 0.05; [st.x, st.z] = gen.collide(st.x, st.z, 0.42, st.y); st.y = (gen.groundAt(st.x, st.z, 30) ?? 0) + 0.05; st.vy = 0; st.face = face; st.target = null; st.yaw = yaw; st.swim = false; st.sit = null; player.root.position.set(st.x, st.y, st.z); player.root.rotation.y = face; walkCam(0, true); },
    playerPos: () => ({ x: st.x, y: st.y, z: st.z }),
    faceCamera() { st.face = st.yaw; player.root.rotation.y = st.face; },
    setCamYaw(y, p = st.pitch) { st.yaw = y; st.pitch = p; },
    focusRoom(slug) { const b = buildings.find(x => x.room.slug === slug); if (!b) return; selected = b; if (mode === 'map') { mapView.tx = b.x; mapView.tz = b.z; mapView.zoom = Math.max(mapView.zoom, 1.6); updateOrtho(); } },
    focusMap(x, z, zoom) { mapView.tx = x; mapView.tz = z; if (zoom) { mapView.zoom = zoom; updateOrtho(); } },
    walkToXZ(x, z) { setMode('walk'); st.sit = null; st.target = { x, z }; },
    walkTo(slug) { const b = buildings.find(x => x.room.slug === slug); if (!b) return; setMode('walk'); st.target = { x: b.door.x + (b.npc.x - b.door.x) * 0.3, z: b.door.z + (b.npc.z - b.door.z) * 0.3, then: b }; },
    select(slug) { selected = slug ? buildings.find(x => x.room.slug === slug) || null : null; },
    highlight(slugs) { highlight.clear(); for (const s of slugs || []) highlight.add(s); },
    snapshot() { post.render(mode === 'inside' ? inside.scene : scene, camera, 0); return renderer.domElement.toDataURL('image/png'); },
    zoom(k) { mapView.zoom = THREE.MathUtils.clamp(mapView.zoom * k, 0.25, 4); updateOrtho(); },
    rotateMap(da) { mapView.yaw += da; },
    mapMe() { mapView.tx = st.x; mapView.tz = st.z; mapView.zoom = 1.4; updateOrtho(); },
    routeWater: (x0, z0, x1, z1, pad = 11) => routeWaterPoints(x0, z0, x1, z1, pad).map(v => [v.x, v.z]),
    home() { if (mode === 'map') { mapView.tx = 0; mapView.tz = 0; mapView.zoom = 1; updateOrtho(); } else this.teleport(0, 17, 0, 0); },
    travel(id, opt = {}) { const s = stations.find(x => x.id === 'portal-' + id || x.id === id) || stations.find(x => x.type === 'ferry' && x.id === id); setMode('walk', { instant: true }); if (!s) return; const tx = s.arch ? 0 : s.x + (s.face != null ? Math.sin(s.face) * 3.0 : 0), tz = s.arch ? 17 : s.z + (s.face != null ? Math.cos(s.face) * 3.0 : 0); if (skyTravelFn && !opt.instant) skyTravelFn({ id: s.id, name: s.name || id, x: tx, z: tz, face: s.arch ? 0 : (s.face ?? 0) }); else this.teleport(tx, tz, s.arch ? 0 : (s.face ?? 0)); },
    startRide, endRide: () => endRide(true), portalTo, enterBuilding, enterDoor, exitInside,
    setCoinState(map) { coinTaken.clear(); for (const [k, v] of Object.entries(map || {})) coinTaken.set(Number(k), v); }, get coinState() { return Object.fromEntries(coinTaken); },
    setPickupsTaken(ids) { for (const p of pickups) if (ids.includes(p.id)) { p.taken = true; p.obj.visible = false; } },
    resetPickups(kind) { for (const p of pickups) if (p.kind === kind) { p.taken = false; p.obj.visible = true; } },
    setOutfit(o) { const old = player; outfit = o || {}; player = createCharacter(outfit, { detail: 'hero' }); player.root.position.copy(old.root.position); player.root.rotation.copy(old.root.rotation); const parent = old.root.parent || scene; parent.remove(old.root); parent.add(player.root); },
    updateWorld(next) {
      worldData = next;
      for (const r of next.rooms) { const b = buildings.find(x => x.room.slug === r.slug); if (!b) continue; const before = b.room.votes?.tiles || 1, after = r.votes?.tiles || 1; b.room = r;
        if (before !== after) { scene.remove(b.baked); const built = makeBuilding(r); b.built = built; b.baked = bakeGroup(built.group); b.baked.position.set(b.x, b.y ?? 0, b.z); b.baked.rotation.y = b.ry; scene.add(b.baked); b.baked.scale.set(1, 0.2, 1); b.drop = { phase: 'squash', t: 0 }; dust(b.x, b.z, 0.8, b.y ?? 0); } }
    },
    minimap() { return { lands: LANDS, bridges: BRIDGES, player: { x: st.x, z: st.z, face: st.face }, stations, doors, buildings: buildings.map(b => ({ x: b.x, z: b.z, name: b.room.name })), npcs: npcs.filter(n => n.quest).map(n => ({ x: n.char.root.position.x, z: n.char.root.position.z, quest: n.quest, name: n.name })) }; },
    dropBuilding, setBuildingsHidden, raisePortal, dust, shake(v = 1) { shake = Math.max(shake, v); }, flash(v = 1) { flash = Math.max(flash, v); },
    planetRadius: PLANET_R,
    // ---- extension API (systems/*.js) ----
    core: {
      THREE, scene, persp, post, renderer, gen, st, keys, stick, npcs, life, LANDS, WATER_Y, container, sunDir, sun, hemi, waterU, doors, stations, buildings, anim,
      routeWater: (x0, z0, x1, z1, pad = 11) => routeWaterPoints(x0, z0, x1, z1, pad).map(v => [v.x, v.z]),
      waterClear,
      get input() { return inputOn; }, get near() { return near; }, get hour() { return hourNow(); }, get inside() { return inside; },
      addClick(f) { clickHooks.push(f); }, addPortalHook(f) { portalHooks.push(f); }, fovKick(v) { fovAdd = Math.max(fovAdd, v); },
      get player() { return player; }, get mode() { return mode; }, get camera() { return camera; }, get nightK() { return nightK; }, get ext() { return ext; }, get event() { return eventNow; },
      addSystem(s) { systems.push(s); return s; }, addGround(f) { extGround.push(f); }, addBlock(f) { extBlock.push(f); }, addCollide(f) { extCollide.push(f); },
      sound: (n, o) => onSound(n, o), say, dust, ping, walkCam, setMode,
      flash(v = 1) { flash = Math.max(flash, v); }, warp(v = 0.35) { warp = Math.max(warp, v); }, shake(v = 1) { shake = Math.max(shake, v); },
      enterExt(c) { if (mode === 'inside') exitInside(); if (mode === 'ride') endRide(true); if (st.sit) standUp(); if (mode === 'ext') exitExt(); ext = c; mode = 'ext'; container.dataset.mode = 'ext'; c.enter?.(); onMode('ext'); },
      exitExt, standUp, enterSpec, exitInside, talkToNpc, onItem: (o) => onItem(o), onTalk: (o) => onTalk(o),
      get skyTravel() { return skyTravelFn; }, set skyTravel(f) { skyTravelFn = f; },
      setPlayerVisible(v) { player.root.visible = v; },
      setHourLock(h) { hourLock = h; applyTime(true); },
      setSea(rough, rain) { waterU.rough.value = rough; waterU.rainK.value = rain; },
    },
    liftInfo() { return { tagged: liftCenters.tagged, centers: liftCenters.length, id: LIFT.id.value, amt: +LIFT.amt.value.toFixed(3) }; },
    applyWorldEdits(edits) {
      if (!edits) return;
      if (edits.settings?.environment?.time_mode) {
        const tm = edits.settings.environment.time_mode;
        if (tm === 'day') hourLock = 12; else if (tm === 'sunset') hourLock = 18.4; else if (tm === 'night') hourLock = 22.5; else hourLock = null;
        applyTime(true);
      }
      if (!scene.userData.aiEditsGrp) { scene.userData.aiEditsGrp = new THREE.Group(); scene.add(scene.userData.aiEditsGrp); }
      const g = scene.userData.aiEditsGrp; g.clear();
      for (const p of edits.props || []) {
        let obj; const c = p.color || '#7EE04A';
        if (p.kind === 'palm') obj = P.palm();
        else if (p.kind === 'lamp') obj = P.lamp();
        else if (p.kind === 'bench') obj = P.bench(p.rotation || 0);
        else if (p.kind === 'table') obj = P.umbrellaTable(c);
        else if (p.kind === 'flower_bed') obj = P.planter(2.4, 1.2, 42);
        else { obj = new THREE.Group(); obj.add(mesh(G.box(1.4, 0.8, 1.4), c, 0, 0.4, 0), mesh(G.cyl(0.25, 0.35, 1.8, 8), '#F7F3EA', 0, 1.4, 0)); }
        const gy = gen.groundAt(p.x, p.z, 20) ?? 0;
        obj.position.set(p.x, gy, p.z); obj.rotation.y = p.rotation || 0; obj.scale.setScalar(p.scale || 1);
        g.add(obj);
      }
      for (const n of edits.npcs || []) {
        if (npcs.some(x => x.id === n.id)) continue;
        const ch = createCharacter(npcOutfit(n.id, n.accent || '#7EE04A', n.role), { detail: 'lo' });
        const gy = gen.groundAt(n.x, n.z, 20) ?? 0;
        ch.root.position.set(n.x, gy + 0.08, n.z); scene.add(ch.root);
        npcs.push({ id: n.id, name: n.name, job: n.role, customLine: n.line, char: ch, y: gy, vx: 0, vz: 0, tx: n.x, tz: n.z, wait: 2, baseRy: 0, sp: 1.2, ph: 0, mode: 'stand' });
      }
    },
    fireworks: fx,
    stats() { const i = renderer.info.render; return { fps, calls: i.calls, tris: i.triangles, quality, hour: hourNow().toFixed(1), npcs: npcs.filter(n => n.char.root.visible).length, res: Math.round(resScale * 100) + '%' }; },
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('keydown', onKeyDown); removeEventListener('keyup', onKeyUp); removeEventListener('blur', onBlur); renderer.dispose(); renderer.forceContextLoss(); container.replaceChildren(); },
  };
}

// ---------- fireworks (one Points buffer, recycled) ----------
function createFireworks(scene, onBurst) {
  const N = 5000, pos = new Float32Array(N * 3).fill(-9999), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: 1.6, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  let head = 0; const rockets = [];
  const palette = ['#FF5A8A', '#7EE04A', '#5AC8FF', '#F2C06B', '#B07BE0', '#FF8A3D', '#FFFFFF'].map(c => new THREE.Color(c));
  function burst(x, y, z, small) {
    const n = small ? 90 : 220, c = palette[Math.floor(Math.random() * palette.length)], c2 = palette[Math.floor(Math.random() * palette.length)], sp = small ? 9 : 16 + Math.random() * 6, ring = Math.random() < 0.3;
    for (let i = 0; i < n; i++) { const k = head++ % N; const v = new THREE.Vector3().randomDirection(); if (ring) v.y *= 0.15; v.multiplyScalar(sp * (0.75 + Math.random() * 0.25)); pos.set([x, y, z], k * 3); vel.set([v.x, v.y, v.z], k * 3); const cc = i % 3 ? c : c2; col.set([cc.r * 1.6, cc.g * 1.6, cc.b * 1.6], k * 3); life[k] = 1.6 + Math.random() * 0.8; }
    onBurst(x, y, z);
  }
  return {
    launch(x, z, h, small = false) { rockets.push({ x, z, y: small ? 2 : 0, vy: small ? 30 : 46, h, small, trail: 0 }); },
    update(dt) {
      for (let i = rockets.length - 1; i >= 0; i--) { const r = rockets[i]; r.y += r.vy * dt; r.trail += dt; if (r.trail > 0.02) { r.trail = 0; const k = head++ % N; pos.set([r.x, r.y, r.z], k * 3); vel.set([0, -2, 0], k * 3); col.set([1.4, 1.2, 0.8], k * 3); life[k] = 0.5; } if (r.y >= r.h) { burst(r.x, r.y, r.z, r.small); rockets.splice(i, 1); } }
      let any = rockets.length > 0;
      for (let k = 0; k < N; k++) { if (life[k] <= 0) continue; any = true; life[k] -= dt; const i = k * 3; vel[i + 1] -= 9.8 * dt * 0.6; vel[i] *= 1 - dt * 0.9; vel[i + 1] *= 1 - dt * 0.9; vel[i + 2] *= 1 - dt * 0.9; pos[i] += vel[i] * dt; pos[i + 1] += vel[i + 1] * dt; pos[i + 2] += vel[i + 2] * dt; const f = Math.max(0, Math.min(1, life[k])); col[i] *= 0.985; col[i + 1] *= 0.985; col[i + 2] *= 0.985; if (life[k] <= 0) pos[i + 1] = -9999; }
      pts.visible = any; if (any) { geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; }
    },
  };
}
