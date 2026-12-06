// TRIBE-1 space programme (web version, three.js). Not a physics simulation: distances, speeds and
// gravity are game values. Flow: launch from Launch Cape (in the island scene) → orbit flight with the
// orbiter (own scene: Earth, Moon, Saturn + rings, Neptune) → land on a body (own surface scene, spacesuit
// with O2 + suit HUD) → missions, alien quests, side quests → fly home and land back on the Cape.
import * as THREE from 'three';
import { M, G, mesh, boxB, cyl } from '../toon.js';
import { createCharacter, ROLE_LOOKS } from '../character.js';
import * as K from './kit.js';
import * as A from './space-art.js';

const KEY = 'vt.space.v1';
export const MISSIONS = [
  { id: 'm1', body: 'moon', kind: 'main', title: 'Regolith run', goal: 'Collect 6 glowing moon samples', need: 6, reward: 30 },
  { id: 'm2', body: 'moon', kind: 'alien', title: 'Signal in the crater', goal: 'Take the alien beacon from the crashed saucer, then beat the 4 saucers that come for it in lunar orbit', need: 5, reward: 45 },
  { id: 'm3', body: 'moon', kind: 'side', title: 'Flag on the ridge', goal: 'Plant the Tribe flag on the crater ridge (F at the marker)', need: 1, reward: 15 },
  { id: 's1', body: 'saturn', kind: 'main', title: 'Fix the ring relay', goal: 'Repair 3 antennas on Ring Station Halo (F)', need: 3, reward: 40 },
  { id: 's2', body: 'saturn', kind: 'alien', title: 'The ring trader', goal: 'Bring Zib the trader 5 ice crystals from the station edges', need: 5, reward: 35 },
  { id: 's3', body: 'saturn', kind: 'side', title: 'Ring racer', goal: 'Fly the orbiter through 8 gates near Saturn within 75 s', need: 8, reward: 30 },
  { id: 'n1', body: 'neptune', kind: 'main', title: 'Storm crystals', goal: 'Collect 4 storm crystals on the cloud platform', need: 4, reward: 40 },
  { id: 'n2', body: 'neptune', kind: 'alien', title: 'Drone uprising', goal: 'Shut down 5 alien drones (click or R to fire)', need: 5, reward: 45 },
  { id: 'n3', body: 'neptune', kind: 'side', title: 'Deep blue photo', goal: 'Take a photo at the lookout right after a lightning flash (F)', need: 1, reward: 20 },
];
const BODIES = [
  { id: 'earth', name: 'EARTH', kind: 0, r: 400, pos: new THREE.Vector3(0, 0, 0), land: 'Return to Launch Cape' },
  { id: 'moon', name: 'MOON', kind: 1, r: 110, pos: new THREE.Vector3(2400, 350, -1700), land: 'Land at Crater Base' },
  { id: 'saturn', name: 'SATURN', kind: 2, r: 1100, pos: new THREE.Vector3(-7000, 900, -13000), land: 'Dock at Ring Station Halo' },
  { id: 'neptune', name: 'NEPTUNE', kind: 3, r: 600, pos: new THREE.Vector3(11000, -700, -16000), land: 'Land on Cloud Platform Deep Blue' },
];
const SUN = new THREE.Vector3(1, 0.25, 0.55).normalize();

// tiny 2D value noise for terrain
const hh = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, z) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz); const a = hh(ix, iz), b = hh(ix + 1, iz), c = hh(ix, iz + 1), d = hh(ix + 1, iz + 1); return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz; };
const fbm2 = (x, z, o = 5) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * vn(x, z); x = x * 2.03 + 5.2; z = z * 2.03 + 1.3; a *= 0.5; } return s; };
const segDist = (p, a, b) => { const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1); return p.distanceTo(a.clone().addScaledVector(ab, t)); };

export function createSpace(core, game) {
  K.style();
  const st = core.st, extra = core.gen.extra || {};
  const save = (() => { try { return { m: {}, kills: 0, double: false, visits: [], ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { m: {}, kills: 0, double: false, visits: [] }; } })();
  const persist = () => localStorage.setItem(KEY, JSON.stringify(save));
  const ms = (id) => (save.m[id] ??= { n: 0, done: false });
  function progress(id, by = 1, key = null) {
    const q = MISSIONS.find(x => x.id === id), s = ms(id); if (s.done) return;
    if (key) { s.keys ??= []; if (s.keys.includes(key)) return; s.keys.push(key); }
    s.n = Math.min(q.need, s.n + by); persist(); paintPanel();
    if (s.n >= q.need) { s.done = true; persist(); game.reward(q.reward, `${q.title} · +${q.reward} coins`, 'MISSION COMPLETE'); game.audio.sfx.treasure(); if (MISSIONS.every(x => ms(x.id).done)) game.unlock?.('spacefarer'); paintPanel(); }
    else K.alert(core.container, `${q.title}: ${s.n}/${q.need}`, 'good', 1.6);
  }

  // ------------------------------------------------------------------ shared HUD
  let hud = null;
  function buildHud(kind) {
    clearHud(); keysKey = ''; const root = K.el('div', 'sx-hud'); root.style.cssText = 'left:14px;top:118px'; core.container.append(root);
    hud = { root, kind };
    if (kind === 'orbit') { hud.hull = K.meter(root, 'HULL'); hud.shield = K.meter(root, 'SHIELD'); hud.speed = K.meter(root, 'SPEED'); hud.weap = K.el('div', 'sx-meter', ''); root.append(hud.weap); hud.ret = K.el('div', 'sx-reticle'); core.container.append(hud.ret); hud.radar = K.el('canvas', 'sx-radar'); hud.radar.width = hud.radar.height = 300; core.container.append(hud.radar);
      hud.labels = BODIES.map(b => { const l = K.el('div', 'sx-hud', ''); l.style.cssText = 'font:800 11px system-ui;letter-spacing:.12em;padding:3px 7px;border-radius:6px;background:#0008;border:1px solid #7EE8FF55;white-space:nowrap'; core.container.append(l); return l; }); }
    if (kind === 'surface') { hud.o2 = K.meter(root, 'O₂'); hud.suit = K.meter(root, 'SUIT'); hud.tag = K.el('div', 'sx-meter', ''); hud.tag.style.minWidth = '0'; root.append(hud.tag); }
    if (kind === 'launch') { hud.cine = K.el('div', 'sx-cine on'); core.container.append(hud.cine); hud.big = K.el('div', 'sx-big', ''); core.container.append(hud.big); }
    hud.keys = null; setKeys(kind);
    hud.panel = K.el('div', 'sx-panel'); core.container.append(hud.panel); paintPanel();
  }
  function clearHud() { if (!hud) return; hud.root.remove(); hud.ret?.remove(); hud.radar?.remove(); hud.labels?.forEach(l => l.remove()); hud.cine?.remove(); hud.big?.remove(); hud.keys?.remove(); hud.panel?.remove(); hud = null; }
  let keysKey = '';
  function setKeys(kind, extraKeys = []) {
    const base = kind === 'orbit' ? [['W/S', 'throttle'], ['A/D', 'turn'], ['drag', 'steer'], ['Q/E', 'roll'], ['Shift', 'boost'], ['Space', 'fire'], ['G', 'weapon'], ['1–4', 'warp'], ['V', 'camera']]
      : kind === 'surface' ? [['WASD', 'walk'], ['Space', 'jump'], ['click/R', 'blaster'], ['E', 'talk'], ['F', 'use']]
      : kind === 'launch' ? [['Esc', 'skip to orbit']] : [];
    const all = [...extraKeys, ...base], k = JSON.stringify(all); if (k === keysKey && hud?.keys) return; keysKey = k; hud?.keys?.remove(); if (hud) hud.keys = K.keysBar(core.container, all);
  }
  function paintPanel() {
    if (!hud?.panel) return; const near = (phase === 'surface' || phase === 'landing' || phase === 'takeoff') ? surfBody : nearestBody()?.id;
    const list = MISSIONS.filter(q => q.body === near); const show = list.length ? list : MISSIONS.filter(q => !ms(q.id).done).slice(0, 4);
    const tag = { main: '★', alien: '👽', side: '◆' };
    hud.panel.innerHTML = `<h4>${list.length ? `${near.toUpperCase()} MISSIONS` : 'SPACE MISSIONS'} · ${MISSIONS.filter(q => ms(q.id).done).length}/${MISSIONS.length}</h4><ol>${show.map(q => { const s = ms(q.id); return `<li class="${s.done ? 'done' : ''}"><b>${tag[q.kind]} ${q.title}</b> ${q.need > 1 ? `· ${s.n}/${q.need}` : s.done ? '· ✓' : ''}<br><small style="opacity:.75">${q.goal}</small></li>`; }).join('')}</ol>
      <div style="margin-top:6px;opacity:.6;font-size:11px">Web version · game physics, not real orbital mechanics</div>`;
  }

  // ------------------------------------------------------------------ space scene
  let S = null, cam = null, bodies = null, ship = null, stars, mw, sun, dust, lines, stage = null, gates = [];
  function buildSpace() {
    if (S) return; S = new THREE.Scene(); S.background = new THREE.Color('#010208');
    cam = new THREE.PerspectiveCamera(62, 1, 0.8, 150000);
    stars = A.starfield(); mw = A.milkyWay(); sun = A.sunSprite(); S.add(mw, stars, sun);
    const dl = new THREE.DirectionalLight('#FFF4E0', 3.2); dl.position.copy(SUN).multiplyScalar(1000); S.add(dl, dl.target); S.add(new THREE.HemisphereLight('#3A4A7A', '#05060A', 0.5));
    bodies = BODIES.map(b => { const o = A.makeBody(b.kind, b.r); o.position.copy(b.pos); S.add(o); A.setSun(o, SUN); return { ...b, obj: o }; });
    ship = A.makeShip(); S.add(ship);
    // space dust + speed lines around the camera
    { const n = 600, pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = (Math.random() - 0.5) * 400; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dust = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.7, color: '#9FB4D8', transparent: true, opacity: 0.7, depthWrite: false, map: K.dotTex() })); dust.frustumCulled = false; S.add(dust); }
    { const n = 260, pos = new Float32Array(n * 6), seed = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 12 + Math.random() * 120; seed.set([Math.cos(a) * r, Math.sin(a) * r, Math.random() * 600], i * 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#BFE8FF', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); lines.userData.seed = seed; lines.frustumCulled = false; S.add(lines); }
    // ring racer gates near Saturn
    const sat = BODIES[2]; const base = sat.pos.clone().add(new THREE.Vector3(1500, 300, 2600));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 1.4; const p = base.clone().add(new THREE.Vector3(Math.sin(a) * 700, Math.sin(i * 1.3) * 90, -Math.cos(a) * 700 + 700)); const g = new THREE.Mesh(new THREE.TorusGeometry(22, 1.6, 8, 40), M(i === 0 ? '#7EE04A' : '#F2C06B', { glow: true })); g.position.copy(p); const nx = Math.cos(a), nz = Math.sin(a); g.lookAt(p.x + nx, p.y, p.z + nz); S.add(g); gates.push(g); }
    bolts.scene = S; saucers.scene = S; fx = K.particles(S, { n: 1600, size: 3, drag: 0.6 });
  }
  let fx = null;
  const bolts = { list: [], scene: null }, saucers = { list: [], scene: null };
  const nearestBody = () => { if (!bodies) return null; const p = ship?.position || new THREE.Vector3(); let best = null, bd = Infinity; for (const b of bodies) { const d = p.distanceTo(b.pos) - b.r; if (d < bd) { bd = d; best = b; } } return best; };

  // ------------------------------------------------------------------ state
  let phase = 'idle', T = 0, ctl = null;
  const flight = { spd: 30, yawV: 0, pitchV: 0, roll: 0, hull: 100, shield: 100, lastHit: 0, fireT: 0, gun: 0, camMode: 0, q: new THREE.Quaternion(), warp: null, race: null, spawnT: 5 };
  const fwd = new THREE.Vector3(), upv = new THREE.Vector3(), right = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

  // ================================================================== LAUNCH (island scene)
  const R = extra.rocket; let lcam = null, launchFx = null, smoke = null, boosterFall = [];
  function launch() {
    if (!R) return false; if (phase !== 'idle') return false;
    st.x = R.pad.x + 11; st.z = R.pad.z + 10; st.y = (core.gen.groundAt(st.x, st.z, 3) ?? 2);
    lcam = new THREE.PerspectiveCamera(50, core.persp.aspect, 0.3, 4000);
    smoke ??= K.particles(core.scene, { n: 2600, size: 9, color: '#C9C6C0', additive: false, drag: 0.35, gravity: 0.6 });
    launchFx ??= K.particles(core.scene, { n: 900, size: 2.2, drag: 1.2 });
    phase = 'launch'; T = 0; lastBeep = -1; boosterFall = [];
    ctl = makeCtl(); core.enterExt(ctl); core.setPlayerVisible(false); buildHud('launch'); game.onLaunch?.();
    return true;
  }
  let lastBeep = -1;
  function stepLaunch(dt) {
    T += dt; const r = R.obj, home = R.home; lcam.aspect = core.persp.aspect; lcam.updateProjectionMatrix();
    const sec = Math.floor(T);
    if (T < 10 && sec !== lastBeep) { lastBeep = sec; game.audio.sfx.beep(sec === 9); hud.big.textContent = String(10 - sec); hud.big.style.opacity = '1'; }
    if (T >= 10 && T < 12) { hud.big.textContent = 'LIFTOFF'; } else if (T >= 12) hud.big.style.opacity = '0';
    if (T >= 7 && !r.userData.lit) { r.userData.lit = true; game.audio.sfx.ignition(); r.userData.flames.forEach(f => { f.visible = true; f.scale.setScalar(0.2); }); }
    const burn = T < 7 ? 0 : Math.min(1, (T - 7) / 3);
    r.userData.flames.forEach((f, i) => { const k = burn * (0.85 + Math.random() * 0.3); f.scale.set(0.6 + k * 0.5, 0.3 + k * (1.2 + Math.random() * 0.35), 0.6 + k * 0.5); });
    // gantry: the crew arm swings away before ignition
    if (R.gantry) { const arm = R.gantry.children.find(c => c.isGroup && c.position.y > 30); if (arm) arm.rotation.y = -Math.min(1, Math.max(0, (T - 2) / 4)) * 1.4; }
    const up = T < 10 ? 0 : 1.15 * Math.pow(T - 10, 2.55);
    r.position.set(home.x + (T > 10 ? Math.pow(Math.max(0, T - 13), 2) * 0.35 : 0), home.y + up, home.z);
    r.rotation.z = T > 13 ? -Math.min(0.32, (T - 13) * 0.03) : 0;
    if (T > 10) { r.rotation.x = Math.sin(T * 30) * 0.002; }
    // smoke + sparks at the base
    const base = tmp.set(r.position.x, r.position.y + 0.5, r.position.z);
    if (burn > 0) { const n = Math.round((T < 14 ? 26 : 10) * burn * dt * 60 / 2); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = T < 11 ? K.rnd(10, 30) : K.rnd(2, 6); smoke.emit(base.x + Math.cos(a) * 3, Math.max(home.y + 0.5, base.y - K.rnd(0, 3)), base.z + Math.sin(a) * 3, Math.cos(a) * sp, K.rnd(0, 6) - (T < 11 ? 0 : 4), Math.sin(a) * sp, K.rnd(6, 14)); }
      for (let i = 0; i < 6; i++) launchFx.emit(base.x + K.rnd(-2, 2), base.y - 2, base.z + K.rnd(-2, 2), K.rnd(-8, 8), -K.rnd(20, 50), K.rnd(-8, 8), K.rnd(0.3, 0.7), new THREE.Color(K.rnd(0, 1) > 0.5 ? '#FFD36B' : '#FF8A3D')); }
    if (T >= 7) core.shake(T < 10 ? 0.25 + burn * 0.4 : Math.max(0.15, 1.1 - (T - 10) * 0.08));
    // booster separation
    if (T >= 19 && !r.userData.sep) { r.userData.sep = true; r.updateMatrixWorld(); for (const b of r.userData.boosters) { const wp = new THREE.Vector3(), wq = new THREE.Quaternion(); b.getWorldPosition(wp); b.getWorldQuaternion(wq); boosterFall.push({ b, parent: b.parent, pos: b.position.clone(), rot: b.rotation.clone() }); core.scene.add(b); b.position.copy(wp); b.quaternion.copy(wq); b.userData.v = wp.clone().sub(r.position).setY(0).normalize().multiplyScalar(8).setY(-4); b.userData.spin = K.rnd(-1, 1); } game.audio.sfx.at?.('explode', 200, 0); }
    for (const f of boosterFall) { f.b.userData.v.y -= 9.8 * dt; f.b.position.addScaledVector(f.b.userData.v, dt); f.b.rotation.x += f.b.userData.spin * dt; f.b.rotation.z += dt * 0.6; }
    // cameras: wide → engines → ground tracking → chase
    const look = tmp2;
    if (T < 6) { lcam.position.set(home.x - 70 + T * 3, home.y + 10 + T, home.z + 75 - T * 2); look.set(home.x, home.y + 24, home.z); lcam.fov = 42; }
    else if (T < 10.5) { lcam.position.set(home.x + 15, home.y + 2.5, home.z + 15 - (T - 6) * 0.5); look.set(home.x, home.y + 6 + (T - 6) * 0.6, home.z); lcam.fov = 55; }
    else if (T < 14.5) { lcam.position.set(home.x + 40, home.y + 1.5, home.z + 46); look.copy(r.position).setY(r.position.y + 22); lcam.fov = 46; }
    else { lcam.position.set(r.position.x + 26, r.position.y - 34 - (T - 14.5) * 2, r.position.z + 34); look.copy(r.position).setY(r.position.y + 16); lcam.fov = 60; }
    lcam.updateProjectionMatrix(); lcam.lookAt(look);
    if (T > 22.5) { core.flash(1.6); toOrbit(true); }
  }
  function resetRocket() {
    if (!R) return; const r = R.obj; r.position.copy(R.home); r.rotation.set(0, 0, 0); r.userData.lit = false; r.userData.sep = false; r.userData.flames.forEach(f => { f.visible = false; });
    for (const f of boosterFall) { f.parent.add(f.b); f.b.position.copy(f.pos); f.b.rotation.copy(f.rot); } boosterFall = [];
    if (R.gantry) { const arm = R.gantry.children.find(c => c.isGroup && c.position.y > 30); if (arm) arm.rotation.y = 0; }
  }

  // ================================================================== ORBIT
  function toOrbit(fromLaunch, at = null) {
    buildSpace(); resetRocket();
    phase = 'orbit'; T = 0; flight.warp = null; buildHud('orbit');
    if (at) { const b = bodies.find(x => x.id === at); const dir = (flight.lastPos && flight.lastBody === at ? flight.lastPos.clone().sub(b.pos) : new THREE.Vector3(0.3, 0.5, 1)).normalize(); ship.position.copy(b.pos).addScaledVector(dir, b.r * 1.8); ship.lookAt(ship.position.clone().addScaledVector(dir, 10)); flight.spd = 25; }
    else { ship.position.set(-120, 380, 700); ship.lookAt(BODIES[1].pos); flight.spd = 30; }
    flight.q.copy(ship.quaternion);
    if (fromLaunch) { // spent stage drifting away after separation
      stage = new THREE.Group(); stage.add(cyl(3, 3, 14, '#F4F1EA', 0, -7, 0, { seg: 24 }), cyl(3.05, 3.05, 0.6, '#E8B44C', 0, 6.4, 0, { seg: 24 })); stage.add(mesh(G.cone(2.4, 6, 14), M('#FFB648', { glow: true, transparent: true, opacity: 0.6 }), 0, -10, 0, { rx: Math.PI, noOutline: true }));
      stage.position.copy(ship.position).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion), 18); stage.quaternion.copy(ship.quaternion); stage.rotateX(-Math.PI / 2); S.add(stage); stage.userData.v = new THREE.Vector3(0, 0, -6).applyQuaternion(ship.quaternion);
      K.alert(core.container, 'STAGE SEPARATION · ORBITER FREE', 'info', 2.6); game.audio.sfx.at?.('explode', 60, 0);
      if (!save.visits.includes('orbit')) { save.visits.push('orbit'); persist(); game.unlock?.('astronaut'); }
    }
    paintPanel();
  }
  function onDrag(dx, dy) {
    if (phase === 'orbit') { flight.yawV -= dx * 0.0035; flight.pitchV -= dy * 0.0035; }
    else if (phase === 'surface') { st.yaw -= dx * 0.006; st.pitch = K.clamp(st.pitch + dy * 0.004, -0.2, 1.3); }
  }
  const WEAPONS = [
    { id: 'laser', name: 'QUAD PULSE LASERS', cd: 0.14, speed: 780, dmg: 1, col: '#7EE8FF' },
    { id: 'plasma', name: 'HEAVY PLASMA SPREAD', cd: 0.34, speed: 560, dmg: 2, col: '#FFB648' },
    { id: 'missile', name: 'SEEKER MISSILES', cd: 0.55, speed: 430, dmg: 3, col: '#FF5A8A' },
  ];
  let weapIdx = 0;
  function cycleWeapon() { weapIdx = (weapIdx + 1) % WEAPONS.length; K.alert(core.container, `WEAPON · ${WEAPONS[weapIdx].name}`, 'info', 1.2); game.audio.sfx.tick?.(); }
  function fire() {
    if (flight.fireT > 0) return;
    const w = WEAPONS[weapIdx];
    flight.fireT = save.double && weapIdx === 0 ? w.cd * 0.65 : w.cd;
    if (w.id === 'laser') {
      const guns = ship.userData.guns;
      const pair = flight.gun++ % 2 ? [0, 1] : [2, 3];
      const shots = save.double ? [0, 1, 2, 3] : pair;
      for (const gi of shots) {
        const p = guns[gi % guns.length].clone().applyMatrix4(ship.matrixWorld);
        fx.emit(p.x, p.y, p.z, 0, 0, 0, 0.22, new THREE.Color('#7EE8FF'));
        spawnBolt(p, fwd.clone().multiplyScalar(w.speed + flight.spd), false, w.dmg, 'laser');
      }
      game.audio.sfx.laser(save.double ? 1.2 : 1);
    } else if (w.id === 'plasma') {
      const guns = ship.userData.guns;
      for (const gi of [0, 1]) {
        const p = guns[gi].clone().applyMatrix4(ship.matrixWorld);
        for (const spr of [-0.03, 0, 0.03]) {
          const dir = fwd.clone().addScaledVector(upv, spr * 0.4).add(new THREE.Vector3().crossVectors(fwd, upv).multiplyScalar(spr)).normalize();
          spawnBolt(p, dir.multiplyScalar(w.speed + flight.spd), false, w.dmg, 'plasma');
        }
      }
      game.audio.sfx.laser(0.7); core.shake(0.12);
    } else {
      const bays = ship.userData.bays || ship.userData.guns;
      const p = bays[flight.gun++ % bays.length].clone().applyMatrix4(ship.matrixWorld);
      let target = null, bestD = 1200;
      for (const s of saucers.list) { const d = s.o.position.distanceTo(ship.position); if (d < bestD) { bestD = d; target = s; } }
      spawnBolt(p, fwd.clone().multiplyScalar(w.speed + flight.spd), false, w.dmg, 'missile', target);
      game.audio.sfx.thrust?.();
    }
  }
  function spawnBolt(p, v, enemy, dmg = 1, kind = 'laser', target = null) {
    const b = enemy ? A.bolt('#FF4B6E') : kind === 'plasma' ? A.plasmaOrb('#FFB648') : kind === 'missile' ? A.missileMesh() : A.bolt('#7EE8FF');
    b.position.copy(p); b.lookAt(p.clone().add(v)); S.add(b);
    bolts.list.push({ o: b, v, life: kind === 'missile' ? 4.2 : 2.2, enemy, dmg, kind, target, prev: p.clone() });
  }
  function spawnSaucers(n, tag, near) {
    for (let i = 0; i < n; i++) { const s = A.makeSaucer(['#7EE04A', '#FF5A8A', '#5AC8FF'][i % 3]); const a = Math.random() * 6.28; s.position.copy(near).add(new THREE.Vector3(Math.cos(a) * 400, K.rnd(-80, 120), Math.sin(a) * 400)); S.add(s); saucers.list.push({ o: s, hp: 3, tag, t: Math.random() * 10, fire: K.rnd(2, 4), orbit: K.rnd(55, 110), ph: Math.random() * 6.28 }); }
    K.alert(core.container, tag === 'm2' ? 'ALIEN SAUCERS FOLLOWED THE BEACON SIGNAL!' : 'ALIEN SAUCERS INBOUND', '', 2.8); game.audio.sfx.alarm();
  }
  function shipHit(dmg) {
    flight.lastHit = T; core.shake(0.5); game.audio.sfx.hit();
    if (flight.shield > 0) { flight.shield = Math.max(0, flight.shield - dmg * 1.4); } else flight.hull = Math.max(0, flight.hull - dmg);
    if (flight.hull <= 0) { K.alert(core.container, 'HULL BREACH · EMERGENCY RECALL TO EARTH ORBIT', '', 3.2); game.audio.sfx.alarm(); flight.hull = 60; flight.shield = 0; for (const s of saucers.list) S.remove(s.o); saucers.list = []; startWarp('earth', true); }
  }
  function startWarp(id, forced = false) {
    if (flight.warp) return; const b = bodies.find(x => x.id === id); if (!b) return;
    const near = nearestBody(); if (!forced && near?.id === id && ship.position.distanceTo(b.pos) < b.r * 4) { K.alert(core.container, `Already at ${b.name}`, 'info', 1.4); return; }
    const from = ship.position.clone(), dir = from.clone().sub(b.pos).normalize(); const to = b.pos.clone().addScaledVector(dir, b.r * 2.6).add(new THREE.Vector3(0, b.r * 0.35, 0));
    flight.warp = { t: 0, from, to, b, q0: ship.quaternion.clone() }; game.audio.sfx.hyper(); K.alert(core.container, `WARP · ${b.name}`, 'info', 3);
    if (flight.race) { flight.race = null; }
  }
  function stepOrbit(dt) {
    T += dt; cam.aspect = core.persp.aspect;
    const k = core.keys, boost = k.has('shift');
    // ---- warp
    if (flight.warp) {
      const W = flight.warp; W.t += dt; const u = THREE.MathUtils.smootherstep(K.clamp((W.t - 1.3) / 2.2, 0, 1), 0, 1);
      ship.position.lerpVectors(W.from, W.to, u);
      const look = new THREE.Matrix4().lookAt(ship.position, W.b.pos, new THREE.Vector3(0, 1, 0)); const qt = new THREE.Quaternion().setFromRotationMatrix(look); qt.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
      ship.quaternion.slerpQuaternions(W.q0, qt, K.clamp(W.t / 1.2, 0, 1));
      flight.spd = W.t < 1.3 ? 30 + W.t * 100 : W.t < 3.5 ? 3000 : 40; core.shake(W.t < 3.5 ? 0.25 : 0);
      if (W.t > 3.5 && !W.flashed) { W.flashed = true; core.flash(0.8); }
      if (W.t > 3.9) { flight.warp = null; flight.spd = 30; flight.q.copy(ship.quaternion); if (!save.visits.includes(W.b.id)) { save.visits.push(W.b.id); persist(); game.reward(5, `First visit: ${W.b.name} · +5 coins`, 'NEW WORLD'); } paintPanel(); }
    } else {
      // ---- steering + throttle
      const yawIn = (k.has('a') || k.has('arrowleft') ? 1 : 0) - (k.has('d') || k.has('arrowright') ? 1 : 0);
      const pitchIn = (k.has('arrowdown') ? 1 : 0) - (k.has('arrowup') ? 1 : 0);
      const rollIn = (k.has('q') ? 1 : 0) - (k.has('e') ? 1 : 0);
      flight.yawV += yawIn * 1.6 * dt; flight.pitchV += pitchIn * 1.4 * dt; flight.roll = K.damp(flight.roll, rollIn * 1.6 - yawIn * 0.5, 4, dt);
      const q = ship.quaternion; q.multiply(tmpQ.setFromAxisAngle(Y, flight.yawV * dt * 4)); q.multiply(tmpQ.setFromAxisAngle(X, flight.pitchV * dt * 4)); q.multiply(tmpQ.setFromAxisAngle(Z, rollIn * 1.4 * dt)); q.normalize();
      flight.yawV *= Math.exp(-dt * 5); flight.pitchV *= Math.exp(-dt * 5);
      const want = k.has('w') ? (boost ? 260 : 95) : k.has('s') ? -10 : Math.min(flight.spd, 95);
      flight.spd = K.damp(flight.spd, want, k.has('w') || k.has('s') ? 1.2 : 0.4, dt);
      if ((k.has(' ') || mouseFire) && !flight.warp) fire();
    }
    flight.fireT -= dt;
    ship.updateMatrixWorld(); fwd.set(0, 0, 1).applyQuaternion(ship.quaternion); upv.set(0, 1, 0).applyQuaternion(ship.quaternion);
    if (!flight.warp) ship.position.addScaledVector(fwd, flight.spd * dt);
    ship.userData.body.rotation.z = K.damp(ship.userData.body.rotation.z, -flight.roll * 0.35, 5, dt);
    const thr = K.clamp(flight.spd / 95, 0.15, 2.4); ship.userData.flames.forEach(f => f.scale.set(1, 1, thr * (0.85 + Math.random() * 0.3)));
    ship.userData.nav.forEach((n, i) => { n.visible = Math.sin(T * 6 + i * 3) > 0; });
    // collision with bodies
    for (const b of bodies) { const d = ship.position.distanceTo(b.pos); if (d < b.r + 10) { const n = ship.position.clone().sub(b.pos).normalize(); ship.position.copy(b.pos).addScaledVector(n, b.r + 12); flight.spd = 10; shipHit(10); K.alert(core.container, `TOO CLOSE TO ${b.name} · PULL UP`, '', 1.8); } }
    // shield regen
    if (T - flight.lastHit > 3) flight.shield = Math.min(100, flight.shield + 9 * dt);
    flight.lastPos = ship.position.clone(); flight.lastBody = nearestBody()?.id;
    // stage drift
    if (stage) { stage.position.addScaledVector(stage.userData.v, dt); stage.rotation.x += dt * 0.15; stage.rotation.z += dt * 0.08; if (T > 30) { S.remove(stage); stage = null; } }
    // ---- bolts & homing missiles
    for (let i = bolts.list.length - 1; i >= 0; i--) {
      const b = bolts.list[i]; b.prev.copy(b.o.position);
      if (b.kind === 'missile' && b.target && saucers.list.includes(b.target)) {
        const sp = b.v.length(), want = b.target.o.position.clone().sub(b.o.position).normalize().multiplyScalar(sp);
        b.v.lerp(want, Math.min(1, dt * 4.5)).normalize().multiplyScalar(sp);
        b.o.lookAt(b.o.position.clone().add(b.v));
        fx.emit(b.o.position.x, b.o.position.y, b.o.position.z, 0, 0, 0, 0.35, new THREE.Color('#E8EEF6'));
      }
      b.o.position.addScaledVector(b.v, dt); b.life -= dt; let hit = false;
      const rHit = b.kind === 'plasma' ? 7.5 : b.kind === 'missile' ? 8.5 : 6;
      if (!b.enemy) for (const s of saucers.list) { if (segDist(s.o.position, b.prev, b.o.position) < rHit) { hit = true; s.hp -= (b.dmg || 1); fx.emit(b.o.position.x, b.o.position.y, b.o.position.z, 0, 0, 0, b.kind === 'missile' ? 0.7 : 0.3, new THREE.Color(b.kind === 'plasma' ? '#FFB648' : '#BFF4FF')); game.audio.sfx.zap(); if (s.hp <= 0) killSaucer(s); break; } }
      else if (segDist(ship.position, b.prev, b.o.position) < 4.5) { hit = true; shipHit(7); }
      if (!hit) for (const bd of bodies) if (b.o.position.distanceTo(bd.pos) < bd.r) { hit = true; break; }
      if (hit || b.life <= 0) { S.remove(b.o); bolts.list.splice(i, 1); }
    }
    // ---- saucers
    for (const s of saucers.list) {
      s.t += dt; s.ph += dt * 0.6; const o = s.o; o.userData.spin.rotation.y += dt * 2.4; o.userData.lights.forEach((l, i) => { l.visible = Math.sin(T * 8 + i) > -0.3; });
      const goal = tmp.copy(ship.position).add(tmp2.set(Math.cos(s.ph) * s.orbit, Math.sin(s.ph * 1.7) * 30, Math.sin(s.ph) * s.orbit));
      const dv = goal.sub(o.position); const dl = dv.length(); if (dl > 1) o.position.addScaledVector(dv, Math.min(1, dt * (dl > 400 ? 0.9 : 0.6)));
      o.rotation.z = Math.sin(s.t * 1.3) * 0.25; o.rotation.x = Math.cos(s.t) * 0.2;
      s.fire -= dt; const dd = o.position.distanceTo(ship.position);
      if (s.fire <= 0 && dd < 320 && !flight.warp) { s.fire = K.rnd(1.6, 3.2); const lead = ship.position.clone().addScaledVector(fwd, flight.spd * dd / 230).add(new THREE.Vector3(K.rnd(-6, 6), K.rnd(-6, 6), K.rnd(-6, 6))); spawnBolt(o.position.clone(), lead.sub(o.position).normalize().multiplyScalar(230), true); game.audio.sfx.at?.('laser', dd * 0.5, 0); }
    }
    // spawn alien traffic
    const nb = nearestBody(); flight.spawnT -= dt;
    if (nb && !flight.warp) {
      const nearD = ship.position.distanceTo(nb.pos) - nb.r;
      if (nb.id === 'moon' && ms('m2').n >= 1 && !ms('m2').done && !saucers.list.some(s => s.tag === 'm2') && nearD < 1500) spawnSaucers(Math.max(1, 5 - ms('m2').n), 'm2', nb.pos.clone().addScaledVector(fwd, -200).add(ship.position).multiplyScalar(0.5));
      else if ((nb.id === 'saturn' || nb.id === 'neptune') && saucers.list.length < 2 && flight.spawnT <= 0 && nearD < 4000) { flight.spawnT = 45; spawnSaucers(2, 'patrol', ship.position.clone().addScaledVector(fwd, 300)); }
    }
    // ring racer
    stepRace(dt, nb);
    // labels + land prompt
    let extraKeys = [];
    if (nb && !flight.warp) { const d = ship.position.distanceTo(nb.pos) - nb.r; if (d < nb.r * 1.6 + 60) extraKeys.push(['F', nb.land]); }
    setKeys('orbit', extraKeys);
    // camera
    const cm = flight.camMode, back = cm === 1 ? 7 : 16 + Math.min(14, flight.spd * 0.03), upo = cm === 1 ? 2.2 : 4.6;
    const want = tmp.copy(ship.position).addScaledVector(fwd, -back).addScaledVector(upv, upo);
    if (flight.warp || T < 0.1) cam.position.copy(want); else cam.position.lerp(want, Math.min(1, dt * 8));
    cam.up.copy(upv); cam.lookAt(tmp2.copy(ship.position).addScaledVector(fwd, 30));
    cam.fov = K.damp(cam.fov, flight.warp ? (flight.warp.t > 1.2 && flight.warp.t < 3.5 ? 105 : 75) : 62 + Math.max(0, flight.spd - 95) * 0.06, 4, dt); cam.updateProjectionMatrix();
    // sky follows camera
    stars.position.copy(cam.position); mw.position.copy(cam.position); sun.position.copy(cam.position).addScaledVector(SUN, 45000);
    for (const b of bodies) { b.obj.userData.ball.material.uniforms.t.value = T; if (b.obj.userData.clouds) { b.obj.userData.clouds.material.uniforms.t.value = T; b.obj.userData.clouds.rotation.y += dt * 0.004; } b.obj.rotation.y += dt * 0.003; if (b.obj.userData.ring) A.setSun(b.obj, SUN); }
    stepDust(dt); fx.update(dt);
    paintOrbitHud();
  }
  const tmpQ = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  function killSaucer(s) {
    const p = s.o.position; for (let i = 0; i < 90; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(K.rnd(10, 60)); fx.emit(p.x, p.y, p.z, v.x, v.y, v.z, K.rnd(0.6, 1.6), new THREE.Color(i % 3 ? '#FFB648' : '#FF5A8A')); }
    S.remove(s.o); saucers.list.splice(saucers.list.indexOf(s), 1); game.audio.sfx.explode(1); core.shake(0.4);
    save.kills++; persist(); game.reward(2, 'Saucer down · +2 coins'); if (save.kills >= 10) game.unlock?.('ace');
    if (s.tag === 'm2') progress('m2');
  }
  function stepRace(dt, nb) {
    const s3 = ms('s3'), show = !s3.done && nb?.id === 'saturn';
    gates.forEach((g, i) => { g.visible = show; if (!show) return; const R2 = flight.race; const next = R2 ? R2.i : 0; g.material = M(i < next ? '#3A4150' : i === next ? '#7EE04A' : '#F2C06B', { glow: true }); g.rotation.z += dt * (i === next ? 1.2 : 0.2); });
    if (!show) { flight.race = null; return; }
    const R2 = flight.race; const idx = R2 ? R2.i : 0; const g = gates[idx];
    if (ship.position.distanceTo(g.position) < 24) {
      game.audio.sfx.pickup();
      if (!R2) { flight.race = { i: 1, t: 75 }; K.alert(core.container, 'RING RACE STARTED · 75 s', 'good', 1.6); s3.n = 1; }
      else { R2.i++; if (R2.i >= gates.length) { flight.race = null; s3.n = gates.length - 1; progress('s3', 1); } else { s3.n = R2.i; persist(); } }
      paintPanel();
    }
    if (flight.race) { flight.race.t -= dt; if (flight.race.t <= 0) { flight.race = null; s3.n = 0; persist(); K.alert(core.container, 'RING RACE: OUT OF TIME · FLY THROUGH THE GREEN GATE TO RETRY', '', 2.6); paintPanel(); } else if (Math.floor(flight.race.t) !== Math.floor(flight.race.t + dt)) hud.tagRace = flight.race.t; }
  }
  function stepDust(dt) {
    const pos = dust.geometry.attributes.position.array, c = cam.position;
    for (let i = 0; i < pos.length; i += 3) { for (let a = 0; a < 3; a++) { const v = pos[i + a] - c.getComponent(a); if (v > 200) pos[i + a] -= 400; else if (v < -200) pos[i + a] += 400; } }
    dust.geometry.attributes.position.needsUpdate = true;
    const w = flight.warp && flight.warp.t > 1 && flight.warp.t < 3.6; const fast = w ? 1 : K.clamp((flight.spd - 120) / 140, 0, 1);
    lines.material.opacity = K.damp(lines.material.opacity, fast * 0.85, 6, dt); if (lines.material.opacity < 0.01) return;
    const seed = lines.userData.seed, arr = lines.geometry.attributes.position.array, len = w ? 140 : 30 + fast * 40;
    for (let i = 0; i < seed.length / 3; i++) { seed[i * 3 + 2] -= (w ? 2600 : flight.spd * 2.4) * dt; if (seed[i * 3 + 2] < -60) seed[i * 3 + 2] += 600; const p = tmp.set(seed[i * 3], seed[i * 3 + 1], seed[i * 3 + 2]).applyQuaternion(ship.quaternion).add(cam.position); arr.set([p.x, p.y, p.z], i * 6); const q = tmp2.set(seed[i * 3], seed[i * 3 + 1], seed[i * 3 + 2] + len).applyQuaternion(ship.quaternion).add(cam.position); arr.set([q.x, q.y, q.z], i * 6 + 3); }
    lines.geometry.attributes.position.needsUpdate = true;
  }
  function paintOrbitHud() {
    if (!hud || hud.kind !== 'orbit') return;
    hud.hull.set(flight.hull / 100); hud.shield.set(flight.shield / 100); hud.speed.set(Math.min(1, flight.spd / 260), flight.warp ? 'WARP' : `${Math.round(flight.spd * 10)} km/h`);
    if (hud.weap) hud.weap.innerHTML = `<div class="l">WEAPON [G]</div><div class="v" style="font-size:11px;color:${WEAPONS[weapIdx].col}">${WEAPONS[weapIdx].name}</div>`;
    const w = core.container.clientWidth, h = core.container.clientHeight, p = new THREE.Vector3();
    bodies.forEach((b, i) => { const l = hud.labels[i]; p.copy(b.pos); p.y += b.r * 1.08; p.project(cam); const d = ship.position.distanceTo(b.pos) - b.r; if (p.z > 1 || d < b.r * 0.4) { l.style.display = 'none'; return; } l.style.display = ''; l.textContent = `${i + 1} · ${b.name} · ${d > 1000 ? (d / 1000).toFixed(1) + 'k' : Math.round(d)}`; l.style.transform = `translate(${(p.x * 0.5 + 0.5) * w}px, ${(-p.y * 0.5 + 0.5) * h}px) translate(-50%,-100%)`; l.style.left = '0'; l.style.top = '0'; });
    const g = hud.radar.getContext('2d'); g.clearRect(0, 0, 300, 300); g.strokeStyle = '#7EE8FF44'; g.lineWidth = 2; for (const r of [50, 100, 140]) { g.beginPath(); g.arc(150, 150, r, 0, 7); g.stroke(); }
    const inv = ship.quaternion.clone().invert(); const dot = (v, col, s) => { const l = tmp.copy(v).sub(ship.position).applyQuaternion(inv); const d = Math.hypot(l.x, l.z); const k = Math.min(140, Math.sqrt(d) * 5) / Math.max(1e-3, d); g.fillStyle = col; g.beginPath(); g.arc(150 - l.x * k, 150 - l.z * k, s, 0, 7); g.fill(); };
    for (const s of saucers.list) dot(s.o.position, '#FF5A8A', 7); for (const b of bodies) dot(b.pos, '#7EE8FF', 5);
    if (flight.race) { gates.forEach((gg, i) => { if (i === flight.race.i) dot(gg.position, '#7EE04A', 7); }); }
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(150, 138); g.lineTo(158, 158); g.lineTo(142, 158); g.fill();
    if (flight.race) { g.fillStyle = '#7EE04A'; g.font = '800 26px system-ui'; g.textAlign = 'center'; g.fillText(`${Math.ceil(flight.race.t)} s · ${flight.race.i}/8`, 150, 290); }
  }

  // ================================================================== SURFACES
  let surf = null, surfBody = null, scam = null, astro = null; const surfaces = {};
  const suit = { o2: 100, hp: 100, warnT: 0, swapped: false };
  const ap = { x: 0, y: 0, z: 0, vy: 0, ground: true, face: 0, speed: 0, act: 0, actFn: null };
  function makeAstro() {
    if (astro) return astro; const base = game.outfit?.() || {};
    astro = createCharacter({ ...base, ...ROLE_LOOKS.astronaut, skin: base.skin || '#F2C9A8', hold: 'blaster' }); return astro;
  }
  function skyBits(scene, { earth = false, moonSky = false, saturnSky = false } = {}) {
    const s = A.starfield(3500, 9000); s.material.size = 1.8; scene.add(s, A.sunSprite(2200)); scene.children[scene.children.length - 1].position.copy(SUN).multiplyScalar(8000);
    if (earth) { const e = A.makeBody(0, 420); e.position.set(-1500, 900, -2600); A.setSun(e, SUN); scene.add(e); scene.userData.spin = e; }
    if (moonSky) { const m = A.makeBody(4, 160); m.position.set(1800, 1300, -2600); A.setSun(m, SUN); scene.add(m); }
    if (saturnSky) { const sa = A.makeBody(2, 2300); sa.position.set(-1900, -700, -6400); A.setSun(sa, SUN); scene.add(sa); scene.userData.spin = sa; }
    return s;
  }
  function lights(scene, sunI = 3, hemi = ['#8899BB', '#222233', 0.35]) { const d = new THREE.DirectionalLight('#FFF6E8', sunI); d.position.copy(SUN).multiplyScalar(200); d.castShadow = false; scene.add(d, d.target, new THREE.HemisphereLight(...hemi)); return d; }
  function landerModel() { const s = A.makeShip(); s.userData.flames.forEach(f => f.visible = false); for (const x of [-2.2, 2.2]) for (const z of [-2, 2]) s.add(cyl(0.12, 0.12, 2.2, '#9AA3AD', x, -2.4, z, { seg: 6 }), cyl(0.5, 0.5, 0.12, '#5D6672', x, -2.4, z, { seg: 10 })); return s; }
  const crystal = (color, s = 1) => { const g = new THREE.Group(); g.add(mesh(new THREE.OctahedronGeometry(0.5 * s, 0), M(color, { emissive: color, emissiveIntensity: 1.2 }), 0, 0, 0, { s: [0.7, 1.4, 0.7] })); return g; };
  const marker = (color) => { const r = mesh(G.torus(1.6, 0.08, 4, 32), M(color, { glow: true, transparent: true, opacity: 0.85 }), 0, 0.15, 0, { rx: Math.PI / 2, noOutline: true, noShadow: true }); const p = mesh(G.cyl(0.05, 0.05, 6, 4), M(color, { glow: true, transparent: true, opacity: 0.5 }), 0, 3, 0, { noOutline: true }); const g = new THREE.Group(); g.add(r, p); return g; };

  function buildMoon() {
    const sc = new THREE.Scene(); sc.background = new THREE.Color('#000'); const craters = [];
    const rnd = K.prng(0.31); for (let i = 0; i < 34; i++) { const a = rnd() * 6.28, d = 40 + rnd() * 300; craters.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: 6 + rnd() * rnd() * 46 }); }
    craters.push({ x: 140, z: -110, r: 34 });
    const H = (x, z) => { let h = (fbm2(x * 0.012, z * 0.012) - 0.5) * 18 + (fbm2(x * 0.06 + 9, z * 0.06) - 0.5) * 2.2; for (const c of craters) { const d = Math.hypot(x - c.x, z - c.z) / c.r; if (d < 1.6) h += d < 1 ? -(1 - d * d) * c.r * 0.22 + Math.exp(-(((d - 1) / 0.16) ** 2)) * c.r * 0.07 : Math.exp(-(((d - 1) / 0.16) ** 2)) * c.r * 0.07; } const ridge = Math.exp(-(((x + 170) ** 2 + (z - 130) ** 2) / (2 * 40 * 40))) * 26; h += ridge; const flat = K.clamp(Math.hypot(x, z) / 30, 0, 1); return h * flat * flat * (3 - 2 * flat); };
    const geo = new THREE.PlaneGeometry(900, 900, 230, 230); geo.rotateX(-Math.PI / 2); const pa = geo.attributes.position, cols = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i), y = H(x, z); pa.setY(i, y); const n = fbm2(x * 0.05, z * 0.05) * 0.5 + 0.25 + y * 0.004; cols.set([n * 0.95, n * 0.95, n], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3)); geo.computeVertexNormals();
    sc.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true })));
    skyBits(sc, { earth: true }); lights(sc, 3.4, ['#8D96A8', '#101014', 0.25]);
    const items = [], npcs = [], drones = [], colliders = [{ x: 0, z: 0, r: 4.5 }];
    // samples
    const r2 = K.prng(0.77); for (let i = 0; i < 6; i++) { const a = r2() * 6.28, d = 45 + r2() * 180, x = Math.cos(a) * d, z = Math.sin(a) * d; const c = crystal('#7EE8FF', 1.2); c.position.set(x, H(x, z) + 0.8, z); sc.add(c); items.push({ kind: 'pick', mission: 'm1', key: 's' + i, obj: c, x, z, y: H(x, z) }); }
    // crashed saucer + beacon
    { const cx = 140, cz = -110, s = A.makeSaucer('#FF5A8A'); s.position.set(cx, H(cx, cz) + 0.6, cz); s.rotation.set(0.5, 0.4, 0.3); s.userData.lights.forEach((l, i) => l.visible = i % 3 === 0); sc.add(s); colliders.push({ x: cx, z: cz, r: 4.2 });
      const b = new THREE.Group(); b.add(mesh(G.cyl(0.3, 0.4, 0.8, 8), '#5D6672'), mesh(G.sph(0.32, 1), M('#FF4B6E', { glow: true }), 0, 0.6, 0, { noOutline: true })); const bx = cx + 5, bz = cz + 3; b.position.set(bx, H(bx, bz), bz); sc.add(b); items.push({ kind: 'pick', mission: 'm2', key: 'beacon', obj: b, x: bx, z: bz, y: H(bx, bz), label: 'ALIEN BEACON', pulse: true }); }
    // ridge flag marker
    { const fx2 = -170, fz = 130, m = marker('#7EE04A'); m.position.set(fx2, H(fx2, fz), fz); sc.add(m); items.push({ kind: 'use', mission: 'm3', obj: m, x: fx2, z: fz, y: H(fx2, fz), label: 'Plant the Tribe flag', act(it) { const f = new THREE.Group(); f.add(cyl(0.05, 0.05, 3, '#D8D3CC', 0, 0, 0, { seg: 5 }), mesh(G.box(1.6, 1, 0.04), '#7EE04A', 0.8, 2.5, 0)); f.position.set(it.x + 1, it.y, it.z); sc.add(f); it.obj.visible = false; it.gone = true; progress('m3'); core.flash(0.3); } }); }
    // decor: an old (fictional) lander and a parked rover
    { const g = new THREE.Group(); g.add(boxB(3, 2, 3, '#E8B44C', 0, 1.6, 0), mesh(G.cone(1.6, 1.6, 8), '#C9CED3', 0, 4.4, 0)); for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) g.add(mesh(G.cyl(0.08, 0.08, 2.8, 5), '#9AA3AD', x * 0.8, 1, z * 0.8, { rz: x * 0.15, rx: -z * 0.15 })); g.position.set(-38, H(-38, 26), 26); sc.add(g); colliders.push({ x: -38, z: 26, r: 3 }); items.push({ kind: 'read', obj: g, x: -38, z: 29, y: H(-38, 29), label: 'Read the plaque', text: 'PIONEER-7 · an old (fictional) robotic lander. The plaque says: "We came to look. Please keep looking."' }); }
    { const g = new THREE.Group(); g.add(boxB(2.4, 0.6, 3.4, '#F4F1EA', 0, 0.8, 0), boxB(1.2, 0.6, 1.2, '#5D6672', 0, 1.4, -0.6), mesh(G.box(1.6, 0.04, 1.2), M('#3D7FD9', { emissive: '#3D7FD9', emissiveIntensity: 0.3 }), 0, 2.2, 0.6, { rx: -0.4 })); for (const x of [-1.3, 1.3]) for (const z of [-1.2, 0, 1.2]) g.add(mesh(G.cyl(0.38, 0.38, 0.3, 10), '#3A3F48', x, 0.45, z, { rz: Math.PI / 2 })); g.position.set(18, H(18, -14), -14); g.rotation.y = 0.6; sc.add(g); colliders.push({ x: 18, z: -14, r: 2.4 }); }
    return { id: 'moon', scene: sc, groundAt: (x, z) => (Math.abs(x) < 440 && Math.abs(z) < 440 ? H(x, z) : null), g: 2.6, jump: 6.2, items, npcs, drones, colliders, lander: { x: 0, z: 0, y: H(0, 0) }, name: 'CRATER BASE · MOON', hazard: 'meteor' };
  }
  function buildSaturn() {
    const sc = new THREE.Scene(); sc.background = new THREE.Color('#02030a');
    skyBits(sc, { saturnSky: true }); lights(sc, 2.8, ['#9AA8C8', '#1A1A22', 0.45]);
    const rects = [{ x0: -20, x1: 20, z0: -20, z1: 20, y: 0 }, { x0: 20, x1: 54, z0: -2, z1: 2, y: 0 }, { x0: 54, x1: 68, z0: -7, z1: 7, y: 0 }, { x0: -2, x1: 2, z0: 20, z1: 52, y: 0 }, { x0: -7, x1: 7, z0: 52, z1: 66, y: 0 }, { x0: -54, x1: -20, z0: -2, z1: 2, y: 0 }, { x0: -68, x1: -54, z0: -7, z1: 7, y: 0 }, { x0: -2, x1: 2, z0: -46, z1: -20, y: 0 }, { x0: -9, x1: 9, z0: -60, z1: -46, y: 0 }];
    const deckM = M('#8C96A3'), trim = M('#7EE04A', { emissive: '#7EE04A', emissiveIntensity: 0.6 });
    for (const r of rects) { const w = r.x1 - r.x0, d = r.z1 - r.z0; sc.add(mesh(G.box(w, 1, d), deckM, (r.x0 + r.x1) / 2, r.y - 0.5, (r.z0 + r.z1) / 2)); sc.add(mesh(G.box(w + 0.1, 0.12, 0.12), trim, (r.x0 + r.x1) / 2, r.y + 0.02, r.z0, { noOutline: true }), mesh(G.box(w + 0.1, 0.12, 0.12), trim, (r.x0 + r.x1) / 2, r.y + 0.02, r.z1, { noOutline: true })); }
    sc.add(mesh(G.cyl(8, 6, 6, 24), '#5D6672', 0, -4, 0), mesh(G.cyl(9, 9, 0.3, 24), M('#3D7FD9', { emissive: '#3D7FD9', emissiveIntensity: 0.4 }), 0, -7, 0, { noOutline: true }));
    // ice chunks (instanced) in the ring plane around the station
    { const n = 900, geo = new THREE.IcosahedronGeometry(1, 0), m = new THREE.MeshStandardMaterial({ color: '#E8EEF5', roughness: 0.7, flatShading: true }); const inst = new THREE.InstancedMesh(geo, m, n); const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(); const r3 = K.prng(0.42);
      for (let i = 0; i < n; i++) { const a = r3() * 6.28, d = 90 + r3() ** 0.6 * 1400; p.set(Math.cos(a) * d, -14 + (r3() - 0.5) * 30 * (d / 900), Math.sin(a) * d); q.setFromEuler(new THREE.Euler(r3() * 6, r3() * 6, r3() * 6)); const k = 0.4 + r3() ** 3 * 9; s.set(k, k * (0.6 + r3() * 0.6), k); mt.compose(p, q, s); inst.setMatrixAt(i, mt); }
      const g = new THREE.Group(); g.add(inst); sc.add(g); sc.userData.ice = g; }
    const items = [], npcs = [], drones = [], colliders = [{ x: 0, z: 0, r: 4.5 }];
    // antennas on the three pods
    for (const [x, z, i] of [[61, 0, 0], [0, 59, 1], [-61, 0, 2]]) { const g = new THREE.Group(); g.add(cyl(0.3, 0.5, 9, '#C9CED3', 0, 0, 0, { seg: 8 })); const dish = new THREE.Mesh(new THREE.SphereGeometry(2.4, 18, 6, 0, Math.PI * 2, 0, 0.9), M('#F4F1EA', { side: THREE.DoubleSide })); dish.position.y = 9; dish.rotation.x = -1.2; g.add(dish); const lamp = mesh(G.sph(0.35, 1), M('#FF4B40', { glow: true }), 0, 9.6, 0, { noOutline: true }); g.add(lamp); g.position.set(x, 0, z); sc.add(g); colliders.push({ x, z, r: 1 });
      items.push({ kind: 'use', mission: 's1', key: 'a' + i, obj: g, x: x + (x ? -Math.sign(x) * 2.5 : 0), z: z + (z ? -Math.sign(z) * 2.5 : 0), y: 0, label: 'Repair the antenna', spark: true, lamp, hold: 1.6, act(it) { it.spark = false; it.lamp.material = M('#59FF8A', { glow: true }); it.gone = true; progress('s1', 1, it.key); game.audio.sfx.build(); } }); }
    // ice crystals at the edges
    for (const [x, z, i] of [[67, 6, 0], [6, 65, 1], [-67, -6, 2], [8, -59, 3], [-8, -59, 4]]) { const c = crystal('#BFF4FF', 1); c.position.set(x, 0.9, z); sc.add(c); items.push({ kind: 'pick', mission: null, inv: 'ice', key: 'i' + i, obj: c, x, z, y: 0 }); }
    // Zib the trader at a stall
    { const al = A.makeAlien('#8FE07A'); al.position.set(-12, 0, -12); al.rotation.y = 0.8; sc.add(al); colliders.push({ x: -12, z: -12, r: 0.8 });
      const stall = new THREE.Group(); stall.add(boxB(4, 1.1, 1.6, '#5D3A9C', 0, 0, 0), mesh(G.box(4.6, 0.12, 2.4), '#F2C06B', 0, 2.8, 0.2), cyl(0.06, 0.06, 2.8, '#2E3440', -2, 0, 0.9, { seg: 4 }), cyl(0.06, 0.06, 2.8, '#2E3440', 2, 0, 0.9, { seg: 4 })); for (let i = 0; i < 4; i++) stall.add(mesh(new THREE.OctahedronGeometry(0.25, 0), M(['#FF5A8A', '#7EE8FF', '#FFE36B', '#7EE04A'][i], { emissive: '#ffffff', emissiveIntensity: 0.3 }), -1.4 + i * 0.95, 1.35, 0)); stall.position.set(-15, 0, -14.5); stall.rotation.y = 0.8; sc.add(stall); colliders.push({ x: -15, z: -14.5, r: 2.2 });
      npcs.push({ obj: al, x: -12, z: -12, name: 'ZIB · RING TRADER', talk: talkZib }); }
    return { id: 'saturn', scene: sc, groundAt: (x, z) => { for (const r of rects) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r.y; return null; }, g: 7, jump: 6.5, items, npcs, drones, colliders, lander: { x: 0, z: 0, y: 0 }, name: 'RING STATION HALO · SATURN', hazard: 'fall' };
  }
  function talkZib() {
    const s = ms('s2');
    if (s.done) return game.dialog({ name: 'ZIB · RING TRADER', sub: 'alien · friendly', text: 'Zib remembers you! The double blasters suit you. Zib sells nothing today, Zib just enjoys the view.' });
    const have = inv.ice || 0;
    if (have >= 5) return game.dialog({ name: 'ZIB · RING TRADER', sub: `alien quest · 🪙 ${MISSIONS[4].reward}`, text: 'Five perfect ring crystals! Zib keeps promises: Zib wires your orbiter for DOUBLE BLASTERS. Fire twice as fast now.', opts: [['Deal!', () => { inv.ice -= 5; save.double = true; persist(); progress('s2', 5); }, 'go']] });
    game.dialog({ name: 'ZIB · RING TRADER', sub: `alien quest · ${have}/5 crystals`, text: 'Zib is a trader from far, far away (no, further). Zib needs 5 ice crystals from the edges of this station. Bring them and Zib upgrades your ship weapons. Careful at the edges: no railings!' });
  }
  function buildNeptune() {
    const sc = new THREE.Scene();
    const skyU = { flash: { value: 0 } };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: skyU, vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float flash; varying vec3 vD; void main(){ float h = vD.y; vec3 c = mix(vec3(0.16,0.38,0.85), vec3(0.01,0.03,0.12), smoothstep(-0.05, 0.7, h)); c = mix(c, vec3(0.3,0.55,1.), smoothstep(0.1,-0.2,h)); c += vec3(0.7,0.8,1.)*flash*0.6; gl_FragColor = vec4(c,1.); }' }));
    sc.add(sky); sc.userData.skyU = skyU;
    const st2 = A.starfield(1500, 4500); st2.material.opacity = 0.6; sc.add(st2);
    { const m = A.makeBody(4, 140); m.position.set(900, 1200, -2400); A.setSun(m, SUN); sc.add(m); }
    const cloudU = { t: { value: 0 }, flash: skyU.flash };
    const clouds = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 1, 1), new THREE.ShaderMaterial({ uniforms: cloudU, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: A.NOISE + 'uniform float t; uniform float flash; varying vec2 vU; void main(){ vec3 p = vec3(vU*0.004, t*0.02); float c = fbm(p + vec3(t*0.03,0.,0.)); float c2 = fbm(p*3.+5.); vec3 col = mix(vec3(0.05,0.18,0.55), vec3(0.55,0.75,1.), smoothstep(0.35,0.8,c+c2*0.3)); col += flash*vec3(0.5,0.6,1.)*c; float fade = 1.-smoothstep(1200.,4400.,length(vU)); gl_FragColor = vec4(col, fade); }' }));
    clouds.rotation.x = -Math.PI / 2; clouds.position.y = -60; sc.add(clouds); sc.userData.cloudU = cloudU;
    const L = lights(sc, 2.2, ['#9FC3FF', '#1A2C55', 0.7]); sc.userData.flashLight = new THREE.PointLight('#BFD8FF', 0, 0, 0); sc.add(sc.userData.flashLight);
    const discs = [{ x: 0, z: 0, r: 18 }, { x: 40, z: 6, r: 9 }, { x: -34, z: 22, r: 9 }, { x: 6, z: -40, r: 9 }, { x: -28, z: -30, r: 8 }];
    const bridges = [[0, 1], [0, 2], [0, 3], [3, 4]].map(([a, b]) => [new THREE.Vector3(discs[a].x, 0, discs[a].z), new THREE.Vector3(discs[b].x, 0, discs[b].z)]);
    const plat = M('#C9CED3'), glowM = M('#5AC8FF', { emissive: '#5AC8FF', emissiveIntensity: 0.9 });
    for (const d of discs) { sc.add(mesh(G.cyl(d.r, d.r * 0.85, 1.4, 32), plat, d.x, -0.7, d.z), mesh(G.torus(d.r, 0.12, 4, 48), glowM, d.x, 0.03, d.z, { rx: Math.PI / 2, noOutline: true }), mesh(G.cone(d.r * 0.5, 6, 16), '#5D6672', d.x, -4.4, d.z, { rx: Math.PI })); }
    for (const [a, b] of bridges) { const mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b); const m = mesh(G.box(3.4, 0.5, len), '#8C96A3', mid.x, -0.25, mid.z); m.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); sc.add(m); }
    const items = [], npcs = [], drones = [], colliders = [{ x: 0, z: 0, r: 4.5 }];
    for (const [x, z, i] of [[42, 9, 0], [-36, 25, 1], [4, -43, 2], [-30, -32, 3]]) { const c = crystal('#C79BFF', 1.3); c.position.set(x, 1, z); sc.add(c); items.push({ kind: 'pick', mission: 'n1', key: 'c' + i, obj: c, x, z, y: 0 }); }
    { const m = marker('#F2C06B'); const x = 46, z = 9; m.position.set(x, 0, z); sc.add(m); items.push({ kind: 'use', mission: 'n3', obj: m, x, z, y: 0, label: 'Take a photo', act(it) { if (T - lastFlash < 2.2) { it.gone = true; it.obj.visible = false; progress('n3'); game.audio.sfx.click?.(); core.flash(0.6); } else K.alert(core.container, 'Wait for a lightning flash, then press F right after it', 'info', 2.2); } }); }
    for (let i = 0; i < 5; i++) { const d = A.makeDrone(); const dd = discs[1 + (i % 4)]; d.position.set(dd.x + K.rnd(-3, 3), 3, dd.z + K.rnd(-3, 3)); sc.add(d); drones.push({ obj: d, hp: 2, home: { x: dd.x, z: dd.z }, fire: K.rnd(2, 4), ph: Math.random() * 6 }); }
    const ground = (x, z) => { for (const d of discs) if (Math.hypot(x - d.x, z - d.z) <= d.r) return 0; const p = new THREE.Vector3(x, 0, z); for (const [a, b] of bridges) if (segDist(p, a, b) <= 1.7) return 0; return null; };
    return { id: 'neptune', scene: sc, groundAt: ground, g: 9, jump: 5.4, items, npcs, drones, colliders, lander: { x: 0, z: 0, y: 0 }, name: 'CLOUD PLATFORM DEEP BLUE · NEPTUNE', hazard: 'storm', wind: true };
  }
  const inv = { ice: 0 };
  let lastFlash = -99, strike = null, meteor = null, sbolts = [];
  function toSurface(id) {
    surfBody = id; surf = surfaces[id] ??= id === 'moon' ? buildMoon() : id === 'saturn' ? buildSaturn() : buildNeptune();
    scam ??= new THREE.PerspectiveCamera(55, 1, 0.1, 20000);
    const a = makeAstro(); surf.scene.add(a.root);
    surf.landerObj ??= (() => { const l = landerModel(); surf.scene.add(l); return l; })();
    surf.sfx ??= K.particles(surf.scene, { n: 900, size: 0.5, drag: 1, gravity: surf.g * -0.5 });
    phase = 'landing'; T = 0; buildHud('surface'); suit.o2 = Math.max(suit.o2, 100); suit.hp = Math.max(suit.hp, 100);
    const L = surf.lander; ap.x = L.x + 4; ap.z = L.z + 3; ap.y = L.y; ap.vy = 0; ap.face = 0; st.yaw = Math.PI * 0.75; st.pitch = 0.3; st.dist = 9;
    a.root.visible = false; core.flash(1); game.audio.sfx.thrust?.();
    for (const it of surf.items) { const s = it.mission && ms(it.mission); if (s && (s.done || (it.key && s.keys?.includes(it.key)))) { it.gone = true; if (it.kind !== 'use' || it.mission !== 's1') it.obj.visible = false; if (it.mission === 's1') { it.spark = false; it.lamp.material = M('#59FF8A', { glow: true }); } } }
    for (const d of surf.drones) if (ms('n2').done && !d.dead) { d.dead = true; surf.scene.remove(d.obj); }
    if (!save.visits.includes('land-' + id)) { save.visits.push('land-' + id); persist(); game.reward(10, `First landing: ${surf.name} · +10 coins`, 'TOUCHDOWN'); }
    paintPanel();
  }
  function stepLanding(dt) {
    T += dt; const L = surf.lander, l = surf.landerObj, k = Math.min(1, T / 5), e = 1 - Math.pow(1 - k, 3);
    l.position.set(L.x - (1 - e) * 60, L.y + 2.6 + (1 - e) * 120, L.z - (1 - e) * 40); l.rotation.set(-(1 - e) * 0.5, 0.6, 0); l.userData.flames.forEach(f => { f.visible = k < 1; f.scale.set(1, 1, 1.6 + Math.random() * 0.4); });
    if (k > 0.75 && k < 1) for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28; surf.sfx.emit(L.x + Math.cos(a) * 2, L.y + 0.3, L.z + Math.sin(a) * 2, Math.cos(a) * 9, 1.5, Math.sin(a) * 9, 1.2, new THREE.Color('#BFB8AC')); }
    scam.position.set(L.x + 22, L.y + 7, L.z + 26); scam.lookAt(l.position); scam.aspect = core.persp.aspect; scam.updateProjectionMatrix(); surf.sfx.update(dt);
    if (k >= 1 && T > 5.6) { l.userData.flames.forEach(f => f.visible = false); phase = 'surface'; T = 0; astro.root.visible = true; K.alert(core.container, `${surf.name}`, 'info', 3); game.audio.sfx.skyLand?.(); }
    stepSurfaceWorld(dt);
  }
  function surfaceNear() {
    let best = null, bd = 2.6; for (const it of surf.items) { if (it.gone || it.kind === 'pick') continue; const d = Math.hypot(ap.x - it.x, ap.z - it.z); if (d < bd) { bd = d; best = it; } }
    let npc = null; for (const n of surf.npcs) if (Math.hypot(ap.x - n.x, ap.z - n.z) < 3) npc = n;
    const atLander = Math.hypot(ap.x - surf.lander.x, ap.z - surf.lander.z) < 6;
    return { item: best, npc, atLander };
  }
  function stepSurface(dt) {
    T += dt; const k = core.keys; const g = surf.groundAt;
    let ix = 0, iz = 0; if (k.has('w') || k.has('arrowup')) iz -= 1; if (k.has('s') || k.has('arrowdown')) iz += 1; if (k.has('a') || k.has('arrowleft')) ix -= 1; if (k.has('d') || k.has('arrowright')) ix += 1; ix += core.stick.x; iz += core.stick.y;
    const len = Math.min(1, Math.hypot(ix, iz)); let wx = 0, wz = 0;
    if (ap.act > 0) { ap.act -= dt; if (ap.act <= 0 && ap.actFn) { const f = ap.actFn; ap.actFn = null; f(); } }
    else if (len > 0.08) { const s = Math.sin(st.yaw), c = Math.cos(st.yaw); const nx = ix / Math.max(1, Math.hypot(ix, iz)), nz = iz / Math.max(1, Math.hypot(ix, iz)); wx = nx * c + nz * s; wz = -nx * s + nz * c; }
    const run = k.has('shift'); const sp = len > 0.08 && ap.act <= 0 ? (run ? 7 : 4.2) * len : 0; ap.speed = K.damp(ap.speed, sp, 10, dt);
    let mx = wx * ap.speed * dt, mz = wz * ap.speed * dt;
    if (surf.wind) { const gust = 0.6 + Math.max(0, Math.sin(T * 0.4)) * 1.6; mx += Math.cos(T * 0.05) * gust * dt; mz += Math.sin(T * 0.05) * gust * dt; }
    let nx = ap.x + mx, nz = ap.z + mz; for (const c of surf.colliders) { const dx = nx - c.x, dz = nz - c.z, d = Math.hypot(dx, dz); if (d < c.r + 0.4 && d > 1e-4) { nx = c.x + dx / d * (c.r + 0.4); nz = c.z + dz / d * (c.r + 0.4); } }
    const gNew = g(nx, nz); if (gNew != null && gNew - ap.y > 1.2 && ap.ground) { /* too steep */ } else { ap.x = nx; ap.z = nz; }
    if (wx || wz) ap.face += K.angDiff(ap.face, Math.atan2(wx, wz)) * Math.min(1, dt * 10);
    const gy = g(ap.x, ap.z);
    if (wantJump && ap.ground) { ap.vy = surf.jump; ap.ground = false; game.audio.sfx.jump?.(); } wantJump = false;
    ap.vy -= surf.g * dt; ap.y += ap.vy * dt;
    if (gy != null && ap.y <= gy) { if (!ap.ground && ap.vy < -6) { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; surf.sfx.emit(ap.x, gy + 0.2, ap.z, Math.cos(a) * 2.5, 0.8, Math.sin(a) * 2.5, 0.9, new THREE.Color('#9A968E')); } } ap.y = gy; ap.vy = 0; ap.ground = true; } else if (gy == null || ap.y > gy + 0.05) ap.ground = false;
    if (ap.y < -40) { // fell off / into the void
      K.alert(core.container, 'SUIT THRUSTERS PULLED YOU BACK · SUIT DAMAGED', '', 2.4); suit.hp -= 15; ap.x = surf.lander.x + 4; ap.z = surf.lander.z + 3; ap.y = surf.lander.y + 6; ap.vy = 0; game.audio.sfx.alarm(); }
    astro.root.position.set(ap.x, ap.y + 0.05, ap.z); astro.root.rotation.y = ap.face;
    astro.update(dt, { speed: ap.speed, air: !ap.ground, vy: ap.vy });
    // O2 + suit
    const near = surfaceNear();
    suit.o2 -= dt * (100 / 240) * (run && ap.speed > 1 ? 1.6 : 1);
    if (near.atLander) { const before = suit.hp; suit.o2 = Math.min(100, suit.o2 + dt * 40); suit.hp = Math.min(100, suit.hp + dt * 30); if (before < 60 && !suit.swapped) { suit.swapped = true; K.alert(core.container, 'SUIT SWAPPED AT THE LANDER · O₂ REFILLING', 'good', 2.4); game.audio.sfx.pickup(); } if (suit.hp >= 99) suit.swapped = false; }
    suit.warnT -= dt;
    if (suit.warnT <= 0) { if (suit.o2 < 12) { suit.warnT = 6; K.alert(core.container, 'O₂ CRITICAL · GET BACK TO THE LANDER NOW', '', 3); game.audio.sfx.alarm(); } else if (suit.o2 < 30) { suit.warnT = 12; K.alert(core.container, 'O₂ LOW · TIME TO HEAD BACK TO THE LANDER', '', 3); game.audio.sfx.beep(true); } else if (suit.hp < 35) { suit.warnT = 12; K.alert(core.container, 'SUIT DAMAGED · REPLACE IT AT THE LANDER', '', 3); game.audio.sfx.beep(true); } }
    if (suit.o2 <= 0 || suit.hp <= 0) { core.flash(2); K.alert(core.container, suit.o2 <= 0 ? 'OUT OF O₂ · AUTO-RETURN TO THE LANDER' : 'SUIT FAILURE · AUTO-RETURN TO THE LANDER', '', 3.2); suit.o2 = 50; suit.hp = 60; ap.x = surf.lander.x + 4; ap.z = surf.lander.z + 3; ap.y = surf.lander.y; }
    hud.o2.set(suit.o2 / 100, `${Math.max(0, Math.round(suit.o2 * 2.4))} s`); hud.suit.set(suit.hp / 100);
    hud.tag.textContent = `${surf.name}${inv.ice && surf.id === 'saturn' ? ` · ice ${inv.ice}/5` : ''}`;
    // pickups
    for (const it of surf.items) { if (it.gone || it.kind !== 'pick') continue; it.obj.rotation.y += dt * 1.5; it.obj.position.y = (it.y ?? 0) + 0.9 + Math.sin(T * 2 + it.x) * 0.15; if (it.pulse) it.obj.children[1].scale.setScalar(1 + Math.sin(T * 6) * 0.25);
      if (Math.hypot(ap.x - it.x, ap.z - it.z) < 1.5 && Math.abs(ap.y - (it.y ?? 0)) < 3) { it.gone = true; it.obj.visible = false; game.audio.sfx.pickup(); for (let i = 0; i < 24; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(3); surf.sfx.emit(it.x, (it.y ?? 0) + 1, it.z, v.x, v.y + 2, v.z, 0.8, new THREE.Color('#BFF4FF')); }
        if (it.mission) { if (ms(it.mission).done) K.alert(core.container, 'Already done · thanks!', 'info', 1.2); else progress(it.mission, 1, it.key); } if (it.inv) { inv[it.inv] = (inv[it.inv] || 0) + 1; K.alert(core.container, `Ice crystal ${inv.ice}/5 · bring them to Zib`, 'good', 1.8); } } }
    // keys hint
    const ek = []; if (near.npc) ek.push(['E', `Talk · ${near.npc.name}`]); if (near.item) ek.push(['F', near.item.label]); if (near.atLander) ek.push(['F', 'Board the orbiter (take off)']);
    setKeys('surface', ek); hud.near = near;
    stepSurfaceWorld(dt);
    // camera
    const head = tmp.set(ap.x, ap.y + 1.6, ap.z), cp = Math.cos(st.pitch), d = st.dist;
    const want = tmp2.set(head.x + Math.sin(st.yaw) * cp * d, head.y + Math.sin(st.pitch) * d, head.z + Math.cos(st.yaw) * cp * d); const gc = g(want.x, want.z); if (gc != null) want.y = Math.max(want.y, gc + 0.6);
    scam.position.lerp(want, Math.min(1, dt * 8)); scam.lookAt(head); scam.aspect = core.persp.aspect; scam.updateProjectionMatrix();
  }
  function stepSurfaceWorld(dt) {
    const sc = surf.scene; if (sc.userData.spin) sc.userData.spin.rotation.y += dt * 0.01; if (sc.userData.ice) sc.userData.ice.rotation.y += dt * 0.004;
    for (const it of surf.items) if (it.spark && Math.random() < dt * 8) { const p = it.obj.position; surf.sfx.emit(p.x, 9.2, p.z, K.rnd(-3, 3), K.rnd(0, 4), K.rnd(-3, 3), 0.5, new THREE.Color('#FFD36B')); }
    surf.sfx.update(dt);
    // hazards
    if (phase === 'surface' && surf.hazard === 'meteor') { meteor ??= { t: 30, on: 0 }; meteor.t -= dt; if (meteor.t <= 0 && !meteor.on) { meteor.on = 6; K.alert(core.container, 'MICRO-METEORITE SHOWER · SHELTER AT THE LANDER', '', 2.6); game.audio.sfx.alarm(); }
      if (meteor.on > 0) { meteor.on -= dt; if (Math.random() < dt * 5) { const x = ap.x + K.rnd(-14, 14), z = ap.z + K.rnd(-14, 14), y = surf.groundAt(x, z) ?? 0; for (let i = 0; i < 16; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(5); surf.sfx.emit(x, y + 0.3, z, v.x, Math.abs(v.y) + 2, v.z, 0.8, new THREE.Color('#FFB648')); } game.audio.sfx.at?.('explode', Math.hypot(x - ap.x, z - ap.z) * 3, 0); if (Math.hypot(x - ap.x, z - ap.z) < 3.2 && Math.hypot(ap.x - surf.lander.x, ap.z - surf.lander.z) > 6) { suit.hp -= 12; game.audio.sfx.hit(); core.shake(0.4); } }
        if (meteor.on <= 0) { meteor = { t: K.rnd(40, 70), on: 0 }; } } }
    if (surf.hazard === 'storm') {
      const U = sc.userData; U.cloudU.t.value += dt; U.skyU.flash.value = Math.max(0, U.skyU.flash.value - dt * 3); U.flashLight.intensity = U.skyU.flash.value * 4;
      surf.nextBolt ??= 4; surf.nextBolt -= dt;
      if (surf.nextBolt <= 0 && phase === 'surface') { surf.nextBolt = K.rnd(6, 13); lastFlash = T; U.skyU.flash.value = 1; U.flashLight.position.set(ap.x + K.rnd(-200, 200), 300, ap.z + K.rnd(-200, 200)); game.audio.sfx.at?.('thunder', K.rnd(200, 900), K.rnd(-0.6, 0.6));
        if (!ms('n1').done && Math.random() < 0.6) { strike = { x: ap.x + K.rnd(-4, 4), z: ap.z + K.rnd(-4, 4), t: 1.4, ring: null }; const r = mesh(G.torus(3, 0.1, 4, 32), M('#FF5A8A', { glow: true, transparent: true, opacity: 0.9 }), strike.x, 0.1, strike.z, { rx: Math.PI / 2, noOutline: true }); sc.add(r); strike.ring = r; K.alert(core.container, 'LIGHTNING TARGET · MOVE!', '', 1.2); } }
      if (strike) { strike.t -= dt; strike.ring.scale.setScalar(1 + Math.sin(T * 20) * 0.05); if (strike.t <= 0) { sc.remove(strike.ring); U.skyU.flash.value = 1.2; game.audio.sfx.zap(); for (let i = 0; i < 40; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(8); surf.sfx.emit(strike.x, 0.5, strike.z, v.x, Math.abs(v.y), v.z, 0.6, new THREE.Color('#D8E8FF')); } if (Math.hypot(ap.x - strike.x, ap.z - strike.z) < 3) { suit.hp -= 20; core.shake(0.6); K.alert(core.container, 'LIGHTNING HIT · SUIT DAMAGED', '', 2); } strike = null; } }
    }
    // drones
    for (const d of surf.drones) { if (d.dead) continue; const o = d.obj; d.ph += dt; const dp = Math.hypot(ap.x - o.position.x, ap.z - o.position.z); const chase = dp < 26 && phase === 'surface';
      const tx = chase ? ap.x + Math.cos(d.ph) * 7 : d.home.x + Math.cos(d.ph * 0.6) * 4, tz = chase ? ap.z + Math.sin(d.ph) * 7 : d.home.z + Math.sin(d.ph * 0.6) * 4;
      o.position.x += (tx - o.position.x) * Math.min(1, dt * 0.8); o.position.z += (tz - o.position.z) * Math.min(1, dt * 0.8); o.position.y = 3 + Math.sin(d.ph * 2) * 0.5; o.lookAt(ap.x, ap.y + 1.4, ap.z); o.userData.ring.rotation.z += dt * 3;
      d.fire -= dt; if (chase && d.fire <= 0) { d.fire = K.rnd(1.8, 3.2); const from = o.position.clone(), dir = new THREE.Vector3(ap.x, ap.y + 1.2, ap.z).sub(from).normalize(); const b = A.bolt('#FF4B6E'); b.scale.setScalar(0.35); b.position.copy(from); b.lookAt(from.clone().add(dir)); surf.scene.add(b); sbolts.push({ o: b, v: dir.multiplyScalar(26), life: 2.4, enemy: true, prev: from.clone() }); game.audio.sfx.at?.('laser', dp * 2, 0); } }
    for (let i = sbolts.length - 1; i >= 0; i--) { const b = sbolts[i]; b.prev.copy(b.o.position); b.o.position.addScaledVector(b.v, dt); b.life -= dt; let hit = false;
      if (b.enemy) { if (segDist(tmp.set(ap.x, ap.y + 1.1, ap.z), b.prev, b.o.position) < 0.9) { hit = true; suit.hp -= 8; game.audio.sfx.hit(); core.shake(0.3); } }
      else for (const d of surf.drones) { if (d.dead) continue; if (segDist(d.obj.position, b.prev, b.o.position) < 1.3) { hit = true; d.hp--; game.audio.sfx.zap(); if (d.hp <= 0) { d.dead = true; const p = d.obj.position; for (let k = 0; k < 40; k++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(6); surf.sfx.emit(p.x, p.y, p.z, v.x, v.y, v.z, 1, new THREE.Color(k % 2 ? '#FF4B6E' : '#FFB648')); } surf.scene.remove(d.obj); game.audio.sfx.explode(0.6); progress('n2'); } break; } }
      if (hit || b.life <= 0) { surf.scene.remove(b.o); sbolts.splice(i, 1); } }
  }
  function fireBlaster() {
    if (phase !== 'surface' || ap.fireT > T) return; ap.fireT = T + 0.28;
    let dir = new THREE.Vector3(-Math.sin(st.yaw), 0, -Math.cos(st.yaw)); let best = null, bd = 0.82;
    for (const d of surf.drones) { if (d.dead) continue; const v = d.obj.position.clone().sub(tmp.set(ap.x, ap.y + 1.2, ap.z)); const l = v.length(); if (l > 45) continue; v.normalize(); const c = v.dot(dir); if (c > bd) { bd = c; best = v; } }
    if (best) dir = best; ap.face = Math.atan2(dir.x, dir.z);
    const from = new THREE.Vector3(ap.x + dir.x * 0.6, ap.y + 1.25, ap.z + dir.z * 0.6), b = A.bolt('#7EE8FF'); b.scale.setScalar(0.35); b.position.copy(from); b.lookAt(from.clone().add(dir)); surf.scene.add(b);
    sbolts.push({ o: b, v: dir.clone().multiplyScalar(60), life: 1.2, enemy: false, prev: from.clone() }); game.audio.sfx.laser(1.3); astro.emote('point', 0.35);
  }
  function surfaceUse() {
    const near = hud?.near; if (!near || ap.act > 0) return;
    if (near.item) { const it = near.item; if (it.kind === 'read') return game.dialog({ name: it.label.toUpperCase(), sub: surf.name.toLowerCase(), text: it.text }); if (it.hold) { ap.act = it.hold; astro.emote('hammer', it.hold); ap.actFn = () => it.act(it); game.audio.sfx.dig?.(); return; } return it.act(it); }
    if (near.atLander) return takeOff();
  }
  function takeOff() { phase = 'takeoff'; T = 0; astro.root.visible = false; game.audio.sfx.ignition(); }
  function stepTakeoff(dt) {
    T += dt; const L = surf.lander, l = surf.landerObj, k = Math.min(1, T / 3.4); l.position.set(L.x + k * k * 30, L.y + 2.6 + k * k * 160, L.z - k * k * 20); l.rotation.x = -k * 0.6; l.userData.flames.forEach(f => { f.visible = true; f.scale.set(1, 1, 2 + Math.random() * 0.5); });
    if (T < 1) for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28; surf.sfx.emit(L.x + Math.cos(a) * 2, L.y + 0.3, L.z + Math.sin(a) * 2, Math.cos(a) * 10, 2, Math.sin(a) * 10, 1.2, new THREE.Color('#BFB8AC')); }
    scam.position.set(L.x + 22, L.y + 6, L.z + 26); scam.lookAt(l.position); core.shake(0.3); surf.sfx.update(dt);
    if (T > 3.6) { l.position.set(L.x, L.y + 2.6, L.z); l.rotation.set(0, 0.6, 0); l.userData.flames.forEach(f => f.visible = false); surf.scene.remove(astro.root); core.flash(1); flight.hull = Math.max(flight.hull, 80); toOrbit(false, surfBody); }
  }

  // ================================================================== RETURN HOME
  function returnHome() {
    if (R) { st.x = R.pad.x + 11; st.z = R.pad.z + 10; st.y = (core.gen.groundAt(st.x, st.z, 3) ?? 2); }
    lcam ??= new THREE.PerspectiveCamera(50, core.persp.aspect, 0.3, 4000); lcam.position.set(st.x + 30, st.y + 60, st.z + 40); lcam.lookAt(st.x, st.y, st.z);
    phase = 'return'; T = 0; core.flash(1.4); game.audio.sfx.skyLand?.();
    setTimeout(() => { exitAll(); K.alert(core.container, 'WELCOME BACK TO LAUNCH CAPE', 'good', 2.6); game.onHome?.(); }, 350);
  }
  function exitAll() { if (core.ext === ctl) core.exitExt(); }

  // ================================================================== controller
  let wantJump = false, mouseFire = false;
  function makeCtl() {
    return {
      get world() { return phase === 'launch' || phase === 'return'; },
      get scene() { return phase === 'launch' || phase === 'return' ? null : phase === 'orbit' ? S : surf?.scene; },
      get camera() { return phase === 'launch' || phase === 'return' ? lcam : phase === 'orbit' ? cam : scam; },
      update(dt) {
        if (phase === 'launch') stepLaunch(dt); else if (phase === 'orbit') stepOrbit(dt); else if (phase === 'landing') stepLanding(dt); else if (phase === 'surface') stepSurface(dt); else if (phase === 'takeoff') stepTakeoff(dt);
      },
      ambience() { if (phase === 'launch') { const r = T < 7 ? 0 : T < 10 ? 0.35 + (T - 7) * 0.2 : Math.max(0.25, 1 - (T - 12) * 0.05); return { rumble: r, night: 0, shore: 30, coast: 30 }; }
        if (phase === 'orbit') return { space: true, whine: K.clamp(flight.spd / 120, 0.1, 2) }; if (phase === 'takeoff' || phase === 'landing') return { space: true, rumble: 0.6 }; return { space: true, surface: true }; },
      onDrag, onClick() { if (phase === 'orbit') { fire(); } else if (phase === 'surface') fireBlaster(); },
      esc() { if (phase === 'launch') { core.flash(1.2); toOrbit(true); } },
      exit() { clearHud(); resetRocket(); core.setPlayerVisible(true); if (surf && astro) surf.scene.remove(astro.root); for (const b of bolts.list) S?.remove(b.o); bolts.list = []; phase = 'idle'; ctl = null; },
    };
  }
  K.onKeys(core, (k, e) => {
    if (core.mode !== 'ext' || core.ext !== ctl || !ctl) return;
    if (phase === 'orbit') {
      if (k === ' ') e.preventDefault();
      if (k === 'g') cycleWeapon();
      if (/^[1-4]$/.test(k)) startWarp(BODIES[Number(k) - 1].id);
      if (k === 'v') flight.camMode = (flight.camMode + 1) % 2;
      if (k === 'f' && !flight.warp) { const nb = nearestBody(); if (nb && ship.position.distanceTo(nb.pos) - nb.r < nb.r * 1.6 + 60) { if (nb.id === 'earth') returnHome(); else toSurface(nb.id); } }
    } else if (phase === 'surface') {
      if (k === ' ') { wantJump = true; e.preventDefault(); }
      if (k === 'f') surfaceUse();
      if (k === 'r') fireBlaster();
      if (k === 'e' && hud?.near?.npc) hud.near.npc.talk();
    }
  });
  addEventListener('mousedown', (e) => { if (phase === 'orbit' && e.button === 0 && e.target === core.renderer.domElement) mouseFire = false; });
  // gentle idle life at the pad: venting steam
  let ventT = 0; core.addSystem({ update(dt) { if (smoke) smoke.update(dt); if (launchFx) launchFx.update(dt); if (phase !== 'idle' || !R) return; ventT -= dt; const p = core.st; if (ventT <= 0 && Math.hypot(p.x - R.pad.x, p.z - R.pad.z) < 160) { ventT = 0.12; smoke ??= K.particles(core.scene, { n: 2600, size: 9, color: '#C9C6C0', additive: false, drag: 0.35, gravity: 0.6 }); smoke.emit(R.home.x + 3.2, R.home.y + 20 + Math.random() * 6, R.home.z + K.rnd(-1, 1), K.rnd(1, 3), K.rnd(-0.5, 0.5), K.rnd(-1, 1), 3, new THREE.Color('#E8E6E2')); } } });

  return {
    launch, get phase() { return phase; }, missions: () => MISSIONS.map(q => ({ ...q, ...ms(q.id) })), get kills() { return save.kills; },
    debug: { toOrbit: () => { if (!ctl) { ctl = makeCtl(); core.enterExt(ctl); } toOrbit(true); }, land: (id) => { if (!ctl) { ctl = makeCtl(); core.enterExt(ctl); } buildSpace(); toSurface(id); }, warp: startWarp, home: () => returnHome() },
  };
}
