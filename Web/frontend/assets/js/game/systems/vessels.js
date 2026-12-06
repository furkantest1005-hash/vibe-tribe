// Coastal vessel ordering, dispatch sailing to player shore, free-ride water steering, animated waves/wake/spray,
// and 2D-in-3D Sea Charter Destination Map.
import * as THREE from 'three';
import { M, G, mesh, cyl, mergeRigid, addShell } from '../toon.js';
import * as V from '../vehicles.js';
import { LANDS, BRIDGES, PIER, WATER_Y, sdLand } from '../worldgen.js';
import * as K from './kit.js';

export function makeJetSki(color = '#FF5A36') {
  const g = new THREE.Group(), DK = '#242A34', W = '#F4F1EA', YL = '#F2C06B', MT = '#7A8490';
  g.add(
    mesh(G.box(1.18, 0.36, 2.7), color, 0, 0.22, 0),
    mesh(G.cone(0.62, 1.15, 6), color, 0, 0.24, 1.85, { rx: Math.PI / 2, s: [1, 1, 0.38] }),
    mesh(G.box(1.26, 0.1, 2.95), DK, 0, 0.38, 0.1, { noOutline: true }), // bumper rub-rail
    mesh(G.box(1.12, 0.08, 1.3), '#3D7FD9', 0, 0.42, 0.95, { rx: -0.15, noOutline: true }), // bow hood stripe
    mesh(G.box(0.32, 0.06, 1.65), DK, -0.44, 0.46, -0.35, { noOutline: true }), // port footwell mat
    mesh(G.box(0.32, 0.06, 1.65), DK, 0.44, 0.46, -0.35, { noOutline: true }),  // starboard footwell mat
    mesh(G.box(0.24, 0.07, 0.95), YL, -0.44, 0.47, -0.45, { noOutline: true }), // tread accent
    mesh(G.box(0.24, 0.07, 0.95), YL, 0.44, 0.47, -0.45, { noOutline: true }),
    mesh(G.box(0.48, 0.26, 1.55), DK, 0, 0.64, -0.38), // stitched racing saddle
    mesh(G.box(0.42, 0.12, 0.72), W, 0, 0.76, -0.15, { noOutline: true }),
    mesh(G.box(0.5, 0.05, 0.09), YL, 0, 0.79, -0.56, { noOutline: true }), // pillion grab strap
    mesh(G.box(0.5, 0.18, 0.26), YL, 0, 0.74, -0.95, { rx: -0.35, noOutline: true }), // rear grab wing
    mesh(G.box(0.76, 0.28, 0.9), W, 0, 0.68, 0.88, { rx: 0.26 }), // sculpted cowl
    mesh(G.box(0.46, 0.18, 0.06), M('#7EE8FF', { emissive: '#38B8E0', emissiveIntensity: 0.6 }), 0, 0.88, 0.56, { rx: -0.5, noOutline: true }), // digital dash
    mesh(G.box(0.56, 0.24, 0.05), M('#9EE0F5', { transparent: true, opacity: 0.55 }), 0, 1.0, 0.68, { rx: -0.55, noOutline: true }), // aero visor
    cyl(0.06, 0.08, 0.42, MT, 0, 0.62, 0.48, { rx: -0.25 }), // steering column
    mesh(G.box(0.84, 0.06, 0.08), DK, 0, 1.0, 0.42), // handlebars
    cyl(0.045, 0.045, 0.18, YL, -0.42, 1.0, 0.42, { rz: Math.PI / 2, noOutline: true }),
    cyl(0.045, 0.045, 0.18, YL, 0.42, 1.0, 0.42, { rz: Math.PI / 2, noOutline: true }),
    mesh(G.box(0.08, 0.04, 0.12), MT, 0.36, 0.96, 0.38, { noOutline: true }), // thumb throttle lever
    cyl(0.16, 0.2, 0.38, MT, 0, 0.22, -1.5, { rx: Math.PI / 2 }), // jet pump nozzle
    mesh(G.box(0.06, 0.22, 0.34), DK, 0, 0.22, -1.68, { noOutline: true }), // steering vane
    mesh(G.box(0.12, 0.14, 0.55), color, -0.62, 0.18, -1.02, { noOutline: true }), // port stabilizer sponson
    mesh(G.box(0.12, 0.14, 0.55), color, 0.62, 0.18, -1.02, { noOutline: true }),  // starboard stabilizer sponson
    mesh(G.box(0.46, 0.04, 0.18), MT, 0, 0.34, -1.44, { rx: 0.4, noOutline: true }), // fold-down boarding step
    mesh(G.box(0.14, 0.09, 0.08), W, -0.32, 0.96, 0.64), // left wing mirror
    mesh(G.box(0.14, 0.09, 0.08), W, 0.32, 0.96, 0.64),  // right wing mirror
    mesh(G.sph(0.06, 0), M('#7EE8FF', { glow: true }), 0, 0.84, 1.38, { noOutline: true }), // bow LED
    mesh(G.sph(0.06, 0), M('#FF4B40', { glow: true }), -0.45, 0.46, -1.36, { noOutline: true }), // port tail marker
    mesh(G.sph(0.06, 0), M('#3BE06A', { glow: true }), 0.45, 0.46, -1.36, { noOutline: true }),  // starboard tail marker
  );
  mergeRigid(g);
  addShell(g, 0.035);
  g.userData.dynamic = true;
  return g;
}

export function createVessels(core, game) {
  K.style();
  const st = core.st, gen = core.gen;
  const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0; return Math.hypot(x - (ax + dx * t), z - (az + dz * t)); };
  const waterClear = (x, z, pad = 6) => {
    if (sdLand(x, z) < pad) return false;
    for (const b of BRIDGES) if (segDist(x, z, b.a[0], b.a[1], b.b[0], b.b[1]) < pad + b.w / 2) return false;
    if (segDist(x, z, 0, PIER.z0, 0, PIER.z1) < pad + PIER.w / 2) return false;
    for (const is of gen.farIslets || []) if (Math.hypot(x - is.x, z - is.z) < is.r + pad) return false;
    return true;
  };
  // The visible beach reaches ~4.5 m past the sdLand coastline (much more at piers and the Tribe Center plaza),
  // so a point only counts as water if there is no ground above the waterline there.
  const wet = (x, z) => { const g = gen.groundAt(x, z, 4); return g == null || g < WATER_Y - 0.25; };
  // half length / half width of each hull (metres): the whole hull must float, not just its centre
  const HULL = { speedboat: [4.4, 1.5], sailboat: [4.8, 1.6], ferry: [9.5, 3.2], jetski: [1.7, 0.7] };
  const HULL_PTS = [[0, 0], [1, 0], [-1, 0], [0.55, 1], [0.55, -1], [-0.6, 1], [-0.6, -1]];
  function hullClear(x, z, yaw, kind, pad = 1.0) {
    const [hl, hw] = HULL[kind] || HULL.speedboat, s = Math.sin(yaw), c = Math.cos(yaw);
    for (const [f, r] of HULL_PTS) { const px = x + s * hl * f + c * hw * r, pz = z + c * hl * f - s * hw * r; if (!waterClear(px, pz, pad) || !wet(px, pz)) return false; }
    return true;
  }
  // a spot where a boat of any heading floats: wet in a ring of radius r around it
  const roomy = (x, z, r = 6) => { if (!wet(x, z)) return false; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; if (!wet(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; } return true; };

  function nearestWaterSpot(px, pz, minClear = 4, maxR = 85) {
    let best = null, bd = Infinity;
    const r0 = st.swim ? 2 : 5;
    for (let r = r0; r <= maxR; r += 3.5) {
      const n = Math.max(12, Math.round(r * 0.9));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const wx = px + Math.cos(a) * r, wz = pz + Math.sin(a) * r;
        if (waterClear(wx, wz, minClear) && roomy(wx, wz)) {
          const d = Math.hypot(wx - px, wz - pz);
          if (d < bd) { bd = d; best = { x: wx, z: wz }; }
        }
      }
      if (best) return best;
    }
    return best;
  }

  // Animated water foam wake & spray particles
  const wakePool = [];
  const foamMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.65, depthWrite: false });
  const foamGeo = new THREE.CircleGeometry(1, 14);
  for (let i = 0; i < 36; i++) {
    const m = new THREE.Mesh(foamGeo, foamMat.clone());
    m.rotation.x = -Math.PI / 2; m.visible = false; core.scene.add(m);
    wakePool.push({ m, t: 9 });
  }
  const sprayPool = [];
  const sprayGeo = G.sph(0.18, 0);
  const sprayMat = new THREE.MeshBasicMaterial({ color: '#E8FAFF', transparent: true, opacity: 0.8 });
  for (let i = 0; i < 28; i++) {
    const m = new THREE.Mesh(sprayGeo, sprayMat);
    m.visible = false; core.scene.add(m);
    sprayPool.push({ m, vx: 0, vy: 0, vz: 0, t: 9 });
  }
  let wakeIdx = 0, sprayIdx = 0, wakeAcc = 0;
  function emitWaterFX(x, z, heading, speed, dt) {
    wakeAcc += dt * (speed > 2 ? 22 : 4);
    if (wakeAcc >= 1) {
      wakeAcc = 0;
      const sx = x - Math.sin(heading) * 1.4, sz = z - Math.cos(heading) * 1.4;
      const w = wakePool[wakeIdx++ % wakePool.length];
      w.m.position.set(sx, WATER_Y + 0.06, sz);
      w.m.scale.setScalar(speed > 2 ? 0.9 : 0.6);
      w.m.material.opacity = speed > 2 ? 0.72 : 0.35;
      w.t = 0; w.m.visible = true;
      if (speed > 3) {
        for (let k = 0; k < 2; k++) {
          const sp = sprayPool[sprayIdx++ % sprayPool.length];
          const side = k === 0 ? -1 : 1;
          sp.m.position.set(sx + Math.cos(heading) * side * 0.45, WATER_Y + 0.25, sz - Math.sin(heading) * side * 0.45);
          sp.vx = -Math.sin(heading) * speed * 0.15 + Math.cos(heading) * side * (1.8 + Math.random() * 2.4);
          sp.vy = 2.6 + Math.random() * 2.2;
          sp.vz = -Math.cos(heading) * speed * 0.15 - Math.sin(heading) * side * (1.8 + Math.random() * 2.4);
          sp.m.scale.setScalar(0.7 + Math.random() * 0.6);
          sp.t = 0; sp.m.visible = true;
        }
      }
    }
    for (const w of wakePool) {
      if (!w.m.visible) continue;
      w.t += dt;
      const k = w.t / 1.3;
      w.m.scale.setScalar(0.8 + k * 3.8);
      w.m.material.opacity = Math.max(0, 0.7 * (1 - k));
      if (k >= 1) w.m.visible = false;
    }
    for (const s of sprayPool) {
      if (!s.m.visible) continue;
      s.t += dt;
      s.vy -= 12 * dt;
      s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt;
      s.m.scale.multiplyScalar(Math.max(0.7, 1 - dt * 1.4));
      if (s.m.position.y < WATER_Y || s.t > 0.8) s.m.visible = false;
    }
  }

  const BUILDERS = {
    speedboat: { label: 'Speedboat', speed: 24, seatY: 1.05, camD: 10.5, camH: 4.0, build: () => V.speedboat('#3D7FD9') },
    sailboat: { label: 'Sailboat', speed: 15, seatY: 1.15, camD: 12.0, camH: 4.6, build: () => V.sailboat('#E2574C') },
    ferry: { label: 'Harbour Cruiser', speed: 17, seatY: 4.5, camD: 21.0, camH: 7.5, build: () => V.ferry('TRIBE CHARTER', '#F2C06B') },
    jetski: { label: 'Jet Ski', speed: 30, seatY: 0.78, camD: 6.2, camH: 2.3, build: () => makeJetSki('#FF5A36') },
  };

  let vessel = null, pickupDoor = null, banner = null, promptDismissedAt = -99999, charterSheet = null;
  let charterHud = null;

  function ensureBanner() {
    if (banner) return banner;
    banner = document.createElement('div');
    banner.style.cssText = 'position:fixed;bottom:74px;left:50%;transform:translateX(-50%);z-index:26;background:rgba(20,26,36,.92);color:#fff;border:2px solid #7EE04A;border-radius:14px;padding:9px 14px;display:flex;align-items:center;gap:10px;font:700 13px system-ui;box-shadow:0 10px 28px rgba(0,0,0,.35);backdrop-filter:blur(6px)';
    banner.innerHTML = `<span style="color:#7EE8FF">⚓ Near Water</span><span>Order a boat or ship to your position?</span><button type="button" data-ord style="background:#7EE04A;color:#12200D;border:none;border-radius:8px;padding:5px 11px;font:800 12px system-ui;cursor:pointer">Order Boat / Ship</button><button type="button" data-no style="background:#2E3646;color:#D6DCE6;border:none;border-radius:8px;padding:5px 8px;font:700 12px system-ui;cursor:pointer">✕</button>`;
    banner.querySelector('[data-ord]').onclick = () => { game.audio.sfx.click?.(); openOrderModal(); };
    banner.querySelector('[data-no]').onclick = () => { promptDismissedAt = performance.now(); hideBanner(); };
    document.body.append(banner);
    return banner;
  }
  function hideBanner() { if (banner) { banner.remove(); banner = null; } }

  function openOrderModal() {
    if (vessel) {
      game.toast?.(`${vessel.spec.label} is already nearby—press F to board!`);
      return;
    }
    if (!nearestWaterSpot(st.x, st.z, 3, 65)) {
      game.toast?.('Move closer to the sea or a shoreline to order a boat or ship.');
      return;
    }
    game.dialog?.({
      name: 'COASTAL VESSEL DISPATCH',
      sub: 'delivers right to your shore',
      text: 'Choose a boat or ship. It will sail directly to the water nearest you—press F when it arrives to board and open the 2D-in-3D destination chart.',
      opts: [
        ['🚤 Speedboat', () => orderVessel('speedboat'), 'go'],
        ['⛵ Sailboat', () => orderVessel('sailboat'), 'go'],
        ['🛳 Harbour Cruiser', () => orderVessel('ferry'), 'go'],
        ['🌊 Jet Ski', () => orderVessel('jetski'), 'go'],
        ['Cancel', null],
      ],
    });
  }

  function clearVessel() {
    if (!vessel) return;
    core.scene.remove(vessel.obj);
    if (pickupDoor) { const idx = core.doors.indexOf(pickupDoor); if (idx >= 0) core.doors.splice(idx, 1); pickupDoor = null; }
    vessel = null;
  }

  function orderVessel(kind = 'speedboat') {
    const spec = BUILDERS[kind] || BUILDERS.speedboat;
    const dock = nearestWaterSpot(st.x, st.z, 3, 70);
    if (!dock) { game.toast?.('No open water nearby for a vessel.'); return false; }
    clearVessel();
    promptDismissedAt = performance.now() + 25000;
    hideBanner();

    const obj = spec.build();
    // Pick verified open-water spawn position and compute island-avoiding A* path to dock
    let sx = dock.x + (dock.x - st.x) * 2.5, sz = dock.z + (dock.z - st.z) * 2.5;
    if (Math.hypot(sx - dock.x, sz - dock.z) < 18 || !waterClear(sx, sz, 9)) {
      let picked = null;
      const baseA = Math.atan2(dock.z - st.z, dock.x - st.x);
      for (const rad of [28, 42, 18]) {
        for (let i = 0; i < 12; i++) {
          const a = baseA + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6);
          const cx = dock.x + Math.cos(a) * rad, cz = dock.z + Math.sin(a) * rad;
          if (waterClear(cx, cz, 9)) { picked = [cx, cz]; break; }
        }
        if (picked) break;
      }
      if (picked) [sx, sz] = picked;
      else { sx = dock.x; sz = dock.z; }
    }
    const appPath = core.routeWater ? core.routeWater(sx, sz, dock.x, dock.z, 9) : routeWaterPath(sx, sz, dock.x, dock.z);
    obj.position.set(sx, WATER_Y + 0.1, sz);
    const lookPt = appPath[1] || [dock.x, dock.z];
    obj.lookAt(lookPt[0], WATER_Y + 0.1, lookPt[1]);
    core.scene.add(obj);

    pickupDoor = { id: 'ordered-vessel', kind: 'vessel', action: 'board_vessel', name: `BOARD ${spec.label.toUpperCase()} (F)`, x: dock.x, z: dock.z, interactR: 12.5, ry: 0, accent: '#7EE8FF', y: st.y };
    core.doors.push(pickupDoor);
    vessel = { kind, spec, obj, state: 'approaching', dock, dest: null, path: appPath, pathIdx: 1, sway: Math.random() * 6, driveSp: 0, roll: 0, pitch: 0 };
    game.audio.sfx.horn?.();
    game.toast?.(`${spec.label} dispatched around coastline! Press F or click it to board.`);
    return true;
  }

  function routeWaterPath(x0, z0, x1, z1) {
    if (core.routeWater) return core.routeWater(x0, z0, x1, z1, 10);
    return [[x0, z0], [x1, z1]];
  }

  function openSeaChart() {
    if (!vessel || charterSheet) return;
    game.closeAll?.();
    core.setInput?.(false);
    charterSheet = K.el('div', 'sx-sheet');
    charterSheet.style.cssText += ';background:rgba(7,15,28,.82);perspective:1250px';
    const wrap = document.createElement('div');
    wrap.style.cssText = 'width:min(960px,95vw);background:linear-gradient(180deg,#122238,#0B1626);border:2px solid #7EE8FF;border-radius:18px;padding:16px 18px;color:#F4F8FF;transform:rotateX(14deg);transform-style:preserve-3d;box-shadow:0 30px 70px rgba(0,0,0,.65),0 0 36px rgba(126,232,255,.18)';
    wrap.innerHTML = `<div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;flex-wrap:wrap">
      <div><h2 style="margin:0;font:900 18px system-ui;letter-spacing:.04em;color:#7EE8FF">2D-IN-3D SEA CHARTER · SELECT DESTINATION</h2>
      <small style="opacity:.8">Hover any island to pop it up with a white outline · Click a destination to sail, or choose Free Ride</small></div>
      <span style="flex:1"></span>
      <button type="button" data-free class="sx-btn" style="background:#7EE04A;color:#12200D;border:none;font-weight:800">Free Ride (WASD)</button>
      <button type="button" data-step class="sx-btn" style="background:#233955;color:#fff;border:1px solid #7EE8FF">Step Off Boat</button>
    </div>`;
    const cv = document.createElement('canvas'); cv.width = 1100; cv.height = 680;
    cv.style.cssText = 'width:100%;border-radius:12px;border:2px solid rgba(126,232,255,.45);display:block;cursor:pointer;transform:translateZ(24px);box-shadow:0 16px 32px rgba(0,0,0,.45)';
    const tip = document.createElement('div'); tip.style.cssText = 'margin-top:8px;font:700 13px system-ui;color:#B8EEFF'; tip.textContent = 'Hover any island destination…';
    wrap.append(cv, tip);
    charterSheet.append(wrap);
    document.body.append(charterSheet);

    let hover = null, mapApi = null, raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      mapApi = game.drawMap(cv, { cx: -20, cz: -40, span: 1180, theme: 'blueprint', layers: { grid: true, islands: true, buildings: true, labels: true, portals: true, ferries: true }, hover });
    };
    draw();

    cv.addEventListener('pointermove', (e) => {
      if (!mapApi) return;
      const r = cv.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * cv.width, my = (e.clientY - r.top) / r.height * cv.height;
      hover = mapApi.hit(mx, my);
      tip.textContent = hover ? `⛵ Sail to ${hover.item.name} · click to set course` : 'Hover any island destination…';
    });
    cv.addEventListener('click', (e) => {
      if (!mapApi) return;
      const r = cv.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * cv.width, my = (e.clientY - r.top) / r.height * cv.height;
      const hit = mapApi.hit(mx, my);
      const tgt = hit?.kind === 'land' ? hit.item : hit?.kind === 'building' ? LANDS[0] : null;
      if (!tgt) return;
      const shore = nearestWaterSpot(tgt.x, tgt.z + (tgt.hz || 20) + 12, 8, 95) || nearestWaterSpot(tgt.x, tgt.z, 8, 120);
      if (!shore) { game.toast?.('No safe harbour nearby that island.'); return; }
      closeSeaChart(false);
      startSailing(tgt, shore);
    });
    wrap.querySelector('[data-free]').onclick = () => { closeSeaChart(false); vessel.state = 'driving'; core.setInput?.(true); };
    wrap.querySelector('[data-step]').onclick = () => { closeSeaChart(true); };
  }

  let charterCtl = null;
  function closeSeaChart(disembark) {
    charterSheet?.remove(); charterSheet = null;
    if (disembark) {
      if (charterCtl) core.exitExt();
      core.setInput?.(true);
    } else core.setInput?.(true);
  }

  function showRideHud() {
    if (charterHud) return;
    charterHud = K.el('div', 'sx-hud');
    charterHud.style.cssText = 'left:14px;top:118px';
    charterHud.innerHTML = `<div style="font:900 12px system-ui;color:#7EE8FF;margin-bottom:4px">${vessel?.spec.label.toUpperCase()}</div><div style="font:600 11px system-ui;opacity:.88">W/S throttle · A/D carve turns · M 2D-in-3D Sea Map · F step off</div>`;
    core.container.append(charterHud);
    charterHud.spd = K.meter(charterHud, 'KNOTS');
  }
  function hideRideHud() { charterHud?.remove(); charterHud = null; }

  const camWant = new THREE.Vector3(), camLook = new THREE.Vector3();
  function boardVessel() {
    if (!vessel || vessel.state === 'sailing') return;
    hideBanner();
    vessel.state = 'driving';
    showRideHud();
    charterCtl = {
      world: true,
      get camera() { return core.persp; },
      update(dt, t) {
        if (!vessel) { core.exitExt(); return; }
        const o = vessel.obj, spSpec = vessel.spec;
        let spdNow = 0, bank = 0;

        if (vessel.state === 'driving' && !charterSheet) {
          const K2 = core.keys, stick = core.stick;
          const thr = (K2.has('w') || K2.has('arrowup') ? 1 : 0) - (K2.has('s') || K2.has('arrowdown') ? 1 : 0) - stick.y;
          const stDir = (K2.has('a') || K2.has('arrowleft') ? 1 : 0) - (K2.has('d') || K2.has('arrowright') ? 1 : 0) - stick.x;
          vessel.driveSp += thr * spSpec.speed * 1.3 * dt;
          const yaw0 = o.rotation.y;
          vessel.driveSp *= Math.pow(0.28, dt);
          vessel.driveSp = THREE.MathUtils.clamp(vessel.driveSp, -8, spSpec.speed);
          if (Math.abs(vessel.driveSp) > 0.25) {
            o.rotation.y += stDir * 1.9 * dt * Math.sign(vessel.driveSp);
            bank = stDir * 0.28 * (vessel.driveSp / spSpec.speed);
          }
          const nx = o.position.x + Math.sin(o.rotation.y) * vessel.driveSp * dt;
          const nz = o.position.z + Math.cos(o.rotation.y) * vessel.driveSp * dt;
          // whole-hull check; if the bow would touch land, try to glide along the coast, else bump back gently
          const stuck = !hullClear(o.position.x, o.position.z, o.rotation.y, vessel.kind);
          if (hullClear(nx, nz, o.rotation.y, vessel.kind) || (stuck && sdLand(nx, nz) >= sdLand(o.position.x, o.position.z))) { o.position.x = nx; o.position.z = nz; }
          else if (hullClear(nx, o.position.z, o.rotation.y, vessel.kind)) { o.position.x = nx; vessel.driveSp *= 0.92; }
          else if (hullClear(o.position.x, nz, o.rotation.y, vessel.kind)) { o.position.z = nz; vessel.driveSp *= 0.92; }
          else { if (Math.abs(vessel.driveSp) > 6) { game.audio.sfx.land?.(true); core.shake?.(0.12); } vessel.driveSp *= -0.25; }
          // turning in place must not swing the hull into the beach either
          if (o.rotation.y !== yaw0 && !hullClear(o.position.x, o.position.z, o.rotation.y, vessel.kind) && hullClear(o.position.x, o.position.z, yaw0, vessel.kind)) o.rotation.y = yaw0;
          spdNow = Math.abs(vessel.driveSp);
        } else if (vessel.state === 'sailing') {
          spdNow = spSpec.speed * 1.2;
          bank = Math.sin(t * 2.2) * 0.06;
        }

        // Dynamic wave motion: bobbing, planing pitch on speed, lean roll in turns + live water FX
        const kSp = Math.min(1, spdNow / spSpec.speed);
        if (vessel.state === 'driving') {
          const wave = Math.sin(t * (3.2 + kSp * 3.8) + vessel.sway) * (0.1 + kSp * 0.16);
          const chop = Math.cos(t * 6.5 + o.position.x * 0.1) * (0.015 + kSp * 0.055);
          const sailHeel = vessel.kind === 'sailboat' ? Math.sin(t * 1.4 + vessel.sway) * 0.07 + 0.08 : 0;
          vessel.pitch += (-kSp * 0.14 + chop - vessel.pitch) * Math.min(1, dt * 8);
          vessel.roll += (bank + sailHeel + Math.sin(t * 2.1 + vessel.sway) * 0.035 - vessel.roll) * Math.min(1, dt * 7);
          o.position.y = WATER_Y + 0.12 + wave;
          o.rotation.x = vessel.pitch;
          o.rotation.z = vessel.roll;
          if (o.userData.radar) o.userData.radar.rotation.y += dt * 3.5;
          emitWaterFX(o.position.x, o.position.z, o.rotation.y, spdNow, dt);
        }

        charterHud?.spd?.set(spdNow, spSpec.speed, `${Math.round(spdNow * 1.94)} kt`);

        // Rider pose leaning smoothly with the Jet Ski / Boat
        const p = o.position;
        st.x = p.x; st.y = p.y + spSpec.seatY; st.z = p.z;
        core.player.root.position.set(p.x, p.y + spSpec.seatY, p.z);
        core.player.root.rotation.set(vessel.pitch * 0.8, o.rotation.y, vessel.roll * 1.15);
        core.player.update(dt, { sit: true });

        // Dynamic smooth 3rd-person water chase camera
        const ang = o.rotation.y + st.yaw * 0.15;
        const back = spSpec.camD - kSp * (vessel.kind === 'jetski' ? 1.1 : 0.6);
        camWant.set(p.x - Math.sin(ang) * back, p.y + spSpec.camH + kSp * 0.45, p.z - Math.cos(ang) * back);
        camLook.set(p.x + Math.sin(o.rotation.y) * 5.5, p.y + 1.0, p.z + Math.cos(o.rotation.y) * 5.5);
        core.persp.position.lerp(camWant, Math.min(1, dt * 6.5));
        core.persp.lookAt(camLook);
      },
      exit() {
        hideRideHud();
        core.setPlayerVisible(true);
        core.player.root.rotation.set(0, 0, 0);
        if (vessel) {
          vessel.state = 'waiting';
          vessel.dock = { x: vessel.obj.position.x, z: vessel.obj.position.z };
          if (pickupDoor) { pickupDoor.x = vessel.dock.x; pickupDoor.z = vessel.dock.z; pickupDoor.y = st.y; }
          const d = vessel.dock;
          let lx = d.x, lz = d.z;
          for (let r = 3; r < 65; r += 3) {
            let found = false;
            for (let i = 0; i < 16; i++) {
              const a = (i / 16) * Math.PI * 2, tx = d.x + Math.cos(a) * r, tz = d.z + Math.sin(a) * r;
              const gy = gen.groundAt(tx, tz, 10);
              if (gy != null && gy >= -0.1) { lx = tx; lz = tz; found = true; break; }
            }
            if (found) break;
          }
          st.x = lx; st.z = lz; st.y = (gen.groundAt(lx, lz, 20) ?? 0) + 0.05; st.vy = 0; st.swim = false;
          core.player.root.position.set(st.x, st.y, st.z);
          core.walkCam?.(0, true);
        }
        charterCtl = null;
      },
      esc() { closeSeaChart(true); },
    };
    core.enterExt(charterCtl);
    openSeaChart();
  }

  function startSailing(land, shore) {
    if (!vessel) return;
    vessel.state = 'sailing';
    vessel.dest = { land, shore };
    vessel.path = routeWaterPath(vessel.obj.position.x, vessel.obj.position.z, shore.x, shore.z);
    vessel.pathIdx = 1;
    game.audio.sfx.horn?.();
    game.toast?.(`Setting course for ${land.name}…`);
  }

  core.addClick((e, { ray, setRay, mode }) => {
    if (mode !== 'walk' || !vessel) return false;
    setRay(e);
    const b = new THREE.Box3().setFromCenterAndSize(vessel.obj.position.clone().add(new THREE.Vector3(0, 1.5, 0)), new THREE.Vector3(8, 5, 14));
    if (ray.ray.intersectBox(b, new THREE.Vector3()) && Math.hypot(st.x - vessel.obj.position.x, st.z - vessel.obj.position.z) < 14) {
      boardVessel(); return true;
    }
    return false;
  });

  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select') || !core.input) return;
    const k = e.key.toLowerCase();
    if (core.mode === 'walk' && k === 'b' && gen.districtAt(st.x, st.z)?.id !== 'maker' && banner) openOrderModal();
    if (core.ext === charterCtl && charterCtl) {
      if (k === 'm') openSeaChart();
      if (k === 'f') closeSeaChart(true);
    }
  });

  core.addSystem({
    update(dt, t) {
      // NEVER show Order banner while an ordered vessel already exists — prevents infinite re-ordering!
      const nearSea = core.mode === 'walk' && !vessel && gen.districtAt(st.x, st.z)?.id !== 'maker' && (st.swim || (sdLand(st.x, st.z) > -7.5 && st.y < 3.2));
      if (nearSea && performance.now() - promptDismissedAt > 25000 && !charterSheet) ensureBanner();
      else if (!nearSea && banner) hideBanner();

      if (!vessel) return;
      const o = vessel.obj;
      if (vessel.state === 'approaching') {
        const tgt = vessel.path?.[vessel.pathIdx] || [vessel.dock.x, vessel.dock.z];
        const dx = tgt[0] - o.position.x, dz = tgt[1] - o.position.z, d = Math.hypot(dx, dz);
        const isLast = !vessel.path || vessel.pathIdx >= vessel.path.length - 1;
        o.position.y = WATER_Y + 0.12 + Math.sin(t * 3.0 + vessel.sway) * 0.14;
        if (!isLast && d < 5.0) {
          vessel.pathIdx++;
        } else if (d > 1.3) {
          const sp = Math.min(vessel.spec.speed * 0.95, isLast ? Math.max(4, d * 1.4) : vessel.spec.speed * 0.95);
          const step = Math.min(d, sp * dt);
          const nx = o.position.x + (dx / d) * step, nz = o.position.z + (dz / d) * step;
          // never cut across sand: if the hull would touch land, skip ahead to the next waypoint instead of jumping onto it
          if (hullClear(nx, nz, Math.atan2(dx, dz), vessel.kind, 0.6)) { o.position.x = nx; o.position.z = nz; }
          else if (!isLast) vessel.pathIdx++;
          else { vessel.dock = { x: o.position.x, z: o.position.z }; }
          const wantYaw = Math.atan2(dx, dz);
          let dy = wantYaw - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          o.rotation.y += dy * Math.min(1, dt * 7);
          o.rotation.x = -0.07 + Math.cos(t * 4.2) * 0.03;
          o.rotation.z = Math.max(-0.18, Math.min(0.18, dy * 0.35)) + Math.sin(t * 2.2) * 0.03;
          if (o.userData.radar) o.userData.radar.rotation.y += dt * 3.5;
          emitWaterFX(o.position.x, o.position.z, o.rotation.y, sp, dt);
        } else {
          vessel.state = 'waiting';
          o.rotation.x = 0; o.rotation.z = 0;
          game.audio.sfx.horn?.();
          game.toast?.(`${vessel.spec.label} has arrived! Press F nearby or click it to board.`);
        }
        if (pickupDoor) { pickupDoor.x = o.position.x; pickupDoor.z = o.position.z; pickupDoor.y = st.y; }
      } else if (vessel.state === 'waiting') {
        o.position.y = WATER_Y + 0.1 + Math.sin(t * 2 + vessel.sway) * 0.12;
        o.rotation.x = Math.sin(t * 1.5 + vessel.sway) * 0.025;
        o.rotation.z = Math.cos(t * 1.9 + vessel.sway) * 0.04;
        if (o.userData.radar) o.userData.radar.rotation.y += dt * 2.2;
        emitWaterFX(o.position.x, o.position.z, o.rotation.y, 0, dt);
        if (pickupDoor) { pickupDoor.x = o.position.x; pickupDoor.z = o.position.z; pickupDoor.y = st.y; }
      } else if (vessel.state === 'sailing') {
        const tgt = vessel.path[vessel.pathIdx];
        if (!tgt) {
          vessel.state = 'waiting';
          vessel.dock = vessel.dest.shore;
          if (pickupDoor) { pickupDoor.x = o.position.x; pickupDoor.z = o.position.z; pickupDoor.y = st.y; }
          game.audio.sfx.horn?.();
          game.toast?.(`Arrived at ${vessel.dest.land.name}! Disembarking…`);
          core.exitExt();
          return;
        }
        const dx = tgt[0] - o.position.x, dz = tgt[1] - o.position.z, d = Math.hypot(dx, dz);
        if (d < 4.5) vessel.pathIdx++;
        else {
          const step = Math.min(d, vessel.spec.speed * 1.45 * dt);
          const nx = o.position.x + (dx / d) * step, nz = o.position.z + (dz / d) * step;
          if (hullClear(nx, nz, Math.atan2(dx, dz), vessel.kind, 0.6) || !hullClear(o.position.x, o.position.z, o.rotation.y, vessel.kind, 0.6)) { o.position.x = nx; o.position.z = nz; }
          else if (vessel.pathIdx < vessel.path.length - 1) vessel.pathIdx++;
          else vessel.path.length = vessel.pathIdx; // close enough to the shore: arrive here instead of beaching
          const wantYaw = Math.atan2(dx, dz);
          let dy = wantYaw - o.rotation.y;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          o.rotation.y += dy * Math.min(1, dt * 6);
          vessel.pitch += (-0.09 + Math.cos(t * 4.5) * 0.035 - vessel.pitch) * Math.min(1, dt * 7);
          vessel.roll += (Math.max(-0.22, Math.min(0.22, dy * 0.45)) + Math.sin(t * 2.2) * 0.04 - vessel.roll) * Math.min(1, dt * 7);
          o.position.y = WATER_Y + 0.14 + Math.sin(t * 3.4 + vessel.sway) * 0.15;
          o.rotation.x = vessel.pitch; o.rotation.z = vessel.roll;
          if (o.userData.radar) o.userData.radar.rotation.y += dt * 3.5;
          emitWaterFX(o.position.x, o.position.z, o.rotation.y, vessel.spec.speed * 1.2, dt);
        }
      }
    },
  });

  return {
    orderVessel,
    openOrderModal,
    boardVessel,
    openSeaChart,
    get current() { return vessel; },
    nearestWaterSpot, hullClear,
  };
}
