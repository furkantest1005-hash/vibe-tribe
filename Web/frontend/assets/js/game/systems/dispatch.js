// Delivery & Emergency Dispatch system:
// - Phone Order App: order bicycles, open-space helicopters, or waterborne boats/ships/jet skis (no civilian street traffic cars).
// - Phone 911 Emergency Dispatch: state your current location -> Police (Cruiser / Patrol Boat / Helicopter) or Ambulance arrives with siren & lightbars.
import * as THREE from 'three';
import { M, G, mesh } from '../toon.js';
import { createCharacter, npcOutfit } from '../character.js';
import { bike } from '../props.js';
import { policeCruiser, ambulance, speedboat } from '../vehicles.js';
import { sdLand, sdRR } from '../worldgen.js';
import { makeHeli } from './heli.js';
import * as K from './kit.js';

export function createDispatch(core, game) {
  const st = core.st, gen = core.gen, LANDS = core.LANDS, WATER_Y = core.WATER_Y;
  const spawned = []; // ordered driveable land vehicles: { kind, label, obj, door, x, z, ry, sirenOn }
  const units = [];   // active 911 dispatched units: { service, mode, obj, tx, tz, t, state, npc, lightbar, sirenT }
  let activeDrive = null, ctl = null, hud = null;

  function findOpenSpace(px, pz, minR = 6.5, maxR = 26) {
    const test = (x, z) => {
      if (sdLand(x, z) > -minR) return false;
      const g = gen.groundAt(x, z, 30); if (g == null || gen.blockedAt(x, z, g)) return false;
      const [cx, cz] = gen.collide(x, z, minR * 0.78, g);
      return Math.hypot(cx - x, cz - z) < 0.25;
    };
    if (test(px, pz)) return { x: px, z: pz, y: gen.groundAt(px, pz, 30) ?? 0 };
    for (let rad = 5; rad <= maxR; rad += 3.5) {
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2, x = px + Math.cos(a) * rad, z = pz + Math.sin(a) * rad;
        if (test(x, z)) return { x, z, y: gen.groundAt(x, z, 30) ?? 0 };
      }
    }
    return null;
  }

  function order(kind) {
    const vessels = window.__vt?.S?.vessels;
    const heli = window.__vt?.S?.heli;
    if (['speedboat', 'sailboat', 'ferry', 'jetski'].includes(kind)) {
      const nearWater = st.swim || sdLand(st.x, st.z) > -10 || !!vessels?.nearestWaterSpot(st.x, st.z, 5, 28);
      if (!nearWater || !vessels?.nearestWaterSpot(st.x, st.z, 5, 36)) {
        return { ok: false, msg: 'You need to be in or right near water to order boats, ships, or jet skis!' };
      }
      const ok = vessels.orderVessel(kind);
      return { ok: !!ok, msg: ok ? `${kind.toUpperCase()} dispatched! Look toward the water edge and press F to board.` : 'Could not find open water nearby.' };
    }
    if (kind === 'heli') {
      if (core.mode !== 'walk') return { ok: false, msg: 'Go outside first before ordering a helicopter.' };
      const spot = findOpenSpace(st.x + Math.sin(st.face) * 7, st.z + Math.cos(st.face) * 7, 6.2, 24);
      if (!spot) {
        return { ok: false, msg: 'Helicopter needs an open landing zone (~7 m clear ground away from buildings and water).' };
      }
      const idx = heli?.spawnAt(spot.x, spot.z, '#2FA394');
      game.audio.sfx.notify?.();
      game.toast?.('Helicopter landed nearby! Walk up and press F (or click it) to fly.');
      return { ok: idx != null, msg: 'Helicopter landed in open space nearby! Press F by the cabin to fly.' };
    }
    if (kind === 'bike') {
      if (core.mode !== 'walk') return { ok: false, msg: 'Step outside on land before ordering a bicycle.' };
      const spot = findOpenSpace(st.x + Math.sin(st.face) * 3.5, st.z + Math.cos(st.face) * 3.5, 1.5, 16) || { x: st.x + 2, z: st.z + 2, y: gen.groundAt(st.x + 2, st.z + 2, 20) ?? 0 };
      if (sdLand(spot.x, spot.z) > -1.2) return { ok: false, msg: 'Move onto dry land away from water to order a bicycle.' };
      const obj = bike(0);
      obj.position.set(spot.x, spot.y + 0.04, spot.z);
      obj.rotation.y = st.face;
      core.scene.add(obj);
      const label = 'ORDERED ROAD BICYCLE';
      const vIdx = spawned.length;
      const door = { id: 'drv-' + vIdx, kind: 'vehicle', action: 'drive_vehicle', vehicle: vIdx, name: 'RIDE BIKE (F)', x: spot.x, z: spot.z, interactR: 4.5, ry: 0, accent: '#7EE04A', y: spot.y };
      core.doors.push(door);
      spawned.push({ kind: 'bike', label, obj, door, x: spot.x, z: spot.z, ry: st.face, sp: 0, maxSp: 17, sirenOn: false });
      game.audio.sfx.buy?.();
      game.toast?.(`${label} delivered! Press F next to it to ride.`);
      return { ok: true, msg: `${label} parked beside you! Press F to ride.` };
    }
    return { ok: false, msg: 'Unknown delivery option.' };
  }

  function enterVehicle(idx) {
    const v = spawned[idx]; if (!v || activeDrive) return;
    activeDrive = v; v.sp = 0;
    core.setPlayerVisible(v.kind === 'bike');
    hud = K.el('div', 'sx-hud');
    hud.style.cssText = 'left:14px;top:118px';
    hud.innerHTML = `<div style="font:900 12px system-ui;color:#7EE04A;margin-bottom:4px">${v.label}</div><div style="font:600 11px system-ui;opacity:.85">W/S drive · A/D steer · H horn${v.kind === 'policeCar' ? ' · G siren' : ''} · F exit</div>`;
    core.container.append(hud); hud.spd = K.meter(hud, 'SPEED');
    ctl = {
      world: true,
      get camera() { return core.persp; },
      update: stepDrive,
      ambience: () => ({ height: st.y, shore: 25, coast: 25 }),
      exit() {
        if (!activeDrive) return;
        const ex = activeDrive;
        activeDrive = null; ctl = null;
        core.setPlayerVisible(true); core.player.root.rotation.z = 0;
        hud?.remove(); hud = null;
        const [sx, sz] = gen.collide(ex.x + Math.cos(ex.ry) * 2.2, ex.z - Math.sin(ex.ry) * 2.2, 0.45, st.y);
        st.x = sx; st.z = sz; st.y = gen.groundAt(sx, sz, 30) ?? 0; st.vy = 0; st.swim = false;
        core.player.root.position.set(st.x, st.y + 0.08, st.z);
        ex.door.x = ex.x; ex.door.z = ex.z; ex.door.y = gen.groundAt(ex.x, ex.z, 20) ?? 0;
      },
      esc() {},
    };
    core.enterExt(ctl);
    game.audio.sfx.door?.();
  }

  const camP = new THREE.Vector3(), camL = new THREE.Vector3();
  function stepDrive(dt) {
    const v = activeDrive; if (!v) return;
    const K2 = core.keys, stick = core.stick;
    const thr = (K2.has('w') || K2.has('arrowup') ? 1 : 0) - (K2.has('s') || K2.has('arrowdown') ? 1 : 0) - stick.y;
    const stDir = (K2.has('a') || K2.has('arrowleft') ? 1 : 0) - (K2.has('d') || K2.has('arrowright') ? 1 : 0) - stick.x;
    const accel = v.kind === 'bike' ? 18 : 26;
    v.sp += thr * accel * dt;
    v.sp *= Math.pow(0.18, dt);
    v.sp = THREE.MathUtils.clamp(v.sp, -10, v.maxSp);
    if (Math.abs(v.sp) > 0.35) v.ry += stDir * 2.2 * dt * Math.sign(v.sp);
    const nx = v.x + Math.sin(v.ry) * v.sp * dt, nz = v.z + Math.cos(v.ry) * v.sp * dt;
    if (sdLand(nx, nz) < 0.8) {
      const [cx, cz] = gen.collide(nx, nz, v.kind === 'bike' ? 0.55 : 1.35, v.obj.position.y);
      if (Math.hypot(cx - nx, cz - nz) < 0.4) { v.x = cx; v.z = cz; } else v.sp *= 0.2;
    } else v.sp *= -0.3;
    const gy = gen.groundAt(v.x, v.z, 20) ?? 0;
    v.obj.position.set(v.x, gy + 0.04, v.z);
    v.obj.rotation.y = v.ry + (v.kind === 'bike' ? -Math.PI / 2 : 0);
    st.x = v.x; st.y = gy; st.z = v.z; st.face = v.ry;
    if (v.kind === 'bike') {
      // lean into the curve (more with speed), spin the wheels, rider pedals in step with the speed
      const want = THREE.MathUtils.clamp(-stDir * Math.abs(v.sp) * 0.028, -0.42, 0.42);
      v.lean = (v.lean || 0) + (want - (v.lean || 0)) * Math.min(1, dt * 5);
      v.obj.rotation.order = 'YXZ'; v.obj.rotation.x = v.lean;
      v.spokes ||= v.obj.children.filter(m => m.isMesh && Math.abs(Math.abs(m.position.x) - 0.56) < 1e-3 && m.geometry?.type === 'BoxGeometry');
      for (const s of v.spokes) s.rotation.z -= v.sp / 0.34 * dt;
      const up = new THREE.Vector3(0, 0.58, 0).applyEuler(new THREE.Euler(0, 0, -v.lean)); // rider tilts with the bike
      core.player.root.position.set(v.x + Math.cos(v.ry) * up.x, gy + up.y, v.z - Math.sin(v.ry) * up.x);
      core.player.root.rotation.order = 'YXZ'; core.player.root.rotation.y = v.ry; core.player.root.rotation.z = -v.lean;
      core.player.update(dt, { sit: true, ride: Math.abs(v.sp) });
    }
    hud?.spd?.set(Math.abs(v.sp), v.maxSp, `${Math.round(Math.abs(v.sp) * 3.6)} km/h`);
    camP.set(v.x - Math.sin(v.ry) * 9.5, gy + 4.4, v.z - Math.cos(v.ry) * 9.5);
    camL.set(v.x + Math.sin(v.ry) * 4, gy + 1.5, v.z + Math.cos(v.ry) * 4);
    core.persp.position.lerp(camP, Math.min(1, dt * 6));
    core.persp.lookAt(camL);
  }

  K.onKeys(core, (k) => {
    if (!activeDrive || core.ext !== ctl) return;
    if (k === 'f') core.exitExt();
    if (k === 'h') core.sound('horn', { pos: [activeDrive.x, st.y + 1, activeDrive.z] });
    if (k === 'g' && activeDrive.kind === 'policeCar') {
      activeDrive.sirenOn = !activeDrive.sirenOn;
      if (activeDrive.sirenOn) game.audio.sfx.siren?.();
      game.toast?.(activeDrive.sirenOn ? 'Police siren ON' : 'Police siren OFF');
    }
  });

  // ---------------- 911 Emergency Dispatch (Police / Ambulance)
  function call911({ service = 'police', locationText = '', islandId = 'current' } = {}) {
    if (!locationText || !locationText.trim()) return { ok: false, msg: 'Please state your current location before dispatching 911!' };
    if (core.mode !== 'walk') { core.exitExt?.(); core.exitInside?.(); core.setMode?.('walk', { instant: true }); }

    const targetLand = islandId === 'current' ? null : LANDS.find(l => l.id === islandId);
    const tx = targetLand ? targetLand.x : st.x;
    const tz = targetLand ? targetLand.z + 10 : st.z;
    const inWater = sdLand(tx, tz) > -1.0;
    const landObj = LANDS.find(l => sdRR(tx - l.x, tz - l.z, l.hx, l.hz, l.r) < 12);
    const useHeli = !inWater && landObj && !['main', 'review', 'dock', 'airport', 'prison'].includes(landObj.id);
    const mode = inWater ? 'boat' : useHeli ? 'heli' : 'road';

    const startA = Math.random() * 6.28;
    const spawnDist = mode === 'heli' ? 95 : 28;
    let sx = tx + Math.cos(startA) * spawnDist, sz = tz + Math.sin(startA) * spawnDist;
    let boatPath = null;
    if (mode === 'boat') {
      const spot = window.__vt?.S?.vessels?.nearestWaterSpot(tx, tz, 6, 60);
      if (spot) {
        const off = window.__vt?.S?.vessels?.nearestWaterSpot(spot.x + Math.cos(startA) * 32, spot.z + Math.sin(startA) * 32, 7, 50);
        if (off) { sx = off.x; sz = off.z; } else { sx = spot.x; sz = spot.z; }
        boatPath = core.routeWater ? core.routeWater(sx, sz, spot.x, spot.z, 8) : [[sx, sz], [spot.x, spot.z]];
      }
    } else if (mode === 'road') {
      // Snap spawn onto nearby island ground so vehicle rolls smoothly up the road
      sx = landObj ? landObj.x + (tx >= landObj.x ? -Math.min(28, landObj.hx - 8) : Math.min(28, landObj.hx - 8)) : tx + 22;
      sz = landObj ? landObj.z + (tz >= landObj.z ? -Math.min(24, landObj.hz - 8) : Math.min(24, landObj.hz - 8)) : tz + 20;
    }

    let obj;
    if (mode === 'boat') {
      obj = speedboat(service === 'police' ? '#1D417A' : '#E2574C');
      const bar = mesh(G.box(0.8, 0.16, 0.25), M(service === 'police' ? '#3D7FD9' : '#FF3B30', { glow: true }), 0, 1.5, -0.2, { noOutline: true });
      obj.add(bar);
    } else if (mode === 'heli') {
      obj = makeHeli(service === 'police' ? '#1D417A' : '#E2574C');
    } else {
      obj = service === 'police' ? policeCruiser() : ambulance();
    }
    const sy = mode === 'heli' ? 36 : mode === 'boat' ? WATER_Y + 0.12 : (gen.groundAt(sx, sz, 20) ?? 0) + 0.05;
    obj.position.set(sx, sy, sz);
    core.scene.add(obj);

    const u = {
      id: '911-' + Date.now(), service, mode, obj, tx, tz, path: boatPath, pathIdx: 1, t: 0, sirenT: 0, state: 'enroute', locationText: locationText.trim(),
      npc: null,
    };
    units.push(u);
    game.audio.sfx.siren?.();
    const kindName = service === 'police'
      ? (mode === 'boat' ? 'Police Patrol Boat' : mode === 'heli' ? 'Police Chopper' : 'Vibe PD Cruiser')
      : (mode === 'boat' ? 'Marine Rescue Boat' : mode === 'heli' ? 'Medevac Chopper' : 'Tribe General Ambulance');
    game.toast?.(`🚨 ${kindName} dispatched to "${u.locationText}"!`);
    game.message?.('911 DISPATCH', `${kindName} en route to ${u.locationText}. Hold tight!`);
    return { ok: true, msg: `${kindName} dispatched to ${u.locationText} with sirens active!` };
  }

  function stepUnits(dt, t) {
    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i];
      u.t += dt; u.sirenT -= dt;
      const p = u.obj.position;
      if (u.state === 'enroute') {
        const stopD = u.mode === 'heli' ? 5.5 : 4.2;
        const tgtPt = (u.mode === 'boat' && u.path && u.path[u.pathIdx]) ? u.path[u.pathIdx] : [u.tx, u.tz];
        const isLastPt = u.mode !== 'boat' || !u.path || u.pathIdx >= u.path.length - 1;
        const dx = tgtPt[0] - p.x, dz = tgtPt[1] - p.z, d = Math.hypot(dx, dz);
        if (u.mode === 'heli') u.obj.userData.rotor.rotation.y += dt * 32;
        if (!isLastPt && d < 5.0) { u.pathIdx++; continue; }
        if (d > stopD) {
          const sp = u.mode === 'heli' ? 28 : u.mode === 'boat' ? 18 : 17;
          p.x += dx / d * sp * dt; p.z += dz / d * sp * dt;
          if (u.mode === 'heli') {
            const targetY = (gen.groundAt(u.tx, u.tz, 30) ?? 0) + (d < 22 ? Math.max(0.1, (d / 22) * 28) : 28);
            p.y += (targetY - p.y) * Math.min(1, dt * 3);
          } else if (u.mode === 'road') {
            p.y = (gen.groundAt(p.x, p.z, 20) ?? 0) + 0.05;
          } else {
            p.y = WATER_Y + 0.12 + Math.sin(t * 3.0) * 0.12;
            u.obj.rotation.x = -0.07 + Math.cos(t * 4.5) * 0.03;
            u.obj.rotation.z = Math.sin(t * 2.4) * 0.05;
          }
          u.obj.rotation.y = Math.atan2(dx, dz);
          if (u.sirenT <= 0) { u.sirenT = 4.5; core.sound('siren', { pos: [p.x, p.y + 1, p.z] }); }
        } else {
          u.state = 'arrived'; u.t = 0;
          if (u.mode === 'heli') p.y = (gen.groundAt(p.x, p.z, 30) ?? 0) + 0.1;
          game.audio.sfx.sirenArrive?.();
          const role = u.service === 'police' ? 'police' : 'medic';
          const name = u.service === 'police' ? 'OFFICER DIAL' : 'PARAMEDIC JADE';
          const c = createCharacter(npcOutfit(u.id, null, role), { detail: 'hi' });
          const nx = p.x + Math.cos(u.obj.rotation.y) * 2.2, nz = p.z - Math.sin(u.obj.rotation.y) * 2.2;
          const ny = (gen.groundAt(nx, nz, 20) ?? p.y);
          c.root.position.set(nx, ny + 0.08, nz);
          core.scene.add(c.root);
          const npc = {
            id: u.id + '-npc', name, role, job: u.service === 'police' ? 'emergency police unit' : 'emergency paramedic',
            mode: 'stand', char: c, x: nx, z: nz, baseRy: Math.atan2(st.x - nx, st.z - nz), home: { x: nx, z: nz, r: 0 },
            onTalk: () => game.dialog({
              name, role, sub: `911 arrival · ${u.locationText}`,
              text: u.service === 'police'
                ? `Unit arrived at ${u.locationText}! The perimeter is secure and nearby troublemakers are under control.`
                : `Medical crew arrived at ${u.locationText}! We checked your vitals — full HP restored plus an energy boost!`,
              opts: [['Thank you!', null]],
            }),
          };
          core.npcs.push(npc);
          u.npc = npc;
          if (u.service === 'medic') {
            window.__vt?.S?.town?.healPlayer?.();
            core.buff?.('speed', 60);
            game.toast?.('🚑 Paramedic stabilized you! Full HP + Speed boost.');
            game.audio.speak?.(`Paramedics arrived at ${u.locationText}. Full health restored!`, 'medic');
          } else {
            // Calm/dismiss any active nearby hostile NPCs cleanly
            let cleared = 0;
            for (const other of core.npcs) {
              if (other.mode === 'hostile' && Math.hypot(other.char.root.position.x - p.x, other.char.root.position.z - p.z) < 55) {
                other.mode = 'sit'; other.char.emote('bow', 2); cleared++;
              }
            }
            game.toast?.(cleared ? '🚓 Police calmed nearby troublemakers!' : '🚓 Police unit on scene! Talk with Officer Dial (E).');
            game.audio.speak?.(`Vibe PD arrived at ${u.locationText}. Area secured!`, 'police');
          }
        }
      } else if (u.t > 45) {
        // Depart cleanly after assisting
        core.scene.remove(u.obj);
        if (u.npc) { core.scene.remove(u.npc.char.root); const idx = core.npcs.indexOf(u.npc); if (idx >= 0) core.npcs.splice(idx, 1); }
        units.splice(i, 1);
      }
    }
  }

  core.addSystem({ update: stepUnits });
  return {
    order, enterVehicle, call911, findOpenSpace,
    get spawnedCount() { return spawned.length; },
    get unitCount() { return units.length; },
  };
}
