// In-game devices and panels for the web world: phone (12 apps), tablet (room directory), laptop (room site + guestbook),
// coin shop, wardrobe, minimap, the Coin Catcher arcade game and the Pixel Cinema short film.
// Everything here is drawn by this page. Coins are a game currency only.
import { h, fill, get, post, toast, errText } from './api.js';
import { pixelCanvas } from './game/pixelfont.js';
import * as audio from './audio.js';
import * as P from './game/progress.js';
import { LANDS, BRIDGES } from './game/worldgen.js';
import { EVENTS, eventState } from './game/world.js';

let C = null; // context from main.js: { W, layer, data(), me, openProfile, walkTo, setOutfit, outfit(), baseOutfit(), travel(id), onChange }
export function initGui(ctx) { C = ctx; }
const px = (t, s = 2, color = '#1F2630') => pixelCanvas(String(t).toUpperCase(), s, { color, shadow: null });

// ---------- device frame ----------
let open = null;
export const deviceOpen = () => open?.kind || null;
export function closeDevice(silent = false) {
  if (!open) return; const o = open; open = null;
  o.el.classList.add('out'); setTimeout(() => o.el.remove(), 200); o.cleanup?.();
  C.W.setInput(true); if (!silent) audio.sfx.close(); C.onChange?.();
}
function mount(kind, el, cleanup) {
  closeDevice(true);
  const wrap = h('div', { class: `device-wrap dw-${kind}`, onpointerdown: (e) => { if (e.target === wrap) closeDevice(); } }, el);
  C.layer.append(wrap); open = { kind, el: wrap, cleanup }; C.W.setInput(false); audio.sfx.open(); C.onChange?.();
  setTimeout(() => el.querySelector('button, [tabindex]')?.focus({ preventScroll: true }), 30);
}
const gameClock = () => { const hr = Number(C.W.hour) || 0, hh = Math.floor(hr), mm = Math.floor((hr - hh) * 60); return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; };
const fmtS = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const btn = (label, fn, cls = '') => h('button', { type: 'button', class: `gbtn ${cls}`, onclick: (e) => { audio.sfx.click(); fn(e); } }, label);

// ---------- portals & discovery ----------
export const PORTALS = [
  { id: 'main', name: 'Tribe Square', land: null },
  { id: 'beach', name: 'Sunset Beach', land: 'beach' },
  { id: 'airport', name: 'Tribe Skyport', land: 'airport' },
  { id: 'festival', name: 'Festival Isle', land: 'festival' },
  { id: 'forest', name: 'Pine Ridge', land: 'forest' },
  { id: 'farm', name: 'Windmill Farm', land: 'farm' },
  { id: 'cape', name: 'Launch Cape', land: 'cape' },
  { id: 'cove', name: 'Cascade Cove', land: 'cove' },
  { id: 'maker', name: 'Maker Isle', land: 'maker' },
  { id: 'prison', name: 'Ironrock Prison', land: 'prison' },
  { id: 'marina', name: 'Palm Marina', land: 'marina' },
];
const EVENT_PORTAL = { fireworks: 'main', concert: 'festival', race: 'beach', balloons: 'farm', airshow: 'airport' };
export const discovered = (p) => !p.land || P.save.visited.includes(p.land);

// ---------- minimap & customizable 2D map ----------
const LAND_COL = { main: '#D9D2C0', beach: '#F2DDA4', airport: '#BFC6CC', review: '#D9D2C0', dock: '#C8CDD2', prison: '#6D747E' };
const MAP_THEMES = {
  ocean: { sea0: '#6FCBDD', sea1: '#3E9FC0', grid: 'rgba(255,255,255,.12)', land: '#8FD16A', forest: '#5FA65A', bldg: '#F7F3EA', bridge: '#B98F5E', ink: '#1F2630', foam: 'rgba(255,255,255,.45)', label: '#FFFFFF' },
  blueprint: { sea0: '#16345A', sea1: '#0C1E38', grid: 'rgba(126,232,255,.18)', land: '#1F4B7A', forest: '#195E5A', bldg: '#4EA5E0', bridge: '#7EE8FF', ink: '#7EE8FF', foam: 'rgba(126,232,255,.35)', label: '#E8F7FF' },
  chart: { sea0: '#E8DFC8', sea1: '#D5C7A6', grid: 'rgba(91,67,48,.12)', land: '#C7D39B', forest: '#8BA870', bldg: '#F4F1EA', bridge: '#8E6440', ink: '#3B2C20', foam: 'rgba(255,255,255,.5)', label: '#1F2630' },
  dark: { sea0: '#1E2530', sea1: '#12171F', grid: 'rgba(255,255,255,.08)', land: '#2C3A47', forest: '#244A3C', bldg: '#4A586B', bridge: '#B98F5E', ink: '#9DB0C8', foam: 'rgba(255,255,255,.18)', label: '#FFFFFF' },
};
/** Active GPS waypoint tracked across minimap, 2D map, 2D-in-3D atlas, and 3D HUD. */
export let activeWaypoint = (() => { try { return JSON.parse(localStorage.getItem('vt.waypoint') || 'null'); } catch { return null; } })();
export function setWaypoint(wp) {
  activeWaypoint = wp ? { x: wp.x, z: wp.z, label: wp.label || 'TARGET', slug: wp.slug || null } : null;
  if (activeWaypoint) localStorage.setItem('vt.waypoint', JSON.stringify(activeWaypoint));
  else localStorage.removeItem('vt.waypoint');
}

/** Draw the archipelago into a canvas with customization, hover pop-up, white outline, PDF tile overlays & GPS route. */
export function drawMap(cv, { cx = 40, cz = 0, span = 900, round = false, detail = true, live = null, theme = 'ocean', layers = null, hover = null, customPins = null, filter = '', tileLayout = 'off', waypoint = activeWaypoint } = {}) {
  const g = cv.getContext('2d'), w = cv.width, ht = cv.height, s = w / span, mm = C.W.minimap();
  const TH = MAP_THEMES[theme] || MAP_THEMES.ocean;
  const L = { grid: false, islands: true, buildings: true, portals: true, ferries: true, npcs: true, player: true, labels: false, ...layers };
  const q = filter.trim().toLowerCase();
  const X = (x) => w / 2 + (x - cx) * s, Y = (z) => ht / 2 + (z - cz) * s;
  g.save(); g.clearRect(0, 0, w, ht);
  if (round) { g.beginPath(); g.arc(w / 2, ht / 2, w / 2 - 2, 0, Math.PI * 2); g.clip(); }
  const sea = g.createRadialGradient(w / 2, ht / 2, 10, w / 2, ht / 2, w * 0.8); sea.addColorStop(0, TH.sea0); sea.addColorStop(1, TH.sea1); g.fillStyle = sea; g.fillRect(0, 0, w, ht);

  if (L.grid) {
    const step = span > 700 ? 100 : 50, xMin = Math.floor((cx - span / 2) / step) * step, zMin = Math.floor((cz - span / 2) / step) * step;
    g.strokeStyle = TH.grid; g.lineWidth = 1;
    for (let x = xMin; x <= cx + span / 2; x += step) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), ht); g.stroke(); }
    for (let z = zMin; z <= cz + span / 2; z += step) { g.beginPath(); g.moveTo(0, Y(z)); g.lineTo(w, Y(z)); g.stroke(); }
  }

  g.lineJoin = 'round';
  const hitList = [];
  if (L.islands) {
    for (const b of BRIDGES) { g.strokeStyle = TH.bridge; g.lineWidth = Math.max(2, b.w * s); g.beginPath(); g.moveTo(X(b.a[0]), Y(b.a[1])); g.lineTo(X(b.b[0]), Y(b.b[1])); g.stroke(); }
    g.strokeStyle = TH.bridge; g.lineWidth = Math.max(2, 4 * s); g.beginPath(); g.moveTo(X(0), Y(60)); g.lineTo(X(0), Y(146)); g.stroke();
    for (const l of LANDS) {
      const isHover = hover?.kind === 'land' && hover.item?.id === l.id;
      const lift = isHover ? -4 : 0;
      const x0 = X(l.x - l.hx), y0 = Y(l.z - l.hz) + lift, lw = l.hx * 2 * s, lh = l.hz * 2 * s, r = Math.min(l.r * s, lw / 2, lh / 2);
      hitList.push({ kind: 'land', item: l, box: [x0, y0 - lift, lw, lh] });
      g.save();
      if (isHover) { g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 12; g.shadowOffsetY = 6; }
      g.beginPath(); g.roundRect ? g.roundRect(x0, y0, lw, lh, r) : g.rect(x0, y0, lw, lh);
      if (!isHover) { g.lineWidth = Math.max(3, 6 * s); g.strokeStyle = TH.foam; g.stroke(); }
      g.fillStyle = theme === 'ocean' ? (LAND_COL[l.id] || (l.id === 'forest' ? TH.forest : TH.land)) : (l.id === 'forest' ? TH.forest : TH.land);
      g.fill();
      g.lineWidth = isHover ? 3.5 : 1.5; g.strokeStyle = isHover ? '#FFFFFF' : TH.ink; g.stroke();
      g.restore();
      if (L.labels || isHover) {
        g.font = `800 ${isHover ? 13 : 10}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 3; g.strokeStyle = '#1F2630'; g.strokeText(l.name, X(l.x), y0 + lh / 2);
        g.fillStyle = isHover ? '#FFFFFF' : TH.label; g.fillText(l.name, X(l.x), y0 + lh / 2);
      }
    }
  }
  if (detail && L.buildings) {
    const drawBldg = (b, isHover) => {
      const match = !q || b.name.toLowerCase().includes(q);
      const bx = X(b.x), by = Y(b.z) - (isHover ? 4 : 0);
      const sz = Math.max(4, 9.5 * s) * (isHover ? 1.35 : 1);
      g.save();
      g.globalAlpha = match ? 1 : 0.25;
      if (isHover) { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 8; g.shadowOffsetY = 5; }
      g.fillStyle = isHover ? '#7EE04A' : TH.bldg;
      g.fillRect(bx - sz / 2, by - sz / 2, sz, sz);
      g.lineWidth = isHover ? 2.8 : 1; g.strokeStyle = isHover ? '#FFFFFF' : TH.ink;
      g.strokeRect(bx - sz / 2, by - sz / 2, sz, sz);
      if (isHover) {
        g.font = '800 12px system-ui'; g.textAlign = 'center'; g.lineWidth = 3.5; g.strokeStyle = '#1F2630';
        g.strokeText(b.name, bx, by - sz / 2 - 9); g.fillStyle = '#FFFFFF'; g.fillText(b.name, bx, by - sz / 2 - 9);
      }
      g.restore();
      return { bx, by, sz };
    };
    let hB = null;
    for (const b of mm.buildings) {
      const isHover = hover?.kind === 'building' && hover.item?.name === b.name && Math.abs((hover.item?.x ?? 0) - b.x) < 1;
      const sz = Math.max(5, 10 * s);
      hitList.push({ kind: 'building', item: b, x: X(b.x), y: Y(b.z), r: Math.max(8, sz * 0.8) });
      if (isHover) { hB = b; continue; }
      drawBldg(b, false);
    }
    if (hB) drawBldg(hB, true);
    // runway
    g.strokeStyle = '#3B4048'; g.lineWidth = Math.max(2, 10 * s); g.beginPath(); g.moveTo(X(250), Y(84)); g.lineTo(X(420), Y(84)); g.stroke();
  }
  for (const st of mm.stations) {
    const x = X(st.x), y = Y(st.z);
    if (st.type === 'portal' && L.portals) { const p = PORTALS.find(q2 => 'portal-' + q2.id === st.id), on = p ? discovered(p) : true; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = on ? (st.accent || '#7EE04A') : '#9AA3AD'; g.strokeStyle = '#1F2630'; g.lineWidth = 1.5; g.fillRect(-5, -5, 10, 10); g.strokeRect(-5, -5, 10, 10); g.restore(); }
    else if (st.type === 'ferry' && L.ferries) { g.fillStyle = '#F2C06B'; g.strokeStyle = '#1F2630'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.stroke(); }
    else if (st.type !== 'portal' && st.type !== 'ferry' && L.portals) { g.fillStyle = '#E86AA6'; g.strokeStyle = '#1F2630'; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); g.stroke(); }
  }
  if (L.npcs) for (const n of mm.npcs) {
    const s0 = P.qs(n.quest).state; if (s0 === 'done') continue; const x = X(n.x), y = Y(n.z);
    g.fillStyle = s0 === 'ready' ? '#7EE04A' : s0 === 'active' ? '#FFFFFF' : '#F2C06B'; g.strokeStyle = '#1F2630'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#1F2630'; g.font = '900 9px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s0 === 'ready' ? '✓' : s0 === 'active' ? '…' : '!', x, y + 0.5);
  }
  if (customPins) for (const cp of customPins) {
    const x = X(cp.x), y = Y(cp.z);
    g.fillStyle = '#FF5A8A'; g.strokeStyle = '#FFFFFF'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke();
    g.font = '800 10px system-ui'; g.textAlign = 'center'; g.fillStyle = '#FFFFFF'; g.fillText(cp.label || 'PIN', x, y - 10);
  }
  if (tileLayout && tileLayout !== 'off') {
    const px0 = X(0), py0 = Y(0), rU = Math.max(18, 22 * s);
    g.save();
    g.strokeStyle = '#F2C06B'; g.lineWidth = 1.6; g.setLineDash([4, 3]);
    if (tileLayout === 'hexagons') {
      const dirs = [[0, 0], [1, 0], [-1, 0], [0.5, 0.866], [-0.5, 0.866], [0.5, -0.866], [-0.5, -0.866], [1.5, 0.866], [-1.5, -0.866]];
      for (const [qx, qy] of dirs) {
        const hx = px0 + qx * rU * 1.75, hy = py0 + qy * rU * 1.75;
        g.beginPath();
        for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; k ? g.lineTo(hx + Math.cos(a) * rU, hy + Math.sin(a) * rU) : g.moveTo(hx + Math.cos(a) * rU, hy + Math.sin(a) * rU); }
        g.closePath(); g.fillStyle = qx === 0 && qy === 0 ? 'rgba(242,192,107,.16)' : 'rgba(126,232,255,.08)'; g.fill(); g.stroke();
      }
    } else if (tileLayout === 'triangles') {
      for (let i = 0; i < 6; i++) {
        const a0 = i * Math.PI / 3, a1 = (i + 1) * Math.PI / 3, R = rU * 1.5;
        g.beginPath(); g.moveTo(px0, py0); g.lineTo(px0 + Math.cos(a0) * R, py0 + Math.sin(a0) * R); g.lineTo(px0 + Math.cos(a1) * R, py0 + Math.sin(a1) * R); g.closePath();
        g.fillStyle = i % 2 ? 'rgba(242,192,107,.14)' : 'rgba(126,232,255,.09)'; g.fill(); g.stroke();
      }
    } else if (tileLayout === 'squares') {
      const sz = rU * 1.25;
      for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) {
        g.fillStyle = ix === 0 && iy === 0 ? 'rgba(242,192,107,.18)' : 'rgba(126,232,255,.08)';
        g.fillRect(px0 + (ix - 0.5) * sz, py0 + (iy - 0.5) * sz, sz, sz);
        g.strokeRect(px0 + (ix - 0.5) * sz, py0 + (iy - 0.5) * sz, sz, sz);
      }
    }
    g.restore();
  }
  if (waypoint && L.player) {
    const px = X(mm.player.x), py = Y(mm.player.z), wx = X(waypoint.x), wy = Y(waypoint.z);
    g.save();
    g.strokeStyle = '#7EE04A'; g.lineWidth = 2.5; g.setLineDash([7, 5]);
    g.beginPath(); g.moveTo(px, py); g.lineTo(wx, wy); g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#7EE04A'; g.strokeStyle = '#1F2630'; g.lineWidth = 2;
    g.beginPath(); g.arc(wx, wy, 6.5, 0, 7); g.fill(); g.stroke();
    const dist = Math.round(Math.hypot(waypoint.x - mm.player.x, waypoint.z - mm.player.z));
    g.font = '800 10px system-ui'; g.textAlign = 'center'; g.strokeStyle = '#1F2630'; g.lineWidth = 3;
    const tag = `${waypoint.label} · ${dist}m`;
    g.strokeText(tag, wx, wy - 12); g.fillStyle = '#7EE04A'; g.fillText(tag, wx, wy - 12);
    g.restore();
  }
  if (live) { const x = X(live.x), y = Y(live.z), k = (performance.now() / 600) % 1; g.strokeStyle = `rgba(255,90,138,${1 - k})`; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 8 + k * 18, 0, 7); g.stroke(); g.fillStyle = '#FF5A8A'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  if (L.player) {
    const p = mm.player, ax = X(p.x), ay = Y(p.z), a = Math.atan2(Math.cos(p.face), Math.sin(p.face));
    g.save(); g.translate(ax, ay); g.rotate(a); g.fillStyle = '#FF5A8A'; g.strokeStyle = '#FFFFFF'; g.lineWidth = 2; g.beginPath(); g.moveTo(9, 0); g.lineTo(-6, 6); g.lineTo(-3, 0); g.lineTo(-6, -6); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
  g.restore();
  if (round) { g.lineWidth = 3; g.strokeStyle = '#1F2630'; g.beginPath(); g.arc(w / 2, ht / 2, w / 2 - 2, 0, Math.PI * 2); g.stroke(); }
  const hit = (mx, my) => {
    for (let i = hitList.length - 1; i >= 0; i--) {
      const h2 = hitList[i];
      if (h2.kind === 'building' && Math.hypot(mx - h2.x, my - h2.y) <= h2.r) return h2;
    }
    for (let i = hitList.length - 1; i >= 0; i--) {
      const h2 = hitList[i];
      if (h2.kind === 'land') { const [bx, by, bw, bh] = h2.box; if (mx >= bx && mx <= bx + bw && my >= by && my <= by + bh) return h2; }
    }
    return null;
  };
  return { X, Y, s, hit };
}

// ---------- phone (Apple Glass UI + Dynamic Island + 1:1 Tommy YouTube) ----------
const APPS = [
  ['youtube', '▶', 'YouTube', '#FF0033'], ['map', '🗺', 'Map', '#5AC8FF'], ['order', '🚗', 'Order', '#2FA394'], ['emergency', '🚨', '911', '#FF3B30'],
  ['quests', '📜', 'Quests', '#FF9F0A'], ['events', '🎉', 'Events', '#FF375F'], ['travel', '🌀', 'Travel', '#AF52DE'], ['shop', '🛍', 'Shop', '#34C759'],
  ['wardrobe', '👕', 'Wardrobe', '#30B0C7'], ['camera', '📷', 'Camera', '#007AFF'], ['radio', '📻', 'Radio', '#FF9500'], ['messages', '💬', 'Messages', '#34C759'],
  ['wallet', '🪙', 'Wallet', '#FFCC00'], ['emotes', '😀', 'Emotes', '#FF6B35'], ['settings', '⚙', 'Settings', '#8E8E93'],
];
export function openPhone(app = 'home') {
  audio.sfx.applePop?.();
  const bar = h('div', { class: 'ph-bar' }), scr = h('div', { class: 'ph-screen' });
  const diLabel = h('span', { style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis' }, 'VibeOS');
  const di = h('button', {
    type: 'button',
    class: 'ph-island',
    'aria-label': 'Dynamic Island',
    onclick: () => { audio.sfx.applePop?.(); di.classList.toggle('expanded'); },
  }, h('span', { class: 'cam-lens' }), diLabel, h('span', { class: 'di-eq' }, h('i'), h('i'), h('i')));

  const el = h('div', { class: 'device phone', role: 'dialog', 'aria-label': 'Phone' }, di, bar, scr,
    h('div', { class: 'ph-nav' },
      h('button', { type: 'button', 'aria-label': 'Back', onclick: () => { audio.sfx.applePop?.(); show('home'); } }, '‹'),
      h('button', { type: 'button', class: 'ph-homebtn', 'aria-label': 'Home', onclick: () => { audio.sfx.applePop?.(); show('home'); } }),
      h('button', { type: 'button', 'aria-label': 'Close phone', onclick: () => closeDevice() }, '✕')));
  let cur = 'home', tick = 0, raf = 0;
  const paintBar = () => {
    const ev = eventState();
    fill(bar, h('b', {}, gameClock()), h('span', { class: 'grow' }), h('span', {}, `🪙 ${P.save.coins}`), h('span', { 'aria-hidden': 'true' }, ' 5G ▮'));
    if (cur === 'youtube') { diLabel.textContent = '@TOMMYYIPXYZ'; di.classList.add('expanded'); }
    else if (ev.live) { diLabel.textContent = `LIVE · ${ev.live.name}`; di.classList.add('expanded'); }
    else { diLabel.textContent = 'VibeOS'; di.classList.remove('expanded'); }
  };
  function show(id) {
    cur = id; cancelAnimationFrame(raf);
    el.dataset.darkBar = id === 'youtube' ? '1' : '0';
    el.dataset.lightBar = (id !== 'home' && id !== 'youtube') ? '1' : '0';
    paintBar();
    const f = PHONE[id] || PHONE.home;
    fill(scr, f(show, (r) => { raf = r; }));
    scr.scrollTop = 0; scr.dataset.app = id;
  }
  tick = setInterval(paintBar, 1000); PHONE_SHOW = show;
  mount('phone', el, () => { clearInterval(tick); cancelAnimationFrame(raf); });
  show(app);
}
const head = (title, sub) => h('header', { class: 'ap-head' }, px(title, 3), sub ? h('small', {}, sub) : null);
const PHONE = {
  home(show) {
    const ev = eventState(), q = P.activeQuests()[0];
    const dockIds = new Set(['youtube', 'map', 'travel', 'messages']);
    const gridApps = APPS.filter(([id]) => !dockIds.has(id));
    const dockApps = APPS.filter(([id]) => dockIds.has(id));
    const mkApp = ([id, ic, label, col]) => h('button', { type: 'button', class: 'ph-app', onclick: () => { audio.sfx.applePop?.(); show(id); } },
      h('span', { class: 'ic', style: `--c:${col}` }, ic, id === 'messages' && P.unread() ? h('em', {}, P.unread()) : null), label);
    return [
      h('div', { class: 'ph-widget' },
        ev.live ? h('div', { class: 'live' }, h('i', {}), `LIVE · ${ev.live.name} · ${ev.live.where}`, h('small', {}, `${fmtS(ev.live.left)} left`))
          : h('div', {}, `Next: ${ev.next.name} in ${fmtS(ev.next.in)}`, h('small', {}, ev.next.where)),
        q ? h('div', { class: 'q' }, `📜 ${q.title}: ${q.goal} (${P.qs(q.id).n}/${q.need})`)
          : h('div', { class: 'q' }, 'Explore all 10 studios, film in Tommy’s lab or tap YouTube ▶')),
      h('div', { class: 'ph-grid' }, gridApps.map(mkApp)),
      h('div', { class: 'ph-dock' }, dockApps.map(mkApp)),
    ];
  },
  youtube(show, setRaf) {
    let tab = 'videos', playing = true, subbed = localStorage.getItem('vt.yt.sub') === '1';
    const box = h('div');
    const studioTakes = (() => { try { return JSON.parse(localStorage.getItem('vt.tommy.takes') || '[]'); } catch { return []; } })();
    const vids = [
      ...studioTakes.map(t => ({ title: `🎬 [Your Studio Take] ${t.title}`, views: 'Just filmed in Vibe Tribe', dur: `0:${String(t.sec).padStart(2, '0')}`, desc: 'Recorded live inside TOMMYYIPXYZ Studio!' })),
      { title: 'Watch a build from first prompt to working app (Full Fixes)', views: '305K subscribers · Replay', dur: '42:18', desc: 'Including every real debug & deployment fix that short tutorials skip.' },
      { title: 'Building Vibe Tribe: Islands, 40 MCP Tools & Admin Control OS', views: 'Live AI Coding Stream · Belgium', dur: '1:18:04', desc: 'Step-by-step live build with Claude Code, Breezedeploy & Three.js.' },
    ];
    let curVid = 0;

    const paint = () => {
      const subBtn = h('button', {
        type: 'button',
        style: `padding:7px 14px;border-radius:99px;border:0;font:700 12px system-ui;cursor:pointer;background:${subbed ? '#272727' : '#fff'};color:${subbed ? '#fff' : '#0F0F0F'}`,
        onclick: () => { subbed = !subbed; localStorage.setItem('vt.yt.sub', subbed ? '1' : '0'); audio.sfx.chime?.(subbed); toast(subbed ? 'Subscribed to @TOMMYYIPXYZ 🔔' : 'Unsubscribed'); paint(); },
      }, subbed ? '🔔 Subscribed' : 'Subscribe');

      const cv = h('canvas', { width: 320, height: 180, style: 'width:100%;height:100%;display:block' });
      const ctx = cv.getContext('2d');
      const drawPlayer = (ms) => {
        const t = playing ? ms * 0.001 : 1.2, cw = cv.width, ch = cv.height;
        ctx.fillStyle = '#0B0F17'; ctx.fillRect(0, 0, cw, ch);
        for (let i = 0; i < 16; i++) {
          const bh = 12 + Math.abs(Math.sin(t * 3.6 + i * 0.65)) * 78;
          ctx.fillStyle = i % 3 === 0 ? '#FF0033' : (i % 2 ? '#F2C06B' : '#5CE1E6');
          ctx.fillRect(16 + i * 18, ch - 28 - bh, 11, bh);
        }
        ctx.fillStyle = '#FF0033'; ctx.fillRect(12, 12, 54, 18);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 10px system-ui'; ctx.fillText('● LIVE AI', 18, 24);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui'; ctx.fillText('@TOMMYYIPXYZ · Belgium', 74, 25);
        ctx.fillStyle = '#C2D0E2'; ctx.font = '11px system-ui'; ctx.fillText(vids[curVid].title.slice(0, 42), 14, ch - 10);
        if (playing && cv.isConnected) setRaf(requestAnimationFrame(drawPlayer));
      };
      setRaf(requestAnimationFrame(drawPlayer));

      const bodyNode = tab === 'community'
        ? h('div', { style: 'padding:12px 14px;display:grid;gap:10px' },
            h('div', { style: 'background:#181818;border:1px solid #2A2A2A;border-radius:12px;padding:12px' },
              h('b', { style: 'font-size:13px' }, 'TOMMYYIPXYZ · Belgium'),
              h('p', { style: 'font-size:12px;color:#CCC;margin:6px 0' }, 'YouTube channel for people building with AI. Watch a build from first prompt to working app, including the fixes that short tutorials skip.'),
              h('p', { style: 'font-size:11.5px;color:#F2C06B;margin:0' }, 'Channel reach on 3 Dec 2026: 305K YouTube subscribers')),
            h('div', { style: 'background:#181818;border:1px solid #2A2A2A;border-radius:12px;padding:12px;display:grid;gap:6px' },
              h('b', { style: 'font-size:13px;color:#E4B24A' }, 'DollarVibeClub (Separate Community Destination)'),
              h('span', { style: 'font-size:12px;color:#BBB' }, 'Meet the Vibe Club community at dollarvibeclub.com.'),
              h('a', { href: 'https://dollarvibeclub.com', target: '_blank', rel: 'noopener', style: 'color:#5CE1E6;font:700 12px system-ui' }, 'Visit dollarvibeclub.com ↗')))
        : [
            h('div', { class: 'yt-card' },
              h('div', { class: 'thumb' }, cv),
              h('div', { class: 'meta' },
                h('b', { style: 'font-size:13px' }, vids[curVid].title),
                h('span', { style: 'font-size:11.5px;color:#AAA' }, `${vids[curVid].views} · ${vids[curVid].dur}`),
                h('div', { style: 'display:flex;gap:8px;margin-top:6px;flex-wrap:wrap' },
                  h('button', { type: 'button', style: 'background:#272727;color:#fff;border:0;border-radius:8px;padding:6px 10px;font:700 11.5px system-ui;cursor:pointer', onclick: () => { playing = !playing; audio.sfx.applePop?.(); if (playing) setRaf(requestAnimationFrame(drawPlayer)); } }, playing ? '⏸ Pause' : '▶ Play'),
                  h('a', { href: 'https://youtube.com/@TOMMYYIPXYZ', target: '_blank', rel: 'noopener', style: 'background:#FF0033;color:#fff;border-radius:8px;padding:6px 11px;font:700 11.5px system-ui;text-decoration:none' }, 'Watch on YouTube ↗')))),
            ...vids.map((v, i) => h('button', {
              type: 'button',
              style: `width:calc(100% - 28px);margin:6px 14px;text-align:left;background:${i === curVid ? '#232323' : '#151515'};border:1px solid ${i === curVid ? '#FF0033' : '#262626'};border-radius:10px;padding:9px 11px;color:#fff;cursor:pointer;display:grid;gap:3px`,
              onclick: () => { curVid = i; playing = true; audio.sfx.applePop?.(); paint(); },
            }, h('b', { style: 'font-size:12px' }, v.title), h('small', { style: 'color:#AAA;font-size:11px' }, `${v.views} · ${v.dur}`))),
          ];

      fill(box,
        h('div', { class: 'yt-top' },
          h('span', { class: 'yt-logo' }, h('i', {}, '▶'), 'YouTube'),
          h('span', { style: 'flex:1;background:#222;color:#AAA;border-radius:99px;padding:4px 10px;font-size:11px' }, '🔍 youtube.com/@TOMMYYIPXYZ')),
        h('div', { class: 'yt-banner' },
          h('span', { style: 'font:900 13px monospace;color:#F2C06B;letter-spacing:.06em' }, 'TOMMYYIPXYZ · LIVE AI BUILDS'),
          h('span', { style: 'font:700 10.5px system-ui;background:rgba(0,0,0,.55);padding:3px 7px;border-radius:6px' }, '🇧🇪 Belgium')),
        h('div', { class: 'yt-chan' },
          h('div', { class: 'yt-ava' }, 'TY'),
          h('div', { style: 'flex:1;min-width:0' },
            h('div', { style: 'font:900 15px system-ui' }, 'TOMMYYIPXYZ'),
            h('div', { style: 'font-size:11px;color:#AAA' }, '@TOMMYYIPXYZ · 305K subscribers · 3 Dec 2026'),
            h('div', { style: 'display:flex;gap:6px;margin-top:6px;align-items:center' },
              subBtn,
              h('a', { href: 'https://youtube.com/@TOMMYYIPXYZ', target: '_blank', rel: 'noopener', style: 'padding:7px 10px;border-radius:99px;background:#272727;color:#5CE1E6;font:700 11px system-ui;text-decoration:none' }, 'Channel ↗')))),
        h('div', { class: 'yt-tabs' },
          [['videos', 'Videos'], ['live', 'Live Builds'], ['community', 'About & Links']].map(([id, lbl]) =>
            h('button', { type: 'button', class: tab === id ? 'on' : '', onclick: () => { tab = id; audio.sfx.applePop?.(); paint(); } }, lbl))),
        bodyNode);
    };
    paint();
    return box;
  },
  map(show, setRaf) {
    const cv = h('canvas', { width: 640, height: 480, class: 'ph-map', 'aria-label': 'Interactive 2D map of the islands' });
    let span = 900, cx = 40, cz = 0, last = null, hover = null, selected = null, mapApi = null;
    const saved = (() => { try { return JSON.parse(localStorage.getItem('vt.mapcfg') || '{}'); } catch { return {}; } })();
    let theme = saved.theme || 'ocean', tileLayout = saved.tileLayout || 'off';
    const layers = { grid: true, buildings: true, labels: false, portals: true, npcs: true, ...(saved.layers || {}) };
    const saveCfg = () => localStorage.setItem('vt.mapcfg', JSON.stringify({ theme, layers, tileLayout }));
    const tip = h('div', { class: 'note', style: 'margin:4px 0;min-height:16px' }, 'Hover buildings/islands (white outline) · Click for map actions');
    const actBox = h('div', { style: 'display:none;background:#1A2230;color:#fff;padding:7px 9px;border-radius:10px;margin:4px 0;border:2px solid #7EE04A;font:700 11.5px system-ui' });
    const showTarget = (hit) => {
      selected = hit;
      if (!hit) { actBox.style.display = 'none'; return; }
      const p = C.W.playerPos(), tx = hit.item.x, tz = hit.item.z, d = Math.round(Math.hypot(tx - p.x, tz - p.z));
      const room = hit.kind === 'building' ? (C.data().rooms || []).find(r => r.name === hit.item.name) : null;
      actBox.style.display = 'block';
      fill(actBox,
        h('div', { style: 'display:flex;align-items:center;gap:6px;margin-bottom:5px' },
          h('b', { style: 'color:#7EE8FF;flex:1' }, `${hit.kind === 'building' ? '🏠' : '🏝'} ${hit.item.name}`),
          h('span', { style: 'opacity:.75' }, `${d}m away`),
          h('button', { type: 'button', onclick: () => showTarget(null), style: 'background:none;border:none;color:#fff;cursor:pointer;font-weight:900' }, '✕')),
        h('div', { class: 'ph-row', style: 'margin:0;gap:4px' },
          btn('⚡ Teleport', () => { closeDevice(); hit.kind === 'land' ? C.travel(hit.item.id, true) : C.W.teleport?.(tx, tz + 7); }, 'go'),
          btn('🧭 Waypoint', () => { setWaypoint({ x: tx, z: tz, label: hit.item.name, slug: room?.slug }); toast(`GPS Waypoint set: ${hit.item.name}`); }),
          room ? btn('📋 Profile', () => { closeDevice(); C.openProfile(room.slug); }) : null,
          room ? btn('🚶 Walk', () => { closeDevice(); C.walkTo(room.slug); }) : null));
    };
    const draw = () => { mapApi = drawMap(cv, { cx, cz, span, live: eventState().live, theme, layers, hover, tileLayout }); setRaf(requestAnimationFrame(draw)); };
    cv.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      if (last) { const k = span / cv.clientWidth; cx -= (e.clientX - last.x) * k; cz -= (e.clientY - last.y) * k; last.x = e.clientX; last.y = e.clientY; return; }
      if (!mapApi) return;
      const r = cv.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * cv.width, my = (e.clientY - r.top) / r.height * cv.height;
      hover = mapApi.hit(mx, my);
      const p = C.W.playerPos();
      tip.textContent = hover ? `${hover.kind === 'building' ? '🏠' : '🏝'} ${hover.item.name} (${Math.round(Math.hypot(hover.item.x - p.x, hover.item.z - p.z))}m) · tap for options` : 'Hover any building or island · tap a target or portal';
    });
    cv.addEventListener('pointerup', (e) => {
      const moved = last && Math.hypot(e.clientX - last.sx, e.clientY - last.sy) > 6; last = null; if (moved) return;
      const r = cv.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * cv.width, my = (e.clientY - r.top) / r.height * cv.height;
      const hit = mapApi?.hit(mx, my);
      if (hit) { showTarget(hit); return; }
      const k = span / r.width, wx = cx + (e.clientX - r.left - r.width / 2) * k, wz = cz + (e.clientY - r.top - r.height / 2) * k;
      const st = C.W.minimap().stations.filter(s => s.type === 'portal').map(s => ({ s, d: Math.hypot(s.x - wx, s.z - wz) })).sort((a, b) => a.d - b.d)[0];
      if (st && st.d < 18 * k + 6) { const p = PORTALS.find(q => 'portal-' + q.id === st.s.id); if (p) { travelTo(p); return; } }
    });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); span = Math.max(200, Math.min(1500, span * (e.deltaY > 0 ? 1.15 : 0.87))); }, { passive: false });
    draw();
    const themeSel = h('select', { onchange: (e) => { theme = e.target.value; saveCfg(); } }, ['ocean', 'blueprint', 'chart', 'dark'].map(t => h('option', { value: t, selected: t === theme }, t)));
    const tileSel = h('select', { onchange: (e) => { tileLayout = e.target.value; saveCfg(); } }, [['off', 'Tiles: Off'], ['squares', 'Squares'], ['triangles', 'Triangles'], ['hexagons', 'Hexagons']].map(([v, t]) => h('option', { value: v, selected: v === tileLayout }, t)));
    const tog = (k, lbl) => h('button', { type: 'button', class: 'gbtn ' + (layers[k] ? 'go' : ''), onclick: (e) => { layers[k] = !layers[k]; e.target.classList.toggle('go', layers[k]); saveCfg(); } }, lbl);
    return [head('Map', 'Click any highlighted building for Teleport, Waypoint, Walk or Profile'), cv, tip, actBox,
      h('div', { class: 'ph-row' }, btn('+', () => { span = Math.max(180, span * 0.8); }), btn('−', () => { span = Math.min(1500, span * 1.25); }), btn('Me', () => { const p = C.W.playerPos(); cx = p.x; cz = p.z; span = 300; }), btn('All', () => { cx = 40; cz = 0; span = 960; }), themeSel, tileSel),
      h('div', { class: 'ph-row' }, tog('grid', 'Grid'), tog('buildings', 'Rooms'), tog('labels', 'Names'), tog('npcs', 'Quests'), activeWaypoint ? btn('Clear GPS', () => { setWaypoint(null); }) : null),
      h('ul', { class: 'ph-legend' }, h('li', {}, h('i', { class: 'lg-me' }), 'You'), h('li', {}, h('i', { class: 'lg-portal' }), 'Portal'), h('li', {}, h('i', { class: 'lg-ferry' }), 'Ferry'), h('li', {}, h('i', { class: 'lg-quest' }), 'Quest'), h('li', {}, h('i', { class: 'lg-live' }), 'Live event'))];
  },
  order() {
    const status = h('p', { class: 'note', style: 'min-height:18px;font-weight:700' }, 'Boats & ships require nearby water. Helicopters require open ground.');
    const req = (kind) => {
      const r = C.W?.S?.dispatch?.order(kind) || { ok: false, msg: 'Delivery offline.' };
      status.textContent = r.msg;
      status.style.color = r.ok ? '#4FAE2B' : '#E2574C';
      if (!r.ok) audio.sfx.nope();
    };
    const items = [
      ['🚁', 'Helicopter', 'Needs open space (~7 m clear)', () => req('heli')],
      ['🚲', 'Road Bicycle', 'Fast nimble street ride', () => req('bike')],
      ['🚤', 'Speedboat', 'Requires water · 2D-in-3D Charter', () => req('speedboat')],
      ['⛵', 'Sailboat', 'Requires water · coastal cruise', () => req('sailboat')],
      ['⛴', 'Private Ferry', 'Requires water · island shuttle', () => req('ferry')],
      ['🏄', 'Jet Ski', 'Requires water · nimble watercraft', () => req('jetski')],
    ];
    return [head('Order Transport', 'Instant delivery to your current island or coast'),
      status,
      h('ul', { class: 'rooms' }, items.map(([ic, title, sub, fn]) => h('li', {}, h('span', { style: 'font-size:20px' }, ic), h('div', {}, h('b', {}, title), h('small', {}, sub)), btn('Order', fn, 'go'))))];
  },
  emergency() {
    const p = C.W.playerPos();
    const curDist = C.W.gen.districtAt(p.x, p.z);
    let locVal = `${curDist?.name || 'VIBE TRIBE CITY'} (${Math.round(p.x)}, ${Math.round(p.z)})`;
    let islandId = 'current';
    const input = h('input', { type: 'text', value: locVal, style: 'width:100%;box-sizing:border-box;padding:8px 10px;border:2px solid #1F2630;border-radius:10px;font:600 12px system-ui', placeholder: 'State your location (street / island)...', oninput: (e) => { locVal = e.target.value; } });
    const islSel = h('select', { style: 'width:100%;box-sizing:border-box;padding:8px 10px;border:2px solid #1F2630;border-radius:10px;font:600 12px system-ui;background:#fff', onchange: (e) => { islandId = e.target.value; const l = LANDS.find(x => x.id === islandId); locVal = l ? l.name : `${curDist?.name || 'Current Spot'}`; input.value = locVal; } },
      h('option', { value: 'current', selected: true }, `Current Spot (${curDist?.name || 'Here'})`),
      ...LANDS.map(l => h('option', { value: l.id }, l.name)));
    const status = h('p', { class: 'note', style: 'min-height:18px;font-weight:700' }, 'State your location, then select Police or Ambulance.');
    const send = (service) => {
      const r = C.W?.S?.dispatch?.call911({ service, locationText: input.value, islandId }) || { ok: false, msg: '911 dispatch offline.' };
      status.textContent = r.msg;
      status.style.color = r.ok ? '#4FAE2B' : '#E2574C';
      if (r.ok) setTimeout(() => closeDevice(), 900);
      else audio.sfx.nope();
    };
    return [head('911 Emergency', 'Police cruiser/boat/chopper or Ambulance dispatch'),
      h('div', { style: 'margin:6px 0' }, h('div', { style: 'font:700 11px system-ui;margin-bottom:4px' }, 'State your location:'), input),
      h('div', { style: 'margin:6px 0' }, h('div', { style: 'font:700 11px system-ui;margin-bottom:4px' }, 'Or select island:'), islSel),
      status,
      h('div', { class: 'ph-row' }, btn('🚓 Call Police', () => send('police'), 'go'), btn('🚑 Call Ambulance', () => send('ambulance'), 'danger'))];
  },
  quests(show) {
    let tab = 'quests'; const body = h('div');
    const paint = () => fill(body, h('div', { class: 'tabs' }, ['quests', 'achievements'].map(t => h('button', { type: 'button', 'aria-pressed': String(tab === t), onclick: () => { tab = t; paint(); } }, t === 'quests' ? 'Side quests' : 'Achievements'))),
      tab === 'quests' ? h('ul', { class: 'qlist' }, P.QUESTS.map(q => { const s = P.qs(q.id); const loc = LANDS.find(l => l.name.toLowerCase().includes(q.where.toLowerCase().split(' ')[0])) || LANDS[0]; return h('li', { class: s.state },
        h('div', { class: 'qt' }, h('b', {}, s.state === 'new' ? '???' : q.title), h('span', { class: 'tag' }, s.state === 'new' ? 'not started' : s.state === 'ready' ? 'hand in!' : s.state), h('span', { class: 'rw' }, `🪙 ${q.reward}`),
          s.state !== 'done' ? btn('🧭 Track', () => { setWaypoint({ x: loc.x, z: loc.z, label: q.title }); toast(`GPS Waypoint set: ${q.where}`); }, 'go') : null),
        h('p', {}, s.state === 'new' ? `Find ${q.who} at ${q.where}.` : s.state === 'ready' ? `Go back to ${q.who} at ${q.where}.` : q.goal),
        s.state === 'active' ? h('div', { class: 'bar' }, h('i', { style: `width:${(s.n / q.need) * 100}%` }), h('span', {}, `${s.n}/${q.need}`)) : null); }))
        : h('ul', { class: 'alist' }, P.ACH.map(a => h('li', { class: P.save.ach[a.id] ? 'done' : '' }, h('b', {}, P.save.ach[a.id] ? '★' : '☆'), h('div', {}, h('strong', {}, a.title), h('small', {}, a.text)), a.reward ? h('span', { class: 'rw' }, `🪙 ${a.reward}`) : null))));
    paint();
    const done = P.QUESTS.filter(q => P.qs(q.id).state === 'done').length;
    return [head('Quests', `${done}/${P.QUESTS.length} side quests · ${Object.keys(P.save.ach).length}/${P.ACH.length} achievements`), body];
  },
  events(show, setRaf) {
    const list = h('ul', { class: 'evlist' });
    const paint = () => { const now = Date.now(), m = (now / 60000) % 15, st = eventState(now);
      fill(list, EVENTS.map(e => { const live = st.live?.id === e.id, until = ((e.at - m) % 15 + 15) % 15, rew = P.save.events[st.live?.key] === 'rewarded' && live;
        return h('li', { class: live ? 'live' : '' }, h('div', {}, h('b', {}, e.name), h('small', {}, e.where)), h('span', { class: 'when' }, live ? `LIVE · ${fmtS(st.live.left)}` : `in ${fmtS(until * 60)}`), h('span', { class: 'rw' }, rew ? '✓' : `🪙 ${e.reward}`),
          live ? btn('Go', () => { closeDevice(); C.travel(EVENT_PORTAL[e.id], true); }, 'go') : null); })); };
    paint(); const t = setInterval(() => { if (!list.isConnected) { clearInterval(t); return; } paint(); }, 1000);
    return [head('Live events', 'Same schedule for every visitor (UTC clock). Be there while it is live to earn coins.'), list];
  },
  travel() {
    return [head('Travel', 'Portals take you to islands you have already visited.'),
      h('ul', { class: 'trlist' }, PORTALS.map(p => { const on = discovered(p); return h('li', { class: on ? '' : 'locked' }, h('b', {}, on ? p.name : '???'), h('small', {}, on ? 'Portal' : 'Visit the island first (bridge, ferry or swim)'), on ? btn('Go', () => travelTo(p), 'go') : h('span', { class: 'lock' }, '🔒')); })),
      h('p', { class: 'note' }, 'Ferries stop at every island: look for the yellow ferry signs on the shore.')];
  },
  shop() { return [head('TribeMart', 'Delivered instantly. Coins only, no real money.'), renderShop()]; },
  wardrobe() { return [head('Wardrobe', 'Wear what you own. Colours are free.'), renderWardrobe()]; },
  camera() {
    const out = h('div', { class: 'cam' });
    const shot = async (selfie) => {
      const dev = open?.el; dev && (dev.style.visibility = 'hidden'); document.body.classList.add('photo');
      if (selfie) { C.W.faceCamera(); C.W.emote('cheer', 1.4); await wait(450); }
      const url = await capture(); document.body.classList.remove('photo'); dev && (dev.style.visibility = '');
      audio.sfx.shutter(); P.save.stats.photos++; P.persist(); P.unlock('photo');
      fill(out, url ? h('img', { src: url, alt: 'Your photo' }) : h('p', {}, 'This browser did not allow reading the picture.'), url ? h('a', { class: 'gbtn go', href: url, download: `vibe-tribe-${Date.now()}.jpg` }, 'Save photo') : null);
    };
    return [head('Camera', 'Hides the HUD for a clean shot.'), h('div', { class: 'ph-row' }, btn('📷 Photo', () => shot(false), 'go'), btn('🤳 Selfie', () => shot(true))), out];
  },
  radio() {
    const box = h('div');
    const paint = () => fill(box, h('ul', { class: 'rlist' }, audio.STATIONS.map(s => h('li', { class: audio.settings.station === s.id ? 'on' : '' }, h('div', {}, h('b', {}, s.name), h('small', {}, s.text)), btn(audio.settings.station === s.id ? '♪ On air' : 'Play', async () => { await audio.unlock(); audio.setStation(s.id); audio.music(s.id !== 'off' && !audio.settings.muted); paint(); })))),
      slider('music', 'Music volume'), slider('amb', 'World sounds'));
    paint(); return [head('Radio', 'All music is generated live in your browser.'), box];
  },
  messages() {
    P.save.log.forEach(m => { m.read = true; }); P.persist(); C.onChange?.();
    return [head('Messages', 'From characters on the islands (all fictional).'), P.save.log.length ? h('ul', { class: 'mlist' }, P.save.log.map(m => h('li', {}, h('b', {}, m.from), h('p', {}, m.text), h('small', {}, new Date(m.at).toLocaleTimeString().slice(0, 5))))) : h('p', { class: 'note' }, 'No messages yet.')];
  },
  wallet() {
    return [head('Wallet', 'Game coins only. They cannot be bought and have no money value.'),
      h('div', { class: 'wal' }, h('div', { class: 'big' }, '🪙', h('b', {}, P.save.coins)), h('div', { class: 'stats' }, h('span', {}, `Earned ${P.save.earned}`), h('span', {}, `Spent ${P.save.spent}`))),
      h('ul', { class: 'how' }, h('li', {}, 'Spinning coins all over the islands (they come back after 8 minutes)'), h('li', {}, 'Side quests: 15 to 30 each'), h('li', {}, 'Live events: be there while they run'), h('li', {}, 'Coin Catcher at the arcade'), h('li', {}, 'Achievements'))];
  },
  emotes() {
    return [head('Emotes', 'Keys 1–9 in the world.'), h('div', { class: 'emo' }, P.EMOTE_KEYS.map((e, i) => { const ok = P.hasEmote(e), item = P.SHOP.find(s => s.emote === e);
      return h('button', { type: 'button', class: ok ? '' : 'locked', onclick: () => { if (ok) { closeDevice(); C.W.emote(e, 2.4); } else { audio.sfx.nope(); toast(`Unlock "${e}" in the shop for ${item?.price ?? '?'} coins.`); } } }, h('b', {}, String(i + 1)), e, ok ? null : h('small', {}, `🔒 ${item?.price ?? ''}`)); }))];
  },
  settings() {
    const q = C.W.quality;
    return [head('Settings'),
      h('div', { class: 'set' }, h('label', {}, 'Graphics'), h('div', { class: 'tabs' }, ['low', 'medium', 'high'].map(k => h('button', { type: 'button', 'aria-pressed': String(q === k), onclick: () => { C.W.setQuality(k); audio.sfx.click(); PHONE_SHOW('settings'); } }, k))),
        h('small', {}, 'Low: no shadows or post effects. High: bloom, soft shadows, more detail.')),
      h('div', { class: 'set' }, h('label', {}, 'Time of day'), h('div', { class: 'ph-row' }, btn('☀ Day', () => C.setNight(false)), btn('☾ Night', () => C.setNight(true)), btn('+3 h', () => C.W.skipTime(3)))),
      slider('master', 'Master volume'), slider('sfx', 'Effects'), slider('music', 'Music'), slider('amb', 'World sounds'),
      h('div', { class: 'set' }, h('label', {}, 'Progress (this browser only)'), btn('Reset coins, quests and items', () => { if (confirm('Reset all progress stored in this browser?')) { P.resetProgress(); location.reload(); } }, 'danger'))];
  },
};
let PHONE_SHOW = () => {};
function slider(key, label) {
  const v = audio.settings[key] ?? 0.5, out = h('span', {}, `${Math.round(v * 100)}%`);
  return h('label', { class: 'sl' }, h('span', {}, label), h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: v, oninput: (e) => { audio.set({ [key]: Number(e.target.value) }); out.textContent = `${Math.round(Number(e.target.value) * 100)}%`; } }), out);
}
const wait = (ms) => new Promise(r => setTimeout(r, ms));
function capture() { return new Promise((res) => { requestAnimationFrame(() => requestAnimationFrame(() => { try { res(C.W.renderer.domElement.toDataURL('image/jpeg', 0.9)); } catch { res(null); } })); }); }
function travelTo(p) { if (!discovered(p)) { audio.sfx.nope(); return; } closeDevice(); C.travel(p.id); }

// ---------- shop & wardrobe ----------
export function renderShop() {
  const cats = [...new Set(P.SHOP.map(s => s.cat))]; let cat = cats[0]; const box = h('div', { class: 'shop' });
  const paint = () => fill(box, h('div', { class: 'tabs wrap' }, cats.map(c => h('button', { type: 'button', 'aria-pressed': String(c === cat), onclick: () => { cat = c; audio.sfx.click(); paint(); } }, c))),
    h('div', { class: 'coins' }, `🪙 ${P.save.coins} coins`),
    h('ul', { class: 'items' }, P.SHOP.filter(s => s.cat === cat).map(s => { const own = P.owns(s.id), worn = s.set && Object.entries(s.set).every(([k, v]) => C.outfit()[k] === v);
      return h('li', { class: own ? 'own' : '' }, h('span', { class: 'sw' }, swatch(s)), h('div', {}, h('b', {}, s.name), h('small', {}, s.price ? `🪙 ${s.price}` : 'free')),
        own ? (s.set ? btn(worn ? 'Wearing' : 'Wear', () => { C.setOutfit(s.set); paint(); }, worn ? 'on' : '') : h('span', { class: 'tag' }, 'Owned'))
          : btn(`Buy`, () => { const r = P.buy(s.id); if (r === 'poor') { audio.sfx.nope(); toast(`You need ${s.price - P.save.coins} more coins.`); } else { audio.sfx.buy(); if (s.set) C.setOutfit(s.set); toast(`${s.name}: yours!`); } paint(); }, 'go')); })));
  paint(); return box;
}
const ICON = { Hats: '🎩', Glasses: '🕶', Tops: '👕', Bottoms: '👖', Extras: '🎒', Emotes: '💃' };
function swatch(s) { return ICON[s.cat] || '★'; }
const SKINS = ['#F7D9C4', '#F2C9A8', '#E0AC87', '#C68B67', '#9C6646', '#6E4630'];
const COLS = ['#E2574C', '#F29A4A', '#F2C06B', '#7EE04A', '#4C9A4A', '#2FA394', '#5AC8FF', '#3D7FD9', '#B07BE0', '#E86AA6', '#F4F1EA', '#3A4150', '#1F2630'];
const HAIR_COLS = ['#2A2238', '#4A3426', '#8A5A3B', '#D9A55B', '#F2E3B5', '#C0392B', '#E86AA6', '#5AC8FF', '#7EE04A', '#F4F1EA'];
const HAIRS = ['swoop', 'bob', 'spiky', 'bun', 'long', 'curly', 'cap'];
export function renderWardrobe() {
  const box = h('div', { class: 'wardrobe' });
  const slots = [['hat', 'Hat', true], ['glasses', 'Glasses', true], ['top', 'Top'], ['bottom', 'Bottom'], ['shoes', 'Shoes'], ['bag', 'Bag', true], ['neck', 'Neck', true]];
  const paint = () => {
    const o = C.outfit(), base = C.baseOutfit();
    fill(box,
      h('div', { class: 'wrow' }, h('label', {}, 'Hair'), h('div', { class: 'chips' }, HAIRS.map(v => chip(v, o.hair === v, () => C.setOutfit({ hair: v })))) ),
      colorRow('Hair colour', 'hair_color', HAIR_COLS, o), colorRow('Skin', 'skin', SKINS, o),
      slots.map(([k, label, canNone]) => { const opts = new Set([...(canNone ? ['none'] : []), base[k], ...P.SHOP.filter(s => s.set?.[k] && P.owns(s.id)).map(s => s.set[k])].filter(Boolean));
        return h('div', { class: 'wrow' }, h('label', {}, label), h('div', { class: 'chips' }, [...opts].map(v => chip(v, o[k] === v, () => C.setOutfit({ [k]: v }))))); }),
      colorRow('Top colour', 'top_color', COLS, o), colorRow('Bottom colour', 'bottom_color', COLS, o), colorRow('Hat colour', 'hat_color', COLS, o), colorRow('Shoes', 'shoes_color', COLS, o), colorRow('Bag', 'bag_color', COLS, o),
      h('div', { class: 'ph-row' }, btn('Reset to my avatar', () => C.setOutfit(null)), h('small', {}, 'More pieces in the shop.')));
  };
  const chip = (v, on, fn) => h('button', { type: 'button', class: `chip${on ? ' on' : ''}`, onclick: () => { fn(); audio.sfx.click(); paint(); } }, v);
  const colorRow = (label, key, list, o) => h('div', { class: 'wrow' }, h('label', {}, label), h('div', { class: 'swatches' }, list.map(c => h('button', { type: 'button', class: `swc${o[key] === c ? ' on' : ''}`, style: `--c:${c}`, 'aria-label': `${label} ${c}`, onclick: () => { C.setOutfit({ [key]: c }); audio.sfx.click(); paint(); } }))));
  paint(); return box;
}

// ---------- kiosk panels (shop counter, wardrobe mirror, books, boards) ----------
export function openPanel(title, sub, body, kind = 'kiosk') {
  const el = h('div', { class: `device ${kind}`, role: 'dialog', 'aria-label': title }, h('header', { class: 'kh' }, px(title, 3, '#FFFFFF'), sub ? h('small', {}, sub) : null, h('button', { type: 'button', class: 'kx', 'aria-label': 'Close', onclick: () => closeDevice() }, '✕')), h('div', { class: 'kb' }, body));
  mount(kind, el);
}
export const openShop = () => openPanel('TRIBE MART', 'Coins only · no real money', renderShop());
export const openWardrobe = () => openPanel('CHANGING MIRROR', 'Wear what you own', renderWardrobe());
export function openPages(title, pages) {
  let i = 0; const body = h('div', { class: 'pages' });
  const paint = () => fill(body, h('article', {}, h('h3', {}, pages[i][0]), ...pages[i][1].split('\n').map(p => h('p', {}, p))), h('div', { class: 'ph-row' }, btn('‹ Back', () => { i = Math.max(0, i - 1); paint(); }), h('span', { class: 'grow' }, `${i + 1} / ${pages.length}`), btn('Next ›', () => { i = Math.min(pages.length - 1, i + 1); paint(); })));
  paint(); openPanel(title, 'Fiction from the islands', body, 'book');
}

// ---------- tablet: room directory ----------
export function openTablet() {
  const rooms = C.data().rooms || []; let q = '', tab = 'rooms';
  const bmKey = 'vt.bookmarks';
  const getBm = () => { try { return new Set(JSON.parse(localStorage.getItem(bmKey) || '[]')); } catch { return new Set(); } };
  const bm = getBm();
  const list = h('div', { class: 'tb-body' });
  const paint = () => {
    if (tab === 'rooms') { const f = rooms.filter(r => !q || (r.name + ' ' + (r.content?.profile?.category || '')).toLowerCase().includes(q));
      fill(list, h('div', { class: 'ph-row', style: 'margin-top:0' },
          h('input', { type: 'search', style: 'flex:1;margin:0', placeholder: 'Search member rooms or skills…', value: q, oninput: (e) => { q = e.target.value.toLowerCase(); paint(); list.querySelector('input').focus(); } }),
          btn('🎲 Random Room', () => { if (!rooms.length) return; const r = rooms[Math.floor(Math.random() * rooms.length)]; closeDevice(); C.walkTo(r.slug); }, 'go')),
        f.length ? h('ul', { class: 'rooms' }, f.map(r => h('li', {}, h('i', { style: `--c:${r.content?.room?.theme?.accent || '#7EE04A'}` }), h('div', {}, h('b', {}, r.name), h('small', {}, `${r.content?.profile?.category || 'member room'} · ${r.votes?.net ?? 0} votes`)),
          btn(bm.has(r.slug) ? '★' : '☆', () => { if (bm.has(r.slug)) bm.delete(r.slug); else bm.add(r.slug); localStorage.setItem(bmKey, JSON.stringify([...bm])); paint(); }),
          btn('Profile', () => { closeDevice(); C.openProfile(r.slug); }), btn('Walk', () => { closeDevice(); C.walkTo(r.slug); }, 'go')))) : h('p', { class: 'note' }, rooms.length ? 'No match.' : 'No approved member rooms yet.'));
    } else if (tab === 'islands') fill(list, h('ul', { class: 'isl' }, LANDS.map(l => h('li', {}, h('b', {}, l.name), h('small', {}, l.sub || 'The city: streets, member rooms, Tribe Square')))));
    else fill(list, PHONE.events(() => {}, () => {}));
  };
  const tabs = h('div', { class: 'tabs' }, [['rooms', 'Member rooms'], ['islands', 'Islands'], ['events', 'Events']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: (e) => { tab = k; tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); paint(); } }, l)));
  paint();
  mount('tablet', h('div', { class: 'device tablet', role: 'dialog', 'aria-label': 'Tablet' }, h('div', { class: 'tb-top' }, px('TRIBE DIRECTORY', 3), h('span', { class: 'grow' }), h('b', {}, gameClock()), h('button', { type: 'button', class: 'kx', 'aria-label': 'Close', onclick: () => closeDevice() }, '✕')), tabs, list));
}

// ---------- laptop: TribeOS desktop + browser (member sites & guestbook) + island apps ----------
export function openLaptop(room) {
  const page = h('div', { class: 'tos-main' });
  const nav = h('aside', { class: 'tos-dock' });
  const hrNum = () => Number(typeof C.W.hour === 'function' ? C.W.hour() : (C.W.hour ?? C.W.stats?.().hour ?? 12));
  const fmtHr = (x) => `${String(Math.floor(x) % 24).padStart(2, '0')}:${String(Math.floor((x % 1) * 60)).padStart(2, '0')}`;
  let isNight = hrNum() >= 18 || hrNum() < 6;
  const clockEl = h('span', { class: 'tos-pill' }, fmtHr(hrNum()));
  const coinsEl = h('span', { class: 'tos-pill tos-coins' }, `🪙 ${P.save?.coins ?? 0}`);
  const nightBtn = h('button', { type: 'button', class: 'tos-pill tos-btn', onclick: () => { isNight = !isNight; C.setNight?.(isNight); nightBtn.textContent = isNight ? '☾ Night' : '☀ Day'; clockEl.textContent = fmtHr(hrNum()); audio.sfx?.tick?.(); } }, isNight ? '☾ Night' : '☀ Day');

  let curApp = 'browser';
  let curRoom = room || null;

  const APPS = [
    { id: 'browser', icon: '🌐', label: 'Browser' },
    { id: 'atlas', icon: '🗺', label: 'Islands' },
    { id: 'quests', icon: '★', label: 'Quests' },
    { id: 'inbox', icon: '💬', label: 'Inbox' },
    { id: 'music', icon: '🎵', label: 'Radio' },
    { id: 'sys', icon: '⚙', label: 'System' },
  ];

  const paintDock = () => fill(nav, APPS.map(a => h('button', {
    type: 'button',
    class: 'tos-app' + (curApp === a.id ? ' on' : ''),
    onclick: () => { audio.sfx?.tick?.(); openApp(a.id); },
  }, h('span', { class: 'tos-ico' }, a.icon), h('span', { class: 'tos-lbl' }, a.label))));

  const renderBrowser = (r) => {
    curRoom = r || null;
    const addr = h('div', { class: 'lp-addr' });
    const view = h('div', { class: 'lp-page' });
    const chrome = h('div', { class: 'lp-chrome' }, h('i', {}), h('i', {}), h('i', {}), addr);
    fill(page, h('div', { class: 'tos-browser' }, chrome, view));

    if (!r) {
      fill(addr, '🔒 vibe.tribe/rooms');
      const rooms = C.data().rooms || [];
      fill(view,
        h('div', { class: 'tos-head' }, h('h2', {}, 'Member Directory'), h('span', { class: 'tos-badge' }, `${rooms.length} approved`)),
        h('p', { class: 'note' }, 'Every building in Vibe Tribe is an admin-approved member room with a live guestbook.'),
        rooms.length
          ? h('ul', { class: 'rooms' }, rooms.map(x => h('li', {},
              h('i', { style: `--c:${x.content?.room?.theme?.accent || '#7EE04A'}` }),
              h('div', {}, h('b', {}, x.name), h('small', {}, x.content?.profile?.tagline || x.content?.profile?.category || '')),
              btn('Visit ›', () => renderBrowser(x), 'go'))))
          : h('p', { class: 'note' }, 'No approved member rooms loaded yet.'));
      return;
    }

    const p = r.content?.profile || {};
    fill(addr, `🔒 vibe.tribe/p/${r.slug}`);
    const gb = h('ul', { class: 'gb' }, h('li', { class: 'note' }, 'Loading guestbook…'));
    const load = async () => {
      try {
        const rows = await get(`/api/public/rooms/${encodeURIComponent(r.slug)}/guestbook`);
        fill(gb, rows.length
          ? rows.map(m => h('li', {}, h('b', {}, m.display_name), h('p', {}, m.body), h('small', {}, String(m.created_at).slice(0, 16))))
          : h('li', { class: 'note' }, 'No entries yet. Be the first.'));
      } catch (e) { fill(gb, h('li', { class: 'note' }, errText(e))); }
    };
    const form = C.me.user
      ? h('form', {
          class: 'gbf',
          onsubmit: async (e) => {
            e.preventDefault();
            const t = e.target.body.value.trim();
            if (!t) return;
            try {
              await post(`/api/public/rooms/${encodeURIComponent(r.slug)}/guestbook`, { body: t });
              e.target.reset();
              audio.sfx?.chime?.(true);
              load();
            } catch (er) { toast(errText(er)); }
          },
        }, h('input', { name: 'body', maxlength: 280, placeholder: 'Sign the guestbook…', autocomplete: 'off' }), h('button', { class: 'gbtn go' }, 'Sign'))
      : h('p', { class: 'note' }, 'Sign in as a member to write in guestbooks.');

    fill(view,
      h('div', { class: 'lp-hero', style: `--c:${r.content?.room?.theme?.accent || '#7EE04A'}` },
        px(r.name.slice(0, 22), 3, '#FFFFFF'),
        h('small', {}, p.category || 'member room')),
      p.tagline ? h('p', { class: 'tag' }, p.tagline) : null,
      p.about ? h('p', {}, p.about) : null,
      h('div', { class: 'ph-row' },
        btn('Full profile', () => { closeDevice(); C.openProfile(r.slug); }),
        btn('‹ All rooms', () => renderBrowser(null))),
      h('h3', {}, 'Guestbook'),
      form,
      gb);
    load();
  };

  const renderAtlas = () => {
    const portals = new Set((C.W.stations || []).filter(s => s.type === 'portal').map(s => s.island || s.to || s.id));
    fill(page, h('div', { class: 'tos-pad' },
      h('div', { class: 'tos-head' }, h('h2', {}, 'Archipelago Atlas'), h('span', { class: 'tos-badge' }, `${LANDS.length} islands`)),
      h('p', { class: 'note' }, 'Jump directly via Portal Network or open the interactive sky map.'),
      h('div', { class: 'tos-grid' }, LANDS.map(l => h('div', { class: 'tos-card' },
        h('div', { class: 'tos-card-top' }, h('b', {}, l.name), h('span', { class: 'tos-tag' }, portals.has(l.id) ? 'Portal' : 'Bridge')),
        h('small', {}, `Center (${Math.round(l.cx ?? l.x ?? 0)}, ${Math.round(l.cz ?? l.z ?? 0)})`),
        h('div', { class: 'tos-actions' },
          portals.has(l.id)
            ? btn('Portal ↗', () => { closeDevice(); C.W.portalTo?.(l.id); }, 'go')
            : null,
          btn('Sky View', () => { closeDevice(); C.W.setMode?.('map', { instant: true }); C.W.focusMap?.(l.cx ?? l.x ?? 0, l.cz ?? l.z ?? 0, 1.1); }))))),
      h('div', { class: 'ph-row' }, btn('Open Full World Map', () => { closeDevice(); C.W.setMode?.('map'); }))));
  };

  const renderQuests = () => {
    const qList = P.QUESTS || [], aList = P.ACH || [];
    const achMap = P.save?.ach || {};
    const hasAch = (id) => Array.isArray(achMap) ? achMap.includes(id) : Boolean(achMap[id]);
    const qDone = qList.filter(q => P.qs?.(q.id)?.done).length;
    const aDone = aList.filter(a => hasAch(a.id)).length;
    const spaceMissions = C.W.S?.space?.missions?.() || [];
    fill(page, h('div', { class: 'tos-pad' },
      h('div', { class: 'tos-head' }, h('h2', {}, 'Quests & Progress'), h('span', { class: 'tos-badge' }, `${qDone}/${qList.length} quests · ${aDone}/${aList.length} badges`)),
      h('ul', { class: 'tos-list' }, qList.map(q => {
        const s = P.qs?.(q.id) || {};
        const st = s.done ? '✓ Done' : s.started ? `${s.n || 0}/${q.need}` : 'Available';
        return h('li', { class: s.done ? 'done' : '' },
          h('div', {}, h('b', {}, q.title), h('small', {}, `${q.who} · ${q.where} — ${q.goal}`)),
          h('span', { class: 'tos-tag' }, st));
      })),
      spaceMissions.length ? [
        h('h3', {}, `Space Programme (${spaceMissions.filter(m => m.done).length}/${spaceMissions.length})`),
        h('p', { class: 'note' }, 'Launch from Launch Cape to Moon, Saturn ring station, and Neptune.'),
      ] : null));
  };

  const renderInbox = () => {
    const logs = [...(P.save?.log || [])].reverse();
    fill(page, h('div', { class: 'tos-pad' },
      h('div', { class: 'tos-head' }, h('h2', {}, 'Activity & Messages'), h('span', { class: 'tos-badge' }, `${logs.length} notes`)),
      logs.length
        ? h('ul', { class: 'tos-list' }, logs.slice(0, 30).map(m => h('li', {},
            h('div', {}, h('b', {}, m.title || m.who || 'Tribe Dispatch'), h('small', {}, m.text || m.body || String(m))),
            h('span', { class: 'tos-tag' }, m.time || 'log'))))
        : h('p', { class: 'note' }, 'Talk to islanders (E) or inspect notice boards — recent dispatches appear here.')));
  };

  const renderMusic = () => {
    const stns = audio.STATIONS || [];
    const cur = audio.settings?.station;
    const muted = Boolean(audio.settings?.muted);
    fill(page, h('div', { class: 'tos-pad' },
      h('div', { class: 'tos-head' }, h('h2', {}, 'TribeBeats Synth'), h('span', { class: 'tos-badge' }, muted ? 'Muted' : 'Live Web Audio')),
      h('p', { class: 'note' }, 'All music and ambient sound effects are synthesized live via Web Audio (zero external audio files).'),
      h('div', { class: 'tos-grid' }, stns.map(s => h('div', { class: 'tos-card' + (cur === s.id ? ' on' : '') },
        h('b', {}, s.name),
        h('small', {}, s.text),
        h('div', { class: 'tos-actions' }, btn(cur === s.id ? 'Playing' : 'Tune In', () => { audio.unlock?.(); audio.setStation?.(s.id); renderMusic(); }, cur === s.id ? 'go' : ''))))),
      h('div', { class: 'ph-row' }, btn(muted ? 'Unmute Audio' : 'Mute Audio', () => { audio.set?.({ muted: !muted }); renderMusic(); }))));
  };

  const renderSystem = () => {
    const st = C.W.stats?.() || {};
    const mCat = C.W.S?.maker?.catalog;
    const makerTools = typeof mCat === 'number' ? mCat : (typeof mCat === 'function' ? mCat().length : (mCat?.length ?? 0));
    const spaceM = C.W.S?.space?.missions;
    const spaceMissions = typeof spaceM === 'function' ? spaceM().length : (spaceM?.length ?? 0);
    const rooms = C.data().rooms?.length ?? 0;
    const rows = [
      ['Runtime Mode', 'Web Renderer (Three.js r187 ES Modules)'],
      ['Unreal Engine 5 / Pixel Streaming 2', 'Separate server-rendered mode (planned — browser shows video only when connected)'],
      ['Frame Rate / Quality', `${st.fps ?? '—'} fps · ${st.quality ?? 'auto'} quality`],
      ['Render Load', `${st.calls ?? '—'} draw calls · ${st.tris ? Math.round(st.tris / 1000) + 'k' : '—'} tris`],
      ['World State', `${LANDS.length} islands · ${st.npcs ?? '—'} active NPCs · ${rooms} approved member rooms`],
      ['Catalogue Totals', `${(P.QUESTS || []).length} quests · ${(P.ACH || []).length} badges · ${(P.SHOP || []).length} shop items · ${makerTools} maker tools · ${spaceMissions} space missions`],
    ];
    fill(page, h('div', { class: 'tos-pad' },
      h('div', { class: 'tos-head' }, h('h2', {}, 'TribeOS System Info'), h('span', { class: 'tos-badge' }, `mode: ${C.W.mode || 'walk'}`)),
      h('ul', { class: 'tos-specs' }, rows.map(([k, v]) => h('li', {}, h('b', {}, k), h('span', {}, v)))),
      h('div', { class: 'ph-row' }, btn('Refresh Metrics', () => renderSystem()))));
  };

  const openApp = (id) => {
    curApp = id;
    paintDock();
    if (id === 'browser') return renderBrowser(curRoom);
    if (id === 'atlas') return renderAtlas();
    if (id === 'quests') return renderQuests();
    if (id === 'inbox') return renderInbox();
    if (id === 'music') return renderMusic();
    return renderSystem();
  };

  const topbar = h('div', { class: 'tos-bar' },
    h('div', { class: 'tos-brand' }, h('span', { class: 'tos-dot' }), h('b', {}, 'TribeOS'), h('small', {}, C.me.user ? `@${C.me.user.username}` : 'Guest')),
    h('div', { class: 'tos-status' }, coinsEl, nightBtn, clockEl, h('button', { type: 'button', class: 'kx', 'aria-label': 'Close', onclick: () => closeDevice() }, '✕')));

  mount('laptop', h('div', { class: 'device laptop', role: 'dialog', 'aria-label': 'TribeOS Laptop' },
    h('div', { class: 'lp-screen' }, topbar, h('div', { class: 'tos-shell' }, nav, page)),
    h('div', { class: 'lp-base' })));

  openApp('browser');
}

// ---------- arcade: Coin Catcher (original mini-game) ----------
export function openArcade(onScore) {
  const cv = h('canvas', { width: 360, height: 480, class: 'arc-cv', tabindex: 0, 'aria-label': 'Coin Catcher game. Arrow keys or drag to move the basket.' });
  const g = cv.getContext('2d'); let raf = 0, state = 'ready', x = 180, score = 0, time = 30, items = [], spawn = 0, last = 0, keys = new Set(), shake = 0;
  const kd = (e) => { keys.add(e.key.toLowerCase()); if ((e.key === ' ' || e.key === 'Enter') && state !== 'play') start(); if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault(); e.stopPropagation(); };
  const ku = (e) => keys.delete(e.key.toLowerCase());
  cv.addEventListener('keydown', kd); cv.addEventListener('keyup', ku);
  cv.addEventListener('pointerdown', (e) => { if (state !== 'play') start(); cv.setPointerCapture(e.pointerId); move(e); });
  const move = (e) => { if (e.buttons || e.pointerType === 'touch') { const r = cv.getBoundingClientRect(); x = (e.clientX - r.left) / r.width * 360; } };
  cv.addEventListener('pointermove', move);
  function start() { state = 'play'; score = 0; time = 30; items = []; spawn = 0; audio.sfx.accept(); }
  function loop(t) {
    const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t; raf = requestAnimationFrame(loop);
    if (state === 'play') {
      time -= dt; if (keys.has('arrowleft') || keys.has('a')) x -= 320 * dt; if (keys.has('arrowright') || keys.has('d')) x += 320 * dt; x = Math.max(30, Math.min(330, x));
      spawn -= dt; if (spawn <= 0) { const k = Math.random(); items.push({ x: 20 + Math.random() * 320, y: -20, v: 120 + Math.random() * 120 + (30 - time) * 6, t: k < 0.14 ? 'bomb' : k < 0.22 ? 'gem' : 'coin', r: Math.random() * 6 }); spawn = Math.max(0.22, 0.6 - (30 - time) * 0.012); }
      for (const it of items) { it.y += it.v * dt; it.r += dt * 5; if (!it.gone && it.y > 420 && it.y < 452 && Math.abs(it.x - x) < 38) { it.gone = true; if (it.t === 'bomb') { score = Math.max(0, score - 5); shake = 0.3; audio.sfx.nope(); } else { score += it.t === 'gem' ? 5 : 1; audio.sfx.coin(); } } }
      items = items.filter(i => !i.gone && i.y < 500);
      if (time <= 0) { state = 'over'; const reward = Math.min(10, Math.floor(score / 4)); P.save.stats.arcadeBest = Math.max(P.save.stats.arcadeBest, score); P.persist(); onScore?.(score, reward); }
    }
    shake = Math.max(0, shake - dt);
    g.save(); if (shake) g.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
    const sky = g.createLinearGradient(0, 0, 0, 480); sky.addColorStop(0, '#241B4D'); sky.addColorStop(1, '#5A2E73'); g.fillStyle = sky; g.fillRect(-10, -10, 380, 500);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${(i * 37 % 10) / 14})`; g.fillRect((i * 97) % 360, (i * 53 + t / 30 * (i % 3 + 1)) % 480, 2, 2); }
    for (const it of items) { g.save(); g.translate(it.x, it.y);
      if (it.t === 'coin') { const sx = Math.abs(Math.cos(it.r)); g.fillStyle = '#F2C06B'; g.strokeStyle = '#8A5A12'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, 0, 11 * sx + 2, 12, 0, 0, 7); g.fill(); g.stroke(); }
      else if (it.t === 'gem') { g.rotate(it.r * 0.3); g.fillStyle = '#5AC8FF'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -13); g.lineTo(11, 0); g.lineTo(0, 13); g.lineTo(-11, 0); g.closePath(); g.fill(); g.stroke(); }
      else { g.fillStyle = '#E2574C'; g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill(); g.strokeStyle = '#FFE9A8'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -12); g.lineTo(4, -20); g.stroke(); g.fillStyle = '#1F2630'; g.font = '900 12px system-ui'; g.textAlign = 'center'; g.fillText('✕', 0, 4); }
      g.restore(); }
    g.fillStyle = '#7EE04A'; g.strokeStyle = '#1F2630'; g.lineWidth = 3; g.beginPath(); g.roundRect ? g.roundRect(x - 38, 430, 76, 22, 8) : g.rect(x - 38, 430, 76, 22); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.font = '900 20px system-ui'; g.textAlign = 'left'; g.fillText(`${score}`, 14, 30); g.textAlign = 'right'; g.fillText(state === 'play' ? `${Math.ceil(time)}s` : '', 346, 30);
    if (state !== 'play') { g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, 360, 480); g.fillStyle = '#F2C06B'; g.textAlign = 'center'; g.font = '900 34px system-ui'; g.fillText('COIN CATCHER', 180, 190);
      g.fillStyle = '#fff'; g.font = '700 15px system-ui'; g.fillText(state === 'over' ? `Score ${score} · ${Math.min(10, Math.floor(score / 4))} coins won` : 'Catch coins (1) and gems (5). Avoid ✕ (−5).', 180, 230);
      g.fillText(`Best: ${P.save.stats.arcadeBest}`, 180, 256); g.fillText('Press Space or tap to play · 30 seconds', 180, 300); }
    g.restore();
  }
  raf = requestAnimationFrame(loop);
  openPanel('ARCADE', 'Up to 10 coins per round', h('div', { class: 'arcade' }, cv, h('p', { class: 'note' }, '← → or A D to move · drag on touch screens')), 'cabinet');
  open.cleanup = () => { cancelAnimationFrame(raf); };
  setTimeout(() => cv.focus(), 60);
}

// ---------- Pixel Cinema: an original ~50 s animated short ("The Night Ferry") ----------
export function openFilm(onDone) {
  const cv = h('canvas', { width: 640, height: 360, class: 'film-cv', 'aria-label': 'Animated short film: The Night Ferry' });
  const g = cv.getContext('2d'); let raf = 0, t0 = performance.now(), sub = h('p', { class: 'film-sub' }), done = false, lastNote = -1;
  const LINES = [[0, 4, 'PIXEL CINEMA PRESENTS'], [4, 8, 'THE NIGHT FERRY'], [8, 16, 'Every evening the little ferry leaves the harbour.'], [16, 24, 'It carries the last visitors home across the sea.'], [24, 32, 'The sun goes down. The lighthouse wakes up.'], [32, 41, 'And somewhere above Tribe Square, the fireworks begin.'], [41, 48, 'Good night, islands.'], [48, 52, 'THE END']];
  const MEL = [523, 587, 659, 784, 659, 587, 523, 440, 392, 440, 523, 659, 587, 523];
  function frame(now) {
    const T = (now - t0) / 1000; raf = requestAnimationFrame(frame);
    const day = Math.max(0, Math.min(1, (T - 18) / 14)); // 0 day → 1 night
    const mix = (a, b) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * day)).join(',')})`;
    const sk = g.createLinearGradient(0, 0, 0, 240); sk.addColorStop(0, mix([110, 190, 235], [16, 18, 52])); sk.addColorStop(1, mix([255, 205, 150], [60, 40, 90])); g.fillStyle = sk; g.fillRect(0, 0, 640, 360);
    if (day > 0.4) for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${(day - 0.4) * 1.6 * ((i * 13) % 7) / 7})`; g.fillRect((i * 89) % 640, (i * 41) % 200, 2, 2); }
    const sunY = 90 + day * 200; g.fillStyle = mix([255, 230, 150], [255, 120, 80]); g.beginPath(); g.arc(470, sunY, 34, 0, 7); g.fill();
    if (day > 0.6) { g.fillStyle = '#F4F1EA'; g.beginPath(); g.arc(120, 70, 18, 0, 7); g.fill(); g.fillStyle = mix([110, 190, 235], [16, 18, 52]); g.beginPath(); g.arc(128, 64, 16, 0, 7); g.fill(); }
    g.fillStyle = mix([60, 150, 190], [20, 40, 80]); g.fillRect(0, 240, 640, 120);
    for (let i = 0; i < 18; i++) { g.strokeStyle = `rgba(255,255,255,${0.25 - day * 0.15})`; g.beginPath(); const y = 252 + i * 6; g.moveTo(((i * 77 + T * 20) % 700) - 60, y); g.lineTo(((i * 77 + T * 20) % 700) - 20, y); g.stroke(); }
    // islands
    g.fillStyle = mix([110, 190, 100], [30, 60, 45]); g.beginPath(); g.ellipse(80, 244, 120, 26, 0, Math.PI, 0); g.fill(); g.beginPath(); g.ellipse(600, 246, 110, 22, 0, Math.PI, 0); g.fill();
    // lighthouse
    g.fillStyle = '#F4F1EA'; g.fillRect(560, 160, 18, 70); g.fillStyle = '#E2574C'; g.fillRect(560, 175, 18, 10); g.fillRect(560, 200, 18, 10); g.fillStyle = '#1F2630'; g.fillRect(556, 152, 26, 10);
    if (day > 0.5) { const a = T * 1.4; g.save(); g.translate(569, 157); g.rotate(Math.sin(a) * 0.9 + Math.PI); g.fillStyle = `rgba(255,233,168,${(day - 0.5) * 0.7})`; g.beginPath(); g.moveTo(0, 0); g.lineTo(-320, -26); g.lineTo(-320, 26); g.closePath(); g.fill(); g.restore(); g.fillStyle = '#FFE9A8'; g.beginPath(); g.arc(569, 157, 5, 0, 7); g.fill(); }
    // city
    for (let i = 0; i < 7; i++) { const bh = 30 + (i * 23) % 40; g.fillStyle = mix([240, 230, 210], [50, 50, 80]); g.fillRect(20 + i * 20, 224 - bh, 16, bh); if (day > 0.5) { g.fillStyle = '#FFD98A'; for (let k = 0; k < bh / 10 - 1; k++) if ((i + k) % 3) g.fillRect(24 + i * 20, 228 - bh + k * 10, 4, 4); } }
    // ferry
    const fx = 130 + Math.min(1, T / 44) * 380, fy = 246 + Math.sin(T * 2) * 2;
    g.fillStyle = '#F2C06B'; g.beginPath(); g.moveTo(fx - 40, fy - 8); g.lineTo(fx + 40, fy - 8); g.lineTo(fx + 30, fy + 8); g.lineTo(fx - 34, fy + 8); g.closePath(); g.fill(); g.fillStyle = '#F4F1EA'; g.fillRect(fx - 24, fy - 22, 40, 14); g.fillStyle = '#E2574C'; g.fillRect(fx - 4, fy - 34, 8, 12);
    if (day > 0.5) { g.fillStyle = '#FFD98A'; for (let k = 0; k < 4; k++) g.fillRect(fx - 20 + k * 10, fy - 18, 5, 5); }
    // fireworks
    if (T > 32 && T < 46) for (let k = 0; k < 3; k++) { const ft = (T * 0.8 + k * 0.33) % 1, cx = 100 + k * 160, cy = 70 + k * 20, col = ['#FF5A8A', '#7EE04A', '#5AC8FF'][k]; for (let j = 0; j < 16; j++) { const a = j / 16 * 6.28; g.fillStyle = col; g.globalAlpha = 1 - ft; g.fillRect(cx + Math.cos(a) * ft * 60, cy + Math.sin(a) * ft * 60 + ft * ft * 20, 3, 3); } g.globalAlpha = 1; }
    // title cards
    const l = LINES.find(x => T >= x[0] && T < x[1]);
    if (T < 8 || T >= 48) { g.fillStyle = `rgba(0,0,0,${T < 8 ? 0.75 : Math.min(0.85, (T - 48) / 2)})`; g.fillRect(0, 0, 640, 360); g.fillStyle = '#F2C06B'; g.textAlign = 'center'; g.font = T < 4 ? '700 18px system-ui' : '900 40px system-ui'; if (l) g.fillText(l[2], 320, 190); sub.textContent = ''; }
    else sub.textContent = l ? l[2] : '';
    // a tiny score
    const beat = Math.floor(T / 1.6); if (beat !== lastNote && T > 4 && T < 48) { lastNote = beat; audio.sfx.piano(MEL[beat % MEL.length] / 2); }
    if (T > 52 && !done) { done = true; onDone?.(); }
  }
  raf = requestAnimationFrame(frame);
  openPanel('PIXEL CINEMA', 'The Night Ferry · an original short · 52 s', h('div', { class: 'film' }, cv, sub), 'screen');
  open.cleanup = () => cancelAnimationFrame(raf);
}
