import { get, post, put, del, api, toast, errText, h, $, copy, fill } from './api.js';
import { avatarSvg, OUTFIT_OPTIONS, DEFAULT_OUTFIT, SKIN_TONES } from './avatar.js';

const app = $('#app');
let me = null;
let routeTab = sessionStorage.getItem('vt.routeTab') || 'mcp';

async function load() {
  me = await get('/api/me');
  $('#logout').classList.toggle('hidden', !me.user);
  $('#nav-admin').classList.toggle('hidden', me.user?.role !== 'admin');
  render();
}
function handleErr(x, fallback) {
  if (x?.status === 401) {
    toast('Session expired — please sign in again');
    load().catch(() => {});
    return;
  }
  toast(fallback ? fallback(x) : errText(x), fallback ? 6000 : 2600);
}
$('#logout').onclick = async () => { await post('/api/auth/logout'); location.reload(); };

// Check session validity & whether an agent just connected every 3 s while the tab is visible.
setInterval(async () => {
  if (document.hidden || !me?.user) return;
  try {
    const fresh = await get('/api/me');
    if (!fresh.user) { me = fresh; toast('Session expired — please sign in again'); render(); return; }
    if (me.eligibility?.can_build && !me.eligibility.connected && fresh.eligibility?.connected) {
      me = fresh; toast('Agent connected: all three build routes are unlocked'); render();
    }
  } catch { /* offline: try again next tick */ }
}, 3000);

function render() {
  if (!me.user) return renderAuth();
  const e = me.eligibility, room = me.rooms[0];
  fill(app, 
    h('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:18px' },
      h('div', {}, h('p', { class: 'kicker' }, 'Your account'), h('h1', { class: 'serif', style: 'font-size:34px;margin:0' }, `Hi, ${me.user.display_name}`)),
      h('div', { class: 'row' }, room?.public_url ? h('a', { class: 'btn', href: room.public_url }, 'View my public room') : null)),
    h('div', { class: 'grid2' },
      h('section', { class: 'card' }, h('h2', {}, 'Open your room'), h('div', { class: 'steps' },
        stepMembership(e), stepPayment(e), stepConnect(e), stepBuild(e, room))),
      h('div', { class: 'stack', style: 'gap:20px;align-content:start' },
        sectionStatus(room), sectionAvatar(), sectionNotifications())));
}

// ---------------- auth ----------------
function renderAuth() {
  let mode = 'login';
  const err = h('p', { class: 'error' });
  const form = h('form', { class: 'stack' });
  const paint = () => {
    fill(form, 
      mode === 'register' ? h('label', {}, 'Display name', h('input', { name: 'display_name', required: true, maxlength: 40 })) : null,
      mode === 'register' ? h('label', {}, 'Username', h('input', { name: 'username', required: true, pattern: '[A-Za-z0-9_.-]{3,24}', autocomplete: 'username' })) : null,
      h('label', {}, mode === 'register' ? 'Email' : 'Username or email', h('input', { name: mode === 'register' ? 'email' : 'login', required: true, autocomplete: mode === 'register' ? 'email' : 'username' })),
      h('label', {}, 'Password', h('input', { name: 'password', type: 'password', required: true, minlength: mode === 'register' ? 8 : 1, autocomplete: mode === 'register' ? 'new-password' : 'current-password' })),
      err,
      h('button', { class: 'btn primary' }, mode === 'register' ? 'Create account' : 'Sign in'),
      h('p', { class: 'muted' }, mode === 'register' ? 'Already a member? ' : 'New here? ', h('a', { href: '#', onclick: (ev) => { ev.preventDefault(); mode = mode === 'login' ? 'register' : 'login'; err.textContent = ''; paint(); } }, mode === 'register' ? 'Sign in' : 'Create an account')));
  };
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const body = Object.fromEntries(new FormData(form));
    try { await post(mode === 'register' ? '/api/auth/register' : '/api/auth/login', body); await load(); }
    catch (e) { err.textContent = errText(e); }
  };
  paint();
  fill(app, h('div', { class: 'card narrow' }, h('p', { class: 'kicker' }, 'Vibe Tribe'), h('h1', { class: 'serif' }, 'Can I show you my project?'), h('p', { class: 'muted' }, 'Sign in to open a room, connect your AI agent and vote for your neighbours.'), form));
}

// ---------------- steps ----------------
function stepMembership(e) {
  return h('div', { class: `step ${e.member ? 'done' : ''}` }, h('h3', {}, 'Become a member'),
    e.member ? h('p', { class: 'ok' }, `Member since ${e.membership.started_at.slice(0, 10)}`)
      : h('div', {}, h('p', { class: 'muted' }, 'Members can open a room, vote and sign guestbooks.'), h('button', { class: 'btn primary', onclick: async () => { try { await post('/api/membership/join'); toast('Welcome to the tribe!'); load(); } catch (x) { handleErr(x); } } }, 'Join Vibe Tribe')));
}

function stepPayment(e) {
  const locked = !e.member;
  return h('div', { class: `step ${e.paid ? 'done' : ''} ${locked ? 'locked' : ''}` }, h('h3', {}, 'One-time $10 listing'),
    e.paid ? h('p', { class: 'ok' }, `Paid (simulated) · ref ${e.payment.reference}`)
      : h('div', {},
        h('p', { class: 'muted' }, 'Demo checkout: no card details are collected and no money moves. This records a simulated $10.00 USD listing payment on your account.'),
        h('div', { class: 'row', style: 'background:#fff;border:2px solid var(--ink);border-radius:8px;padding:10px 12px;justify-content:space-between;margin-bottom:10px' }, h('span', {}, 'Room listing (one-time)'), h('b', {}, '$10.00')),
        h('button', { class: 'btn gold', disabled: locked, onclick: async () => { try { await post('/api/payments/listing', { confirm: true }); toast('Listing paid (simulated)'); load(); } catch (x) { handleErr(x); } } }, 'Pay $10 (simulation)')));
}

function stepConnect(e) {
  const locked = !e.can_build;
  const tabs = h('div', { class: 'route-tabs', role: 'tablist' });
  const body = h('div');
  const paint = () => {
    fill(tabs, ...[['mcp', 'MCP server'], ['key', 'API key']].map(([id, label]) => h('button', { class: 'btn small', role: 'tab', 'aria-selected': String(routeTab === id), onclick: () => { routeTab = id; sessionStorage.setItem('vt.routeTab', id); paint(); } }, label)));
    fill(body, routeTab === 'mcp' ? mcpPanel() : keyPanel());
  };
  paint();
  const toolSummary = h('details', { style: 'margin-top:10px;background:#fff;border:2px solid var(--ink);border-radius:8px;padding:8px 10px' },
    h('summary', { style: 'cursor:pointer;font-weight:700' }, '✨ 40 MCP & API-Key AI tools unlocked automatically (World, Cities, Exteriors & Rooms)'));
  get('/api/mcp/tools').then(d => {
    const list = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:4px 10px;margin-top:8px;font-size:12px' },
      ...(d.tools || []).map(t => h('div', { title: t.description }, h('code', {}, t.name))));
    toolSummary.append(list);
  }).catch(() => {});
  return h('div', { class: `step ${e.connected ? 'done' : ''} ${locked ? 'locked' : ''}` }, h('h3', {}, 'Connect your AI agent (40 Tools)'),
    h('p', { class: 'muted' }, 'Connect via MCP or API Key to unlock all 3 build routes + 40 live AI tools for rooms, building exteriors, cities, props, NPCs & events.'),
    e.connections.length
      ? h('ul', {}, ...e.connections.map(c => h('li', {}, h('b', {}, c.method === 'mcp' ? `MCP · ${c.agent_name || 'agent'}` : 'API key'), h('span', { class: 'muted' }, ` · last seen ${c.last_seen_at.replace('T', ' ').slice(0, 16)}`))))
      : h('div', { class: 'row', style: 'margin:6px 0 10px' }, h('span', { class: 'pill-status', style: 'color:#B07F1B' }, 'Waiting for your agent’s first call'), h('button', { class: 'btn small', disabled: locked, onclick: () => load().catch(() => {}) }, 'Check status')),
    tabs, body, toolSummary);
}

function mcpPanel() {
  const url = me.mcp_url;
  const snip = (title, text) => h('div', { style: 'margin-top:10px' }, h('b', {}, title), h('div', { class: 'snippet' }, text, h('button', { class: 'btn small', onclick: () => copy(text) }, 'Copy')));
  return h('div', {},
    h('p', {}, 'Server URL'), h('div', { class: 'keybox' }, h('span', { style: 'flex:1' }, url), h('button', { class: 'btn small', onclick: () => copy(url) }, 'Copy')),
    h('p', { class: 'muted', style: 'margin-top:10px' }, 'Add it to your agent. A browser tab opens so you can link your Vibe Tribe account (OAuth). Then ask: “Build my Vibe Tribe room.”'),
    snip('Claude Code', `claude mcp add --transport http vibetribe ${url}`),
    snip('OpenAI Codex (~/.codex/config.toml)', `[mcp_servers.vibetribe]\nurl = "${url}"`),
    snip('Gemini CLI (~/.gemini/settings.json)', `{ "mcpServers": { "vibetribe": { "httpUrl": "${url}" } } }`),
    h('p', { class: 'muted', style: 'margin-top:10px' }, 'No OAuth support in your agent? Send an API key as the header “Authorization: Bearer vt_key_…”.'));
}

function keyPanel() {
  const out = h('div');
  const list = h('table', { class: 'list' });
  const paintList = () => fill(list, h('tr', {}, h('th', {}, 'Label'), h('th', {}, 'Key'), h('th', {}, 'Last used'), h('th', {})),
    ...me.api_keys.map(k => h('tr', {}, h('td', {}, k.label), h('td', { class: 'mono' }, `${k.prefix}…`), h('td', {}, k.revoked_at ? h('span', { class: 'muted' }, 'revoked') : (k.last_used_at ? k.last_used_at.replace('T', ' ').slice(0, 16) : 'never')),
      h('td', {}, k.revoked_at ? null : h('button', { class: 'btn small danger', onclick: async () => { if (!confirm(`Revoke "${k.label}"? Agents using it stop working immediately.`)) return; try { await del(`/api/keys/${k.id}`); toast('Key revoked'); load(); } catch (x) { handleErr(x); } } }, 'Revoke')))));
  paintList();
  const label = h('input', { placeholder: 'Label, e.g. “Claude Code on my laptop”', maxlength: 60 });
  return h('div', {},
    h('form', { class: 'row', onsubmit: async (ev) => {
      ev.preventDefault();
      try {
        const r = await post('/api/keys', { label: label.value || 'Agent key' });
        const base = location.origin;
        const testUnlockBtn = h('button', { type: 'button', class: 'btn small gold', style: 'margin-top:8px', onclick: async () => {
          try {
            const res = await fetch('/api/v1/me', { headers: { authorization: `Bearer ${r.key}` } });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            toast('API key verified — Step 4 unlocked!');
            await load();
          } catch (e) { toast(errText(e)); }
        } }, 'Test key & unlock Step 4');
        fill(out, h('p', { class: 'ok' }, 'Copy this key now. It is shown only once.'), h('div', { class: 'keybox' }, h('span', { style: 'flex:1' }, r.key), h('button', { class: 'btn small', onclick: () => copy(r.key) }, 'Copy')),
          testUnlockBtn,
          h('div', { class: 'snippet', style: 'margin-top:10px' }, `curl -H "Authorization: Bearer ${r.key}" ${base}/api/v1/me\n\ncurl -X POST -H "Authorization: Bearer ${r.key}" -H "Content-Type: application/json" \\\n  --data @room.json ${base}/api/v1/rooms`));
        label.value = ''; me = await get('/api/me'); paintList();
      } catch (x) { handleErr(x); }
    } }, h('div', { style: 'flex:1;min-width:200px' }, label), h('button', { class: 'btn primary' }, 'Create key')),
    out, h('div', { style: 'margin-top:12px' }, list),
    h('p', { class: 'muted' }, 'Agent API: GET /api/v1/template · POST /api/v1/rooms · PATCH /api/v1/rooms/:room · POST /api/v1/rooms/:room/submit · POST /api/v1/rooms/:room/image (raw PNG). Limit: 60 requests per minute per key.'));
}

function stepBuild(e, room) {
  const locked = !e.can_build || !e.connected;
  const report = h('div');
  const preview = h('div', { class: 'png-preview checker hidden' });
  const nameIn = h('input', { placeholder: 'Business name (first upload only)', maxlength: 48, value: '' });
  const linkIn = h('input', { placeholder: 'https://your-site.example', type: 'url' });
  let file = null;
  const fileIn = h('input', { type: 'file', accept: 'image/png', class: 'hidden', onchange: () => pick(fileIn.files[0]) });
  const upload = h('button', { class: 'btn primary', disabled: true, onclick: doUpload }, 'Upload as private draft');
  const drop = h('div', { class: 'dropzone', onclick: () => fileIn.click(), ondragover: (ev) => { ev.preventDefault(); drop.classList.add('drag'); }, ondragleave: () => drop.classList.remove('drag'), ondrop: (ev) => { ev.preventDefault(); drop.classList.remove('drag'); pick(ev.dataTransfer.files[0]); } },
    h('b', {}, 'Drop your transparent PNG here'), h('div', { class: 'muted' }, '1024 × 1024 (or 2048 × 2048), alpha channel, ≤ 4 MB'));
  async function pick(f) {
    if (!f) return;
    file = f;
    preview.classList.remove('hidden');
    fill(preview, h('img', { src: URL.createObjectURL(f), alt: 'Your room PNG' }), h('img', { class: 'overlay', src: '/api/v1/template/overlay.png', alt: '' }));
    fill(report, h('p', { class: 'muted' }, 'Checking…'));
    try { const r = await api('POST', '/api/png/check', f, { contentType: 'image/png' }); showReport(r); upload.disabled = !r.ok || locked; }
    catch (x) { fill(report, h('p', { class: 'error' }, errText(x))); }
  }
  function showReport(r) {
    const rep = r.report || {};
    fill(report, 
      h('p', { class: r.ok ? 'ok' : 'error' }, r.ok ? '✓ Passes every check' : '✗ Fix these before uploading'),
      h('ul', { class: 'report' }, ...r.errors.map(x => h('li', { class: 'error' }, x)), ...(r.warnings || []).map(x => h('li', { style: 'color:#8A6A1F' }, `⚠ ${x}`))),
      rep.width ? h('p', { class: 'muted' }, `${rep.width}×${rep.height} · ${(rep.bytes / 1024).toFixed(0)} KB · ${rep.transparent_pct}% transparent · ${(100 - rep.transparent_pct).toFixed(1)}% content`) : null);
  }
  async function doUpload() {
    if (!file) return;
    const q = new URLSearchParams();
    if (!room) { if (!nameIn.value.trim()) return toast('Give your business a name first'); q.set('name', nameIn.value.trim()); if (linkIn.value) q.set('link', linkIn.value); }
    try { const r = await api('POST', `/api/png/upload?${q}`, file, { contentType: 'image/png' }); toast(`Saved as private draft v${r.version}`); load(); }
    catch (x) { if (x.body?.errors) showReport({ ok: false, errors: x.body.errors, warnings: x.body.warnings || [], report: x.body.report }); handleErr(x); }
  }
  return h('div', { class: `step ${room ? 'done' : ''} ${locked ? 'locked' : ''}` }, h('h3', {}, 'Build your room'),
    h('p', { class: 'muted' }, 'Every route creates a private draft. Nothing goes public until an admin approves it.'),
    h('div', { class: 'row', style: 'margin:8px 0 12px' },
      h('a', { class: `btn primary ${locked ? 'disabled' : ''}`, href: locked ? undefined : '/builder', 'aria-disabled': String(locked), onclick: (ev) => { if (locked) { ev.preventDefault(); toast('Complete steps 1–3 above first (or click "Test key & unlock Step 4")'); } } }, room ? '✦ Edit in 3D Room Builder →' : '✦ Open 3D Room Builder →')),
    h('ol', {},
      h('li', {}, h('b', {}, 'Agent (MCP or API key): '), 'ask your agent to build the room. It reads the template and art guidelines itself.'),
      h('li', {}, h('b', {}, 'Web builder: '), h('a', { href: '/builder' }, 'open the room builder'), ' to place furniture on the 12 × 12 grid.'),
      h('li', {}, h('b', {}, 'PDF + image: '), 'download the brief for your agent, then upload the transparent PNG it makes.')),
    h('div', { class: 'row' }, h('a', { class: `btn ${locked ? 'disabled' : ''}`, href: locked ? undefined : '/api/v1/brief.pdf', 'aria-disabled': String(locked), onclick: (ev) => { if (locked) { ev.preventDefault(); toast('Connect an agent first'); } } }, '⬇ Download room brief (PDF)'), h('a', { class: 'btn small', href: '/api/v1/template/overlay.png?fill=1', target: '_blank' }, 'Template PNG')),
    h('div', { class: 'stack', style: 'margin-top:12px' }, room ? null : h('div', { class: 'grid2', style: 'gap:10px' }, nameIn, linkIn), drop, fileIn, preview, report, upload));
}

// ---------------- status ----------------
function sectionStatus(room) {
  if (!room) return h('section', { class: 'card' }, h('h2', {}, 'Review status'), h('p', { class: 'muted' }, 'No room yet. Once your agent (or you) creates a draft it shows up here.'));
  const latest = room.versions[0];
  return h('section', { class: 'card' },
    h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { style: 'margin:0' }, room.name), room.public ? h('span', { class: 'tag mint' }, `Live · v${room.approved_version}`) : h('span', { class: 'tag' }, 'Not public yet')),
    room.location ? h('p', { class: 'muted' }, `Map tile (${room.location.gx}, ${room.location.gy}) · `, h('a', { href: room.public_url }, location.origin + room.public_url), ' ', h('button', { class: 'btn small', onclick: () => copy(location.origin + room.public_url) }, 'Copy')) : null,
    room.latest_feedback?.decision === 'rejected' ? h('div', { style: 'background:#FBE4E4;border:2px solid var(--ink);border-radius:8px;padding:10px;margin:10px 0' }, h('b', {}, 'Admin note: '), room.latest_feedback.feedback) : null,
    h('div', { class: 'versions' }, ...room.versions.map(v => h('div', { class: 'v' },
      h('b', {}, `v${v.number}`),
      h('div', {}, h('span', { class: `pill-status status-${v.status}` }, v.status), h('span', { class: 'muted' }, ` · ${v.source.replace('_', ' ')} · ${v.updated_at.replace('T', ' ').slice(0, 16)}`), v.image ? h('span', { class: 'muted' }, ' · PNG') : null),
      v.status === 'draft' ? h('button', { class: 'btn small primary', onclick: async () => { try { await post(`/api/rooms/${room.room_id}/submit`); toast('Sent to review'); load(); } catch (x) { handleErr(x, err => err.body?.errors?.some(e => e.startsWith('profile')) ? `${errText(err)} Fill these in the room builder (Profile tab).` : errText(err)); } } }, 'Submit for review') : h('span')))),
    latest?.status === 'approved' || latest?.status === 'rejected' ? h('p', { class: 'muted' }, 'Any change opens a new private draft. Visitors keep seeing the approved version until the next approval.') : null,
    h('div', { class: 'row', style: 'margin-top:10px' }, h('a', { class: 'btn small', href: '/builder' }, 'Edit in room builder'), room.public_url ? h('a', { class: 'btn small', href: room.public_url }, 'Open public profile') : null));
}

function sectionAvatar() {
  let o = { ...DEFAULT_OUTFIT, ...(me.character || {}) };
  const pic = h('div', { html: avatarSvg(o) });
  const paint = () => { pic.innerHTML = avatarSvg(o); };
  const sel = (k) => h('label', {}, k, h('select', { onchange: (ev) => { o[k] = ev.target.value; paint(); } }, ...OUTFIT_OPTIONS[k].map(v => h('option', { value: v, selected: o[k] === v }, v))));
  const col = (k, label) => h('label', {}, label, h('input', { type: 'color', value: o[k], oninput: (ev) => { o[k] = ev.target.value; paint(); } }));
  const skin = h('label', {}, 'skin', h('div', { class: 'row', style: 'gap:6px' }, ...SKIN_TONES.map(c => h('button', { class: 'btn small', style: `background:${c};width:28px;height:28px;padding:0`, 'aria-label': `Skin tone ${c}`, onclick: () => { o.skin = c; paint(); } }))));
  return h('section', { class: 'card' }, h('h2', {}, 'Your avatar'),
    h('div', { class: 'avatar-row' }, pic, h('div', { class: 'stack' },
      h('div', { class: 'opts' }, ...Object.keys(OUTFIT_OPTIONS).map(sel)),
      h('div', { class: 'opts' }, col('hat_color', 'hat colour'), col('hair_color', 'hair colour'), col('top_color', 'top colour'), col('bottom_color', 'trousers colour'), col('shoes_color', 'shoes colour'), col('bag_color', 'bag colour')),
      skin,
      h('button', { class: 'btn primary', onclick: async () => { try { await put('/api/me/character', o); toast('Avatar saved. It loads on your next world visit.'); } catch (x) { handleErr(x); } } }, 'Save avatar'))));
}

function sectionNotifications() {
  if (!me.notifications.length) return null;
  return h('section', { class: 'card' }, h('h2', {}, 'Notifications'), h('ul', {}, ...me.notifications.map(n => h('li', {}, n.link ? h('a', { href: n.link }, n.body) : n.body, h('span', { class: 'muted' }, ` · ${n.created_at.slice(0, 10)}`)))));
}

load().catch(e => { fill(app, h('p', { class: 'error' }, errText(e))); });
