// Bottom-right action pad: [R] Punch button (click/touch too) with a cooldown ring, combo counter and hit feedback.
const CSS = `
.fpad{position:absolute;right:178px;bottom:34px;z-index:5;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;user-select:none}
.fpad button{pointer-events:auto;position:relative;width:66px;height:66px;border-radius:50%;border:2.5px solid var(--ink,#1F2630);background:#fff;box-shadow:0 4px 0 var(--ink,#1F2630);
  cursor:pointer;display:grid;place-items:center;font:900 26px var(--font-game,system-ui);color:var(--ink,#1F2630);transition:transform .08s}
.fpad button:active,.fpad button.hit{transform:translateY(3px);box-shadow:0 1px 0 var(--ink,#1F2630)}
.fpad button::before{content:"";position:absolute;inset:-6px;border-radius:50%;background:conic-gradient(rgba(31,38,48,.35) calc(var(--cd,0)*1turn),transparent 0);
  -webkit-mask:radial-gradient(circle,transparent 36px,#000 37px);mask:radial-gradient(circle,transparent 36px,#000 37px)}
.fpad .key{position:absolute;right:-6px;top:-6px;background:#F2C06B;border:2px solid var(--ink,#1F2630);border-radius:7px;font:900 12px var(--font-game,system-ui);padding:1px 6px}
.fpad small{font:900 11px var(--font-game,system-ui);letter-spacing:.14em;color:#fff;text-shadow:0 1px 0 #1F2630,0 0 6px rgba(0,0,0,.5)}
.fpad .combo{font:900 13px var(--font-game,system-ui);color:#F2C06B;text-shadow:0 1px 0 #1F2630;min-height:16px}
.fpad .fb{position:absolute;bottom:112px;left:50%;transform:translateX(-50%);white-space:nowrap;font:900 18px var(--font-game,system-ui);color:#fff;
  -webkit-text-stroke:1px #1F2630;text-shadow:0 2px 0 #1F2630;opacity:0}
.fpad .fb.show{animation:fpFb .9s ease-out}
@keyframes fpFb{0%{opacity:0;transform:translate(-50%,10px) scale(.8)}15%{opacity:1;transform:translate(-50%,0) scale(1.15)}70%{opacity:1}100%{opacity:0;transform:translate(-50%,-18px)}}
.hud.filming .fpad,.fpad.off{display:none}
@media (max-width:720px),(pointer:coarse){.fpad{right:auto;left:auto;right:12px;bottom:200px}.fpad button{width:58px;height:58px}.fpad .key{display:none}}
@media (prefers-reduced-motion:reduce){.fpad .fb.show{animation:none;opacity:1}}
`;

export function createFightPad({ W, h, parent, touch }) {
  if (!document.getElementById('fpad-css')) { const s = document.createElement('style'); s.id = 'fpad-css'; s.textContent = CSS; document.head.append(s); }
  const fb = h('div', { class: 'fb', 'aria-live': 'polite' });
  const combo = h('div', { class: 'combo' });
  const btn = h('button', { type: 'button', 'aria-label': 'Punch (R)', title: 'Punch (R): a third hit in a row, or a punch while sprinting, knocks someone over',
    onpointerdown: (e) => { e.preventDefault(); e.stopPropagation(); W.punch(); } }, '👊', touch ? null : h('span', { class: 'key' }, 'R'));
  const el = h('div', { class: 'fpad' }, fb, btn, h('small', {}, 'PUNCH'), combo);
  parent.append(el);
  let seen = 0, raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const on = W.mode === 'walk' || W.mode === 'inside'; el.classList.toggle('off', !on); if (!on) return;
    const f = W.fightState?.(); if (!f) return;
    btn.style.setProperty('--cd', (f.cool / f.coolMax).toFixed(3));
    combo.textContent = f.combo > 1 && performance.now() / 1000 - (f.last?.t || 0) < 1.2 ? `COMBO ×${f.combo}` : '';
    if (f.last && f.last.t !== seen) {
      seen = f.last.t;
      fb.textContent = !f.last.hit ? 'MISS' : f.last.down ? 'KNOCKDOWN!' : 'HIT!';
      fb.classList.remove('show'); void fb.offsetWidth; fb.classList.add('show');
      if (f.last.hit) { btn.classList.add('hit'); setTimeout(() => btn.classList.remove('hit'), 120); }
    }
  };
  loop();
  return { el, destroy() { cancelAnimationFrame(raf); el.remove(); } };
}
