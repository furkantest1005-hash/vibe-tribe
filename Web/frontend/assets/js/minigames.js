// Small playable interior mini-games (DOM overlays, own code): NEON MEMORY (arcade, repeat the colour sequence)
// and FIRST-AID RHYTHM (hospital, chest compressions at 100–120 per minute, scored by real timing).
const CSS = `
.mg{position:fixed;inset:0;z-index:60;display:grid;place-items:center;background:rgba(10,14,20,.55)}
.mg .box{width:min(420px,92vw);background:#10151D;color:#F4F1E9;border:2.5px solid #F2C06B;border-radius:18px;padding:16px 18px;box-shadow:0 18px 40px rgba(0,0,0,.5);font:600 14px/1.4 var(--font-ui,system-ui)}
.mg h3{margin:0 0 2px;font:900 20px var(--font-game,system-ui);letter-spacing:.04em}.mg small{color:#9AA3AD}
.mg .pads{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0}
.mg .pad{height:92px;border-radius:14px;border:3px solid #0A0E14;cursor:pointer;opacity:.45;transition:opacity .08s,transform .08s}
.mg .pad.on{opacity:1;transform:scale(1.04);box-shadow:0 0 24px currentColor}
.mg .row{display:flex;gap:8px;margin-top:10px}.mg .row button{flex:1;border:0;border-radius:10px;padding:9px;font:800 14px var(--font-ui,system-ui);cursor:pointer;background:#72C6BD;color:#10151D}
.mg .row button.alt{background:#253041;color:#F4F1E9}
.mg .big{font:900 34px var(--font-game,system-ui);text-align:center;margin:10px 0}
.mg .heart{width:120px;height:120px;margin:10px auto;border-radius:50%;background:#E2574C;display:grid;place-items:center;font:900 15px var(--font-game,system-ui);cursor:pointer;user-select:none;border:4px solid #0A0E14}
.mg .heart.push{transform:scale(.9)}
.mg .meter{height:10px;border-radius:5px;background:#253041;overflow:hidden}.mg .meter i{display:block;height:100%;background:#7EE04A;width:0}
`;
function mount(h) {
  if (!document.getElementById('mg-css')) { const s = document.createElement('style'); s.id = 'mg-css'; s.textContent = CSS; document.head.append(s); }
  const box = h('div', { class: 'box', role: 'dialog', 'aria-modal': 'true' }); const wrap = h('div', { class: 'mg' }, box); document.body.append(wrap);
  return { box, close: () => wrap.remove() };
}

/** Repeat the growing colour sequence. Reward: 1 coin per round cleared beyond 3 (max 8). */
export function openMemory({ h, audio, onEnd }) {
  const { box, close } = mount(h);
  const COLS = ['#7EE04A', '#E86AA6', '#5AC8FF', '#F2C06B'], NOTES = [330, 392, 494, 587];
  const pads = COLS.map((c, i) => h('button', { class: 'pad', style: `background:${c};color:${c}`, 'aria-label': `Pad ${i + 1}`, onclick: () => press(i) }));
  const info = h('div', {}, 'Watch the pads, then repeat the sequence. Keys 1–4 work too.');
  const score = h('div', { class: 'big' }, 'ROUND 1');
  box.append(h('h3', {}, 'NEON MEMORY'), h('small', {}, 'Arcade 8 · cabinet 2'), score, info, h('div', { class: 'pads' }, ...pads), h('div', { class: 'row' }, h('button', { class: 'alt', onclick: () => finish() }, 'Quit')));
  let seq = [], at = 0, busy = true, round = 0, done = false;
  const flash = (i, ms = 320) => { pads[i].classList.add('on'); audio?.sfx?.piano?.(NOTES[i]); setTimeout(() => pads[i].classList.remove('on'), ms); };
  const next = () => { round++; score.textContent = `ROUND ${round}`; seq.push(Math.floor(Math.random() * 4)); at = 0; busy = true; info.textContent = 'Watch…';
    seq.forEach((v, k) => setTimeout(() => flash(v), 600 + k * 520)); setTimeout(() => { busy = false; info.textContent = 'Your turn!'; }, 600 + seq.length * 520); };
  function press(i) { if (busy || done) return; flash(i, 180);
    if (i !== seq[at]) { busy = true; audio?.sfx?.nope?.(); info.textContent = `Wrong pad. You cleared ${round - 1} round${round === 2 ? '' : 's'}.`; setTimeout(() => finish(), 1400); return; }
    at++; if (at >= seq.length) { busy = true; info.textContent = 'Correct!'; setTimeout(next, 700); } }
  const key = (e) => { const n = Number(e.key); if (n >= 1 && n <= 4) { e.stopImmediatePropagation(); press(n - 1); } if (e.key === 'Escape') finish(); };
  addEventListener('keydown', key, true);
  function finish() { if (done) return; done = true; removeEventListener('keydown', key, true); close(); const cleared = Math.max(0, round - 1); onEnd?.(cleared, Math.min(8, Math.max(0, cleared - 2))); }
  setTimeout(next, 300);
}

/** Tap/space in time: 30 compressions; a compression counts as good when the interval is 0.5–0.6 s (100–120/min). */
export function openCpr({ h, audio, onEnd }) {
  const { box, close } = mount(h);
  const big = h('div', { class: 'big' }, '0 / 30'), rate = h('div', { style: 'text-align:center' }, 'Rate: –'), bar = h('i');
  const heart = h('div', { class: 'heart', role: 'button', tabindex: 0, 'aria-label': 'Compress', onpointerdown: (e) => { e.preventDefault(); push(); } }, 'PUSH');
  box.append(h('h3', {}, 'FIRST-AID TRAINING'), h('small', {}, 'Tribe Hospital · practice dummy (training only, not medical advice)'),
    h('p', {}, 'Chest compressions at 100–120 per minute: press SPACE or tap the heart 30 times in a steady rhythm.'), big, heart, rate, h('div', { class: 'meter' }, bar),
    h('div', { class: 'row' }, h('button', { class: 'alt', onclick: () => finish(true) }, 'Stop')));
  let n = 0, good = 0, last = 0, done = false;
  function push() { if (done) return; const now = performance.now(); heart.classList.add('push'); setTimeout(() => heart.classList.remove('push'), 90); audio?.sfx?.tick?.(0.7);
    if (last) { const dt = (now - last) / 1000, bpm = 60 / dt; const ok = dt >= 0.5 && dt <= 0.6; if (ok) good++; rate.textContent = `Rate: ${Math.round(bpm)}/min ${ok ? '✓' : bpm < 100 ? '(faster)' : '(slower)'}`; rate.style.color = ok ? '#7EE04A' : '#F2C06B'; }
    last = now; n++; big.textContent = `${n} / 30`; bar.style.width = `${n / 30 * 100}%`; if (n >= 30) setTimeout(() => finish(false), 300); }
  const key = (e) => { if (e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) push(); } if (e.key === 'Escape') finish(true); };
  addEventListener('keydown', key, true);
  function finish(quit) { if (done) return; done = true; removeEventListener('keydown', key, true); close(); onEnd?.(quit ? -1 : Math.round(good / 29 * 100)); }
}
