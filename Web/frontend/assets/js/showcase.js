// Island film: a camera flight over every island of the archipelago, drawn live by three.js in this browser.
//  mode 'intro'  plays after START THE WORLD (or from the menu) and lands you back where you were
//  mode 'outro'  same flight at golden hour, then the camera climbs above the archipelago and the credits roll
// Letterbox bars, chapter captions, ⏭ next island, Esc to leave. Respects prefers-reduced-motion (cuts instead of flights).
import * as THREE from 'three';
import { LANDS } from './game/worldgen.js';
import { sfx } from './audio.js';

const ABOUT = {
  main: 'The city on the central island. Every block is a member room that an admin approved, placed on the square grid around Tribe Square.',
  review: 'New rooms wait here as private drafts until an admin approves them. Then they get their plot in the city.',
  dock: 'Ferries leave for the other islands every few minutes. Ships pass on the horizon.',
  light: 'A working lighthouse. Climb the spiral stairs to the lamp; at night its beam sweeps across the sea.',
  beach: 'Surf shack, lifeguard tower and three buoys to swim to. The boat race passes every quarter of an hour.',
  airport: 'Runway, hangar and terminal. Captain Ava takes you on the scenic flight; airliners come and go.',
  festival: 'Big wheel, stage and fair rides. Live concerts start four times an hour.',
  forest: 'Pine trails climb to the lookout tower. Six red mushrooms hide on the slopes.',
  farm: 'Windmill, fields and pumpkins. Hot-air balloons lift off from the meadow.',
  cape: 'The launch tower of TRIBE-1. Missions to the Moon, Saturn and Neptune start in mission control.',
  cove: 'Coral Bay town below the great falls. Stairs up the cliff, a zipline back down.',
  maker: 'An island that is yours to shape: dig, raise hills, paint paths and place houses with the toolkit (B).',
  prison: 'Ironrock: cellblocks around a walled courtyard, and a warden who wants an inspection.',
  marina: 'Yacht club, jet skis and a long boardwalk on the western strait.',
  ember: 'A sleeping volcano with glowing lava seams, a steaming hot spring and the Volcano Watch station.',
  lotus: 'Two glasshouses, a koi pond under a red footbridge and a seven-by-seven hedge maze.',
};
const ORDER = ['main', 'review', 'light', 'marina', 'maker', 'festival', 'beach', 'prison', 'airport', 'ember', 'dock', 'farm', 'cape', 'cove', 'forest', 'lotus'];
const ease = (k) => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

const CSS = `
.film{position:fixed;inset:0;z-index:60;pointer-events:none;color:#F4F1E9;font-family:var(--font-ui,system-ui)}
.film .bar{position:absolute;left:0;right:0;height:11vh;background:#05070A;transition:transform .8s cubic-bezier(.2,.8,.2,1)}
.film .bar.t{top:0;transform:translateY(-100%)} .film .bar.b{bottom:0;transform:translateY(100%)}
.film.on .bar{transform:none}
.film .cap{position:absolute;left:6vw;bottom:calc(11vh + 28px);max-width:min(560px,80vw);opacity:0;transform:translateY(14px);transition:opacity .6s,transform .6s}
.film .cap.show{opacity:1;transform:none}
.film .cap small{display:block;font:800 12px var(--font-ui,system-ui);letter-spacing:.22em;color:#F2C06B;margin-bottom:6px}
.film .cap b{display:block;font:900 clamp(26px,4.4vw,52px)/1 var(--font-ui,system-ui);letter-spacing:.02em;text-shadow:0 3px 0 #10151D,0 10px 30px rgba(0,0,0,.5)}
.film .cap i{display:block;font-style:normal;font:700 13px var(--font-ui,system-ui);letter-spacing:.14em;color:#72C6BD;margin:8px 0 6px}
.film .cap p{margin:0;font:500 15px/1.45 var(--font-ui,system-ui);color:#E6E2D8;text-shadow:0 2px 10px rgba(0,0,0,.6)}
.film .ctl{position:absolute;right:18px;top:calc(11vh + 14px);display:flex;gap:8px;pointer-events:auto}
.film .ctl button{background:rgba(16,21,29,.8);color:#F4F1E9;border:1px solid rgba(244,241,233,.3);border-radius:999px;padding:7px 14px;font:800 12px var(--font-ui,system-ui);letter-spacing:.08em;cursor:pointer}
.film .ctl button:focus-visible{outline:2px solid #72C6BD}
.film .prog{position:absolute;left:0;right:0;bottom:0;height:3px;background:#1B2330}
.film .prog i{display:block;height:100%;background:#F2C06B;width:0;transition:width .4s}
.film .credits{position:absolute;left:0;right:0;top:11vh;bottom:11vh;overflow:hidden;text-align:center;opacity:0;transition:opacity 1s}
.film .credits.show{opacity:1}
.film .credits .roll{position:absolute;left:0;right:0;top:100%;display:flex;flex-direction:column;gap:6px;align-items:center}
.film .credits h2{font:900 clamp(30px,5vw,58px)/1 var(--font-ui,system-ui);margin:0 0 6px;text-shadow:0 3px 0 #10151D}
.film .credits h3{font:800 12px var(--font-ui,system-ui);letter-spacing:.24em;color:#F2C06B;margin:28px 0 6px}
.film .credits div{font:600 16px var(--font-ui,system-ui);text-shadow:0 2px 10px rgba(0,0,0,.7)}
`;

export function playFilm({ world, mode = 'intro', rooms = [], onEnd }) {
  if (!document.getElementById('film-css')) { const s = document.createElement('style'); s.id = 'film-css'; s.textContent = CSS; document.head.append(s); }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cine = world.cine, core = world.core;
  const prevMode = world.mode === 'cine' ? 'walk' : world.mode === 'inside' || world.mode === 'ext' || world.mode === 'ride' ? 'walk' : world.mode;
  if (world.inside) world.exitInside?.();
  const home = world.playerPos(), homeFace = world.state?.face ?? 0;
  let stopped = false, skipTo = -1, raf = 0;

  const el = document.createElement('div'); el.className = 'film'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', mode === 'outro' ? 'Island film and credits' : 'Island film');
  el.innerHTML = `<div class="bar t"></div><div class="bar b"><div class="prog"><i></i></div></div>
    <div class="cap" aria-live="polite"><small></small><b></b><i></i><p></p></div>
    <div class="ctl"><button type="button" data-a="next" aria-label="Next island">NEXT ⏭</button><button type="button" data-a="end" aria-label="Leave the film">EXIT ✕</button></div>
    <div class="credits" aria-hidden="true"><div class="roll"></div></div>`;
  document.body.append(el);
  const cap = el.querySelector('.cap'), prog = el.querySelector('.prog i');
  el.querySelector('[data-a=next]').onclick = () => { skipTo = 1; };
  el.querySelector('[data-a=end]').onclick = () => end();
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } else if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); skipTo = 1; } };
  addEventListener('keydown', onKey, true);
  requestAnimationFrame(() => el.classList.add('on'));

  world.setMode('cine'); world.setInput(false); world.player().root.visible = false; cine.fov = 46;
  if (mode === 'outro') core?.setHourLock?.(18.4);

  // a tween that can be cut short with NEXT
  const tween = (dur, step) => new Promise((res) => {
    const t0 = performance.now();
    const loop = () => {
      if (stopped) return res('stop');
      const k = Math.min(1, (performance.now() - t0) / 1000 / dur);
      if (skipTo > 0) { skipTo = -1; step(1); return res('skip'); }
      step(k); if (k >= 1) return res('done');
      raf = requestAnimationFrame(loop);
    };
    loop();
  });
  const wait = (ms) => tween(ms / 1000, () => {});
  const v = (x, y, z) => new THREE.Vector3(x, y, z);

  function caption(i, n, land) {
    cap.classList.remove('show');
    setTimeout(() => {
      cap.querySelector('small').textContent = `${mode === 'outro' ? 'FAREWELL TOUR' : 'THE ISLANDS'} · ${String(i + 1).padStart(2, '0')}/${n}`;
      cap.querySelector('b').textContent = land.name;
      cap.querySelector('i').textContent = land.sub || 'THE HEART OF THE ARCHIPELAGO';
      cap.querySelector('p').textContent = ABOUT[land.id] || '';
      cap.classList.add('show');
    }, 250);
    prog.style.width = `${((i + 1) / n) * 100}%`;
  }

  async function run() {
    const lands = ORDER.map(id => LANDS.find(l => l.id === id)).filter(Boolean);
    let a0 = Math.atan2(cine.pos.x, cine.pos.z) || 0.6;
    for (let i = 0; i < lands.length && !stopped; i++) {
      const L = lands[i], R = Math.max(L.hx, L.hz) * 1.25 + 34, H = R * 0.42 + 22, look = v(L.x, 3, L.z);
      const arc = (a) => v(L.x + Math.sin(a) * R, H, L.z + Math.cos(a) * R);
      caption(i, lands.length, L); sfx.whoosh?.(0, 0.8);
      // fly in: from wherever the camera is, rise over the sea, drop onto the island's orbit
      const start = arc(a0), p0 = cine.pos.clone(), l0 = cine.look.clone(), dist = p0.distanceTo(start);
      if (reduce || dist < 1) { cine.pos.copy(start); cine.look.copy(look); }
      else {
        const mid = p0.clone().lerp(start, 0.5); mid.y = Math.max(p0.y, start.y) + Math.min(120, dist * 0.18);
        const curve = new THREE.QuadraticBezierCurve3(p0, mid, start);
        const r = await tween(Math.min(4, 1.4 + dist / 260), (k) => { const e = ease(k); cine.pos.copy(curve.getPoint(e)); cine.look.lerpVectors(l0, look, Math.min(1, e * 1.3)); cine.fov = 46 + Math.sin(k * Math.PI) * 6; });
        if (r === 'stop') return;
        if (r === 'skip') { a0 -= 0.9; const p = arc(a0); p.y = H * 0.75; cine.pos.copy(p); continue; }
      }
      // orbit the island slowly, descending a little
      const sweep = 0.9, r2 = await tween(reduce ? 4 : 6, (k) => { const a = a0 - sweep * k; const p = arc(a); p.y = H - k * H * 0.25; cine.pos.copy(p); cine.look.copy(look); });
      if (r2 === 'stop') return;
      a0 -= sweep;
    }
    cap.classList.remove('show');
    if (mode === 'outro' && !stopped) await credits();
    end();
  }

  async function credits() {
    const box = el.querySelector('.credits'), roll = box.querySelector('.roll');
    const lines = [['h2', 'VIBE TRIBE'], ['div', 'An island city where every building is a member\'s room.'],
      ['h3', 'ROOMS ON THE MAP'], ...rooms.map(r => ['div', r.name]),
      ['h3', 'ISLANDS'], ...LANDS.map(l => ['div', l.name]),
      ['h3', 'THIS VERSION'], ['div', 'Drawn live in your browser with three.js.'], ['div', 'The Unreal Engine version is a separate build, watched as a remote Pixel Streaming video.'],
      ['h3', 'THANK YOU FOR PLAYING'], ['div', 'Press Esc or EXIT to walk on.']];
    roll.replaceChildren(...lines.map(([t, s]) => { const e = document.createElement(t); e.textContent = s; return e; }));
    box.classList.add('show');
    const from = cine.pos.clone(), lf = cine.look.clone();
    const hPx = roll.scrollHeight + box.clientHeight;
    await tween(reduce ? 6 : 26, (k) => {
      cine.pos.lerpVectors(from, v(60, 520, 620), ease(Math.min(1, k * 1.6))); cine.look.lerpVectors(lf, v(0, 0, 0), Math.min(1, k * 2));
      roll.style.transform = `translateY(${-k * hPx}px)`;
    });
  }

  function end() {
    if (stopped) return; stopped = true; cancelAnimationFrame(raf);
    removeEventListener('keydown', onKey, true);
    if (mode === 'outro') core?.setHourLock?.(null);
    el.classList.remove('on'); setTimeout(() => el.remove(), 800);
    world.player().root.visible = true;
    world.setMode(prevMode === 'map' ? 'map' : 'walk', { instant: true });
    if (prevMode !== 'map') world.teleport(home.x, home.z, homeFace);
    world.setInput(true);
    onEnd?.();
  }

  run().catch((e) => { console.error(e); end(); });
  return { stop: end };
}
