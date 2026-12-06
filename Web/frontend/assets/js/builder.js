// Visual room builder. Edits the same vibetribe.room/1 JSON the agents write, validated by the server's own module.
// The iso grid uses the PNG template geometry (cell = 37.33 x 18.67 px half-diagonals), so it lines up with the 3D preview
// (orthographic, yaw 45°, pitch 30°) and with agent-made PNGs.
import { get, post, put, toast, errText, h, $, fill } from './api.js';
import { CATALOG, INTERACTIONS, FOOTPRINT, SCHEMA_ID, EXTERIOR_STYLES, EXTERIOR_ROOFS, EXTERIOR_FEATURES } from '/shared/template.mjs';
import { validateRoom } from '/shared/validate.mjs';
import { mountRoomPreview } from './room3d.js';

const app = $('#app');
const GROUPS = [
  ['Essentials', ['mainframe', 'counter', 'kiosk', 'sign']],
  ['Work', ['desk', 'monitor_desk', 'chair', 'table', 'meeting_table', 'whiteboard', 'server_rack']],
  ['Lounge', ['sofa', 'armchair', 'bean_bag', 'coffee_table', 'rug', 'lamp']],
  ['Studio & stage', ['stage', 'podium', 'microphone', 'camera_tripod', 'ring_light', 'easel']],
  ['Display', ['bookshelf', 'shelf', 'trophy_case', 'open_book', 'phone_sculpture', 'timer_display', 'sculpture', 'arcade']],
  ['Fitness', ['treadmill', 'weights_rack', 'water_station']],
  ['Plants & structure', ['plant', 'tall_plant', 'column']],
  ['Wall', ['screen_wall', 'poster', 'window', 'shelf_wall']],
];
const TYPE_COLOR = { mainframe: '#2D3A4A', rug: '#B9A7F2', stage: '#C9935F', plant: '#6FB37A', tall_plant: '#5DA36A', server_rack: '#3B4654', column: '#E9E2D0', water_station: '#A9DCF2', treadmill: '#55606C', weights_rack: '#55606C', bookshelf: '#C9935F', shelf: '#C9935F', desk: '#D9B48A', monitor_desk: '#D9B48A', table: '#D9B48A', meeting_table: '#D9B48A', coffee_table: '#D9B48A', counter: '#EFE6D2', sofa: '#7A9CC6', armchair: '#7A9CC6', bean_bag: '#F29A4A', chair: '#6A7581', window: '#BDEFF0', poster: '#F7F3EA', screen_wall: '#2D3A4A', shelf_wall: '#C9935F', sign: '#F2C06B' };
const WALL_Z = { screen_wall: 2.1, poster: 2.2, sign: 3.2, window: 2.3, shelf_wall: 1.8 };
const ENTRANCE = FOOTPRINT.keep_clear_cells;

// ---- iso projection (logical canvas px) ----
const A = 448 / 12, B = 224 / 12, HZ = A * 1.2247; // half-tile width/height, px per metre up
const CW = 1024, CH = 720, OX = 512, OY = 250;
const P = (x, y, z = 0) => [OX + (x - y) * A, OY + (x + y) * B - z * HZ];
const unP = (px, py) => { const u = (px - OX) / A, v = (py - OY) / B; return [(u + v) / 2, (v - u) / 2]; };

let me, roomInfo = null, content, saved = '', history = [], future = [];
let tool = null;            // { type } while placing from the palette
let ghost = null;           // candidate object shown under the pointer
let selected = null;        // id
let drag = null;            // { id, dx, dy, orig }
let hover = null;           // id
let drawn = [];             // [{ id, poly }] for hit testing, in draw order
let preview3d = null, previewTimer = 0, tab = 'object';
let canvas, ctx, issuesEl, statusEl, sideBody, paletteEl, gateBannerEl, tplSelEl;

const ROOM_PRESETS = {
  ai_lab: {
    label: 'AI Lab Preset',
    sign_text: 'AI STUDIO',
    theme: { floor: '#E9E6F5', walls: '#F7F5FB', accent: '#7A5AE0', sign: '#B9A7F2', screen: '#72C6BD' },
    objects: [
      { id: 'mf', type: 'mainframe', x: 9, y: 1, rotation: 0, interaction: 'open_profile' },
      { id: 'sw1', type: 'screen_wall', wall: 'north', x: 3, label: 'AI WORKBENCH' },
      { id: 'win1', type: 'window', wall: 'west', y: 2 },
      { id: 'd1', type: 'monitor_desk', x: 1, y: 2, rotation: 90, label: 'MODELS' },
      { id: 'c1', type: 'chair', x: 2, y: 2, rotation: 90 },
      { id: 'd2', type: 'monitor_desk', x: 1, y: 5, rotation: 90, label: 'AGENTS' },
      { id: 'c2', type: 'chair', x: 2, y: 5, rotation: 90 },
      { id: 'sr1', type: 'server_rack', x: 11, y: 2, rotation: 0 },
      { id: 'sr2', type: 'server_rack', x: 11, y: 3, rotation: 0 },
      { id: 'mt1', type: 'meeting_table', x: 4, y: 4, rotation: 0 },
      { id: 'sf1', type: 'sofa', x: 8, y: 8, rotation: 0 },
      { id: 'rg1', type: 'rug', x: 4, y: 7 },
      { id: 'p1', type: 'tall_plant', x: 0, y: 0, rotation: 0 },
      { id: 'p2', type: 'plant', x: 0, y: 10, rotation: 0 },
    ],
  },
  creator: {
    label: 'Creator Studio Preset',
    sign_text: 'ON AIR',
    theme: { floor: '#2A2F3A', walls: '#3A4150', accent: '#E5484D', sign: '#F2C06B', screen: '#72C6BD' },
    objects: [
      { id: 'mf', type: 'mainframe', x: 10, y: 1, rotation: 0, interaction: 'open_profile' },
      { id: 'sw1', type: 'screen_wall', wall: 'north', x: 2, label: 'LIVE STREAM', interaction: 'play_animation' },
      { id: 'sg1', type: 'sign', wall: 'west', y: 1 },
      { id: 'md1', type: 'monitor_desk', x: 3, y: 3, rotation: 0, label: 'STREAM' },
      { id: 'ch1', type: 'chair', x: 3, y: 4, rotation: 0 },
      { id: 'mc1', type: 'microphone', x: 5, y: 4, rotation: 0 },
      { id: 'cm1', type: 'camera_tripod', x: 4, y: 7, rotation: 180 },
      { id: 'rl1', type: 'ring_light', x: 2, y: 7, rotation: 0 },
      { id: 'rl2', type: 'ring_light', x: 7, y: 6, rotation: 0 },
      { id: 'sf1', type: 'sofa', x: 8, y: 8, rotation: 0 },
      { id: 'rg1', type: 'rug', x: 2, y: 2 },
      { id: 'p1', type: 'tall_plant', x: 11, y: 11, rotation: 0 },
    ],
  },
  showroom: {
    label: 'SaaS Showroom Preset',
    sign_text: 'SHOWROOM',
    theme: { floor: '#DDEFF5', walls: '#F2FAFC', accent: '#3C8DDB', sign: '#5DBB63', screen: '#72C6BD' },
    objects: [
      { id: 'mf', type: 'mainframe', x: 9, y: 1, rotation: 0, interaction: 'open_profile' },
      { id: 'sw1', type: 'screen_wall', wall: 'north', x: 2, label: 'LIVE DEMO' },
      { id: 'win1', type: 'window', wall: 'west', y: 4 },
      { id: 'ct1', type: 'counter', x: 3, y: 5, rotation: 0, label: 'DEMO DESK' },
      { id: 'k1', type: 'kiosk', x: 8, y: 5, rotation: 0, label: 'TRY NOW', interaction: 'play_animation' },
      { id: 'ac1', type: 'armchair', x: 1, y: 8, rotation: 0 },
      { id: 'ac2', type: 'armchair', x: 3, y: 8, rotation: 0 },
      { id: 'tb1', type: 'coffee_table', x: 1, y: 9, rotation: 0 },
      { id: 'wb1', type: 'whiteboard', x: 7, y: 8, rotation: 0 },
      { id: 'p1', type: 'tall_plant', x: 0, y: 0, rotation: 0 },
      { id: 'p2', type: 'plant', x: 11, y: 0, rotation: 0 },
    ],
  },
  lounge: {
    label: 'Focus Lounge Preset',
    sign_text: 'LOUNGE',
    theme: { floor: '#EFE2CC', walls: '#FAF4E8', accent: '#F29A4A', sign: '#F29A4A', screen: '#F7D9B8' },
    objects: [
      { id: 'mf', type: 'mainframe', x: 10, y: 8, rotation: 0, interaction: 'open_profile' },
      { id: 'win1', type: 'window', wall: 'north', x: 1 },
      { id: 'win2', type: 'window', wall: 'north', x: 8 },
      { id: 'po1', type: 'poster', wall: 'west', y: 4, label: 'BUILD' },
      { id: 'sf1', type: 'sofa', x: 4, y: 2, rotation: 0 },
      { id: 'ct1', type: 'coffee_table', x: 4, y: 4, rotation: 0 },
      { id: 'bb1', type: 'bean_bag', x: 2, y: 6, rotation: 0 },
      { id: 'ar1', type: 'arcade', x: 10, y: 1, rotation: 0, label: 'MINI GAME' },
      { id: 'bk1', type: 'bookshelf', x: 0, y: 1, rotation: 90 },
      { id: 'lm1', type: 'lamp', x: 8, y: 6, rotation: 0 },
      { id: 'rg1', type: 'rug', x: 4, y: 3 },
      { id: 'p1', type: 'tall_plant', x: 0, y: 10, rotation: 0 },
    ],
  },
};

const draftStorageKey = () => `vt.builder.draft.${me?.user?.username || 'anon'}`;
function persistLocalDraft() {
  if (!me?.user || !content) return;
  try { localStorage.setItem(draftStorageKey(), JSON.stringify({ content, roomId: roomInfo?.room_id || null, ts: Date.now() })); } catch {}
}
function clearLocalDraft() {
  if (!me?.user) return;
  try { localStorage.removeItem(draftStorageKey()); } catch {}
}
function readLocalDraft() {
  if (!me?.user) return null;
  try { return JSON.parse(localStorage.getItem(draftStorageKey()) || 'null'); } catch { return null; }
}

// ------------------------------------------------------------------ boot
async function boot() {
  me = await get('/api/me');
  if (!me.user) {
    fill(app, h('div', { class: 'card narrow' }, h('h1', { class: 'serif' }, 'Sign in to build'), h('p', { class: 'muted' }, 'The room builder saves private drafts to your account.'), h('a', { class: 'btn primary', href: '/account' }, 'Sign in or create an account')));
    return;
  }
  const rooms = await get('/api/rooms/mine');
  roomInfo = rooms[0] || null;
  if (roomInfo) {
    const v = await get(`/api/rooms/${roomInfo.room_id}/version`);
    content = v.version.content; roomInfo.latest = v.version;
    saved = JSON.stringify(content);
    const loc = readLocalDraft();
    if (loc?.content && JSON.stringify(loc.content) !== saved) {
      content = loc.content;
      toast('Restored your unsaved local edits — click Save draft to upload them.');
    }
  } else {
    const loc = readLocalDraft();
    content = loc?.content || {
      schema: SCHEMA_ID,
      profile: {
        name: `${me.user.display_name || me.user.username}'s Studio`.slice(0, 48),
        tagline: 'Interactive 3D studio on Vibe Tribe.',
        story: 'Welcome to our space! Click the mainframe inside to see our links, story and updates.',
        category: 'Studio',
        primary_link: { label: 'Visit Studio', url: location.origin },
      },
      room: { ...structuredClone(ROOM_PRESETS.ai_lab), exterior: { style: 'studio', roof: 'glass', features: ['neon_sign', 'planters'] } },
    };
    delete content.room.label;
    saved = '';
  }
  content.profile ||= {}; content.room ||= {}; content.room.objects ||= []; content.room.theme ||= {}; content.room.exterior ||= {};
  layout();
  render();
}

let worldLinkEl = null, prevMode = 'inside';
function duplicateSel() {
  const o = byId(selected);
  if (!o) return;
  const d = def(o.type);
  if (!d || o.type === 'mainframe') return toast('Cannot duplicate mainframe');
  snapshot();
  const cand = { ...structuredClone(o), id: newId(o.type) };
  if (d.layer === 'wall') {
    const k = o.wall === 'north' ? 'x' : 'y';
    for (let pos = 0; pos <= 12 - d.w; pos++) {
      cand[k] = pos;
      if (!objectErrors([...objs(), cand], cand).length) { objs().push(cand); selected = cand.id; render(); return; }
    }
  } else {
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
      cand.x = x; cand.y = y;
      if (!objectErrors([...objs(), cand], cand).length) { objs().push(cand); selected = cand.id; render(); return; }
    }
  }
  toast('No free spot to duplicate');
}
function clearObjects() {
  if (!confirm('Remove all furniture except the mainframe?')) return;
  snapshot();
  const mf = objs().find(x => x.type === 'mainframe');
  content.room.objects = mf ? [mf] : [];
  selected = null;
  render();
}
function exportRoomJson() {
  const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `${(content.profile?.name || 'room').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
  a.click(); toast('Exported room JSON');
}

function layout() {
  canvas = h('canvas', { id: 'grid', 'aria-label': 'Isometric room grid. Use the palette to add objects.' });
  ctx = canvas.getContext('2d');
  statusEl = h('span', { class: 'status' });
  paletteEl = h('aside', { class: 'panel palette' });
  issuesEl = h('div', { class: 'panel issues' });
  sideBody = h('div', { class: 'tabbody' });
  gateBannerEl = h('div', { class: 'card hidden', style: 'margin:0 16px 0;padding:10px 14px;background:#FFF7DF;border:2px solid #1F2630;border-radius:12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap' });
  const tabsEl = h('div', { class: 'tabs', role: 'tablist' });
  const paintTabs = () => fill(tabsEl, ...[['object', 'Object'], ['exterior', 'Exterior'], ['look', 'Look'], ['profile', 'Profile']].map(([id, l]) => h('button', { role: 'tab', 'aria-selected': String(tab === id), onclick: () => {
    tab = id;
    if (id === 'exterior' && prevMode !== 'exterior') { prevMode = 'exterior'; preview3d?.setViewMode('exterior'); paintViewBtns(); }
    else if ((id === 'object' || id === 'look') && prevMode !== 'inside') { prevMode = 'inside'; preview3d?.setViewMode('inside'); paintViewBtns(); }
    paintTabs(); paintSide();
  } }, l)));
  paintTabs();
  const viewSwitch = h('div', { style: 'position:absolute;right:8px;top:6px;display:flex;gap:4px;z-index:2' });
  function paintViewBtns() {
    fill(viewSwitch,
      h('button', { class: `btn small ${prevMode === 'inside' ? 'primary' : ''}`, style: 'padding:3px 8px;font-size:11px', onclick: () => { prevMode = 'inside'; preview3d?.setViewMode('inside'); paintViewBtns(); } }, '🛋 Inside 3D'),
      h('button', { class: `btn small ${prevMode === 'exterior' ? 'primary' : ''}`, style: 'padding:3px 8px;font-size:11px', onclick: () => { prevMode = 'exterior'; preview3d?.setViewMode('exterior'); paintViewBtns(); } }, '🏠 Outside 3D'));
  }
  paintViewBtns();
  const prevBox = h('div', { id: 'preview3d' }, h('span', { class: 'lbl' }, '3D preview'), viewSwitch);
  const tb = (label, fn, { title } = {}) => h('button', { class: 'btn small', onclick: fn, 'aria-label': `${label.slice(2)} (${title})`, title }, label);
  tplSelEl = h('select', { class: 'btn small', style: 'max-width:170px', 'aria-label': 'Apply starter room preset', onchange: (e) => {
    const k = e.target.value; if (!k || !ROOM_PRESETS[k]) return;
    const p = ROOM_PRESETS[k];
    snapshot();
    content.room = { ...content.room, theme: { ...p.theme }, sign_text: p.sign_text, objects: structuredClone(p.objects) };
    if (!content.profile.name?.trim()) content.profile.name = `${me.user.display_name || me.user.username}'s Studio`.slice(0, 48);
    if (!content.profile.tagline?.trim()) content.profile.tagline = 'Interactive 3D studio on Vibe Tribe.';
    if (!content.profile.story?.trim()) content.profile.story = 'Built in the Vibe Tribe 3D Room Builder. Explore inside and inspect our mainframe!';
    if (!content.profile.primary_link?.url) content.profile.primary_link = { label: 'Visit Studio', url: location.origin };
    selected = null; tool = null; e.target.value = '';
    render();
    toast(`Applied "${p.label}" — customize & click Save draft!`);
  } }, h('option', { value: '' }, '✨ Starter presets…'), ...Object.entries(ROOM_PRESETS).map(([k, p]) => h('option', { value: k }, p.label)));
  worldLinkEl = h('a', { class: `btn small ${roomInfo ? '' : 'hidden'}`, href: roomInfo ? `/?skip=1&focus=${encodeURIComponent(roomInfo.slug)}` : '/?skip=1', style: 'background:#E6FAF3' }, '🌍 View in World');
  fill(app,
    gateBannerEl,
    h('div', { class: 'bl' },
      paletteEl,
      h('section', { class: 'panel stage-wrap' },
        h('div', { class: 'toolbar' },
          tplSelEl, h('span', { class: 'sep' }),
          tb('↶ Undo', undo, { title: 'Ctrl+Z' }), tb('↷ Redo', redo, { title: 'Ctrl+Y' }), h('span', { class: 'sep' }),
          tb('⟳ Rotate', () => rotateSel(), { title: 'R' }), tb('⧉ Duplicate', duplicateSel, { title: 'Duplicate selected object' }), tb('✕ Delete', () => deleteSel(), { title: 'Delete' }), tb('🧹 Clear', clearObjects, { title: 'Clear floor objects' }), tb('⬇ JSON', exportRoomJson, { title: 'Export room JSON' }), h('span', { class: 'sep' }),
          h('button', { class: 'btn small primary', onclick: save }, 'Save draft'),
          h('button', { class: 'btn small gold', onclick: submit }, 'Submit for review'),
          worldLinkEl,
          statusEl),
        canvas,
        h('div', { class: 'hint' }, 'Pick an object or Preset, then click a grid cell. Switch between ', h('b', {}, 'Inside 3D'), ' & ', h('b', {}, 'Outside 3D'), ' or open the ', h('b', {}, 'Exterior'), ' tab to customize the building from outside. ', h('kbd', {}, 'R'), ' rotate · ', h('kbd', {}, 'Del'), ' remove · ', h('kbd', {}, 'Ctrl+S'), ' save.')),
      h('div', { class: 'side' },
        h('section', { class: 'panel' }, prevBox, tabsEl, sideBody),
        issuesEl)));
  paintGateBanner();
  paintPalette();
  sizeCanvas();
  new ResizeObserver(sizeCanvas).observe(canvas);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointerleave', () => { hover = null; if (!drag) ghost = null; draw(); });
  addEventListener('keydown', onKey);
  addEventListener('beforeunload', () => { persistLocalDraft(); });
  try { preview3d = mountRoomPreview(prevBox, content, { autoRotate: false }); }
  catch (e) { prevBox.append(h('p', { class: 'muted', style: 'padding:40px 12px' }, '3D preview needs WebGL, which this browser has disabled.')); }
}

function paintGateBanner() {
  if (!gateBannerEl) return;
  const e = me?.eligibility;
  if (!e || (e.can_build && e.connected)) { gateBannerEl.classList.add('hidden'); return; }
  const msg = !e.member ? 'Step 1/3 missing: Join Vibe Tribe on your Account page before saving to the server.'
    : !e.paid ? 'Step 2/3 missing: Click the simulated $10 listing permit on your Account page before saving to the server.'
    : 'Step 3/3 missing: Connect an agent or click "Create key → Test key" on your Account page to unlock server saving.';
  gateBannerEl.classList.remove('hidden');
  fill(gateBannerEl,
    h('span', { style: 'font-size:13.5px;font-weight:600' }, `💡 ${msg} (Your edits autosave locally here!)`),
    h('a', { class: 'btn small gold', href: '/account' }, 'Finish setup on Account →'));
}

function sizeCanvas() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || CW;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(w * CH / CW * dpr);
  draw();
}

// ------------------------------------------------------------------ state helpers
const objs = () => content.room.objects;
const byId = (id) => objs().find(o => o.id === id);
const def = (t) => CATALOG[t];
const isWall = (t) => def(t)?.layer === 'wall';
const dims = (o) => { const d = def(o.type); return (o.rotation || 0) % 180 === 0 ? [d.w, d.d] : [d.d, d.w]; };
const dirty = () => JSON.stringify(content) !== saved;
function snapshot() { history.push(JSON.stringify(content)); if (history.length > 80) history.shift(); future = []; }
function undo() { if (!history.length) return; future.push(JSON.stringify(content)); content = JSON.parse(history.pop()); if (selected && !byId(selected)) selected = null; render(); }
function redo() { if (!future.length) return; history.push(JSON.stringify(content)); content = JSON.parse(future.pop()); render(); }
function newId(type) { let n = 1; const base = type.slice(0, 18); while (byId(`${base}_${n}`)) n++; return `${base}_${n}`; }

/** Errors caused by one object (by index or id) if `list` replaced the objects. */
function objectErrors(list, obj) {
  const i = list.indexOf(obj);
  const r = validateRoom({ ...content, room: { ...content.room, objects: list } });
  return r.errors.filter(e => e.startsWith(`room.objects[${i}]`) || e.includes(`"${obj.id}"`));
}

// ------------------------------------------------------------------ drawing
function poly(pts, fill, stroke = '#1B2430', lw = 1.6) {
  ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function shade(hex, f) { const n = parseInt(hex.slice(1), 16); return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f)))).join(',')})`; }

function draw() {
  if (!ctx) return;
  const s = canvas.width / CW;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.clearRect(0, 0, CW, CH);
  const t = { floor: '#EFE6D2', walls: '#F7F3EA', accent: '#4FC9B8', ...content.room.theme };
  // slab
  poly([P(0, 12), P(12, 12), P(12, 12, -0.5), P(0, 12, -0.5)], shade('#BFB6A4', 0.92));
  poly([P(12, 0), P(12, 12), P(12, 12, -0.5), P(12, 0, -0.5)], shade('#BFB6A4', 0.8));
  // walls
  poly([P(0, 0), P(12, 0), P(12, 0, 4), P(0, 0, 4)], t.walls);
  poly([P(0, 0), P(0, 12), P(0, 12, 4), P(0, 0, 4)], shade(t.walls, 0.93));
  poly([P(0, 0, 4), P(12, 0, 4), P(12, 0, 4.15), P(0, 0, 4.15)], t.accent);
  poly([P(0, 0, 4), P(0, 12, 4), P(0, 12, 4.15), P(0, 0, 4.15)], shade(t.accent, 0.9));
  // floor grid
  for (let x = 0; x < 12; x++) for (let y = 0; y < 12; y++) {
    const ent = ENTRANCE.some(([cx, cy]) => cx === x && cy === y);
    poly([P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], ent ? '#2B3442' : ((x + y) % 2 ? shade(t.floor, 0.96) : t.floor), 'rgba(27,36,48,.18)', 1);
  }
  // wall grid ticks
  ctx.strokeStyle = 'rgba(27,36,48,.12)'; ctx.lineWidth = 1;
  for (let k = 1; k < 12; k++) { line(P(k, 0), P(k, 0, 4)); line(P(0, k), P(0, k, 4)); }

  drawn = [];
  const list = objs().map(o => (drag && o.id === drag.id) ? null : o).filter(Boolean);
  const walls = list.filter(o => isWall(o.type));
  const rugs = list.filter(o => def(o.type)?.layer === 'rug');
  const floor = list.filter(o => def(o.type)?.layer === 'floor').sort((a, b) => { const [aw, ad] = dims(a), [bw, bd] = dims(b); return (a.x + aw + a.y + ad) - (b.x + bw + b.y + bd) || (a.x + a.y) - (b.x + b.y); });
  for (const o of [...walls, ...rugs, ...floor]) drawObj(o, t, { selected: o.id === selected, hover: o.id === hover });
  if (ghost) drawObj(ghost.obj, t, { ghost: true, ok: ghost.ok });
}
function line(a, b) { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }

function platformLift(o) {
  if (def(o.type).layer !== 'floor') return 0;
  const [w, d] = dims(o);
  for (const s of objs()) if (s.type === 'stage' && s.id !== o.id) { const [sw, sd] = dims(s); if (o.x < s.x + sw && o.x + w > s.x && o.y < s.y + sd && o.y + d > s.y) return 0.4; }
  return 0;
}

function drawObj(o, t, { selected = false, hover = false, ghost = false, ok = true } = {}) {
  const d = def(o.type); if (!d) return;
  const col = o.color || (o.type === 'mainframe' ? t.screen || '#72C6BD' : o.type === 'sign' ? t.sign || '#F2C06B' : TYPE_COLOR[o.type] || t.accent || '#4FC9B8');
  ctx.globalAlpha = ghost ? 0.72 : 1;
  const edge = ghost ? (ok ? '#2F7D35' : '#C62828') : selected ? '#0E7C6F' : '#1B2430';
  const lw = ghost || selected ? 3 : hover ? 2.4 : 1.6;
  let hull;
  if (d.layer === 'wall') {
    const zc = WALL_Z[o.type] || 2, z0 = zc - d.h / 2, z1 = zc + d.h / 2, inset = 0.08;
    const pts = o.wall === 'west'
      ? [P(0.02, o.y + inset, z0), P(0.02, o.y + d.w - inset, z0), P(0.02, o.y + d.w - inset, z1), P(0.02, o.y + inset, z1)]
      : [P(o.x + inset, 0.02, z0), P(o.x + d.w - inset, 0.02, z0), P(o.x + d.w - inset, 0.02, z1), P(o.x + inset, 0.02, z1)];
    poly(pts, col, edge, lw);
    if (o.type === 'sign' && content.room.sign_text) label(content.room.sign_text.slice(0, 12), centroid(pts), '#1B2430', 11);
    else if (o.label) label(o.label.slice(0, 12), centroid(pts), o.type === 'screen_wall' ? '#E6FAF3' : '#1B2430', 10);
    hull = pts;
  } else {
    const [w, dd] = dims(o), z0 = platformLift(o) + (ghost && drag ? 0 : 0), z1 = z0 + Math.max(d.h, 0.04) * (d.layer === 'rug' ? 1 : 0.75);
    const x0 = o.x + 0.06, y0 = o.y + 0.06, x1 = o.x + w - 0.06, y1 = o.y + dd - 0.06;
    const top = [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)];
    const east = [P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)];
    const south = [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)];
    if (d.layer !== 'rug') { poly(south, shade(col, 0.82), edge, lw); poly(east, shade(col, 0.68), edge, lw); }
    poly(top, col, edge, lw);
    // facing marker: small notch on the front edge (rotation 0 faces south, 90 west, 180 north, 270 east)
    if (d.layer === 'floor' && o.type !== 'column' && o.type !== 'plant' && o.type !== 'tall_plant') {
      const r = o.rotation || 0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const [fx, fy] = r === 0 ? [cx, y1 - 0.15] : r === 90 ? [x0 + 0.15, cy] : r === 180 ? [cx, y0 + 0.15] : [x1 - 0.15, cy];
      const [mx, my] = P(fx, fy, z1); ctx.beginPath(); ctx.arc(mx, my, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#1B2430'; ctx.fill();
    }
    const cTop = centroid(top);
    if (o.type === 'mainframe') { label('★', cTop, '#fff', 16); label('PROFILE', [cTop[0], cTop[1] + 12], '#E6FAF3', 8); }
    else if (o.type === 'monitor_desk') label('🖥', cTop, '#1B2430', 11);
    else if (o.type === 'plant' || o.type === 'tall_plant') label('🌿', cTop, '#1B2430', 11);
    else if (o.type === 'arcade') label('🕹', cTop, '#1B2430', 11);
    else if (o.label) label(o.label.slice(0, 10), cTop, '#1B2430', 9);
    hull = [P(x0, y0, z1), P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), P(x0, y1, z1)];
  }
  ctx.globalAlpha = 1;
  if (!ghost) drawn.push({ id: o.id, poly: hull });
}
const centroid = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
function label(text, [x, y], color, size) { ctx.font = `800 ${size}px "Segoe UI", system-ui, sans-serif`; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y); }
function inPoly([x, y], pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }

// ------------------------------------------------------------------ pointer
function pos(e) { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * CW / r.width, (e.clientY - r.top) * CH / r.height]; }
function hit(pt) { for (let i = drawn.length - 1; i >= 0; i--) if (inPoly(pt, drawn[i].poly)) return drawn[i].id; return null; }

/** Snap a candidate of `type` under the pointer. offset = cell offset of the grab point for drags. */
function candidate(type, pt, base = {}, offset = [0, 0]) {
  const d = def(type);
  if (d.layer === 'wall') {
    const [px, py] = pt;
    if (px >= OX) { const x = (px - OX) / A; return { ...base, type, wall: 'north', x: clamp(Math.round(x - d.w / 2), 0, 12 - d.w), y: undefined }; }
    const y = (OX - px) / A; return { ...base, type, wall: 'west', y: clamp(Math.round(y - d.w / 2), 0, 12 - d.w), x: undefined };
  }
  const o = { ...base, type, rotation: base.rotation || 0 };
  const [w, dd] = dims(o);
  const [gx, gy] = unP(...pt);
  o.x = clamp(Math.floor(gx - offset[0] - (offset[0] ? 0 : (w - 1) / 2)), 0, 12 - w);
  o.y = clamp(Math.floor(gy - offset[1] - (offset[1] ? 0 : (dd - 1) / 2)), 0, 12 - dd);
  return o;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function evalGhost(obj, replaceId) {
  const list = replaceId ? objs().map(o => o.id === replaceId ? obj : o) : [...objs(), obj];
  const errs = objectErrors(list, obj);
  return { obj, ok: errs.length === 0, errs };
}

function onMove(e) {
  const pt = pos(e);
  if (drag) { const o = byId(drag.id); ghost = evalGhost(candidate(o.type, pt, o, drag.off), drag.id); draw(); return; }
  if (tool) { ghost = evalGhost(candidate(tool.type, pt, { id: '__ghost__', rotation: tool.rotation || 0, ...(tool.type === 'mainframe' ? { interaction: 'open_profile' } : {}) })); draw(); return; }
  const id = hit(pt); if (id !== hover) { hover = id; canvas.style.cursor = id ? 'grab' : 'crosshair'; draw(); }
}
function onDown(e) {
  const pt = pos(e);
  if (tool) {
    onMove(e); // always re-evaluate at the click point (touch and fast clicks have no fresh pointermove)
    if (!ghost.ok) { toast(ghost.errs[0]?.replace(/^room\.objects\[\d+\]\s*/, '') || 'That spot is not allowed'); return; }
    snapshot();
    const o = { ...ghost.obj, id: newId(tool.type) }; for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
    objs().push(o); selected = o.id; ghost = null;
    if (tool.type === 'mainframe') tool = null;
    render(); return;
  }
  const id = hit(pt);
  selected = id; tab = 'object';
  if (id) {
    const o = byId(id);
    const [gx, gy] = unP(...pt);
    drag = { id, off: isWall(o.type) ? [0, 0] : [Math.floor(gx) - o.x, Math.floor(gy) - o.y], moved: false, start: pt };
    canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing';
    ghost = evalGhost({ ...o }, id);
  }
  render();
}
function onUp() {
  if (!drag) return;
  const o = byId(drag.id);
  if (ghost && ghost.ok && (ghost.obj.x !== o.x || ghost.obj.y !== o.y || ghost.obj.wall !== o.wall)) {
    snapshot(); Object.assign(o, ghost.obj); for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  } else if (ghost && !ghost.ok) toast(ghost.errs[0]?.replace(/^room\.objects\[\d+\]\s*/, '') || 'Cannot move there');
  drag = null; ghost = null; canvas.style.cursor = 'grab';
  render();
}

function onKey(e) {
  if (e.target.matches('input, textarea, select')) { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); } return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
  if (e.key === 'Escape') { tool = null; ghost = null; selected = null; render(); return; }
  if (e.key === 'r' || e.key === 'R') { if (tool) { tool.rotation = ((tool.rotation || 0) + 90) % 360; ghost = null; draw(); } else rotateSel(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSel(); return; }
  const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (nudge && selected) { e.preventDefault(); moveSel(...nudge); }
}
function rotateSel() {
  const o = byId(selected); if (!o || isWall(o.type)) return;
  const cand = { ...o, rotation: ((o.rotation || 0) + 90) % 360 };
  const [w, d] = dims(cand); cand.x = clamp(cand.x, 0, 12 - w); cand.y = clamp(cand.y, 0, 12 - d);
  const g = evalGhost(cand, o.id);
  if (!g.ok) return toast(`Can't rotate here: ${g.errs[0].replace(/^room\.objects\[\d+\]\s*/, '')}`);
  snapshot(); Object.assign(o, cand); render();
}
function moveSel(dx, dy) {
  const o = byId(selected); if (!o) return;
  const cand = { ...o };
  if (isWall(o.type)) { if (o.wall === 'north') cand.x += dx || dy; else cand.y += dy || dx; } else { cand.x += dx; cand.y += dy; }
  const g = evalGhost(cand, o.id);
  if (!g.ok) return toast(g.errs[0].replace(/^room\.objects\[\d+\]\s*/, ''));
  snapshot(); Object.assign(o, cand); render();
}
function deleteSel() {
  const o = byId(selected); if (!o) return;
  if (o.type === 'mainframe' && !confirm('Remove the mainframe? Rooms need exactly one before you can submit.')) return;
  snapshot(); content.room.objects = objs().filter(x => x.id !== o.id); selected = null; render();
}

// ------------------------------------------------------------------ panels
function paintPalette() {
  fill(paletteEl, ...GROUPS.map(([g, types]) => [h('h3', {}, g), h('div', { class: 'items' }, ...types.filter(t => CATALOG[t]).map(t => {
    const d = CATALOG[t];
    return h('button', { class: tool?.type === t ? 'active' : '', title: d.label, onclick: () => { tool = tool?.type === t ? null : { type: t, rotation: 0 }; selected = null; ghost = null; paintPalette(); render(); } },
      h('span', { class: 'sw', style: `background:${TYPE_COLOR[t] || content.room.theme.accent || '#4FC9B8'}` }), d.label.replace(/ \(.*\)$/, ''), h('span', { class: 'sz' }, d.layer === 'wall' ? `${d.w}w` : `${d.w}×${d.d}`));
  }))]).flat());
}

function field(labelText, value, onInput, { type = 'text', max, area = false, placeholder } = {}) {
  const attrs = { value: value ?? '', maxlength: max, placeholder, oninput: (e) => onInput(e.target.value) };
  const input = area ? h('textarea', { ...attrs }, value ?? '') : h('input', { type, ...attrs });
  return h('label', {}, labelText, input);
}
/** Set a nested profile value; empty strings remove the key so optional fields stay optional. */
function setPath(obj, path, v) {
  const keys = path.split('.'); let o = obj;
  for (const k of keys.slice(0, -1)) o = (o[k] ||= {});
  const last = keys.at(-1);
  if (v === '' || v == null) delete o[last]; else o[last] = v;
}
function cleanEmpty(p, key) { if (p[key] && Object.values(p[key]).every(v => v === '' || v == null)) delete p[key]; }

let editTimer = 0;
function edited({ redraw3d = false } = {}) {
  clearTimeout(editTimer);
  editTimer = setTimeout(() => { snapshotIfChanged(); persistLocalDraft(); paintIssues(); paintStatus(); if (redraw3d) { draw(); schedule3d(); } }, 200);
}
let lastSnap = '';
function snapshotIfChanged() { const s = JSON.stringify(content); if (s !== lastSnap && lastSnap) history.push(lastSnap); lastSnap = s; }

function paintSide() {
  if (tab === 'object') return paintObject();
  if (tab === 'exterior') return paintExterior();
  if (tab === 'profile') return paintProfile();
  return paintLook();
}

function paintExterior() {
  const ex = (content.room.exterior ||= {});
  const featSet = new Set(ex.features || []);
  const styleSel = h('select', { onchange: (e) => { ex.style = e.target.value; edited({ redraw3d: true }); } },
    ...EXTERIOR_STYLES.map(s => h('option', { value: s, selected: (ex.style || 'auto') === s }, s === 'auto' ? 'Auto (match category)' : s.toUpperCase())));
  const roofSel = h('select', { onchange: (e) => { ex.roof = e.target.value; edited({ redraw3d: true }); } },
    ...EXTERIOR_ROOFS.map(r => h('option', { value: r, selected: (ex.roof || 'auto') === r }, r === 'auto' ? 'Auto (style default)' : r.toUpperCase())));
  const floorSel = h('select', { onchange: (e) => { ex.preview_floors = Number(e.target.value); edited({ redraw3d: true }); } },
    ...[1, 2, 3, 4].map(n => h('option', { value: String(n), selected: (ex.preview_floors || 1) === n }, `${n} Floor${n > 1 ? 's' : ''}`)));
  const col = (k, label, defVal) => h('label', {}, label, h('input', { type: 'color', value: ex[k] || defVal, oninput: (e) => { ex[k] = e.target.value.toUpperCase(); edited({ redraw3d: true }); } }));
  const featGrid = h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px' }, ...EXTERIOR_FEATURES.map(f => {
    const on = featSet.has(f);
    return h('button', { type: 'button', class: `btn small ${on ? 'primary' : ''}`, style: 'font-size:11.5px;padding:4px 8px', onclick: () => {
      if (featSet.has(f)) featSet.delete(f); else featSet.add(f);
      ex.features = [...featSet];
      edited({ redraw3d: true }); paintExterior();
    } }, `${on ? '✓ ' : '+ '}${f.replace(/_/g, ' ')}`);
  }));
  fill(sideBody,
    h('p', { class: 'muted', style: 'margin:0;font-size:12.5px' }, 'Customize how your building looks from the street and world map.'),
    h('label', {}, 'Building Style', styleSel),
    h('div', { class: 'two' }, h('label', {}, 'Roof Style', roofSel), h('label', {}, 'Floors', floorSel)),
    h('div', { class: 'two' }, col('facade_color', 'Facade Color', content.room.theme?.walls || '#F3EEE2'), col('trim_color', 'Trim Color', content.room.theme?.accent || '#5DBB63'), col('awning_color', 'Awning Color', content.room.theme?.accent || '#5DBB63'), col('glow_color', 'Neon Glow', content.room.theme?.screen || '#72C6BD')),
    h('h3', { style: 'margin:6px 0 2px' }, 'Exterior Features & Props'),
    featGrid);
}

function paintObject() {
  const o = byId(selected);
  if (!o) {
    const n = objs().length;
    return fill(sideBody, h('p', { class: 'muted' }, tool ? `Placing: ${def(tool.type).label}. Click a cell${isWall(tool.type) ? ' on a wall (left half = west wall, right half = north wall)' : ''}. Press R to rotate, Esc to stop.` : 'Select an object on the grid to edit it, or pick one from the palette.'),
      h('p', { class: 'counter' }, `${n} / 40 objects · ${objs().filter(x => x.type === 'mainframe').length} mainframe`));
  }
  const d = def(o.type);
  const set = (k, v, redraw = false) => { if (v === '' || v == null) delete o[k]; else o[k] = v; edited({ redraw3d: redraw }); };
  const interSel = h('select', { onchange: (e) => { o.interaction = e.target.value; if (o.interaction !== 'open_link') delete o.url; if (o.interaction !== 'show_text') delete o.text; edited({ redraw3d: true }); paintObject(); } },
    ...INTERACTIONS.filter(i => o.type === 'mainframe' ? i === 'open_profile' : i !== 'open_profile').map(i => h('option', { value: i, selected: (o.interaction || 'none') === i }, i.replace('_', ' '))));
  fill(sideBody,
    h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', {}, d.label), h('span', { class: 'tag' }, o.id)),
    h('p', { class: 'muted', style: 'margin:0' }, d.layer === 'wall' ? `${o.wall} wall · position ${o.wall === 'north' ? o.x : o.y}` : `cell ${o.x}, ${o.y} · ${dims(o).join(' × ')} · facing ${({ 0: 'south', 90: 'west', 180: 'north', 270: 'east' })[o.rotation || 0]}`),
    h('div', { class: 'row' }, d.layer !== 'wall' ? h('button', { class: 'btn small', onclick: rotateSel }, '⟳ Rotate') : null, h('button', { class: 'btn small danger', onclick: deleteSel }, '✕ Delete')),
    h('div', { class: 'two' },
      h('label', {}, 'Colour', h('input', { type: 'color', value: o.color || '#4FC9B8', oninput: (e) => set('color', e.target.value.toUpperCase(), true) })),
      h('label', {}, ' ', h('button', { class: 'btn small', onclick: () => { delete o.color; edited({ redraw3d: true }); paintObject(); } }, 'Theme colour'))),
    field('Label (shown on hover)', o.label, (v) => set('label', v, true), { max: 40 }),
    h('label', {}, 'When a visitor taps it', interSel),
    o.interaction === 'open_link' ? field('Link URL', o.url, (v) => set('url', v), { type: 'url', placeholder: 'https://…' }) : null,
    o.interaction === 'show_text' ? field('Text', o.text, (v) => set('text', v), { area: true, max: 400 }) : null);
}

function paintProfile() {
  const p = content.profile;
  const f = (label, path, opts) => field(label, path.split('.').reduce((o, k) => o?.[k], p), (v) => {
    setPath(p, path, v);
    if (path === 'primary_link.url' && v && !p.primary_link?.label) setPath(p, 'primary_link.label', 'Visit site');
    if (path === 'contact.url' && v && !p.contact?.label) setPath(p, 'contact.label', 'Contact');
    if (path.startsWith('metric.')) cleanEmpty(p, 'metric');
    if (path.startsWith('primary_link.')) cleanEmpty(p, 'primary_link');
    if (path.startsWith('contact.')) cleanEmpty(p, 'contact');
    edited();
  }, opts);
  const listBox = (key, max, blank, render) => {
    const arr = (p[key] ||= []);
    const box = h('div', { class: 'stack', style: 'gap:8px' });
    const paint = () => fill(box, ...arr.map((it, i) => h('div', { class: 'listrow' }, h('button', { class: 'btn small x', 'aria-label': 'Remove', onclick: () => { arr.splice(i, 1); edited(); paint(); } }, '✕'), ...render(it))),
      arr.length < max ? h('button', { class: 'btn small', onclick: () => { arr.push({ ...blank }); edited(); paint(); } }, `+ Add`) : null);
    paint(); return box;
  };
  const sub = (it, k, label, opts) => field(label, it[k], (v) => { if (v === '') delete it[k]; else it[k] = v; edited(); }, opts);
  fill(sideBody,
    f('Business name *', 'name', { max: 48 }),
    f('Tagline * (one line)', 'tagline', { max: 120 }),
    f('Headline', 'headline', { max: 120 }),
    h('div', { class: 'two' }, f('Category', 'category', { max: 40 }), f('Location', 'location', { max: 80 })),
    f('Story * (who you are, what you make)', 'story', { area: true, max: 1500 }),
    f('Who it is for', 'audience', { max: 300 }),
    f('Problem you solve', 'problem', { max: 300 }),
    f('Price', 'price', { max: 120 }),
    h('h3', {}, 'Primary link *'), h('div', { class: 'two' }, f('Label', 'primary_link.label', { max: 40, placeholder: 'Visit site' }), f('URL', 'primary_link.url', { type: 'url', placeholder: 'https://…' })),
    h('h3', {}, 'Contact'), h('div', { class: 'two' }, f('Label', 'contact.label', { max: 40 }), f('URL or mailto:', 'contact.url', { placeholder: 'mailto:…' })),
    h('h3', {}, 'Metric (must be dated, real numbers only)'), h('div', { class: 'three' }, f('Label', 'metric.label', { max: 40 }), f('Value', 'metric.value', { max: 40 }), f('As of', 'metric.as_of', { type: 'date' })),
    h('h3', {}, 'Featured work (up to 6)'),
    listBox('featured', 6, { title: '' }, (it) => [sub(it, 'title', 'Title', { max: 60 }), sub(it, 'description', 'Description', { max: 200 }), sub(it, 'url', 'URL', { type: 'url' })]),
    h('h3', {}, 'Updates (up to 10)'),
    listBox('updates', 10, { date: new Date().toISOString().slice(0, 10), text: '' }, (it) => [sub(it, 'date', 'Date', { type: 'date' }), sub(it, 'text', 'Text', { max: 280, area: true })]));
}

function paintLook() {
  const t = content.room.theme;
  const col = (k, label) => h('label', {}, label, h('input', { type: 'color', value: t[k] || '#FFFFFF', oninput: (e) => { t[k] = e.target.value.toUpperCase(); edited({ redraw3d: true }); paintPalette(); } }));
  const LOOKS = [
    ['Warm Cream', { floor: '#EFE6D2', walls: '#F7F3EA', accent: '#4FC9B8', sign: '#F2C06B', screen: '#72C6BD' }],
    ['Cyber Slate', { floor: '#242A36', walls: '#323A4A', accent: '#5CE1E6', sign: '#F2C06B', screen: '#7EE04A' }],
    ['Lavender Studio', { floor: '#E9E6F5', walls: '#F7F5FB', accent: '#7A5AE0', sign: '#B9A7F2', screen: '#72C6BD' }],
    ['Mint Loft', { floor: '#C9935F', walls: '#E8FAF4', accent: '#2FA394', sign: '#5DBB63', screen: '#72C6BD' }],
    ['Sunset Neon', { floor: '#2B2238', walls: '#3D2E50', accent: '#FF5A8A', sign: '#F2C06B', screen: '#5CE1E6' }],
  ];
  fill(sideBody,
    h('h3', { style: 'margin:0 0 4px' }, 'Quick Material Themes'),
    h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px' }, ...LOOKS.map(([lbl, pal]) => h('button', { type: 'button', class: 'btn small', style: 'font-size:11.5px;padding:4px 8px', onclick: () => { snapshot(); content.room.theme = { ...pal }; edited({ redraw3d: true }); paintPalette(); paintLook(); } }, h('span', { style: `display:inline-block;width:10px;height:10px;border-radius:3px;background:${pal.accent};margin-right:4px;border:1px solid #1F2630` }), lbl))),
    h('div', { class: 'two' }, col('floor', 'Floor'), col('walls', 'Walls'), col('accent', 'Accent'), col('sign', 'Sign'), col('screen', 'Screens')),
    field('Sign text (max 24)', content.room.sign_text, (v) => { if (v) content.room.sign_text = v; else delete content.room.sign_text; edited({ redraw3d: true }); }, { max: 24 }),
    h('p', { class: 'muted' }, 'Style guide: use the brand colour as an accent, not on every surface. Light comes from the upper left.'));
}

function paintIssues() {
  const base = validateRoom(content);
  const sub = validateRoom(content, { forSubmit: true });
  const forSubmitOnly = sub.errors.filter(e => !base.errors.includes(e));
  fill(issuesEl,
    base.errors.length ? [h('b', { class: 'error' }, `✗ ${base.errors.length} problem${base.errors.length > 1 ? 's block' : ' blocks'} saving`), h('ul', {}, ...base.errors.slice(0, 8).map(e => h('li', { class: 'error' }, e)))] : h('b', { class: 'ok' }, '✓ Valid draft'),
    forSubmitOnly.length ? [h('p', { style: 'margin:10px 0 0' }, h('b', {}, 'Needed before you can submit:')), h('ul', {}, ...forSubmitOnly.map(e => h('li', {}, e.replace('profile.', 'Profile → ').replace('room.objects', 'Objects'))))] : (!base.errors.length ? h('p', { class: 'ok', style: 'margin:6px 0 0' }, 'Ready to submit for review.') : null));
}

function paintStatus() {
  const v = roomInfo?.latest;
  fill(statusEl,
    roomInfo ? h('span', {}, h('b', {}, roomInfo.name), ` · v${v?.number ?? '?'} `, h('span', { class: `pill-status`, style: `color:${({ draft: '#8A6A1F', submitted: '#2D64B5', approved: '#2F7D35', rejected: '#B4262B' })[v?.status] || '#6A7581'}` }, v?.status || 'new')) : h('span', { class: 'muted' }, 'New room · not saved'),
    dirty() ? h('span', { style: 'color:#B07F1B;font-weight:700' }, ' · unsaved') : null);
}

function schedule3d() { clearTimeout(previewTimer); previewTimer = setTimeout(() => { try { preview3d?.update(content); } catch (e) { console.warn(e); } }, 120); }

let paletteTool = null;
function render() { if ((tool?.type ?? null) !== paletteTool) { paletteTool = tool?.type ?? null; paintPalette(); } draw(); paintSide(); paintIssues(); paintStatus(); persistLocalDraft(); schedule3d(); lastSnap = JSON.stringify(content); }

// ------------------------------------------------------------------ save / submit
async function save() {
  if (!content.profile?.name?.trim()) {
    content.profile.name = `${me.user.display_name || me.user.username}'s Studio`.slice(0, 48);
  }
  if (content.profile?.primary_link?.url && !content.profile.primary_link.label) {
    content.profile.primary_link.label = 'Visit site';
  }
  const { ok, errors } = validateRoom(content);
  if (!ok) {
    if (errors[0]?.startsWith('profile')) { tab = 'profile'; paintSide(); }
    toast(`Fix first: ${errors[0]}`);
    return false;
  }
  persistLocalDraft();
  try {
    let r;
    if (!roomInfo) { r = await post('/api/rooms', { content }); }
    else r = await put(`/api/rooms/${roomInfo.room_id}`, { content, replace: true });
    const rooms = await get('/api/rooms/mine'); roomInfo = rooms[0];
    const v = await get(`/api/rooms/${roomInfo.room_id}/version`); roomInfo.latest = v.version;
    saved = JSON.stringify(content);
    clearLocalDraft();
    toast(`Saved private draft v${r.version} on server ✓`);
    paintSide(); paintIssues(); paintStatus(); paintGateBanner();
    if (worldLinkEl && roomInfo?.slug) { worldLinkEl.href = `/?skip=1&focus=${encodeURIComponent(roomInfo.slug)}`; worldLinkEl.classList.remove('hidden'); }
    return true;
  } catch (x) {
    if (x.status === 401) { toast('Session expired — your room edits are saved locally. Please sign in again.'); setTimeout(() => { location.href = '/account'; }, 1200); }
    else if (x.status === 402 || x.status === 403) { paintGateBanner(); toast(`${x.message} Saved locally so nothing is lost.`, 5500); }
    else toast(errText(x), 5000);
    return false;
  }
}
async function submit() {
  if (!content.profile?.name?.trim()) content.profile.name = `${me.user.display_name || me.user.username}'s Studio`.slice(0, 48);
  const s = validateRoom(content, { forSubmit: true });
  if (!s.ok) { tab = s.errors.some(e => e.startsWith('profile')) ? 'profile' : 'object'; paintSide(); paintIssues(); toast(`Fill before review: ${s.errors[0]}`, 4500); return; }
  if (!dirty() && roomInfo?.latest?.status === 'submitted') { toast('Submitted! Open "View in World" to walk into your building right now.'); return; }
  if ((dirty() || !roomInfo || roomInfo.latest?.status !== 'draft') && !(await save())) return;
  try {
    await post(`/api/rooms/${roomInfo.room_id}/submit`);
    const v = await get(`/api/rooms/${roomInfo.room_id}/version`); roomInfo.latest = v.version;
    paintStatus();
    if (worldLinkEl && roomInfo?.slug) { worldLinkEl.href = `/?skip=1&focus=${encodeURIComponent(roomInfo.slug)}`; worldLinkEl.classList.remove('hidden'); }
    toast('Submitted & ready in your World preview! Click "🌍 View in World" to visit it now.', 6500);
  } catch (x) { toast(errText(x), 5000); }
}

boot().catch(e => { console.error(e); fill(app, h('p', { class: 'page error' }, errText(e))); });
