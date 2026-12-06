// Under the sea: press C while swimming to dive. Seabed, coral reefs, swaying kelp, fish schools,
// sharks (they chase divers), a shipwreck with treasure, pearl clams, a sunken arch, breath meter.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, G, mesh, boxB, cyl } from '../toon.js';
import { sdLand } from '../worldgen.js';
import * as K from './kit.js';

const KEY = 'vt.sea.v1';
export function createSea(core, game) {
  K.style();
  const st = core.st, WY = core.WATER_Y, gen = core.gen;
  const save = (() => { try { return { pearls: [], found: [], chest: false, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { pearls: [], found: [], chest: false }; } })();
  const persist = () => localStorage.setItem(KEY, JSON.stringify(save));
  const floorAt = (x, z) => { const d = sdLand(x, z); return -5.5 - Math.min(1, Math.max(0, d) / 70) * 13 + (Math.sin(x * 0.07) * Math.cos(z * 0.06) + Math.sin(x * 0.021 + z * 0.03)) * 0.9; };
  const root = new THREE.Group(); root.visible = false; core.scene.add(root);

  // ---- seabed
  { const geo = new THREE.PlaneGeometry(1500, 1200, 190, 150); geo.rotateX(-Math.PI / 2); geo.translate(-30, 0, -60); const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = floorAt(x, z); p.setY(i, y); const k = K.clamp((y + 18) / 12, 0, 1); c.setRGB(0.55 + k * 0.35, 0.5 + k * 0.33, 0.36 + k * 0.2); col.set([c.r, c.g, c.b], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ vertexColors: true })); m.receiveShadow = true; root.add(m); }
  // ---- caustics + water dome seen from below (hides the sky while diving)
  const domeU = { t: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(70, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: domeU,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float t; varying vec3 vD; void main(){ float h = vD.y; vec3 deep = vec3(0.02,0.12,0.2), mid = vec3(0.05,0.36,0.48), top = vec3(0.45,0.85,0.95); vec3 c = mix(deep, mid, smoothstep(-0.6,0.1,h)); float w = sin(vD.x*40.+t*1.3)*sin(vD.z*37.-t*1.1); c = mix(c, top + w*0.08, smoothstep(0.35,0.9,h)); c += vec3(0.6,0.9,1.)*pow(max(h,0.),24.)*0.6; gl_FragColor = vec4(c,1.); }' }));
  dome.renderOrder = -5; dome.visible = false; dome.frustumCulled = false; core.scene.add(dome);
  // light shafts
  const shaftM = new THREE.MeshBasicMaterial({ color: '#BFF4FF', transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const shafts = new THREE.Group(); for (let i = 0; i < 10; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.8, 24, 8, 1, true), shaftM); s.position.set(K.rnd(-25, 25), -12, K.rnd(-25, 25)); s.rotation.z = 0.18; shafts.add(s); } shafts.visible = false; core.scene.add(shafts);

  // ---- reef spots near every island
  const spots = []; const r = K.prng(0.66);
  for (const l of core.LANDS) for (let i = 0; i < 3; i++) { const a = r() * 6.28; for (let tries = 0; tries < 8; tries++) { const out = 10 + r() * 30, x = l.x + Math.cos(a) * (l.hx + out), z = l.z + Math.sin(a) * (l.hz + out); if (sdLand(x, z) > 6) { spots.push({ x, z, y: floorAt(x, z) }); break; } } }
  // coral (instanced, several shapes)
  { const shapes = [new THREE.ConeGeometry(0.5, 2.2, 6), new THREE.IcosahedronGeometry(0.9, 0), new THREE.CylinderGeometry(0.15, 0.25, 2.6, 5), new THREE.TorusKnotGeometry(0.5, 0.18, 32, 5)];
    const cols = ['#FF7A8A', '#FFB648', '#B07BE0', '#5AC8FF', '#7EE04A', '#FF5A8A', '#F2E6C8'];
    shapes.forEach((g, si) => { const n = spots.length * 9; const im = new THREE.InstancedMesh(g, new THREE.MeshToonMaterial({ color: '#ffffff' }), n); const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color(); let k = 0;
      for (const sp of spots) for (let j = 0; j < 9; j++) { const a = r() * 6.28, d = r() * 7; p.set(sp.x + Math.cos(a) * d, 0, sp.z + Math.sin(a) * d); p.y = floorAt(p.x, p.z) + 0.4; q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.6, r() * 6, (r() - 0.5) * 0.6)); const sc = 0.6 + r() * 1.3; s.set(sc, sc * (si === 2 ? 1.6 : 1), sc); mt.compose(p, q, s); im.setMatrixAt(k, mt); im.setColorAt(k, c.set(cols[Math.floor(r() * cols.length)])); k++; }
      root.add(im); }); }
  // kelp with sway
  const kelpU = { t: { value: 0 } };
  { const g = new THREE.PlaneGeometry(0.5, 7, 1, 10); g.translate(0, 3.5, 0); const n = spots.length * 6; const m = new THREE.MeshToonMaterial({ color: '#3F8F3A', side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => { sh.uniforms.t = kelpU.t; sh.vertexShader = 'uniform float t;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph = instanceMatrix[3].x*0.3 + instanceMatrix[3].z*0.2; transformed.x += sin(t*1.3 + ph + position.y*0.5) * position.y * 0.08; transformed.z += cos(t*1.1 + ph) * position.y * 0.05;'); };
    const im = new THREE.InstancedMesh(g, m, n); const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(); let k = 0;
    for (const sp of spots) for (let j = 0; j < 6; j++) { const a = r() * 6.28, d = 6 + r() * 6; p.set(sp.x + Math.cos(a) * d, 0, sp.z + Math.sin(a) * d); p.y = floorAt(p.x, p.z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6); const h = 0.6 + r() * 0.9; s.set(1, h * Math.min(1.6, Math.abs(p.y) / 9), 1); mt.compose(p, q, s); im.setMatrixAt(k++, mt); }
    root.add(im); }
  // fish schools (one instanced mesh, per-fish colour)
  const fishGeo = (() => { const b = new THREE.SphereGeometry(0.28, 8, 6); b.scale(0.55, 0.8, 1.2); const t = new THREE.ConeGeometry(0.22, 0.32, 4); t.rotateX(-Math.PI / 2); t.translate(0, 0, -0.42); const f = new THREE.BoxGeometry(0.02, 0.2, 0.18); f.translate(0, 0.25, 0); [b, t, f].forEach(g => { g.deleteAttribute('uv'); }); return mergeGeometries([b.toNonIndexed(), t.toNonIndexed(), f.toNonIndexed()]); })();
  const schools = spots.filter((_, i) => i % 2 === 0).map((sp, i) => ({ x: sp.x, z: sp.z, y: sp.y + 3 + r() * 2, R: 5 + r() * 6, sp: (0.25 + r() * 0.3) * (i % 2 ? 1 : -1), ph: r() * 6, n: 18, col: ['#FFB648', '#5AC8FF', '#FF7A8A', '#F4F1EA', '#7EE04A'][i % 5], off: Array.from({ length: 18 }, () => [K.rnd(-1.6, 1.6), K.rnd(-1, 1), K.rnd(-1.6, 1.6)]) }));
  const FN = schools.reduce((a, s) => a + s.n, 0); const fish = new THREE.InstancedMesh(fishGeo, new THREE.MeshToonMaterial({ color: '#ffffff' }), FN); { let k = 0; const c = new THREE.Color(); for (const s of schools) for (let j = 0; j < s.n; j++) fish.setColorAt(k++, c.set(s.col).offsetHSL(K.rnd(-0.03, 0.03), 0, K.rnd(-0.1, 0.1))); } root.add(fish); fish.frustumCulled = false;
  // sharks
  function makeShark() { const g = new THREE.Group(), body = new THREE.Group(); g.add(body); const grey = '#6F8394', belly = '#E6EBEE';
    body.add(mesh(G.sph(1, 2), grey, 0, 0, 0, { s: [0.75, 0.7, 2.6] }), mesh(G.sph(0.95, 2), belly, 0, -0.18, 0.2, { s: [0.68, 0.5, 2.2], noOutline: true }));
    const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(-0.9, 0); fin.lineTo(-1.1, 1.3); fin.closePath(); const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.1, bevelEnabled: false }); fg.translate(0, 0, -0.05); fg.rotateY(Math.PI / 2);
    body.add(mesh(fg, grey, 0, 0.55, 0.4)); for (const s of [-1, 1]) body.add(mesh(G.box(1.3, 0.06, 0.6), grey, s * 0.85, -0.3, 0.5, { rz: s * 0.4, ry: s * 0.3 }));
    const tail = new THREE.Group(); tail.position.z = -2.4; tail.add(mesh(G.box(0.08, 1.8, 0.6), grey, 0, 0.3, -0.3, { rx: 0.3 })); body.add(tail);
    for (const s of [-1, 1]) body.add(mesh(G.sph(0.08, 1), '#11131A', s * 0.42, 0.15, 1.9, { noOutline: true }));
    g.userData = { tail, body }; return g; }
  const sharks = [0, 1, 2].map(i => { const sp = spots[(i * 7 + 3) % spots.length]; const s = makeShark(); root.add(s); return { o: s, x: sp.x + 20, z: sp.z + 20, cx: sp.x, cz: sp.z, R: 26 + i * 8, ph: i * 2, y: sp.y + 4, cool: 0, chasing: false }; });
  // one shark fin cruising at the surface off the beach (seen from above)
  const surfShark = makeShark(); surfShark.scale.setScalar(0.9); core.scene.add(surfShark);
  // ---- shipwreck + treasure
  let wreckAt = null; for (let a = 0; a < 6.28 && !wreckAt; a += 0.2) for (let d = 160; d < 420; d += 20) { const x = Math.cos(a) * d + 40, z = Math.sin(a) * d - 40; const s = sdLand(x, z); if (s > 45 && s < 90) { wreckAt = { x, z, y: floorAt(x, z) }; break; } }
  wreckAt ??= { x: 260, z: 230, y: floorAt(260, 230) };
  const wreck = new THREE.Group(); { const wood = '#6E4B30', dark = '#4A3322'; const hull = new THREE.Shape(); hull.moveTo(-3, 0); hull.lineTo(3, 0); hull.lineTo(4.2, 3); hull.lineTo(-4.2, 3); hull.closePath(); const hg = new THREE.ExtrudeGeometry(hull, { depth: 16, bevelEnabled: false }); hg.translate(0, 0, -8);
    wreck.add(mesh(hg, wood), boxB(8, 0.3, 14, dark, 0, 2.7, 0), cyl(0.3, 0.35, 9, dark, 0, 2.8, 2, { seg: 6 }), mesh(G.box(0.3, 0.3, 6), dark, 0, 9, 2, { rz: 0.3 }), mesh(G.cone(3.2, 5, 4), wood, 0, 1.5, 9.2, { rx: Math.PI / 2, ry: Math.PI / 4 }));
    const mast2 = cyl(0.28, 0.3, 7, dark, 0, 0, 0, { seg: 6 }); mast2.position.set(4, 0.5, -3); mast2.rotation.z = 1.2; wreck.add(mast2);
    wreck.position.set(wreckAt.x, wreckAt.y - 0.6, wreckAt.z); wreck.rotation.set(0.12, 0.8, 0.35); root.add(wreck); }
  const chest = new THREE.Group(); chest.add(boxB(1.2, 0.7, 0.8, '#8E6440', 0, 0, 0), mesh(G.halfCyl(0.4, 1.2, 10), '#7A5233', 0, 0.7, 0, { ry: Math.PI / 2 }), boxB(1.24, 0.12, 0.84, '#E8B44C', 0, 0.3, 0)); const glow = mesh(G.sph(0.5, 1), M('#FFE36B', { glow: true, transparent: true, opacity: 0.5 }), 0, 0.8, 0, { noOutline: true }); chest.add(glow);
  const cx = wreckAt.x + 6, cz = wreckAt.z + 3; chest.position.set(cx, floorAt(cx, cz), cz); root.add(chest); chest.visible = !save.chest;
  // ---- sunken arch (original) with a carved gem
  const archAt = spots[Math.floor(spots.length / 2)]; const arch = new THREE.Group(); arch.add(boxB(1.4, 6, 1.4, '#8C8A80', -3, 0, 0), boxB(1.4, 6, 1.4, '#8C8A80', 3, 0, 0), boxB(8, 1.4, 1.6, '#9A978C', 0, 6, 0), mesh(new THREE.OctahedronGeometry(0.6, 0), M('#7EE04A', { emissive: '#7EE04A', emissiveIntensity: 0.9 }), 0, 6.7, 0.9)); arch.position.set(archAt.x + 9, archAt.y - 0.3, archAt.z); arch.rotation.set(0.1, 0.5, 0.08); root.add(arch);
  // ---- pearl clams
  const clams = spots.slice(0, 10).map((sp, i) => { const g = new THREE.Group(), top = new THREE.Group(); g.add(mesh(G.sph(0.5, 1), '#C9B8A6', 0, 0, 0, { s: [1, 0.35, 0.9] })); top.add(mesh(G.sph(0.5, 1), '#D8C8B6', 0, 0, 0.0, { s: [1, 0.35, 0.9] })); top.position.set(0, 0.08, -0.4); g.add(top); const pearl = mesh(G.sph(0.16, 1), M('#FFF6FF', { emissive: '#FFE8FF', emissiveIntensity: 0.6 }), 0, 0.12, 0.05, { noOutline: true }); g.add(pearl); const x = sp.x - 4, z = sp.z + 3; g.position.set(x, floorAt(x, z) + 0.2, z); root.add(g); return { g, top, pearl, x, z, i, taken: save.pearls.includes(i) }; });
  clams.forEach(c => { c.pearl.visible = !c.taken; });
  const bubbles = K.particles(core.scene, { n: 400, size: 0.25, color: '#DFF6FF', additive: false, gravity: 3, drag: 0.4 });

  // ---- dive controller (ext mode, the island scene keeps running)
  let diving = false, hud = null, breath = 100, warnT = 0, surfaceHint = null, ctl = null;
  const DISC = ['wreck', 'arch', 'reef', 'shark', 'treasure'];
  const discover = (id, text) => { if (save.found.includes(id)) return; save.found.push(id); persist(); K.alert(core.container, `DISCOVERY · ${text}`, 'good', 2.6); game.audio.sfx.treasure(); game.reward(4, `Discovery: ${text} · +4 coins`); if (save.found.length >= DISC.length) game.unlock?.('explorer'); };
  function startDive() {
    if (diving) return; diving = true; breath = 100; root.visible = true; dome.visible = true; shafts.visible = true;
    hud = K.el('div', 'sx-hud'); hud.style.cssText = 'left:14px;top:118px'; core.container.append(hud); hud.breath = K.meter(hud, 'AIR'); hud.log = K.el('div', 'sx-meter', ''); hud.log.style.minWidth = '0'; hud.append(hud.log);
    hud.tint = K.el('div', 'sx-tint'); hud.tint.style.cssText += ';background:radial-gradient(ellipse at 50% 0%, #9FE8FF 0%, #2B8AA8 55%, #0B3A55 100%);opacity:.55'; core.container.append(hud.tint);
    hud.keys = K.keysBar(core.container, [['WASD', 'swim'], ['Space', 'up'], ['C', 'down'], ['Shift', 'fast'], ['Space at the top', 'surface']]);
    ctl = { world: true, get camera() { return core.persp; }, under: true, update: stepDive, after: afterDive, ambience: () => ({ under: true, swim: true, shore: 40, coast: 40 }), exit: endDive, esc() { core.exitExt(); } };
    st.y = WY - 1.6; farKeep = core.persp.far; core.persp.far = 160; core.persp.updateProjectionMatrix(); core.enterExt(ctl); game.audio.sfx.splash(); game.unlock?.('diver');
  }
  const fogKeep = new THREE.Color(); let fogSaved = false;
  let farKeep = 0;
  function endDive() { if (farKeep) { core.persp.far = farKeep; core.persp.updateProjectionMatrix(); farKeep = 0; } diving = false; root.visible = false; dome.visible = false; shafts.visible = false; hud?.tint?.remove(); hud?.keys?.remove(); hud?.remove(); hud = null; if (fogSaved) { core.scene.fog.color.copy(fogKeep); fogSaved = false; } st.y = Math.max(st.y, WY - 1.05); st.swim = true; ctl = null; }
  let vy = 0, spd = 0, upHeld = 0;
  function stepDive(dt, t) {
    const k = core.keys; let ix = 0, iz = 0; if (k.has('w') || k.has('arrowup')) iz -= 1; if (k.has('s') || k.has('arrowdown')) iz += 1; if (k.has('a') || k.has('arrowleft')) ix -= 1; if (k.has('d') || k.has('arrowright')) ix += 1; ix += core.stick.x; iz += core.stick.y;
    const len = Math.min(1, Math.hypot(ix, iz)); let wx = 0, wz = 0; if (len > 0.08) { const s = Math.sin(st.yaw), c = Math.cos(st.yaw), l = Math.hypot(ix, iz); wx = (ix * c + iz * s) / l; wz = (-ix * s + iz * c) / l; }
    const fast = k.has('shift') || (st.buffs.swim > performance.now()); spd = K.damp(spd, len > 0.08 ? (fast ? 5 : 3.2) * len : 0, 4, dt);
    const wantVy = (k.has(' ') ? 2.6 : 0) - (k.has('c') || k.has('control') ? 2.6 : 0); vy = K.damp(vy, wantVy, 4, dt);
    let nx = st.x + wx * spd * dt, nz = st.z + wz * spd * dt; const g = gen.groundAt(nx, nz, st.y + 0.5); if (g != null && g > st.y - 0.3) { nx = st.x; nz = st.z; }
    st.x = nx; st.z = nz; st.y += vy * dt; const fl = floorAt(st.x, st.z), g2 = gen.groundAt(st.x, st.z, st.y + 0.5); const floor = Math.max(fl, g2 ?? -99) + 0.7; if (st.y < floor) st.y = floor;
    if (st.y > WY - 1.0) { st.y = WY - 1.0; if (k.has(' ')) { upHeld += dt; if (upHeld > 0.25) { upHeld = 0; core.exitExt(); return; } } } else upHeld = 0;
    if (wx || wz) st.face += K.angDiff(st.face, Math.atan2(wx, wz)) * Math.min(1, dt * 6);
    const pl = core.player; pl.root.position.set(st.x, st.y, st.z); pl.root.rotation.y = st.face; pl.update(dt, { speed: spd, swim: true, dive: true });
    // camera
    const head = new THREE.Vector3(st.x, st.y + 0.6, st.z), d = K.clamp(st.dist, 6, 10); const cam = core.persp;
    // keep the full distance even when the water surface caps the camera height: trade height for horizontal distance
    let wy = head.y + Math.sin(st.pitch) * d; wy = Math.min(wy, WY - 0.4); const hd = Math.sqrt(Math.max(1, d * d - (wy - head.y) ** 2));
    const want = new THREE.Vector3(head.x + Math.sin(st.yaw) * hd, wy, head.z + Math.cos(st.yaw) * hd); want.y = Math.max(want.y, floorAt(want.x, want.z) + 0.6);
    cam.position.lerp(want, Math.min(1, dt * 6)); cam.lookAt(head); if (cam.fov !== 58) { cam.fov = 58; cam.updateProjectionMatrix(); }
    dome.position.copy(cam.position); shafts.position.set(Math.round(st.x / 10) * 10, 0, Math.round(st.z / 10) * 10); domeU.t.value = t; shafts.children.forEach((s, i) => { s.material.opacity = 0.05 + Math.sin(t * 0.7 + i) * 0.025; });
    // breath
    breath -= dt * (100 / 50) * (fast ? 1.3 : 1); warnT -= dt;
    if (breath < 30 && warnT <= 0) { warnT = 5; K.alert(core.container, 'AIR LOW · SWIM UP (SPACE)', '', 2.4); game.audio.sfx.beep(true); }
    if (breath <= 0) { K.alert(core.container, 'OUT OF AIR · YOU BOB BACK UP', '', 2.6); core.flash(0.8); st.y = WY - 1.0; core.exitExt(); return; }
    hud.breath.set(breath / 100, `${Math.max(0, Math.round(breath / 2))} s`); hud.log.textContent = `Discoveries ${save.found.length}/${DISC.length} · Pearls ${save.pearls.length}/10`;
    if (Math.random() < dt * 3) { bubbles.emit(st.x, st.y + 1.3, st.z, K.rnd(-0.2, 0.2), 1, K.rnd(-0.2, 0.2), 3); if (Math.random() < 0.15) game.audio.sfx.bubble(); }
    // discoveries + pickups
    if (Math.hypot(st.x - wreckAt.x, st.z - wreckAt.z) < 14) discover('wreck', 'a sunken sailing ship');
    if (Math.hypot(st.x - arch.position.x, st.z - arch.position.z) < 10) discover('arch', 'the sunken arch');
    if (spots.some(s => Math.hypot(st.x - s.x, st.z - s.z) < 8)) discover('reef', 'a coral reef');
    if (!save.chest && Math.hypot(st.x - cx, st.z - cz) < 2 && Math.abs(st.y - chest.position.y) < 2.5) { save.chest = true; persist(); chest.visible = false; discover('treasure', 'the captain\'s treasure'); game.reward(30, 'Sunken treasure · +30 coins', 'TREASURE!'); game.unlock?.('treasure'); }
    for (const c of clams) { const open = Math.sin(t * 0.8 + c.i) > 0.2; c.top.rotation.x = open ? -0.7 : 0; if (!c.taken && open && Math.hypot(st.x - c.x, st.z - c.z) < 1.6 && Math.abs(st.y - c.g.position.y) < 2) { c.taken = true; c.pearl.visible = false; save.pearls.push(c.i); persist(); game.audio.sfx.pickup(); game.reward(3, `Pearl ${save.pearls.length}/10 · +3 coins`); } }
  }
  function afterDive() { // runs after the world step: underwater fog
    const f = core.scene.fog; if (!fogSaved) { fogKeep.copy(f.color); fogSaved = true; } f.color.set('#1F6E86'); f.near = 1; f.far = 60; core.waterU.fogNear.value = 1; core.waterU.fogFar.value = 60;
  }
  function update(dt, t) {
    // sharks always swim (cheap) but only show while diving
    for (const s of sharks) {
      const o = s.o; let tx, tz, ty, sp;
      const d = Math.hypot(st.x - s.x, st.z - s.z) + Math.abs(st.y - s.y) * 0.5;
      s.chasing = diving && d < 16; s.cool -= dt;
      if (s.chasing) { tx = st.x; tz = st.z; ty = st.y; sp = 4.4; if (!s.warned) { s.warned = true; game.audio.sfx.shark(); discover('shark', 'a reef shark (it bites!)'); } }
      else { s.warned = d < 24 && s.warned; s.ph += dt * 0.12; tx = s.cx + Math.cos(s.ph) * s.R; tz = s.cz + Math.sin(s.ph) * s.R; ty = floorAt(s.cx, s.cz) + 4; sp = 2.2; }
      const dx = tx - s.x, dz = tz - s.z, dd = Math.hypot(dx, dz); if (dd > 0.5) { s.x += dx / dd * sp * dt; s.z += dz / dd * sp * dt; } s.y += (ty - s.y) * Math.min(1, dt);
      o.position.set(s.x, s.y, s.z); o.rotation.y += K.angDiff(o.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 3); o.userData.tail.rotation.y = Math.sin(t * (s.chasing ? 9 : 4)) * 0.45; o.userData.body.rotation.y = Math.sin(t * (s.chasing ? 9 : 4) + 1) * 0.06;
      if (s.chasing && d < 2 && s.cool <= 0) { s.cool = 3; breath -= 25; core.shake(0.6); game.audio.sfx.hit(); K.alert(core.container, 'SHARK BITE! −25 AIR · GET AWAY', '', 2); st.x -= Math.sin(o.rotation.y) * -2; st.z -= Math.cos(o.rotation.y) * -2; }
    }
    // surface fin circling off Sunset Beach (clear of Airport & Beach)
    { const a = t * 0.05, bx = 120, bz = 135; surfShark.position.set(bx + Math.cos(a) * 40, WY - 0.9, bz + Math.sin(a) * 25); surfShark.rotation.y = Math.atan2(-Math.sin(a) * 40, Math.cos(a) * 25); surfShark.userData.tail.rotation.y = Math.sin(t * 4) * 0.4; surfShark.visible = core.mode !== 'map' && !diving; }
    // fish
    if (root.visible) { const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1); let k = 0;
      for (const s of schools) { s.ph += dt * s.sp; const cxs = s.x + Math.cos(s.ph) * s.R, czs = s.z + Math.sin(s.ph) * s.R; const yaw = Math.atan2(-Math.sin(s.ph) * s.sp, Math.cos(s.ph) * s.sp); const scared = Math.hypot(st.x - cxs, st.z - czs) < 5 && diving;
        for (let j = 0; j < s.n; j++) { const o = s.off[j]; p.set(cxs + o[0] * (scared ? 2.4 : 1), s.y + o[1] + Math.sin(t * 2 + j) * 0.2, czs + o[2] * (scared ? 2.4 : 1)); q.setFromEuler(new THREE.Euler(0, yaw + Math.sin(t * 8 + j) * 0.15, 0)); mt.compose(p, q, s1); fish.setMatrixAt(k++, mt); } }
      fish.instanceMatrix.needsUpdate = true; kelpU.t.value = t; for (const c of clams) c.pearl.rotation.y = t; glow.material.opacity = 0.3 + Math.sin(t * 3) * 0.2; }
    bubbles.update(dt);
    // hint: dive key while swimming at the surface
    const showHint = core.mode === 'walk' && st.swim && !diving;
    if (showHint && !surfaceHint) surfaceHint = K.keysBar(core.container, [['C', 'dive under water'], ['Space', 'jump out']]);
    if (!showHint && surfaceHint) { surfaceHint.remove(); surfaceHint = null; }
  }
  K.onKeys(core, (k) => { if (k === 'c' && core.mode === 'walk' && st.swim && !diving) startDive(); });
  core.addSystem({ update });
  return { get diving() { return diving; }, startDive, get found() { return save.found.length; }, get pearls() { return save.pearls.length; }, total: DISC.length, wreck: wreckAt };
}
