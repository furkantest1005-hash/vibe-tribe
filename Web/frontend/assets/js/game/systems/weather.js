// Weather for the islands: a schedule shared by every visitor (derived from the clock, not random per
// browser): clear spells, rain, thunderstorms with lightning, a fire event (hold F to spray) and a rare
// tsunami DRILL (warning siren, a wave ring sweeps in, the sea rises for a moment). All game effects.
import * as THREE from 'three';
import * as K from './kit.js';

const SLOT = 4 * 60000;
const hashN = (n) => { const s = Math.sin(n * 91.345 + 7.1) * 43758.5453; return s - Math.floor(s); };
export function weatherAt(ms = Date.now()) {
  const slot = Math.floor(ms / SLOT), r = hashN(slot), into = (ms % SLOT) / SLOT;
  const kind = r < 0.55 ? 'clear' : r < 0.82 ? 'rain' : 'storm';
  const ramp = Math.min(1, into * 8, (1 - into) * 8); // fade in/out at slot edges
  return { kind, k: kind === 'clear' ? 0 : ramp, slot };
}

export function createWeather(core, game) {
  K.style();
  const scene = core.scene, st = core.st, gen = core.gen;
  let forced = null; // { kind, until }
  const cur = { kind: 'clear', k: 0, rain: 0, storm: 0 };

  // ---- rain: line segments in a box that follows the camera
  const N = 2200, rp = new Float32Array(N * 6), seeds = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) seeds.set([(Math.random() - 0.5) * 140, Math.random() * 70, (Math.random() - 0.5) * 140], i * 3);
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#CFE3F5', transparent: true, opacity: 0, depthWrite: false, fog: true }));
  rain.frustumCulled = false; scene.add(rain);
  const splash = K.particles(scene, { n: 500, size: 0.35, color: '#E3F0FA', additive: false, gravity: -9, drag: 0.5 });
  // ---- lightning bolt (jagged line) + flash
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(40 * 3), 3));
  const boltL = new THREE.Line(bg, new THREE.LineBasicMaterial({ color: '#F4F8FF', transparent: true, opacity: 0, fog: false })); boltL.frustumCulled = false; scene.add(boltL);
  let boltT = 0, nextBolt = 6;
  function lightning() {
    const a = Math.random() * 6.28, d = K.rnd(140, 520), x = st.x + Math.cos(a) * d, z = st.z + Math.sin(a) * d, arr = bg.attributes.position.array;
    let px = x, pz = z; for (let i = 0; i < 40; i++) { const y = 320 - i * 8.2; px += K.rnd(-6, 6); pz += K.rnd(-6, 6); arr.set([px, Math.max(0, y), pz], i * 3); } bg.attributes.position.needsUpdate = true;
    boltL.material.opacity = 1; boltT = 0.22; core.flash(0.22); flashHemi = 1;
    setTimeout(() => core.sound('thunder', { pos: [x, 0, z] }), Math.min(4000, d * 6));
  }
  let flashHemi = 0;
  // light/fog modulation that survives the world's own time-of-day updates
  const mod = { sunBase: core.sun.intensity, sunSet: -1, hemiBase: core.hemi.intensity, hemiSet: -1, fogBase: new THREE.Color(), fogSet: new THREE.Color(-1, -1, -1) };
  const grey = new THREE.Color('#8A949E');

  // ---- fire event
  const fireSpots = () => [...(core.gen.extra?.huts || []).map(h => ({ x: h.x, z: h.z, name: 'the beach huts at Coral Bay' })), { x: -165, z: -310, name: 'the diner at Coral Bay' }, { x: 112, z: -322, name: 'the Launch Cape mission building' }];
  let fire = null; const flames = K.particles(scene, { n: 900, size: 2.2, drag: 0.8, gravity: 3 }), smoke = K.particles(scene, { n: 900, size: 6, color: '#55585E', additive: false, drag: 0.3, gravity: 1.2 }), water = K.particles(scene, { n: 600, size: 0.5, color: '#BFE8FF', additive: false, gravity: -9.8, drag: 0.2 });
  const fireLight = new THREE.PointLight('#FF8A3D', 0, 40, 1.6); scene.add(fireLight);
  const flameC = [new THREE.Color('#FFE08A'), new THREE.Color('#FF9A3D'), new THREE.Color('#FF5A2A')];
  function startFire(spot) {
    const sp = spot || fireSpots()[Math.floor(Math.random() * fireSpots().length)]; const y = gen.groundAt(sp.x, sp.z) ?? 0;
    fire = { ...sp, y, hp: 100, t: 0, crackle: 0, hinted: false, sprayed: 0 };
    K.alert(core.container, `🔥 FIRE AT ${sp.name.toUpperCase()} · HOLD F NEAR IT TO PUT IT OUT`, '', 4); game.audio.sfx.siren();
    game.message?.('ISLAND FIRE BRIGADE', `Fire reported at ${sp.name}. Anyone nearby: grab a hose and hold F next to the flames. Reward: 15 coins.`);
  }
  // ---- tsunami drill
  let tsu = null; let waterMesh = null;
  scene.traverse(o => { if (o.material?.uniforms === core.waterU) waterMesh = o; });
  const waveMat = new THREE.MeshBasicMaterial({ color: '#7FC8E8', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const wave = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), waveMat); wave.visible = false; scene.add(wave);
  const foamRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 4, 160), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.85 })); foamRing.rotation.x = Math.PI / 2; foamRing.visible = false; scene.add(foamRing);
  function startTsunami() { tsu = { t: 0, hitDone: false, reward: false }; game.audio.sfx.siren(); K.alert(core.container, '🌊 TSUNAMI DRILL · GET TO HIGH GROUND (ROOFS, HILLS, THE LIGHTHOUSE) IN 40 s', '', 5); game.message?.('ISLAND SAFETY', 'This is a drill. A practice wave will reach the islands in 40 seconds. Climb up high!'); }

  function update(dt, t) {
    // ---- schedule
    const w = forced && Date.now() < forced.until ? { kind: forced.kind, k: 1 } : weatherAt(); if (forced && Date.now() >= forced.until) forced = null;
    const outside = core.mode === 'walk' || core.mode === 'ride' || (core.mode === 'ext' && core.ext?.world);
    const wantR = w.kind === 'clear' ? 0 : w.k, wantS = w.kind === 'storm' ? w.k : 0;
    cur.rain = K.damp(cur.rain, wantR, 0.6, dt); cur.storm = K.damp(cur.storm, wantS, 0.6, dt); cur.kind = w.kind;
    core.setSea?.(Math.min(1, cur.rain * 0.45 + cur.storm), cur.rain);
    // ---- rain lines around the camera
    const cam = core.camera, R = cur.rain * (outside ? 1 : 0);
    rain.visible = R > 0.02 && !core.ext?.under; rain.material.opacity = R * 0.55;
    if (rain.visible) {
      const fall = 38 * dt, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, lean = 0.12 + cur.storm * 0.25;
      const n = Math.floor(N * Math.min(1, 0.25 + R * 0.75));
      for (let i = 0; i < N; i++) { let y = seeds[i * 3 + 1] - fall; if (y < 0) y += 70; seeds[i * 3 + 1] = y; const x = cx + seeds[i * 3], z = cz + seeds[i * 3 + 2], yy = cy - 30 + y; if (i >= n) { rp.fill(-9999, i * 6, i * 6 + 6); continue; } rp.set([x, yy, z, x + lean, yy + 1.1, z], i * 6); }
      rg.attributes.position.needsUpdate = true;
      if (core.mode === 'walk') for (let i = 0; i < R * 8; i++) { const x = st.x + K.rnd(-14, 14), z = st.z + K.rnd(-14, 14), g = gen.groundAt(x, z, st.y + 4); splash.emit(x, (g ?? core.WATER_Y) + 0.05, z, K.rnd(-0.6, 0.6), K.rnd(1, 2.2), K.rnd(-0.6, 0.6), 0.25); }
    }
    splash.update(dt);
    // ---- dim the light and grey the fog while it rains (re-applied on top of the time-of-day values)
    const sun = core.sun, hemi = core.hemi, fog = scene.fog;
    if (Math.abs(sun.intensity - mod.sunSet) > 1e-4) mod.sunBase = sun.intensity; if (Math.abs(hemi.intensity - mod.hemiSet) > 1e-4) mod.hemiBase = hemi.intensity; if (!fog.color.equals(mod.fogSet)) mod.fogBase.copy(fog.color);
    flashHemi = Math.max(0, flashHemi - dt * 5);
    sun.intensity = mod.sunBase * (1 - cur.rain * 0.55 - cur.storm * 0.25); hemi.intensity = mod.hemiBase * (1 - cur.rain * 0.25) + flashHemi * 1.6; fog.color.copy(mod.fogBase).lerp(grey, cur.rain * 0.45);
    mod.sunSet = sun.intensity; mod.hemiSet = hemi.intensity; mod.fogSet.copy(fog.color);
    if (outside && core.mode !== 'map') { fog.far *= 1 - cur.rain * 0.55; fog.near *= 1 - cur.rain * 0.6; core.waterU.fogFar.value = fog.far; core.waterU.fogNear.value = fog.near; }
    // ---- lightning
    if (cur.storm > 0.3 && outside) { nextBolt -= dt; if (nextBolt <= 0) { nextBolt = K.rnd(5, 14) / cur.storm; lightning(); } }
    boltT -= dt; boltL.material.opacity = boltT > 0 ? (Math.random() > 0.3 ? 1 : 0.2) : 0;
    // ---- fire
    const fslot = Math.floor(Date.now() / (9 * 60000)); if (!fire && hashN(fslot * 3.7) < 0.7 && (Date.now() % (9 * 60000)) < 1500 && fireStarted !== fslot) { fireStarted = fslot; startFire(fireSpots()[Math.floor(hashN(fslot) * fireSpots().length)]); }
    if (fire) {
      fire.t += dt; const k = fire.hp / 100, f = fire;
      for (let i = 0; i < 10 * k + 2; i++) flames.emit(f.x + K.rnd(-2.2, 2.2) * k, f.y + 0.5 + Math.random() * 2, f.z + K.rnd(-2.2, 2.2) * k, K.rnd(-0.5, 0.5), K.rnd(2, 5), K.rnd(-0.5, 0.5), K.rnd(0.4, 1), flameC[i % 3]);
      if (Math.random() < 0.5) smoke.emit(f.x + K.rnd(-1, 1), f.y + 4, f.z + K.rnd(-1, 1), K.rnd(-0.5, 0.5) + 0.6, K.rnd(2, 4), K.rnd(-0.5, 0.5), K.rnd(4, 7));
      fireLight.position.set(f.x, f.y + 3, f.z); fireLight.intensity = (2.5 + Math.random() * 1.2) * k;
      f.crackle -= dt; if (f.crackle <= 0) { f.crackle = 1.2; core.sound('crackle', { pos: [f.x, f.y, f.z] }); }
      const d = Math.hypot(st.x - f.x, st.z - f.z);
      if (d < 9 && core.mode === 'walk' && !f.hinted) { f.hinted = true; K.alert(core.container, 'HOLD F TO SPRAY WATER ON THE FLAMES', 'info', 2.4); }
      if (d < 9 && core.mode === 'walk' && core.keys.has('f')) {
        f.hp -= dt * 22; f.sprayed += dt; const pl = core.player; if (!pl.emoting) pl.emote('spray', 0.6); const face = Math.atan2(f.x - st.x, f.z - st.z); st.face = face; pl.root.rotation.y = face;
        for (let i = 0; i < 6; i++) { const sp = K.rnd(8, 11); water.emit(st.x + Math.sin(face) * 0.6, st.y + 1.3, st.z + Math.cos(face) * 0.6, Math.sin(face) * sp + K.rnd(-0.8, 0.8), K.rnd(2, 4), Math.cos(face) * sp + K.rnd(-0.8, 0.8), 1); }
        if (Math.random() < dt * 3) game.audio.sfx.sizzle();
      } else f.hp = Math.min(100, f.hp + dt * 1.5);
      if (f.hp <= 0) { fire = null; fireLight.intensity = 0; K.alert(core.container, 'FIRE OUT! THE ISLANDERS CHEER', 'good', 3); game.reward(15, 'Firefighter · +15 coins', 'FIRE OUT'); game.unlock?.('firefighter'); }
      else if (f.t > 240) { fire = null; fireLight.intensity = 0; K.alert(core.container, 'The fire brigade put the fire out.', 'info', 2.5); }
    }
    flames.update(dt); smoke.update(dt); water.update(dt);
    // ---- tsunami drill (rare, shared schedule)
    const tslot = Math.floor(Date.now() / (25 * 60000)); if (!tsu && hashN(tslot * 5.3) < 0.5 && (Date.now() % (25 * 60000)) < 1500 && tsuStarted !== tslot) { tsuStarted = tslot; startTsunami(); }
    if (tsu) {
      tsu.t += dt; const T = tsu.t;
      if (T > 20 && T < 75) { const r = Math.max(4, 1400 - (T - 20) * 36); wave.visible = foamRing.visible = true; wave.scale.set(r, 7, r); wave.position.set(0, core.WATER_Y + 1.6 + (r < 400 ? -2 + r / 200 : 0), 0); foamRing.scale.setScalar(r); foamRing.position.y = wave.position.y + 3.5; waveMat.opacity = 0.55 * Math.min(1, r / 200);
        const pd = Math.hypot(st.x, st.z); if (!tsu.hitDone && r < pd + 6 && core.mode === 'walk') { tsu.hitDone = true; if (st.y > 5) { game.reward(10, 'Safe on high ground · +10 coins', 'DRILL PASSED'); game.unlock?.('highground'); } else { K.alert(core.container, 'THE PRACTICE WAVE CAUGHT YOU · NEXT TIME CLIMB HIGHER', '', 3); core.shake(1); game.audio.sfx.splash(); } } }
      else { wave.visible = foamRing.visible = false; }
      if (waterMesh) waterMesh.position.y = core.WATER_Y;
      if (T > 40 && T < 41) core.shake(0.4);
      if (T > 100) { tsu = null; if (waterMesh) waterMesh.position.y = core.WATER_Y; }
    } else if (waterMesh && waterMesh.position.y !== core.WATER_Y) {
      waterMesh.position.y = core.WATER_Y;
    }
  }
  let fireStarted = -1, tsuStarted = -1;
  core.addSystem({ update });
  return {
    get state() { return { ...cur, fire: fire ? { x: fire.x, z: fire.z, name: fire.name, hp: fire.hp } : null, tsunami: !!tsu }; },
    ambience: () => ({ rain: Math.max(cur.rain * 0.8, cur.storm) * (core.mode === 'inside' ? 0.3 : 1) }),
    force(kind, minutes = 3) { forced = { kind, until: Date.now() + minutes * 60000 }; },
    startFire, startTsunami, lightning,
  };
}
