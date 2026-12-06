// Intro cinematic, played on the live web world (three.js in this browser):
//  1  the camera falls from orbit toward the little planet; TOMMYYIPXYZ letters fly in from the upper left
//  2  the member names enter from different directions while their buildings land on their real map cells
//  3  the camera glides to the plaza gate and a portal rises inside the arch
//  4  START THE WORLD, boom
//  5  the camera sweeps past Lighthouse Point and flies through the portal; you step out and wave
import * as THREE from 'three';
import { sfx, unlock, unlocked, music, settings, set as setSound } from './audio.js';
import { pixelCanvas } from './game/pixelfont.js';

const HERO = 'TOMMYYIPXYZ';
class Skipped extends Error {}
const ease = (k) => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

export function playIntro({ root, world, onStart }) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let skipped = false, started = false;
  const timers = new Set();
  const wait = (ms) => new Promise((res, rej) => { if (skipped) return rej(new Skipped()); const id = setTimeout(() => { timers.delete(id); skipped ? rej(new Skipped()) : res(); }, ms); timers.add(id); });

  // ---------- DOM ----------
  const el = document.createElement('div'); el.className = 'intro'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Vibe Tribe intro');
  el.innerHTML = `
    <div class="intro-names" aria-hidden="true"></div>
    <div class="intro-titlebox"><div class="intro-kicker"></div><h1 class="intro-title" aria-label="${HERO} presents Vibe Tribe"></h1><p class="intro-tag hidden">An island city where every building is a member's room.</p></div>
    <div class="intro-flash"></div>
    <div class="intro-ui">
      <button class="intro-sound pill" type="button"></button>
      <button class="intro-skip pill" type="button">SKIP ›</button>
      <div class="intro-cta hidden">
        <button class="intro-start" type="button">START THE WORLD</button>
        <button class="intro-film pill" type="button">🎬 START WITH THE ISLAND FILM</button>
        <p class="intro-hint">Web version · drawn live in your browser with three.js</p>
      </div>
    </div>`;
  root.append(el);
  const $ = (s) => el.querySelector(s);
  const title = $('.intro-title'), kicker = $('.intro-kicker'), tag = $('.intro-tag'), namesEl = $('.intro-names'), flash = $('.intro-flash'), cta = $('.intro-cta'), soundBtn = $('.intro-sound');
  kicker.append(pixelCanvas('VIBE TRIBE', 5, { color: '#FFFFFF', shadow: '#1F2630', outline: '#1F2630' }));

  const paintSound = () => { soundBtn.textContent = !unlocked() ? '🔇 TAP FOR SOUND' : settings.muted ? '🔇 SOUND OFF' : '🔊 SOUND ON'; };
  paintSound();
  soundBtn.onclick = async (e) => { e.stopPropagation(); if (!unlocked()) { await unlock(); setSound({ muted: false }); music(true); } else setSound({ muted: !settings.muted }); paintSound(); };
  const gestureUnlock = async () => { if (!unlocked()) { await unlock(); music(true); paintSound(); } };
  el.addEventListener('pointerdown', gestureUnlock);
  const onKey = (e) => { if (e.key === 'Escape') skip(); else if (e.key === 'Enter' && !cta.classList.contains('hidden')) start(); else gestureUnlock(); };
  addEventListener('keydown', onKey);
  $('.intro-skip').onclick = (e) => { e.stopPropagation(); skip(); };
  let wantFilm = false;
  $('.intro-start').onclick = (e) => { e.stopPropagation(); start(); };
  $('.intro-film').onclick = (e) => { e.stopPropagation(); wantFilm = true; start(); };

  // ---------- camera tweening on the world ----------
  const cine = world.cine;
  let camAnim = null, camRaf = 0;
  const camLoop = () => {
    camRaf = requestAnimationFrame(camLoop);
    if (!camAnim) return;
    const a = camAnim; a.t = Math.min(a.dur, (performance.now() - a.t0) / 1000); const k = a.ease ? a.ease(a.t / a.dur) : a.t / a.dur;
    a.step(k);
    if (a.t >= a.dur) { camAnim = null; a.done?.(); }
  };
  camLoop();
  const tween = (dur, step, { easeFn = ease } = {}) => new Promise((res) => { camAnim = { t0: performance.now(), t: 0, dur, step, ease: easeFn, done: res }; });
  const lerpCam = (dur, toPos, toLook, opts) => { const p0 = cine.pos.clone(), l0 = cine.look.clone(); return tween(dur, (k) => { cine.pos.lerpVectors(p0, toPos, k); cine.look.lerpVectors(l0, toLook, k); }, opts); };
  const orbit = (dur, { r0, r1, h0, h1, a0, a1, look }) => tween(dur, (k) => { const a = a0 + (a1 - a0) * k, r = r0 + (r1 - r0) * k, h = h0 + (h1 - h0) * k; cine.pos.set(Math.sin(a) * r, h, Math.cos(a) * r); cine.look.copy(look); }, { easeFn: (k) => 1 - Math.pow(1 - k, 2) });

  // ---------- title letters ----------
  function flyLetters() {
    const letters = [...HERO];
    title.replaceChildren(...letters.map((ch) => { const s = document.createElement('span'); s.className = 'ltr'; s.append(pixelCanvas(ch, 9, { color: '#FFFFFF', shadow: '#1F2630', outline: '#1F2630', shadowOff: 1.4 })); return s; }));
    [...title.children].forEach((s, i) => {
      s.animate([{ transform: `translate(${-60 - i * 4}vw, ${-55 - i * 2}vh) rotate(${-40 - i * 8}deg) scale(2.2)`, opacity: 0 }, { opacity: 1, offset: 0.6 }, { transform: 'translate(0,0) rotate(6deg) scale(.9)', offset: 0.82 }, { transform: 'translate(0,0) rotate(0) scale(1)', opacity: 1 }],
        { duration: reduce ? 1 : 720, delay: reduce ? 0 : i * 85, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' });
      if (!reduce) setTimeout(() => sfx.whoosh(-0.6, 0.9 + i * 0.03), i * 85);
      if (!reduce) setTimeout(() => sfx.tick(1 + i * 0.05), i * 85 + 600);
    });
  }

  // ---------- names flying to their buildings ----------
  const DIRS = [[-1, -0.2], [1, -0.4], [0, -1], [-1, 0.6], [1, 0.7], [0.3, 1], [-0.5, -1], [1, 0], [-1, 0], [0.6, -1], [-0.7, 1]];
  const proj = new THREE.Vector3();
  function flyName(b, i) {
    const pill = document.createElement('div'); pill.className = 'intro-name'; pill.textContent = b.room.name; namesEl.append(pill);
    const [dx, dy] = DIRS[i % DIRS.length];
    proj.set(b.x, b.built.h + 3, b.z).project(world.camera());
    const W = innerWidth, H = innerHeight, tx = (proj.x * 0.5 + 0.5) * W, ty = (-proj.y * 0.5 + 0.5) * H;
    const fx = W / 2 + dx * W * 0.75, fy = H / 2 + dy * H * 0.75;
    pill.style.left = `${tx}px`; pill.style.top = `${ty}px`;
    const a = pill.animate([{ transform: `translate(-50%,-50%) translate(${fx - tx}px, ${fy - ty}px) rotate(${dx * 20}deg) scale(1.4)`, opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.55 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.85 }, { transform: 'translate(-50%,-70%) scale(.9)', opacity: 0 }],
      { duration: 1900, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
    sfx.whoosh(dx, 1.1);
    a.onfinish = () => pill.remove();
  }

  // ---------- sequence ----------
  async function run() {
    world.setMode('cine'); world.setInput(false); world.setBuildingsHidden(true);
    world.player().root.visible = false;
    cine.fov = 50;
    if (reduce) { world.setBuildingsHidden(false); world.raisePortal(0.01); cine.pos.set(0, 9, 44); cine.look.set(0, 5.2, 12.6); flyLetters(); tag.classList.remove('hidden'); showCta(); return; }
    // 1  from orbit
    cine.pos.set(260, 1500, 2300); cine.look.set(0, -200, 0);
    await wait(250);
    flyLetters();
    await lerpCam(3.4, new THREE.Vector3(120, 170, 210), new THREE.Vector3(0, 0, 0));
    tag.classList.remove('hidden');
    tag.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 500, fill: 'both' });
    // 2  buildings land, names fly in
    const order = world.buildings.map((b, i) => i).sort((a, b) => Math.hypot(world.buildings[a].x, world.buildings[a].z) - Math.hypot(world.buildings[b].x, world.buildings[b].z));
    const orbitP = orbit(order.length * 0.32 + 1.6, { r0: 240, r1: 150, h0: 170, h1: 92, a0: Math.atan2(120, 210), a1: Math.atan2(120, 210) - 0.9, look: new THREE.Vector3(0, 0, 0) });
    for (let k = 0; k < order.length; k++) {
      const b = world.buildings[order[k]];
      flyName(b, k);
      world.dropBuilding(order[k], { height: 70 + (k % 3) * 15, onLand: (bb) => sfx.thud(0.8 + (bb.built.h / 30)) });
      await wait(320);
    }
    await orbitP;
    el.classList.add('titles-up');
    // 3  to the gate; the portal rises
    await lerpCam(2.4, new THREE.Vector3(0, 9, 44), new THREE.Vector3(0, 5.2, 12.6));
    world.raisePortal(2.2); sfx.portal();
    await wait(1900);
    showCta();
  }
  function showCta() {
    cta.classList.remove('hidden');
    cta.animate([{ transform: 'translateX(-50%) scale(.4)', opacity: 0 }, { transform: 'translateX(-50%) scale(1.08)', opacity: 1, offset: 0.7 }, { transform: 'translateX(-50%) scale(1)', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,.9,.3,1.3)', fill: 'both' });
    $('.intro-start').focus({ preventScroll: true });
  }

  async function start() {
    if (started) return; started = true;
    await unlock(); if (!settings.muted) music(true);
    sfx.boom(); world.shake(1.4);
    flash.classList.add('pop'); setTimeout(() => flash.classList.remove('pop'), 180);
    cta.classList.add('hidden'); el.classList.add('flying');
    timers.forEach(clearTimeout);
    if (reduce) return finish();
    // 5  sweep past Lighthouse Point, along the south shore and through the portal
    const pts = [cine.pos.clone(), new THREE.Vector3(-10, 34, 70), new THREE.Vector3(-70, 26, 62), new THREE.Vector3(-82, 18, 24), new THREE.Vector3(-46, 14, 64), new THREE.Vector3(-8, 8, 58), new THREE.Vector3(0, 5.4, 30), new THREE.Vector3(0, 4.9, 12.6), new THREE.Vector3(0, 4.6, 2)];
    const looks = [cine.look.clone(), new THREE.Vector3(-60, 10, 40), new THREE.Vector3(-102, 12, 32), new THREE.Vector3(-102, 10, 32), new THREE.Vector3(-10, 4, 30), new THREE.Vector3(0, 5, 12.6), new THREE.Vector3(0, 4.9, 0), new THREE.Vector3(0, 4.6, -10), new THREE.Vector3(0, 4.4, -20)];
    const cp = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), cl = new THREE.CatmullRomCurve3(looks, false, 'centripetal');
    let warped = false;
    await tween(6.2, (k) => {
      cine.pos.copy(cp.getPointAt(k)); cine.look.copy(cl.getPointAt(k));
      cine.fov = 50 + Math.sin(k * Math.PI) * 8 + (k > 0.82 ? (k - 0.82) * 120 : 0);
      if (!warped && k > 0.84) { warped = true; sfx.warp(); flash.classList.add('on'); }
    }, { easeFn: (k) => k < 0.15 ? 2.2 * k * k / 0.3 : k });
    finish();
  }

  function finish() {
    cancelAnimationFrame(camRaf); camAnim = null;
    world.setBuildingsHidden(false); world.raisePortal(0.01);
    const pu = world.gen.portal.material.uniforms; if (pu) pu.a.value = 0.7;
    world.player().root.visible = true;
    // step out of the portal toward the camera and wave
    world.setMode('walk', { instant: true });
    // you step out of the portal toward the camera, which waits on the street south of the gate
    world.setCamYaw(0, 0.24); world.teleport(0, 12.8, 0, 0);
    world.state.target = { x: 0, z: 17 };
    setTimeout(() => { world.faceCamera(); world.wave(); }, 900);
    world.setInput(true);
    flash.classList.add('on');
    el.classList.add('fade-out');
    setTimeout(() => flash.classList.remove('on'), 40);
    removeEventListener('keydown', onKey);
    setTimeout(() => el.remove(), 700);
    onStart?.({ skipped, film: wantFilm });
  }
  function skip() {
    if (started) return;
    skipped = true; started = true; timers.forEach(clearTimeout); el.getAnimations({ subtree: true }).forEach(a => a.finish());
    finish();
  }

  run().catch((e) => { if (!(e instanceof Skipped)) { console.error(e); skip(); } });
  return { skip };
}
