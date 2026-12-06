// Street life: radar dishes, Cascade Cove zipline, joggers & cyclists, animated homeless sleepers
// (blankets/sleeping pads/shelter beds), strolling couples, proactive greetings, and peaceful debates.
// No fighting NPCs and no civilian ambient car traffic.
import * as THREE from 'three';
import { G, mesh, boxB } from '../toon.js';
import { createCharacter, npcOutfit, ROLE_LOOKS } from '../character.js';
import { bike } from '../props.js';
import * as K from './kit.js';

const KEY = 'vt.town.v1';
export function createTown(core, game) {
  K.style();
  const st = core.st, gen = core.gen, extra = gen.extra || {};
  const save = (() => { try { return { food: 0, vouchers: 0, helped: [], calmed: 0, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { food: 0, vouchers: 0, helped: [], calmed: 0 }; } })();
  const persist = () => localStorage.setItem(KEY, JSON.stringify(save));

  // ---------------- animated rough sleepers (sleeping bags, blankets, shelter beds)
  const SLEEPERS = [
    { id: 'rs1', name: 'MILO', x: -101, z: -312, ry: -Math.PI / 2, line: 'Been sleeping out here by the harbour hostel since my boat sank. A warm meal would mean the world.' },
    { id: 'rs2', name: 'ROSA', x: 26, z: 36, ry: Math.PI, line: 'Folks rush by all day without looking down. Thanks for stopping to talk. A hot diner meal would help a lot.' },
    { id: 'rs3', name: 'OLD TEO', x: -140, z: -296, ry: Math.PI / 2, line: 'This old blanket blocks most of the sea breeze, at least. Trying to save enough strength for a real bed.' },
    { id: 'rs4', name: 'LENNY', x: -38, z: 26, ry: 0, line: 'Camped by Garden Walk tonight. Know anywhere with free food or a clean shelter bed?' },
  ];
  const sleepers = SLEEPERS.map((s, i) => {
    const look = { ...npcOutfit(s.id, null, 'rough'), ...(i === 1 ? { hair: 'long', hair_color: '#8C2F2F' } : {}), ...(i === 2 ? { hair_color: '#D8D3CC' } : {}) };
    const c = createCharacter(look, { detail: 'hi' });
    const y = gen.groundAt(s.x, s.z) ?? 0;
    c.root.position.set(s.x, y + 0.08, s.z); c.root.rotation.y = s.ry; core.scene.add(c.root);

    const camp = new THREE.Group();
    const bCol = ['#3D7FD9', '#8E5B48', '#7B609C', '#4C7A5B'][i % 4];
    const pad = boxB(1.05, 0.14, 2.05, '#D8D2C4', 0, 0, 0);
    const pillow = boxB(0.75, 0.16, 0.42, '#F4F1EA', 0, 0.14, -0.75);
    const blanket = boxB(1.02, 0.18, 1.35, bCol, 0, 0.14, 0.25);
    const crate = boxB(0.55, 0.4, 0.45, '#B98757', 0.9, 0, -0.4);
    const lamp = mesh(G.sph(0.11, 0), M_LAMP(), 0.9, 0.48, -0.4, { noOutline: true });
    camp.add(pad, pillow, blanket, crate, lamp);
    camp.position.set(s.x, y + 0.01, s.z); camp.rotation.y = s.ry; core.scene.add(camp);

    const n = {
      id: s.id, name: s.name, role: 'rough', job: 'street sleeper', mode: i % 2 === 0 ? 'lie' : 'sit',
      sleepPhase: i * 3.5, char: c, x: s.x, z: s.z, baseRy: s.ry, sleeper: s, camp, blanket, onTalk: talkSleeper,
      home: { x: s.x, z: s.z, r: 0 }, sp: 1.3, tx: s.x, tz: s.z, wait: 0,
    };
    if (save.helped.includes(s.id)) { c.root.visible = false; n.gone = true; camp.visible = false; } else core.npcs.push(n);
    return n;
  });
  function M_LAMP() { return new THREE.MeshBasicMaterial({ color: '#FFD080' }); }
  function talkSleeper(n) {
    const s = n.sleeper, fed = save.helped.includes(s.id + ':fed');
    n.mode = 'sit';
    if (!fed) {
      if (save.food > 0) return game.dialog({ name: s.name, role: 'rough', sub: 'rough sleeper · blanket camp', text: s.line, opts: [['Give warm diner meal', () => { save.food--; save.helped.push(s.id + ':fed'); persist(); n.char.emote('cheer', 1.6); game.audio.sfx.pet(); game.progress?.('coral', s.id); game.reward(6, `${titleCase(s.name)} enjoyed the warm meal · +6 coins`); K.alert(core.container, `${s.name}: "Thank you kindly! A shelter bed voucher from Harbour Hostel would let me sleep inside tonight."`, 'info', 3.8); }, 'go'], ['Ask about life outside', () => game.dialog({ name: s.name, role: 'rough', sub: 'story', text: 'I keep this wool blanket folded cleanly every morning. Folks from Coral Diner and Harbour Hostel check in on us whenever they can.' }), 'go'], ['Not now', null]] });
      return game.dialog({ name: s.name, role: 'rough', sub: 'rough sleeper · blanket camp', text: `${s.line} (Tip: Coral Diner hands out free packed meals to go.)`, opts: [['Check back soon', null]] });
    }
    if (save.vouchers > 0) return game.dialog({ name: s.name, role: 'rough', sub: 'fed · needs a shelter bed', text: 'You returned! Is that a bed voucher for Harbour Hostel?', opts: [['Hand over bed voucher', () => { save.vouchers--; save.helped.push(s.id); persist(); n.char.emote('bow', 1.4); game.reward(10, `${titleCase(s.name)} has a warm shelter bed · +10 coins`, 'HELPED'); if (SLEEPERS.every(x => save.helped.includes(x.id))) game.unlock?.('goodsamaritan'); setTimeout(() => walkAway(n), 1400); }, 'go'], ['Later', null]] });
    game.dialog({ name: s.name, role: 'rough', sub: 'fed · needs a bed', text: 'That hot meal made all the difference. Harbour Hostel in Coral Bay gives out free bed vouchers if you ask inside.' });
  }
  function walkAway(n) { n.mode = 'walk'; n.char.root.rotation.x = 0; n.home = { x: -95, z: -322, r: 2 }; n.tx = -95; n.tz = -322; n.camp.visible = false; n.leaving = 25; }
  const titleCase = (s) => s.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

  // ---------------- strolling couples (paired walking & synced English dialogue)
  const COUPLES_CFG = [
    { a: 'CLARA', b: 'JONAH', cx: 0, cz: 108, r: 8, lineA: 'Walked the Sunset Pier all the way down together! Best sunset spot on the map.', lineB: 'Just promised Clara we would rent a speedboat together once we reach the beach!' },
    { a: 'EMMA', b: 'NOAH', cx: -256, cz: -2, r: 12, lineA: 'Palm Marina feels so peaceful with the sailboats drifting by.', lineB: 'Emma refuses to leave until we try every single jet ski at the dock.' },
    { a: 'SOFIA', b: 'DEVON', cx: 12, cz: 14, r: 10, lineA: 'Exploring all the member buildings around Tribe Square together.', lineB: 'I like guessing which member building is tallest before we check its votes!' },
    { a: 'HANNAH', b: 'MILES', cx: -250, cz: 196, r: 12, lineA: 'Waiting for the next Festival Isle live concert on stage!', lineB: 'You can find us by the Ferris Wheel right after the lights turn on.' },
    { a: 'PRIYA', b: 'LUCAS', cx: -128, cz: -306, r: 10, lineA: 'Coral Bay Diner has the best mango shakes after hiking the waterfall steps.', lineB: 'She actually raced me up all fifty-six cliff stairs!' },
  ];
  const couples = COUPLES_CFG.map((cfg, i) => {
    const cA = createCharacter(npcOutfit(`cplA${i}`), { detail: 'hi' });
    const cB = createCharacter(npcOutfit(`cplB${i}`), { detail: 'hi', tall: 1.04 });
    const y0 = gen.groundAt(cfg.cx, cfg.cz) ?? 0;
    cA.root.position.set(cfg.cx - 0.5, y0 + 0.08, cfg.cz);
    cB.root.position.set(cfg.cx + 0.5, y0 + 0.08, cfg.cz);
    core.scene.add(cA.root, cB.root);
    const nA = { id: `cplA-${i}`, name: cfg.a, role: 'couple', job: 'strolling couple', mode: 'stand', char: cA, x: cfg.cx - 0.5, z: cfg.cz, baseRy: 0, onTalk: () => game.dialog({ name: `${cfg.a} & ${cfg.b}`, role: 'couple', sub: 'couple on a stroll', text: cfg.lineA, opts: [[`Ask ${cfg.b}`, () => game.dialog({ name: cfg.b, role: 'couple', sub: `partner of ${cfg.a}`, text: cfg.lineB }), 'go'], ['Have a lovely walk!', null]] }), home: { x: cfg.cx, z: cfg.cz, r: cfg.r }, sp: 1.15 };
    const nB = { id: `cplB-${i}`, name: cfg.b, role: 'couple', job: 'strolling couple', mode: 'stand', char: cB, x: cfg.cx + 0.5, z: cfg.cz, baseRy: 0, onTalk: () => game.dialog({ name: `${cfg.b} & ${cfg.a}`, role: 'couple', sub: 'couple on a stroll', text: cfg.lineB, opts: [[`Ask ${cfg.a}`, () => game.dialog({ name: cfg.a, role: 'couple', sub: `partner of ${cfg.b}`, text: cfg.lineA }), 'go'], ['See you around!', null]] }), home: { x: cfg.cx, z: cfg.cz, r: cfg.r }, sp: 1.15 };
    core.npcs.push(nA, nB);
    return { nA, nB, cfg, ph: i * 1.4, x: cfg.cx, z: cfg.cz };
  });

  // ---------------- peaceful neighborhood debates (verbal only, zero fighting/punching)
  let debate = null, nextDebate = 70;
  const SPOTS = [{ x: -8, z: 40 }, { x: 40, z: -8 }, { x: -40, z: -24 }, { x: -120, z: -312 }, { x: 160, z: 60 }];
  function startScuffle(nearPlayer = false) {
    if (debate) return;
    const cand = SPOTS.filter(s => { const d = Math.hypot(s.x - st.x, s.z - st.z); return d > 18 && d < 140; });
    const p = nearPlayer ? { x: st.x + 6, z: st.z + 4 } : (cand[Math.floor(Math.random() * cand.length)] || SPOTS[0]);
    const y = gen.groundAt(p.x, p.z) ?? 0;
    const mk = (i) => {
      const c = createCharacter(npcOutfit('deb' + Date.now() + i), { detail: 'hi' });
      const x = p.x + (i ? 0.95 : -0.95);
      c.root.position.set(x, y + 0.08, p.z); c.root.rotation.y = i ? -Math.PI / 2 : Math.PI / 2;
      core.scene.add(c.root);
      const n = { id: 'debate' + i, name: i ? 'OPINIONATED ISLANDER' : 'PASSIONATE ISLANDER', role: 'guide', job: 'citizen', mode: 'stand', char: c, x, z: p.z, baseRy: c.root.rotation.y, onTalk: talkDebate, home: { x, z: p.z, r: 0 }, sp: 1.4, tx: x, tz: p.z, wait: 0 };
      core.npcs.push(n);
      return n;
    };
    debate = { a: mk(0), b: mk(1), x: p.x, z: p.z, t: 0, calm: false };
    K.alert(core.container, '💬 TWO ISLANDERS ARE ARGUING NEARBY · WALK OVER AND PRESS E TO MEDIATE', 'info', 3.6);
  }
  function talkDebate() {
    if (!debate || debate.calm) return;
    game.dialog({
      name: 'TWO ISLANDERS', role: 'guide', sub: 'heated debate over ferry schedules',
      text: '"My ferry stop has the best sunset view!" "No, Sunset Pier wins every single evening!"',
      opts: [['"Both spots look amazing—shake hands!"', () => calmDebate(true), 'go'], ['Leave them chatting', null]],
    });
  }
  function calmDebate(byPlayer) {
    if (!debate) return;
    const D = debate; D.calm = true; D.t = 0;
    for (const n of [D.a, D.b]) { n.char.stopEmote(); n.char.emote('bow', 1.6); }
    if (byPlayer) {
      game.progress?.('coral', 'calm' + Date.now());
      save.calmed++; persist();
      game.reward(5, 'Mediated friendly disagreement · +5 coins', 'PEACEMAKER');
      if (save.calmed >= 3) game.unlock?.('peacemaker');
    }
  }
  function endDebate() {
    if (!debate) return;
    for (const n of [debate.a, debate.b]) { core.scene.remove(n.char.root); const i = core.npcs.indexOf(n); if (i >= 0) core.npcs.splice(i, 1); }
    debate = null;
  }

  // ---------------- joggers + cyclists
  const loops = [
    { pts: [[-30, 30], [30, 30], [30, -30], [-30, -30]] },
    { pts: [[-160, -284], [-100, -284], [-100, -330], [-160, -330]] },
    { pts: [[40, -310], [110, -310], [110, -360], [40, -360]] },
  ].map(l => { const c = new THREE.CatmullRomCurve3(l.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'catmullrom', 0.1); return { curve: c, len: c.getLength() }; });
  const runners = [];
  for (let i = 0; i < 6; i++) { const L = loops[i % loops.length], c = createCharacter({ ...npcOutfit('jog' + i), ...ROLE_LOOKS.jogger, top_color: ['#E86AA6', '#5AC8FF', '#F2C06B', '#7EE04A', '#F29A4A', '#B07BE0'][i] }, { detail: 'lo' }); core.scene.add(c.root); runners.push({ c, L, u: Math.random(), sp: K.rnd(5.2, 6.4), dir: i % 2 ? 1 : -1, bike: null }); }
  for (let i = 0; i < 4; i++) { const L = loops[i % 2], c = createCharacter(npcOutfit('cyc' + i), { detail: 'lo' }); const b = bike(0); const g = new THREE.Group(); g.add(b); c.root.position.set(0, 0.55, -0.15); g.add(c.root); core.scene.add(g); runners.push({ c, L, u: Math.random(), sp: K.rnd(8, 10), dir: i % 2 ? -1 : 1, bike: g }); }
  const P = new THREE.Vector3(), Tn = new THREE.Vector3();

  // ---------------- zipline
  let zip = null, zctl = null;
  function rideZip(i = 0) {
    const Z = extra.zips?.[i]; if (!Z || zip) return; zip = { Z, u: 0, v: 0 }; core.player.emote('fly', 99);
    zctl = { world: true, get camera() { return core.persp; }, update: stepZip, ambience: () => ({ height: st.y, shore: 10, coast: 10 }), exit() { core.player.stopEmote(); zip = null; zctl = null; }, esc() {} };
    core.enterExt(zctl); game.audio.sfx.zip(); game.unlock?.('zipline');
  }
  function stepZip(dt) {
    const z = zip; z.v = Math.min(22, z.v + dt * 7); z.u += z.v * dt / z.Z.curve.getLength(); const u = Math.min(1, z.u);
    z.Z.curve.getPointAt(u, P); z.Z.curve.getTangentAt(u, Tn);
    st.x = P.x; st.y = P.y - 2.1; st.z = P.z; st.face = Math.atan2(Tn.x, Tn.z);
    const pl = core.player; pl.root.position.set(st.x, st.y, st.z); pl.root.rotation.y = st.face; pl.update(dt, { speed: 0, air: true, vy: 0 });
    const cam = core.persp, want = new THREE.Vector3(P.x - Tn.x * 9 + 3, P.y + 1.5, P.z - Tn.z * 9 + 3); cam.position.lerp(want, Math.min(1, dt * 4)); cam.lookAt(P.x + Tn.x * 6, P.y - 2, P.z + Tn.z * 6);
    if (u >= 1) { const b = z.Z.bottom; st.x = b.x; st.z = b.z; st.y = gen.groundAt(b.x, b.z) ?? 0; st.vy = 0; core.exitExt(); game.audio.sfx.land?.(true); }
  }

  let greetCd = 0;
  const GREET_LINES = [
    'Hey! Lovely weather out on the islands today!',
    'Have you checked out the Atlas table at Tribe Square? Press F there!',
    'Good to see a friendly face! Talk with me anytime using E.',
    'You can order boats near any shoreline or call 911 on your phone!',
  ];

  function update(dt, t) {
    for (const d of extra.radars || []) d.rotation.y += dt * 0.5;

    for (const n of sleepers) {
      if (n.gone) continue;
      if (n.leaving != null) { n.leaving -= dt; if (n.leaving <= 0 || Math.hypot(n.char.root.position.x + 95, n.char.root.position.z + 322) < 2) { n.gone = true; n.char.root.visible = false; const i = core.npcs.indexOf(n); if (i >= 0) core.npcs.splice(i, 1); } continue; }
      n.sleepPhase += dt;
      const dist = Math.hypot(st.x - n.x, st.z - n.z);
      if (dist < 4.5) n.mode = 'sit';
      else if (Math.sin(n.sleepPhase * 0.14) > 0.2) n.mode = 'lie';
      else n.mode = 'sit';
      if (n.mode === 'lie') {
        n.blanket.visible = true;
        n.blanket.scale.y = 1 + Math.sin(t * 2.1 + n.sleepPhase) * 0.14;
      } else {
        n.blanket.scale.y = 0.45;
        if (!n.char.emoting && Math.random() < dt * 0.08) n.char.emote('shiver', 2.4);
      }
    }

    for (const cp of couples) {
      if (core.mode === 'map') { cp.nA.char.root.visible = cp.nB.char.root.visible = false; continue; }
      const d = Math.hypot(st.x - cp.x, st.z - cp.z);
      if (d > 140) continue;
      cp.nA.char.root.visible = cp.nB.char.root.visible = true;
      if (d > 3.2) {
        cp.ph += dt * 0.14;
        const cx = cp.cfg.cx + Math.cos(cp.ph) * cp.cfg.r * 0.65, cz = cp.cfg.cz + Math.sin(cp.ph) * cp.cfg.r * 0.65;
        const tx = -Math.sin(cp.ph), tz = Math.cos(cp.ph), face = Math.atan2(tx, tz);
        const rx = Math.cos(face) * 0.55, rz = -Math.sin(face) * 0.55;
        const gy = (gen.groundAt(cx, cz) ?? 0) + 0.08;
        cp.nA.char.root.position.set(cx - rx, gy, cz - rz); cp.nA.char.root.rotation.y = face;
        cp.nB.char.root.position.set(cx + rx, gy, cz + rz); cp.nB.char.root.rotation.y = face;
        cp.x = cx; cp.z = cz;
        cp.nA.char.update(dt, { speed: 1.2 }); cp.nB.char.update(dt, { speed: 1.2 });
      } else {
        const want = Math.atan2(st.x - cp.x, st.z - cp.z);
        cp.nA.char.root.rotation.y = want; cp.nB.char.root.rotation.y = want;
        cp.nA.char.update(dt, {}); cp.nB.char.update(dt, {});
      }
    }

    nextDebate -= dt;
    if (!debate && nextDebate <= 0 && core.mode === 'walk') { nextDebate = K.rnd(120, 200); startScuffle(false); }
    if (debate) {
      debate.t += dt;
      if (!debate.calm) {
        for (const [n, o] of [[debate.a, debate.b], [debate.b, debate.a]]) {
          const p = n.char.root.position, q = o.char.root.position;
          n.char.root.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
          if (!n.char.emoting) n.char.emote(Math.random() > 0.5 ? 'think' : 'shrug', K.rnd(1.3, 2.2));
        }
        if (debate.t > 75) calmDebate(false);
      } else if (debate.t > 4) endDebate();
    }

    greetCd -= dt;
    if (greetCd <= 0 && core.mode === 'walk') {
      greetCd = 9;
      for (const n of core.npcs) {
        if (!n.name || n.proactiveDone) continue;
        const p = n.char.root.position;
        const dist = Math.hypot(st.x - p.x, st.z - p.z);
        if (dist > 2.4 && dist < 5.4 && Math.random() < 0.35) {
          n.proactiveDone = true;
          n.char.wave?.(1.3);
          const g = GREET_LINES[Math.floor(Math.random() * GREET_LINES.length)];
          core.say?.(`${n.name}: "${g}"`, 3.2);
          break;
        }
      }
    }

    for (const r of runners) {
      const near = Math.hypot(st.x - (r.bike || r.c.root).position.x, st.z - (r.bike || r.c.root).position.z) < 200 && core.mode !== 'inside';
      const obj = r.bike || r.c.root; obj.visible = near || core.mode === 'map'; if (!near) { r.u = (r.u + r.dir * dt * r.sp / r.L.len + 1) % 1; continue; }
      r.u = (r.u + r.dir * dt * r.sp / r.L.len + 1) % 1; r.L.curve.getPointAt(r.u, P); r.L.curve.getTangentAt(r.u, Tn); if (r.dir < 0) Tn.negate();
      const g = gen.groundAt(P.x, P.z, 5) ?? 0; obj.position.set(P.x + Tn.z * (r.bike ? 1.6 : 2.4) * r.dir, g + (r.bike ? 0 : 0.08), P.z - Tn.x * (r.bike ? 1.6 : 2.4) * r.dir); obj.rotation.y = Math.atan2(Tn.x, Tn.z) + (r.bike ? -Math.PI / 2 : 0);
      if (r.bike) { r.c.root.rotation.y = Math.PI / 2; r.c.update(dt, { sit: true }); } else r.c.update(dt, { speed: r.sp });
    }
  }
  core.addSystem({ update });
  return {
    rideZip, addFood() { save.food++; persist(); return save.food; }, addVoucher() { save.vouchers++; persist(); return save.vouchers; },
    get food() { return save.food; }, get vouchers() { return save.vouchers; }, get helped() { return SLEEPERS.filter(s => save.helped.includes(s.id)).length; }, sleepers: SLEEPERS.length,
    startScuffle, healPlayer() { return 100; }, get playerHp() { return 100; },
    get scuffle() { return !!debate; },
    get couples() { return couples.length; },
  };
}
