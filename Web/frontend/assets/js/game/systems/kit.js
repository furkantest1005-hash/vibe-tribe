// Small shared helpers for the gameplay systems: HUD widgets, key listeners that respect dialogs,
// a recycled particle buffer and tiny math helpers. Every system gets the world's `core` API.
import * as THREE from 'three';

let styled = false;
const CSS = `
.sx-hud{position:absolute;pointer-events:none;font:600 13px/1.25 system-ui,sans-serif;color:#fff;z-index:6;text-shadow:0 1px 2px #0008}
.sx-hud .pill{pointer-events:auto}
.sx-meter{display:flex;gap:8px;align-items:center;background:#101820cc;border:1px solid #ffffff22;border-radius:12px;padding:7px 11px;backdrop-filter:blur(6px);margin-bottom:6px;min-width:210px}
.sx-meter b{font-size:11px;letter-spacing:.08em;opacity:.8;min-width:44px}
.sx-meter .bar{flex:1;height:8px;border-radius:5px;background:#ffffff1f;overflow:hidden}
.sx-meter .bar i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#5AC8FF,#7EE04A);transition:width .2s}
.sx-meter.warn .bar i{background:linear-gradient(90deg,#F2C06B,#F29A4A)}
.sx-meter.bad .bar i{background:linear-gradient(90deg,#E2574C,#FF5A8A);animation:sxblink .5s infinite alternate}
.sx-meter span{min-width:38px;text-align:right;font-variant-numeric:tabular-nums}
@keyframes sxblink{to{opacity:.35}}
.sx-alert{position:absolute;left:50%;top:84px;transform:translateX(-50%);background:#E2574Cee;color:#fff;border-radius:10px;padding:8px 16px;font:800 13px system-ui;letter-spacing:.06em;z-index:7;pointer-events:none;box-shadow:0 6px 20px #0006;animation:sxpop .25s ease-out}
.sx-alert.info{background:#1F2630ee}
.sx-alert.good{background:#2FA394ee}
@keyframes sxpop{from{transform:translate(-50%,-10px);opacity:0}}
.sx-keys{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);display:flex;gap:6px;flex-wrap:wrap;justify-content:center;max-width:92vw;z-index:6;pointer-events:none}
.sx-keys span{background:#101820cc;border:1px solid #ffffff22;border-radius:9px;padding:5px 9px;color:#fff;font:600 12px system-ui;backdrop-filter:blur(6px)}
.sx-keys kbd{background:#fff;color:#1F2630;border-radius:4px;padding:0 5px;margin-right:5px;font:800 11px system-ui}
.sx-panel{position:absolute;right:14px;top:110px;width:250px;background:#101820dd;border:1px solid #ffffff22;border-radius:14px;padding:10px 12px;color:#fff;font:500 12.5px/1.35 system-ui;z-index:6;backdrop-filter:blur(8px);pointer-events:auto}
.sx-panel h4{margin:0 0 6px;font:800 12px system-ui;letter-spacing:.1em;color:#7EE04A}
.sx-panel ol{margin:0;padding-left:18px}.sx-panel li{margin:3px 0}.sx-panel li.done{opacity:.55;text-decoration:line-through}
.sx-cine{position:absolute;inset:0;pointer-events:none;z-index:5;box-shadow:inset 0 70px 0 #000,inset 0 -70px 0 #000;transition:opacity .6s;opacity:0}
.sx-cine.on{opacity:1}
.sx-big{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);font:900 64px/1 system-ui;color:#fff;text-shadow:0 4px 30px #000c;z-index:7;pointer-events:none;letter-spacing:.04em}
.sx-tint{position:absolute;inset:0;pointer-events:none;z-index:4;transition:opacity .4s;opacity:0;mix-blend-mode:multiply}
.sx-reticle{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border:2px solid #7EE8FFcc;border-radius:50%;pointer-events:none;z-index:6}
.sx-reticle::after{content:'';position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px;background:#7EE8FF;border-radius:50%}
.sx-radar{position:absolute;left:14px;bottom:110px;width:150px;height:150px;border-radius:50%;background:#0a141ccc;border:1px solid #7EE8FF55;z-index:6;pointer-events:none}
.sx-sheet{position:fixed;inset:0;z-index:40;display:grid;place-items:center;background:#05080dcc;backdrop-filter:blur(4px)}
.sx-sheet .card{width:min(940px,94vw);max-height:90vh;overflow:auto;background:#101820;border:1px solid #ffffff22;border-radius:18px;color:#fff;padding:18px;font:500 14px system-ui;box-shadow:0 30px 80px #000a}
.sx-sheet h2{margin:0 0 4px;font:900 22px system-ui;letter-spacing:.04em}
.sx-sheet .muted{opacity:.65;font-size:12.5px}
.sx-btn{background:#1F2630;color:#fff;border:1px solid #ffffff2a;border-radius:10px;padding:8px 12px;font:700 13px system-ui;cursor:pointer}
.sx-btn:hover{background:#2a3442}.sx-btn.go{background:#7EE04A;color:#13200b;border-color:#7EE04A}
.sx-btn[disabled]{opacity:.4;cursor:not-allowed}
`;
export function style() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }

export function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

/** A meter row: set(value 0..1, text) */
export function meter(parent, label) {
  const row = el('div', 'sx-meter', `<b>${label}</b><div class="bar"><i></i></div><span></span>`); parent.append(row);
  const bar = row.querySelector('i'), txt = row.querySelector('span');
  return { row, set(v, text) { v = Math.max(0, Math.min(1, v)); bar.style.width = `${v * 100}%`; txt.textContent = text ?? `${Math.round(v * 100)}%`; row.classList.toggle('warn', v < 0.4 && v >= 0.2); row.classList.toggle('bad', v < 0.2); } };
}

let alertEl = null, alertT = 0;
export function alert(container, text, kind = '', sec = 2.6) {
  alertEl?.remove(); alertEl = el('div', `sx-alert ${kind}`, text); container.append(alertEl); clearTimeout(alertT);
  const me = alertEl; alertT = setTimeout(() => { if (alertEl === me) { me.remove(); alertEl = null; } }, sec * 1000);
}
export function keysBar(container, items) { const b = el('div', 'sx-keys', items.map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join('')); container.append(b); return b; }

/** keydown listener that ignores typing and closed input; returns an off() */
export function onKeys(core, fn) {
  const h = (e) => { if (e.target?.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('.intro, .overlay, .sx-sheet') && !e.target?.closest?.('.sx-sheet')) return; if (!core.input && !document.querySelector('.sx-sheet')) return; fn(e.key.toLowerCase(), e); };
  addEventListener('keydown', h); return () => removeEventListener('keydown', h);
}

/** Recycled additive points (sparks, smoke puffs, bubbles). */
export function particles(scene, { n = 800, size = 0.6, color = '#ffffff', additive = true, gravity = 0, drag = 0.5, fog = true, sizeAtt = true, map = null } = {}) {
  const pos = new Float32Array(n * 3).fill(-9999), col = new Float32Array(n * 3), vel = new Float32Array(n * 3), life = new Float32Array(n), max = new Float32Array(n);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog, sizeAttenuation: sizeAtt, map: map || dotTex() });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  let head = 0; const c = new THREE.Color(color); let alive = 0;
  return {
    pts,
    emit(x, y, z, vx = 0, vy = 0, vz = 0, l = 1, cc = c) { const k = head++ % n, i = k * 3; pos[i] = x; pos[i + 1] = y; pos[i + 2] = z; vel[i] = vx; vel[i + 1] = vy; vel[i + 2] = vz; col[i] = cc.r; col[i + 1] = cc.g; col[i + 2] = cc.b; life[k] = l; max[k] = l; alive = n; },
    update(dt) {
      if (!alive) return; let any = 0;
      for (let k = 0; k < n; k++) { if (life[k] <= 0) continue; any++; life[k] -= dt; const i = k * 3; vel[i + 1] += gravity * dt; const d = 1 - drag * dt; vel[i] *= d; vel[i + 1] *= d; vel[i + 2] *= d; pos[i] += vel[i] * dt; pos[i + 1] += vel[i + 1] * dt; pos[i + 2] += vel[i + 2] * dt; const f = Math.max(0, life[k] / max[k]); if (life[k] <= 0) pos[i + 1] = -9999; else { const fade = Math.min(1, f * 3); col[i] *= 0.999; col[i + 1] *= 0.999; col[i + 2] *= 0.999; if (fade < 1) { col[i] *= 0.97; col[i + 1] *= 0.97; col[i + 2] *= 0.97; } } }
      if (!any) alive = 0; geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
    dispose() { scene.remove(pts); geo.dispose(); mat.dispose(); },
  };
}
let _dot = null;
export function dotTex() {
  if (_dot) return _dot; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _dot = new THREE.CanvasTexture(cv); _dot.colorSpace = THREE.SRGBColorSpace; return _dot;
}
export const rnd = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** seeded pseudo random */
export function prng(seed) { let s = Math.floor(seed * 2147483646) % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }
