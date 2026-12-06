// Island businesses: an idle layer on top of the world. Buy a stand with game coins, it fills its till over time
// (also while you are away, up to the till size), collect by hand or hire a manager who banks it for you.
// Game coins only: nothing here costs or pays real money. Saved in this browser (localStorage).
const KEY = 'vt.idle';
export const BUSINESSES = [
  { id: 'lemon', name: 'Lemonade Stand', icon: '🍋', where: 'Sunset Beach', cost: 25, rate: 1 },
  { id: 'surf', name: 'Surfboard Rental', icon: '🏄', where: 'Sunset Beach', cost: 60, rate: 2 },
  { id: 'kiosk', name: 'Ferry Kiosk', icon: '⛴', where: 'Harbour', cost: 140, rate: 4 },
  { id: 'bakery', name: 'Square Bakery Cart', icon: '🥐', where: 'Tribe Square', cost: 260, rate: 7 },
  { id: 'balloon', name: 'Balloon Tours', icon: '🎈', where: 'Windmill Farm', cost: 450, rate: 11 },
  { id: 'jetski', name: 'Jet Ski Rental', icon: '🚤', where: 'Palm Marina', cost: 700, rate: 16 },
  { id: 'truck', name: 'Festival Food Truck', icon: '🌮', where: 'Festival Isle', cost: 1100, rate: 24 },
  { id: 'orbit', name: 'Orbit Souvenir Shop', icon: '🚀', where: 'Launch Cape', cost: 2000, rate: 40 },
];
const TILL_MIN = 120; // a till holds two hours of income
const upCost = (b, lvl) => Math.round(b.cost * Math.pow(1.55, lvl));
const mgrCost = (b) => b.cost * 4;
export const rateOf = (b, lvl) => lvl <= 0 ? 0 : b.rate * lvl * (lvl >= 25 ? 4 : lvl >= 10 ? 2 : 1); // coins per minute; milestones at 10 and 25
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };

const CSS = `
.idle{position:fixed;right:14px;top:64px;bottom:20px;width:min(380px,94vw);z-index:40;display:flex;flex-direction:column;gap:10px;background:rgba(16,21,29,.94);color:#F4F1E9;
  border:1px solid rgba(244,241,233,.2);border-radius:16px;padding:14px;box-shadow:0 14px 40px rgba(0,0,0,.45);font:500 13px var(--font-ui,system-ui);animation:idleIn .25s ease-out}
@keyframes idleIn{from{opacity:0;transform:translateX(20px)}to{opacity:1;transform:none}}
.idle header{display:flex;align-items:center;gap:8px}.idle header b{flex:1;font:900 16px var(--font-ui,system-ui);letter-spacing:.04em}
.idle header button,.idle .all{background:#253041;color:#F4F1E9;border:0;border-radius:9px;padding:6px 10px;font:800 12px var(--font-ui,system-ui);cursor:pointer}
.idle .sum{display:flex;gap:10px;font-size:12px;color:#AEB6C2}.idle .sum span b{color:#F2C06B;font-size:14px}
.idle .all{background:#F2C06B;color:#10151D;width:100%;padding:9px}
.idle .all:disabled{opacity:.45;cursor:default}
.idle ul{list-style:none;margin:0;padding:0;overflow:auto;display:flex;flex-direction:column;gap:8px;flex:1}
.idle li{background:#151C27;border:1px solid rgba(244,241,233,.08);border-radius:12px;padding:9px 10px;display:grid;grid-template-columns:34px 1fr auto;gap:4px 10px;align-items:center}
.idle li.locked{opacity:.8}.idle li .ic{font-size:24px;grid-row:1/3;text-align:center}
.idle li .nm b{display:block;font-weight:800}.idle li .nm small{color:#AEB6C2;font-size:11.5px}
.idle li .till{grid-column:2/4;height:7px;background:#0B0F15;border-radius:4px;overflow:hidden}
.idle li .till i{display:block;height:100%;background:linear-gradient(90deg,#72C6BD,#F2C06B);width:0}
.idle li .act{display:flex;gap:5px;grid-column:2/4;flex-wrap:wrap}
.idle li .act button{background:#253041;color:#F4F1E9;border:0;border-radius:8px;padding:5px 8px;font:700 11.5px var(--font-ui,system-ui);cursor:pointer}
.idle li .act button.go{background:#72C6BD;color:#10151D}.idle li .act button:disabled{opacity:.4;cursor:default}
.idle li .lv{font:800 11px var(--font-ui,system-ui);color:#F2C06B;text-align:right}
@media (max-width:760px){.idle{top:auto;height:70vh;right:3vw;bottom:10px}}
`;

export function createIdle({ P, h, toast, audio, coinPop, onBuy }) {
  const s = load() || { b: {}, t: Date.now(), earned: 0 };
  const st = (id) => (s.b[id] ||= { lvl: 0, till: 0, mgr: false });
  const save = () => { s.t = Date.now(); localStorage.setItem(KEY, JSON.stringify(s)); };
  const coins = () => P.save.coins ?? 0;
  const perMin = () => BUSINESSES.reduce((a, b) => a + rateOf(b, st(b.id).lvl), 0);

  // offline earnings since the last visit (each till fills up to its size; managers bank everything up to that)
  function accrue(ms, announce) {
    let banked = 0, filled = 0;
    for (const b of BUSINESSES) {
      const x = st(b.id), r = rateOf(b, x.lvl); if (!r) continue;
      const cap = r * TILL_MIN, add = Math.min(cap, r * ms / 60000);
      if (x.mgr) { const before = x.till; x.till = Math.min(cap, x.till + add); const n = Math.floor(x.till); if (n > 0) { banked += n; x.till -= n; } filled += x.till - before; }
      else { const before = x.till; x.till = Math.min(cap, x.till + add); filled += x.till - before; }
    }
    if (banked) { P.addCoins(banked, 'idle'); s.earned = (s.earned || 0) + banked; }
    if (announce && (banked >= 1 || filled >= 1)) toast?.(`While you were away: ${banked ? `managers banked 🪙 ${banked}` : ''}${banked && filled >= 1 ? ', ' : ''}${filled >= 1 ? `tills filled with 🪙 ${Math.floor(filled)}` : ''}. Open 💼 Businesses.`);
    save();
  }
  accrue(Math.min(Date.now() - (s.t || Date.now()), 24 * 3600e3), true);

  let panel = null, last = Date.now();
  setInterval(() => { const now = Date.now(); accrue(now - last, false); last = now; if (panel) paint(); }, 1000);

  function collect(b) { const x = st(b.id), n = Math.floor(x.till); if (n <= 0) return 0; x.till -= n; P.addCoins(n, 'idle'); s.earned = (s.earned || 0) + n; save(); return n; }
  function collectAll() { let n = 0; for (const b of BUSINESSES) n += collect(b); if (n) { coinPop?.(n); audio?.sfx?.coin?.(); } paint(); }
  function buy(b) {
    const x = st(b.id), price = x.lvl ? upCost(b, x.lvl) : b.cost;
    if (!P.spend(price)) { audio?.sfx?.nope?.(); toast?.(`You need 🪙 ${price}. Collect your tills or finish quests.`); return; }
    x.lvl++; save(); audio?.sfx?.buy?.(); onBuy?.(b, x.lvl, perMin());
    if (x.lvl === 1) toast?.(`${b.name} is open on ${b.where}! It earns 🪙 ${rateOf(b, 1)} a minute.`);
    else if (x.lvl === 10 || x.lvl === 25) toast?.(`${b.name} level ${x.lvl}: income doubled!`);
    paint();
  }
  function hire(b) { const x = st(b.id), c = mgrCost(b); if (!P.spend(c)) { audio?.sfx?.nope?.(); toast?.(`A manager costs 🪙 ${c}.`); return; } x.mgr = true; save(); audio?.sfx?.quest?.(); toast?.(`${b.name} has a manager: income goes straight to your wallet, even while you are away.`); paint(); }

  let list, sum, allBtn;
  function paint() {
    if (!panel) return;
    const pm = perMin(), ready = BUSINESSES.reduce((a, b) => a + Math.floor(st(b.id).till), 0);
    sum.replaceChildren(h('span', {}, 'Income ', h('b', {}, `🪙 ${pm}`), ' /min'), h('span', {}, 'Wallet ', h('b', {}, `🪙 ${coins()}`)), h('span', {}, 'Earned ', h('b', {}, `🪙 ${s.earned || 0}`)));
    allBtn.disabled = ready <= 0; allBtn.textContent = ready > 0 ? `Collect all · 🪙 ${ready}` : 'Tills are empty';
    list.replaceChildren(...BUSINESSES.map(b => {
      const x = st(b.id), r = rateOf(b, x.lvl), cap = r * TILL_MIN, price = x.lvl ? upCost(b, x.lvl) : b.cost, n = Math.floor(x.till);
      const next = x.lvl < 10 ? 10 : x.lvl < 25 ? 25 : null;
      return h('li', { class: x.lvl ? '' : 'locked' },
        h('span', { class: 'ic', 'aria-hidden': 'true' }, b.icon),
        h('span', { class: 'nm' }, h('b', {}, b.name), h('small', {}, x.lvl ? `${b.where} · 🪙 ${r}/min${x.mgr ? ' · manager' : ''}${next ? ` · ×2 at level ${next}` : ''}` : `${b.where} · earns 🪙 ${b.rate}/min`)),
        h('span', { class: 'lv' }, x.lvl ? `LV ${x.lvl}` : 'CLOSED'),
        x.lvl ? h('div', { class: 'till', title: `Till: ${n} / ${Math.round(cap)}` }, h('i', { style: `width:${cap ? Math.min(100, x.till / cap * 100) : 0}%` })) : null,
        h('div', { class: 'act' },
          x.lvl && !x.mgr ? h('button', { type: 'button', class: 'go', disabled: n <= 0, onclick: () => { const c = collect(b); if (c) { coinPop?.(c); audio?.sfx?.coin?.(); } paint(); } }, `Collect 🪙 ${n}`) : null,
          h('button', { type: 'button', disabled: coins() < price, onclick: () => buy(b) }, x.lvl ? `Upgrade · 🪙 ${price}` : `Open · 🪙 ${price}`),
          x.lvl && !x.mgr ? h('button', { type: 'button', disabled: coins() < mgrCost(b), onclick: () => hire(b) }, `Hire manager · 🪙 ${mgrCost(b)}`) : null));
    }));
  }
  function open() {
    if (panel) return close();
    if (!document.getElementById('idle-css')) { const c = document.createElement('style'); c.id = 'idle-css'; c.textContent = CSS; document.head.append(c); }
    list = h('ul', { 'aria-label': 'Businesses' }); sum = h('div', { class: 'sum' }); allBtn = h('button', { type: 'button', class: 'all', onclick: collectAll });
    panel = h('section', { class: 'idle', role: 'dialog', 'aria-label': 'Island businesses' },
      h('header', {}, h('b', {}, '💼 ISLAND BUSINESSES'), h('button', { type: 'button', 'aria-label': 'Close', onclick: close }, '✕')),
      h('p', { style: 'margin:0;color:#AEB6C2;font-size:12px' }, 'Game coins only. Tills fill while you play and while you are away (up to two hours of income). Managers bank it for you.'),
      sum, allBtn, list);
    document.body.append(panel); paint(); audio?.sfx?.click?.();
  }
  function close() { panel?.remove(); panel = null; }
  return { open, close, get isOpen() { return !!panel; }, perMin, state: s };
}
