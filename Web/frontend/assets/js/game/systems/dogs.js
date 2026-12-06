// Island dogs: strays that wander, bark and come over to say hi; G pets the nearest one, adopted dogs
// follow you everywhere, T throws a ball for your dog, and Biscuit the corgi is lost somewhere.
import * as THREE from 'three';
import { M, G, mesh } from '../toon.js';
import { makeDog, BREEDS, BREED_KEYS } from '../dog.js';
import * as K from './kit.js';

const KEY = 'vt.dog.v1';
const HOMES = [
  { x: 6, z: 8, r: 18 }, { x: -18, z: -14, r: 14 }, { x: 22, z: -20, r: 14 }, { x: -130, z: -306, r: 12 }, { x: -150, z: -292, r: 8 },
  { x: 170, z: 70, r: 22 }, { x: 250, z: -180, r: 24 }, { x: -250, z: 160, r: 18 }, { x: 70, z: -330, r: 16 }, { x: -455, z: 40, r: 16 },
];
export function createDogs(core, game) {
  K.style();
  const st = core.st, gen = core.gen;
  const save = (() => { try { return { pet: [], dog: null, biscuit: 'lost', fetches: 0, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { pet: [], dog: null, biscuit: 'lost', fetches: 0 }; } })();
  const persist = () => localStorage.setItem(KEY, JSON.stringify(save));
  const hearts = K.particles(core.scene, { n: 120, size: 0.6, color: '#FF5A8A', gravity: 1.5, drag: 1 });
  const ground = (x, z, y = 50) => gen.groundAt(x, z, y);
  const dogs = HOMES.map((h, i) => { const breed = BREED_KEYS[i % BREED_KEYS.length]; const d = makeDog(breed); core.scene.add(d.root); return { id: 'stray' + i, d, home: h, x: h.x, z: h.z, tx: h.x, tz: h.z, wait: Math.random() * 3, mode: 'roam', face: 0, barkT: K.rnd(5, 20), name: BREEDS[breed].name, sitT: 0 }; });
  dogs.forEach(o => { o.y = ground(o.x, o.z) ?? 0; });
  // Biscuit, the lost corgi (on the cliff top at Cascade Cove)
  const biscuit = { id: 'biscuit', d: makeDog('corgi'), x: -150, z: -366, y: 24, mode: save.biscuit === 'home' ? 'home' : 'lost', face: 0, wait: 0, tx: -150, tz: -366, home: { x: -150, z: -366, r: 4 }, barkT: 3, name: 'BISCUIT' };
  { const tag = mesh(G.torus(0.12, 0.03, 4, 12), M('#FF5A8A'), 0, 0.55, 0.42, { noOutline: true }); biscuit.d.root.add(tag); }
  core.scene.add(biscuit.d.root); if (biscuit.mode === 'home') { biscuit.x = -160; biscuit.z = -292; }
  biscuit.y = ground(biscuit.x, biscuit.z, 40) ?? 0;
  // your own dog
  let pet = null; function spawnPet() { if (pet) { core.scene.remove(pet.d.root); pet = null; } if (!save.dog) return; const d = makeDog(save.dog.breed); core.scene.add(d.root); pet = { d, x: st.x - 1.5, z: st.z - 1.5, y: st.y, face: 0, name: save.dog.name, state: 'follow' }; }
  spawnPet();
  // ball
  const ball = mesh(G.sph(0.14, 1), '#C8F04A', 0, -50, 0, { noOutline: true }); core.scene.add(ball); let thrown = null;

  function stepDog(o, dt, t, speedTo) {
    const dx = o.tx - o.x, dz = o.tz - o.z, d = Math.hypot(dx, dz); let sp = 0;
    if (d > 0.3) { sp = Math.min(speedTo, d * 2); let nx = o.x + dx / d * sp * dt, nz = o.z + dz / d * sp * dt; [nx, nz] = gen.collide(nx, nz, 0.3, o.y); const g = ground(nx, nz, o.y + 1); if (g != null && Math.abs(g - o.y) < 1.2) { o.x = nx; o.z = nz; o.y += (g - o.y) * Math.min(1, dt * 10); } else { o.tx = o.x; o.tz = o.z; } o.face += K.angDiff(o.face, Math.atan2(dx, dz)) * Math.min(1, dt * 8); }
    o.d.root.position.set(o.x, o.y, o.z); o.d.root.rotation.y = o.face; return sp;
  }
  let near = null, hintEl = null;
  function update(dt, t) {
    const walk = core.mode === 'walk'; near = null; let nd = 2.6;
    for (const o of [...dogs, biscuit]) {
      const dp = Math.hypot(st.x - o.x, st.z - o.z), vis = dp < 90 && core.mode !== 'map' && core.mode !== 'inside'; o.d.root.visible = vis || core.mode === 'map'; if (!vis) continue;
      if (o === biscuit && o.mode === 'follow') { const back = Math.hypot(o.x - (-160), o.z - (-298)); o.tx = st.x - Math.sin(st.face) * 1.6; o.tz = st.z - Math.cos(st.face) * 1.6; const sp = stepDog(o, dt, t, dp > 4 ? 6.5 : 3); o.d.update(dt, { speed: sp, wag: 1 }); if (dp > 30) { o.x = st.x - 1; o.z = st.z - 1; o.y = st.y; } if (back < 9) { o.mode = 'home'; save.biscuit = 'home'; persist(); game.reward(20, 'Biscuit is home! · +20 coins', 'LOST DOG FOUND'); game.audio.sfx.bark(1.3); game.unlock?.('dogfinder'); o.home = { x: -160, z: -292, r: 4 }; } continue; }
      if (o.mode === 'lost') { o.barkT -= dt; if (o.barkT <= 0 && dp < 60) { o.barkT = K.rnd(3, 6); core.sound('bark', { pos: [o.x, o.y, o.z] }); o.d.update(0, { bark: 1 }); } o.d.update(dt, { speed: 0, sit: true, wag: dp < 6 ? 1 : 0.2 }); o.d.root.position.set(o.x, o.y, o.z); }
      else {
        o.wait -= dt; o.sitT -= dt;
        const friendly = dp < 7 && walk && o.mode !== 'sit';
        if (friendly) { o.tx = st.x - Math.sin(Math.atan2(st.x - o.x, st.z - o.z)) * 1.4; o.tz = st.z - Math.cos(Math.atan2(st.x - o.x, st.z - o.z)) * 1.4; }
        else if (o.wait <= 0) { const a = Math.random() * 6.28, r = Math.random() * o.home.r; o.tx = o.home.x + Math.cos(a) * r; o.tz = o.home.z + Math.sin(a) * r; o.wait = K.rnd(2, 7); if (Math.random() < 0.3) o.sitT = K.rnd(2, 5); }
        const sp = o.sitT > 0 ? 0 : stepDog(o, dt, t, friendly ? 3.2 : 1.6);
        o.d.update(dt, { speed: sp, sit: o.sitT > 0 && sp < 0.1, wag: dp < 6 ? 1 : 0.3, beg: dp < 2.2 });
        o.barkT -= dt; if (o.barkT <= 0) { o.barkT = K.rnd(12, 30); if (dp < 50) { core.sound('bark', { pos: [o.x, o.y, o.z] }); o.d.update(0, { bark: 1 }); } }
      }
      if (dp < nd && walk) { nd = dp; near = o; }
    }
    // own dog follows, fetches
    if (pet) {
      const p = pet; const vis = core.mode === 'walk'; p.d.root.visible = vis; if (vis && !p.wasVis) { p.x = st.x - 1.2; p.z = st.z - 1.2; p.y = st.y; } p.wasVis = vis; // hidden while you dive, fly, ride or are in space; it waits and catches up
      if (vis) {
        if (thrown) { thrown.t += dt; if (thrown.phase === 'fly') { const k = Math.min(1, thrown.t / thrown.dur); ball.position.lerpVectors(thrown.a, thrown.b, k); ball.position.y += Math.sin(k * Math.PI) * thrown.h; if (k >= 1) { thrown.phase = 'ground'; game.audio.sfx.land?.(false); } }
          p.tx = thrown.phase === 'carry' ? st.x - Math.sin(st.face) * 1.3 : ball.position.x; p.tz = thrown.phase === 'carry' ? st.z - Math.cos(st.face) * 1.3 : ball.position.z;
          if (thrown.phase !== 'carry' && Math.hypot(p.x - ball.position.x, p.z - ball.position.z) < 0.6 && thrown.phase === 'ground') { thrown.phase = 'carry'; core.sound('bark', { pos: [p.x, p.y, p.z] }); }
          if (thrown.phase === 'carry') { ball.position.set(p.x + Math.sin(p.face) * 0.55, p.y + 0.45, p.z + Math.cos(p.face) * 0.55); if (Math.hypot(p.x - st.x, p.z - st.z) < 1.8) { thrown = null; ball.position.y = -50; save.fetches++; persist(); hearts.emit(p.x, p.y + 1, p.z, 0, 1.5, 0, 1); game.audio.sfx.pet(); if (save.fetches === 5) game.unlock?.('fetch'); } } }
        else { const behind = Math.hypot(st.x - p.x, st.z - p.z); p.tx = st.x - Math.sin(st.face) * 1.6 + Math.cos(st.face) * 0.9; p.tz = st.z - Math.cos(st.face) * 1.6 - Math.sin(st.face) * 0.9; if (behind > 40 || (core.mode === 'ext' && behind > 15)) { p.x = st.x - 1; p.z = st.z - 1; p.y = st.y; } }
        const d2 = Math.hypot(p.tx - p.x, p.tz - p.z); const sp = d2 < 0.4 ? 0 : stepDog(p, dt, t, thrown ? 7 : d2 > 5 ? 7.4 : 4.2);
        if (Math.abs((ground(p.x, p.z, st.y + 2) ?? st.y) - p.y) > 2) p.y = st.y;
        p.d.root.position.set(p.x, p.y, p.z); p.d.update(dt, { speed: sp, wag: 1, sit: sp < 0.1 && !thrown && st.speed < 0.2 });
      }
    }
    hearts.update(dt);
    // prompt
    const want = near ? (near === biscuit && biscuit.mode === 'lost' ? `<span><kbd>G</kbd>Pick up Biscuit (the lost corgi)</span>` : `<span><kbd>G</kbd>Pet the dog (${near.name})</span>`) : pet && walk ? `<span><kbd>T</kbd>Throw a ball for ${pet.name}</span>` : '';
    if (want !== (hintEl?.dataset.k || '')) { hintEl?.remove(); hintEl = null; if (want) { hintEl = K.el('div', 'sx-keys', want); hintEl.style.bottom = '64px'; hintEl.dataset.k = want; core.container.append(hintEl); } }
  }
  function petNearest() {
    const o = near; if (!o) return;
    if (o === biscuit && o.mode === 'lost') { o.mode = 'follow'; K.alert(core.container, 'BISCUIT FOLLOWS YOU · BRING HER TO THE PET SHOP AT CORAL BAY', 'good', 3.6); game.audio.sfx.bark(1.3); game.message?.('PAWS & CO. PET SHOP', 'You found Biscuit! Please bring her back to the pet shop at Coral Bay.'); return; }
    core.player.emote('kneel', 1.8); st.face = Math.atan2(o.x - st.x, o.z - st.z); core.player.root.rotation.y = st.face;
    o.sitT = 2.5; o.d.update(0, { bark: 1 }); game.audio.sfx.pet(); for (let i = 0; i < 6; i++) hearts.emit(o.x + K.rnd(-0.3, 0.3), o.y + 1, o.z + K.rnd(-0.3, 0.3), K.rnd(-0.4, 0.4), K.rnd(1, 2), K.rnd(-0.4, 0.4), 1.2);
    if (!save.pet.includes(o.id)) { save.pet.push(o.id); persist(); game.reward(1, `Petted ${o.name} · +1 coin`); if (save.pet.length >= 5) game.unlock?.('dogfriend'); }
  }
  function throwBall() {
    if (!pet || thrown || core.mode !== 'walk') return; const d = K.rnd(9, 14), a = new THREE.Vector3(st.x, st.y + 1.4, st.z); let bx = st.x - Math.sin(st.yaw) * d, bz = st.z - Math.cos(st.yaw) * d; let g = ground(bx, bz, st.y + 4);
    if (g == null) { bx = st.x - Math.sin(st.yaw) * 4; bz = st.z - Math.cos(st.yaw) * 4; g = ground(bx, bz, st.y + 4) ?? st.y; }
    thrown = { phase: 'fly', t: 0, dur: 0.9, a, b: new THREE.Vector3(bx, g + 0.14, bz), h: 3 }; core.player.emote('point', 0.5); game.audio.sfx.jump?.();
  }
  K.onKeys(core, (k) => { if (core.mode !== 'walk') return; if (k === 'g') petNearest(); if (k === 't') throwBall(); });
  core.addSystem({ update });
  return {
    adopt(breed, name) { save.dog = { breed, name: name || BREEDS[breed].name.split(' ')[0] }; persist(); spawnPet(); game.unlock?.('adopt'); return save.dog; },
    release() { save.dog = null; persist(); spawnPet(); },
    get dog() { return save.dog; }, get biscuit() { return save.biscuit; }, get petted() { return save.pet.length; }, count: dogs.length + 1,
  };
}
