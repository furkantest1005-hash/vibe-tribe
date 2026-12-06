// First-time tutorial: a small coach card that teaches the controls by doing. Each step completes itself when the
// player actually does the thing (walk, sprint, jump, talk, map, phone, businesses). Skippable, replayable from the menu.
const KEY = 'vt.tutorial.done';

const CSS = `
.tut{position:fixed;left:50%;top:74px;transform:translateX(-50%);z-index:30;width:min(440px,92vw);background:rgba(16,21,29,.93);color:#F4F1E9;
  border:2px solid #F2C06B;border-radius:16px;padding:12px 14px 12px;box-shadow:0 12px 32px rgba(0,0,0,.45);font:500 14px/1.4 var(--font-ui,system-ui);animation:tutIn .3s ease-out}
@keyframes tutIn{from{opacity:0;transform:translate(-50%,-10px)}to{opacity:1;transform:translateX(-50%)}}
.tut header{display:flex;align-items:center;gap:8px;margin-bottom:4px}
.tut header small{flex:1;font:800 11px var(--font-ui,system-ui);letter-spacing:.18em;color:#F2C06B}
.tut header button{background:none;border:1px solid rgba(244,241,233,.3);color:#D9D4C8;border-radius:8px;padding:2px 8px;font:700 11px var(--font-ui,system-ui);cursor:pointer}
.tut b{display:block;font:900 17px var(--font-ui,system-ui);margin-bottom:2px}
.tut kbd{display:inline-block;min-width:20px;text-align:center;background:#F4F1E9;color:#10151D;border-radius:5px;padding:0 5px;font:800 12px var(--font-ui,system-ui);box-shadow:0 2px 0 #9AA3AD;margin:0 1px}
.tut .dots{display:flex;gap:4px;margin-top:9px}.tut .dots i{flex:1;height:4px;border-radius:2px;background:#253041}.tut .dots i.on{background:#72C6BD}.tut .dots i.cur{background:#F2C06B}
.tut.done{border-color:#72C6BD}.tut .row{display:flex;gap:8px;margin-top:10px}
.tut .row a,.tut .row button{flex:1;text-align:center;background:#72C6BD;color:#10151D;border:0;border-radius:9px;padding:8px;font:800 13px var(--font-ui,system-ui);text-decoration:none;cursor:pointer}
.tut .row button.alt{background:#253041;color:#F4F1E9}
.tut .ok{animation:tutOk .45s ease-out}@keyframes tutOk{0%{transform:scale(1)}40%{transform:scale(1.04)}100%{transform:scale(1)}}
@media (prefers-reduced-motion: reduce){.tut,.tut .ok{animation:none}}
`;

export function createTutorial({ W, h, P, toast, audio, coinPop, touch, isDialogOpen, isPhoneOpen, isIdleOpen, isFilm }) {
  const k = (s) => touch ? '' : s;
  const STEPS = [
    { title: 'Walk around', html: touch ? 'Drag the stick at the bottom left to walk.' : `Walk with ${k('<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>')} or the arrow keys. Drag with the mouse to turn the camera.`,
      start: (s) => { s.x = W.playerPos().x; s.z = W.playerPos().z; }, done: (s) => Math.hypot(W.playerPos().x - s.x, W.playerPos().z - s.z) > 6 },
    { title: 'Sprint', html: touch ? 'Push the stick all the way out to sprint.' : 'Hold <kbd>Shift</kbd> while walking to sprint.', done: () => (W.core?.st?.speed || 0) > 8.5 },
    { title: 'Jump and flip', html: touch ? 'Tap ⤒ to jump. Tap it again in the air for a flip.' : 'Press <kbd>Space</kbd> to jump. Press it again in the air for a flip.', done: () => !W.core?.st?.ground && (W.core?.st?.jumps || 0) >= 1 },
    { title: 'Say hello', html: touch ? 'Walk up to someone with a name tag and tap E.' : 'Walk up to anyone with a name tag (the Tour Guide is by the fountain) and press <kbd>E</kbd>.', done: () => isDialogOpen() },
    { title: 'The world map', html: touch ? 'Tap 🗺 on the right to see all islands and every member room.' : 'Press <kbd>M</kbd> (or 🗺) for the world map: every block is a member\'s room. Search them in the directory.', done: () => W.mode === 'map' },
    { title: 'Your phone', html: touch ? 'Tap 📱 for quests, fast travel, boats and the shop.' : 'Press <kbd>P</kbd> (or 📱) for your phone: quests, fast travel, ordering boats, the shop.', done: () => isPhoneOpen() },
    { title: 'Earn while you explore', html: touch ? 'Tap 💼 to open a lemonade stand. It earns coins even while you are away.' : 'Press <kbd>I</kbd> (or 💼) to open a lemonade stand. It earns coins even while you are away.', done: () => isIdleOpen() },
  ];
  let i = -1, card = null, timer = 0, state = {}, waitMs = 0;
  function paint(extraClass = '') {
    const s = STEPS[i];
    card.className = `tut ${extraClass}`;
    card.replaceChildren(
      h('header', {}, h('small', {}, `TUTORIAL · ${i + 1}/${STEPS.length}`), h('button', { type: 'button', onclick: () => finish(true) }, 'Skip')),
      h('b', {}, s.title), h('div', { html: s.html }),
      h('div', { class: 'dots', 'aria-hidden': 'true' }, ...STEPS.map((_, j) => h('i', { class: j < i ? 'on' : j === i ? 'cur' : '' }))));
  }
  function next() {
    i++; if (i >= STEPS.length) return finishCard();
    state = {}; STEPS[i].start?.(state); paint(i ? 'ok' : '');
  }
  function finishCard() {
    clearInterval(timer); timer = 0;
    localStorage.setItem(KEY, '1'); P.addCoins(20, 'tutorial'); coinPop?.(20); audio?.sfx?.quest?.();
    card.className = 'tut done ok';
    card.replaceChildren(h('header', {}, h('small', {}, 'TUTORIAL COMPLETE · +20 COINS'), h('button', { type: 'button', onclick: () => close() }, '✕')),
      h('b', {}, 'You are ready.'),
      h('div', {}, 'Quests have a ! over the giver. Every building on the city grid is a real member room: open one, vote for it, or build your own.'),
      h('div', { class: 'row' }, h('a', { href: '/account' }, 'Open my own room'), h('button', { type: 'button', class: 'alt', onclick: () => close() }, 'Keep exploring')));
    setTimeout(() => close(), 14000);
  }
  function finish(skipped) { localStorage.setItem(KEY, '1'); if (skipped) toast?.('Tutorial skipped. Replay it any time from the menu ☰.'); close(); }
  function close() { clearInterval(timer); timer = 0; card?.remove(); card = null; }
  function start() {
    close();
    if (!document.getElementById('tut-css')) { const c = document.createElement('style'); c.id = 'tut-css'; c.textContent = CSS; document.head.append(c); }
    card = h('section', { class: 'tut', role: 'status', 'aria-live': 'polite', 'aria-label': 'Tutorial' }); document.body.append(card);
    i = -1; next();
    timer = setInterval(() => {
      if (!card || i < 0 || i >= STEPS.length) return;
      card.style.display = isFilm() || document.querySelector('.intro') ? 'none' : '';
      if (STEPS[i].done(state)) { waitMs += 150; if (waitMs >= 450) { waitMs = 0; audio?.sfx?.tick?.(); next(); } } else waitMs = 0;
    }, 150);
  }
  return { start, close, get done() { return localStorage.getItem(KEY) === '1'; }, get active() { return !!card; } };
}
