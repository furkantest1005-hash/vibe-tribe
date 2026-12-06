// Admin review: queue → desktop / mobile / 3D / PNG previews → approve (with map placement) or reject with feedback.
import { get, post, toast, errText, h, $, fill } from './api.js';
import { renderProfile } from './profile.js';
import { mountRoomPreview } from './room3d.js';
import { validateRoom } from '/shared/validate.mjs';

const app = $('#app');
let data = { queue: [], free_cells: [] }, world = null, current = null, view = 'desktop', compare = false, place = null, live3d = null;

async function boot() {
  const me = await get('/api/me');
  if (!me.user) return fill(app, h('div', { class: 'card narrow' }, h('h1', { class: 'serif' }, 'Admins only'), h('a', { class: 'btn primary', href: '/account' }, 'Sign in')));
  if (me.user.role !== 'admin') return fill(app, h('div', { class: 'card narrow' }, h('h1', { class: 'serif' }, 'Admins only'), h('p', { class: 'muted' }, `Signed in as ${me.user.username}, who is not an admin.`)));
  await reload();
}

async function reload(keepId) {
  [data, world] = await Promise.all([get('/api/admin/queue'), get('/api/world')]);
  current = data.queue.find(q => q.version_id === keepId) || data.queue[0] || null;
  place = data.free_cells[0] || null;
  paint();
}

function paint() {
  stop3d();
  const queueEl = h('nav', { class: 'queue', 'aria-label': 'Review queue' },
    h('p', { class: 'kicker' }, `Review queue · ${data.queue.length}`),
    ...(data.queue.length ? data.queue.map(q => h('button', { class: 'qi', 'aria-current': String(q === current), onclick: () => { current = q; view = 'desktop'; compare = false; paint(); } },
      h('b', {}, q.name), h('span', { class: 'muted' }, `@${q.owner || 'seed'} · v${q.number} · ${q.source.replace('_', ' ')}`),
      h('span', { class: 'row', style: 'gap:6px' }, q.is_revision ? h('span', { class: 'tag gold' }, `Revision of live v${q.live.number}`) : h('span', { class: 'tag mint' }, 'New room'), q.image ? h('span', { class: 'tag' }, 'PNG') : null),
      h('span', { class: 'muted', style: 'font-size:12px' }, `Submitted ${fmt(q.submitted_at)}`))) : [h('p', { class: 'muted' }, 'Nothing waiting. New submissions show up here.')]));
  fill(app,
    h('div', { class: 'adm' }, queueEl, h('main', {}, current ? detail(current) : h('div', { class: 'card' }, h('h2', {}, 'All caught up'), h('p', { class: 'muted' }, 'When a member submits a room or an edit, it lands here. Visitors keep seeing the approved version until you approve the new one.')))),
    h('div', { class: 'lower' }, roomsCard(), activityCard()));
}

function detail(q) {
  const check = validateRoom(q.content, { forSubmit: true });
  const stage = h('div', { class: 'stage' });
  const views = [['desktop', 'Desktop profile'], ['mobile', 'Mobile profile'], ['3d', '3D room'], ...(q.image ? [['png', 'Uploaded PNG']] : [])];
  const viewBtns = h('div', { class: 'views' },
    ...views.map(([id, label]) => h('button', { class: 'btn small', 'aria-pressed': String(view === id), onclick: () => { view = id; paint(); } }, label)),
    q.is_revision && view !== '3d' && view !== 'png' ? h('button', { class: 'btn small', 'aria-pressed': String(compare), onclick: () => { compare = !compare; paint(); } }, compare ? 'Hide live version' : `Compare with live v${q.live.number}`) : null);
  const asProfile = (content, image, version) => ({ slug: q.slug, name: content.profile.name, content, image, version, votes: null, sample: false });
  const prof = (content, image, version) => renderProfile(asProfile(content, image, version), { preview: true, staticArt: true });
  const frame = (content, image, version) => view === 'mobile' ? h('div', { class: 'frame-phone' }, prof(content, image, version)) : h('div', { class: 'frame-desk' }, prof(content, image, version));
  if (view === 'desktop' || view === 'mobile') {
    if (compare && q.live) fill(stage, h('div', { class: 'cmp' }, h('div', {}, h('p', { class: 'kicker' }, `Submitted v${q.number}`), frame(q.content, q.image, q.number)), h('div', {}, h('p', { class: 'kicker' }, `Live now: v${q.live.number}`), frame(q.live.content, q.live.image, q.live.number))));
    else fill(stage, frame(q.content, q.image, q.number));
  } else if (view === '3d') {
    const box = h('div', { class: 'frame-3d' });
    fill(stage, box, h('p', { class: 'muted', style: 'margin:8px 0 0' }, 'Web (three.js) render of the submitted room JSON, same camera as the builder. Drag to orbit, scroll to zoom. This is not the Unreal render.'));
    requestAnimationFrame(() => { try { live3d = mountRoomPreview(box, q.content, { interactive: true }); } catch (e) { box.append(h('p', { class: 'error', style: 'padding:20px' }, 'WebGL is unavailable in this browser.')); } });
  } else if (view === 'png') {
    const overlay = h('img', { src: '/api/v1/template/overlay.png', alt: '', style: 'opacity:.7' });
    const r = q.image.report || {};
    fill(stage, h('div', { class: 'frame-png checker' }, h('img', { src: q.image.url, alt: `${q.name} PNG` }), overlay),
      h('div', { class: 'row', style: 'justify-content:center;margin-top:10px' }, h('label', { class: 'row', style: 'text-transform:none' }, h('input', { type: 'checkbox', checked: true, style: 'width:auto', onchange: (e) => { overlay.style.display = e.target.checked ? '' : 'none'; } }), 'Show template overlay'),
        h('span', { class: 'muted' }, `${q.image.width}×${q.image.height} · ${(q.image.bytes / 1024).toFixed(0)} KB · ${r.transparent_pct ?? '?'}% transparent · sha256 ${q.image.sha256.slice(0, 12)}…`)));
  }

  // decision panel
  const fb = h('textarea', { placeholder: 'Feedback for the owner. Required when you send it back. Shown on their account page.', rows: 4, maxlength: 2000 });
  const needsPlace = !world.rooms.some(r => r.slug === q.slug);
  const approve = async () => {
    if (!check.ok && !confirm(`This version has ${check.errors.length} validation problem(s). Approve anyway?`)) return;
    try {
      const r = await post(`/api/admin/versions/${q.version_id}/decision`, { decision: 'approved', feedback: fb.value || undefined, ...(needsPlace && place ? { gx: place.gx, gy: place.gy } : {}) });
      toast(r.location ? `Approved · placed at (${r.location.gx}, ${r.location.gy})` : `Approved v${q.number} · the live room is updated`); reload();
    } catch (x) { toast(errText(x), 5000); }
  };
  const reject = async () => {
    if (!fb.value.trim()) { fb.focus(); return toast('Write what the owner should change'); }
    try { await post(`/api/admin/versions/${q.version_id}/decision`, { decision: 'rejected', feedback: fb.value.trim() }); toast('Sent back with feedback'); reload(); }
    catch (x) { toast(errText(x), 5000); }
  };
  return h('section', { class: 'card' },
    h('div', { class: 'row', style: 'justify-content:space-between' },
      h('div', {}, h('p', { class: 'kicker' }, q.is_revision ? 'Edit to a live room' : 'New room'), h('h1', { class: 'serif', style: 'margin:0' }, `${q.name} · v${q.number}`),
        h('p', { class: 'muted', style: 'margin:6px 0 0' }, `by ${q.owner_name || q.owner || 'seed'} · via ${q.source.replace('_', ' ')} · submitted ${fmt(q.submitted_at)} · /vibe/p/${q.slug}`))),
    viewBtns, stage,
    h('div', { class: 'decide' },
      h('div', { class: 'stack' },
        h('div', {}, h('b', { class: check.ok ? 'ok' : 'error' }, check.ok ? '✓ Passes the room rules' : `✗ ${check.errors.length} rule problem(s)`), check.ok ? null : h('ul', { class: 'chk' }, ...check.errors.map(e => h('li', { class: 'error' }, e)))),
        q.image?.report?.warnings?.length ? h('div', {}, h('b', {}, 'PNG warnings'), h('ul', { class: 'chk' }, ...q.image.report.warnings.map(w => h('li', {}, w)))) : null,
        h('label', {}, 'Feedback', fb),
        h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: approve }, needsPlace ? 'Approve & place on map' : 'Approve edit'), h('button', { class: 'btn danger', onclick: reject }, 'Send back')),
        q.history.length ? h('div', { class: 'hist' }, h('p', { class: 'kicker', style: 'margin-top:8px' }, 'Earlier versions'), ...q.history.map(x => h('div', {}, h('b', {}, `v${x.number}`), ` · ${x.status}`, x.decision ? ` · ${x.decision}` : '', x.feedback ? h('span', { class: 'muted' }, ` · “${x.feedback}”`) : null))) : null),
      needsPlace ? placement() : h('div', { class: 'muted' }, h('p', { class: 'kicker' }, 'Map spot'), `Already on the map. Approving swaps in v${q.number}; the spot stays the same.`)));
}

/** Mini map of the world grid: plaza, existing rooms, and the free edge cells a new room may attach to. */
function placement() {
  const cells = [...world.plaza.map(c => ({ ...c, k: 'plaza' })), ...world.rooms.map(r => ({ gx: r.gx, gy: r.gy, k: 'room', name: r.name })), ...data.free_cells.map(c => ({ ...c, k: 'free' }))];
  const xs = cells.map(c => c.gx), ys = cells.map(c => c.gy);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const grid = h('div', { class: 'minimap', style: `grid-template-columns: repeat(${x1 - x0 + 1}, 26px)` });
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const c = cells.find(c => c.gx === x && c.gy === y);
    if (!c) grid.append(h('span'));
    else if (c.k === 'free') grid.append(h('button', { class: 'free', title: `Free cell (${x}, ${y})`, 'aria-pressed': String(place?.gx === x && place?.gy === y), onclick: () => { place = c; paint(); } }));
    else grid.append(h('span', { class: c.k, title: c.name || 'Plaza' }, c.k === 'plaza' ? '★' : (c.name || '?')[0]));
  }
  return h('div', {}, h('p', { class: 'kicker' }, 'Place on the map'), grid,
    h('p', { class: 'muted', style: 'font-size:13px' }, place ? `Selected (${place.gx}, ${place.gy}). Dashed cells touch the plaza or an approved room; the first one is closest to the centre.` : 'No free cell.'));
}

function roomsCard() {
  const rows = [...world.rooms].sort((a, b) => b.votes.net - a.votes.net);
  return h('section', { class: 'card' }, h('h2', {}, 'Live rooms & vote baselines'),
    h('p', { class: 'muted' }, 'A baseline is an admin-set starting count for imported or sample rooms. Member votes add on top. Seed rooms start at 0: no invented numbers.'),
    h('table', { class: 'list' }, h('tr', {}, h('th', {}, 'Room'), h('th', {}, 'Cell'), h('th', {}, 'Net'), h('th', {}, 'Tiles'), h('th', {}, 'Baseline')),
      ...rows.map(r => {
        const inp = h('input', { type: 'number', value: r.votes.baseline, min: -1000, max: 1000 });
        return h('tr', {}, h('td', {}, h('a', { href: `/vibe/p/${r.slug}` }, r.name), r.sample ? h('span', { class: 'muted' }, ' · sample') : null), h('td', { class: 'mono' }, `${r.gx},${r.gy}`), h('td', {}, `${r.votes.net} (+${r.votes.up}/−${r.votes.down})`), h('td', {}, r.votes.tiles),
          h('td', { class: 'baseline' }, h('div', { class: 'row', style: 'gap:6px;flex-wrap:nowrap' }, inp, h('button', { class: 'btn small', onclick: async () => { try { await post(`/api/admin/rooms/${r.slug}/baseline`, { net: Number(inp.value) }); toast('Baseline saved'); reload(current?.version_id); } catch (x) { toast(errText(x)); } } }, 'Set'))));
      })));
}

function activityCard() {
  const box = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  get('/api/admin/activity').then(rows => fill(box, h('table', { class: 'list' }, h('tr', {}, h('th', {}, 'When'), h('th', {}, 'Who'), h('th', {}, 'Via'), h('th', {}, 'What')),
    ...rows.map(a => h('tr', {}, h('td', { class: 'mono', style: 'white-space:nowrap' }, fmt(a.created_at)), h('td', {}, a.username || '—'), h('td', {}, a.actor), h('td', {}, h('b', {}, a.action), ' ', h('span', { class: 'muted mono', style: 'font-size:11px' }, short(a.detail)))))))).catch(e => fill(box, h('p', { class: 'error' }, errText(e))));
  return h('section', { class: 'card' }, h('h2', {}, 'Activity log'), box);
}

function stop3d() { try { live3d?.dispose(); } catch {} live3d = null; }
const fmt = (s) => s ? s.replace('T', ' ').slice(0, 16) : '—';
const short = (s) => { if (!s) return ''; return s.length > 90 ? `${s.slice(0, 90)}…` : s; };

boot().catch(e => { console.error(e); fill(app, h('p', { class: 'page error' }, errText(e))); });
