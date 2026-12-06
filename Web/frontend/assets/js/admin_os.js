// Integrated In-Game Windows-Style Admin Command OS & Password Login Gate.
// Accessed via the top-left Admin button or the Main Command Terminal inside the 3D Admin Command HQ room.
import { get, post, h, fill, toast, errText } from './api.js';

let activeModal = null;

export function openAdminGate({ me, onMeUpdate, W, data, setModeUi, travel, setNight }) {
  if (activeModal) { activeModal.remove(); activeModal = null; }
  if (me?.user?.role === 'admin') return openAdminOS({ me, W, data, setModeUi, travel, setNight });

  const errEl = h('p', { style: 'color:#FF6B6B;font-weight:700;font-size:13px;min-height:18px;margin:4px 0 0' });
  const userIn = h('input', { name: 'login', placeholder: 'admin or tommy', required: true, style: 'width:100%;padding:9px 10px;border:2px solid #2B3B54;border-radius:6px;background:#0F1726;color:#fff;font:600 14px system-ui' });
  const passIn = h('input', { name: 'password', type: 'password', placeholder: 'Admin password', required: true, style: 'width:100%;padding:9px 10px;border:2px solid #2B3B54;border-radius:6px;background:#0F1726;color:#fff;font:600 14px system-ui' });

  const form = h('form', { style: 'display:grid;gap:10px', onsubmit: async (e) => {
    e.preventDefault();
    errEl.textContent = '';
    try {
      await post('/api/auth/login', { login: userIn.value.trim(), password: passIn.value });
      const fresh = await get('/api/me');
      if (!fresh?.user || fresh.user.role !== 'admin') {
        errEl.textContent = 'Access denied: Admin account (role: admin) required.';
        return;
      }
      onMeUpdate?.(fresh);
      if (activeModal) { activeModal.remove(); activeModal = null; }
      toast(`Admin authenticated: ${fresh.user.display_name}`);
      openAdminOS({ me: fresh, W, data, setModeUi, travel, setNight });
    } catch (x) {
      errEl.textContent = errText(x) || 'Invalid username or password';
    }
  } },
    h('label', { style: 'display:grid;gap:4px;font:700 12px system-ui;color:#A7B8CE' }, 'Admin Username', userIn),
    h('label', { style: 'display:grid;gap:4px;font:700 12px system-ui;color:#A7B8CE' }, 'Password', passIn),
    errEl,
    h('div', { style: 'display:flex;gap:8px;justify-content:flex-end;margin-top:4px' },
      h('button', { type: 'button', class: 'btn small', onclick: () => { activeModal.remove(); activeModal = null; } }, 'Cancel'),
      h('button', { type: 'submit', class: 'btn small primary' }, '🔓 Unlock Admin OS')));

  const win = h('div', { style: 'width:min(400px,92vw);background:#162033;color:#F4F1EA;border:2px solid #5CE1E6;border-radius:10px;box-shadow:0 24px 60px rgba(0,0,0,.65);overflow:hidden;font-family:system-ui' },
    h('div', { style: 'background:linear-gradient(90deg,#0E1E38,#1C3B66);padding:8px 12px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #2F476A' },
      h('span', { style: 'font:800 13px system-ui;letter-spacing:.04em;color:#5CE1E6' }, '🛡️ VIBE TRIBE · ADMIN SECURITY GATE'),
      h('button', { type: 'button', style: 'background:#E5484D;color:#fff;border:0;border-radius:4px;width:24px;height:22px;cursor:pointer;font-weight:900', onclick: () => { activeModal.remove(); activeModal = null; } }, '×')),
    h('div', { style: 'padding:16px;display:grid;gap:10px' },
      me?.user ? h('p', { style: 'margin:0;font-size:12.5px;color:#F2C06B' }, `Signed in as "${me.user.username}" (${me.user.role}). Admin credentials required.`) : h('p', { style: 'margin:0;font-size:12.5px;color:#C2D0E2' }, 'Enter an Admin username and password (e.g. admin or tommy) to open the Admin Control OS.'),
      form));

  activeModal = h('div', { style: 'position:fixed;inset:0;z-index:95;background:rgba(10,16,28,.72);display:grid;place-items:center', onclick: (e) => { if (e.target === activeModal) { activeModal.remove(); activeModal = null; } } }, win);
  document.body.append(activeModal);
  setTimeout(() => userIn.focus(), 40);
}

export function openAdminOS({ me, W, data, setModeUi, travel, setNight }) {
  if (activeModal) { activeModal.remove(); activeModal = null; }
  let tab = 'rooms', maximized = false;
  const body = h('div', { style: 'padding:14px;overflow:auto;flex:1;display:grid;gap:12px;align-content:start' });
  const nav = h('div', { style: 'display:flex;gap:6px;padding:8px 12px;background:#111928;border-bottom:1px solid #26354E;flex-wrap:wrap' });

  const win = h('div', { style: 'width:min(960px,95vw);height:min(660px,88vh);background:#151F30;color:#F2F5FA;border:2px solid #5CE1E6;border-radius:10px;box-shadow:0 24px 70px rgba(0,0,0,.7);display:flex;flex-direction:column;overflow:hidden;font-family:system-ui' });

  const TABS = [
    ['rooms', '📥 Review & All Rooms'],
    ['world', '🌍 World & Atmosphere'],
    ['props', '🏗️ Props & NPCs'],
    ['logs', '🤖 40 MCP & Logs'],
  ];
  const paintNav = () => fill(nav, ...TABS.map(([id, label]) =>
    h('button', { type: 'button', style: `padding:7px 12px;border-radius:6px;border:1.5px solid ${tab === id ? '#5CE1E6' : '#2C3D5A'};background:${tab === id ? '#1E3454' : '#0F1623'};color:${tab === id ? '#5CE1E6' : '#C8D3E4'};font:700 12.5px system-ui;cursor:pointer`, onclick: () => { tab = id; paintNav(); loadTab(); } }, label)));

  const closeOS = () => { if (activeModal) { activeModal.remove(); activeModal = null; } };
  const titleBar = h('div', { style: 'background:linear-gradient(90deg,#0A1628,#1B365D);padding:8px 12px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #2F476A' },
    h('div', { style: 'display:flex;align-items:center;gap:8px' },
      h('span', { style: 'font:900 13px system-ui;color:#5CE1E6' }, '🪟 VIBE TRIBE ADMIN OS v2.6'),
      h('span', { style: 'font:600 11px monospace;color:#7EE04A;background:#0F291A;padding:2px 7px;border-radius:99px;border:1px solid #2E6F40' }, `${me.user.username} · ADMIN`)),
    h('div', { style: 'display:flex;gap:6px;align-items:center' },
      h('button', { type: 'button', style: 'background:#1E3454;color:#5CE1E6;border:1px solid #5CE1E6;border-radius:5px;padding:4px 9px;font:700 11.5px system-ui;cursor:pointer', onclick: () => { closeOS(); travel?.('adminhq'); setTimeout(() => { const d = W?.doors?.find(x => x.kind === 'adminhq'); if (d) W.enterDoor?.(d); setModeUi?.(); }, 400); } }, '🖥️ Enter 3D Command Room'),
      h('button', { type: 'button', title: 'Maximize / Restore', style: 'background:#24344D;color:#fff;border:0;border-radius:4px;width:26px;height:24px;cursor:pointer;font-weight:700', onclick: () => { maximized = !maximized; win.style.width = maximized ? '99vw' : 'min(960px,95vw)'; win.style.height = maximized ? '96vh' : 'min(660px,88vh)'; } }, '□'),
      h('button', { type: 'button', title: 'Close', style: 'background:#E5484D;color:#fff;border:0;border-radius:4px;width:26px;height:24px;cursor:pointer;font-weight:900', onclick: closeOS }, '×')));

  const taskBar = h('div', { style: 'background:#0B121E;border-top:1px solid #26354E;padding:6px 12px;display:flex;align-items:center;justify-content:space-between;font-size:12px;color:#9BB0CB' },
    h('div', { style: 'display:flex;gap:8px;align-items:center' },
      h('span', { style: 'background:#1E3A5F;color:#5CE1E6;padding:3px 9px;border-radius:4px;font-weight:800' }, '◆ Start'),
      h('a', { href: '/admin', target: '_blank', style: 'color:#7EE04A;font-weight:700;text-decoration:none' }, 'Open Full /admin Page ↗'),
      h('a', { href: '/builder', style: 'color:#F2C06B;font-weight:700;text-decoration:none' }, 'Room Builder ↗')),
    h('span', {}, `40 MCP Tools Ready · Island Command Online`));

  async function loadTab() {
    fill(body, h('p', { style: 'color:#9BB0CB' }, 'Loading…'));
    try {
      if (tab === 'rooms') await renderRoomsTab();
      else if (tab === 'world') renderWorldTab();
      else if (tab === 'props') await renderPropsTab();
      else await renderLogsTab();
    } catch (e) {
      fill(body, h('p', { style: 'color:#FF6B6B' }, errText(e)));
    }
  }

  async function renderRoomsTab() {
    const [qRes, allRes] = await Promise.all([get('/api/admin/queue'), get('/api/admin/rooms')]);
    const queue = qRes.queue || [], rooms = allRes.rooms || [];
    fill(body,
      h('h3', { style: 'margin:0;color:#F2C06B;font-size:14px' }, `Pending Approval Queue (${queue.length})`),
      queue.length ? h('div', { style: 'display:grid;gap:8px' }, ...queue.map(q =>
        h('div', { style: 'background:#0F1726;border:1.5px solid #2E4161;border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap' },
          h('div', {},
            h('b', { style: 'color:#fff' }, `${q.name} `), h('span', { style: 'color:#5CE1E6;font-size:12px' }, `v${q.number} · @${q.owner}`),
            h('div', { style: 'font-size:12px;color:#9BB0CB' }, q.content?.profile?.tagline || 'Submitted draft')),
          h('div', { style: 'display:flex;gap:6px' },
            h('button', { class: 'btn small primary', onclick: async () => { try { const r = await post(`/api/admin/versions/${q.version_id}/decision`, { decision: 'approved' }); toast(`Approved & placed at (${r.location?.gx}, ${r.location?.gy}) ✓`); loadTab(); } catch (x) { toast(errText(x)); } } }, '✓ Approve & Place'),
            h('button', { class: 'btn small danger', onclick: async () => { const note = prompt(`Rejection note for ${q.name}:`, 'Please refine room layout and resubmit.'); if (!note) return; try { await post(`/api/admin/versions/${q.version_id}/decision`, { decision: 'rejected', feedback: note }); toast('Rejected with feedback'); loadTab(); } catch (x) { toast(errText(x)); } } }, '✕ Reject')))))
        : h('p', { style: 'margin:0;font-size:12.5px;color:#7EE04A' }, 'All submitted rooms have been reviewed!'),
      h('h3', { style: 'margin:8px 0 0;color:#5CE1E6;font-size:14px' }, `All Rooms in Vibe Tribe (${rooms.length})`),
      h('div', { style: 'display:grid;gap:6px' }, ...rooms.map(r =>
        h('div', { style: 'background:#0F1726;border:1px solid #23324B;border-radius:8px;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap' },
          h('div', {},
            h('b', {}, r.name), ' ',
            h('span', { style: `font-size:11px;padding:2px 6px;border-radius:4px;background:${r.public ? '#123823' : '#3A2D12'};color:${r.public ? '#7EE04A' : '#F2C06B'}` }, r.public ? 'LIVE' : (r.latest_status || 'draft')),
            h('div', { style: 'font-size:11.5px;color:#8FA4BF' }, `${r.category} · style: ${r.style} · ${r.location ? `cell (${r.location.gx},${r.location.gy})` : 'unplaced'} · ${r.votes?.net ?? 0} votes (${r.votes?.tiles ?? 1} floors)`)),
          h('div', { style: 'display:flex;gap:5px' },
            r.location ? h('button', { class: 'btn small', onclick: () => { closeOS(); W.setMode('walk', { instant: true }); const b = W.buildings.find(x => x.room.slug === r.slug); if (b) { W.teleport(b.door.x, b.door.z + 2, 0); setModeUi?.(); } } }, '⚡ Go') : null,
            h('button', { class: 'btn small', title: 'Add +10 baseline votes (+1 Floor)', onclick: async () => { await post(`/api/admin/rooms/${r.slug}/baseline`, { net: (r.votes?.baseline || 0) + 10 }); toast(`+10 votes on ${r.name}`); loadTab(); } }, '+1 Floor'),
            h('button', { class: 'btn small', title: 'Reset baseline votes', onclick: async () => { await post(`/api/admin/rooms/${r.slug}/baseline`, { net: 0 }); toast(`Reset votes on ${r.name}`); loadTab(); } }, 'Reset ↕'))))));
  }

  function renderWorldTab() {
    const annIn = h('input', { placeholder: 'Broadcast global banner message across all players…', style: 'flex:1;padding:8px 10px;border:1.5px solid #2E4161;border-radius:6px;background:#0F1726;color:#fff' });
    fill(body,
      h('h3', { style: 'margin:0;color:#5CE1E6;font-size:14px' }, 'Admin Locations & Quick Teleports'),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        h('button', { class: 'btn small primary', onclick: () => { closeOS(); travel?.('adminhq'); setTimeout(() => { const d = W?.doors?.find(x => x.kind === 'adminhq'); if (d) W.enterDoor?.(d); setModeUi?.(); }, 450); } }, '🖥️ Enter 3D Admin Command Room'),
        h('button', { class: 'btn small', onclick: () => { closeOS(); travel?.('adminhq'); } }, '🏝️ Visit Admin Command Isle'),
        h('button', { class: 'btn small', onclick: () => { closeOS(); travel?.('review'); } }, '⚖️ Visit Review Hall'),
        h('button', { class: 'btn small', onclick: () => { closeOS(); travel?.('main'); } }, '🏛️ Tribe Square')),
      h('h3', { style: 'margin:6px 0 0;color:#F2C06B;font-size:14px' }, 'Global Time & Atmosphere Control'),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        ...[['Auto Cycle', 'auto'], ['☀️ Bright Day', 'day'], ['🌅 Sunset', 'sunset'], ['🌙 Neon Night', 'night']].map(([lbl, tm]) =>
          h('button', { class: 'btn small', onclick: async () => {
            const res = await post('/api/admin/world', { environment: { time_mode: tm } });
            W?.applyWorldEdits?.(res.world_edits);
            if (tm === 'day') setNight?.(false); else if (tm === 'night') setNight?.(true);
            toast(`World time set: ${lbl}`);
          } }, lbl)),
        h('button', { class: 'btn small gold', onclick: () => { for (let i = 0; i < 6; i++) setTimeout(() => W?.fireworks?.launch?.((Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, 45 + Math.random() * 20), i * 250); toast('🎆 Launched celebration fireworks!'); } }, '🎆 Launch Fireworks')),
      h('h3', { style: 'margin:6px 0 0;color:#7EE04A;font-size:14px' }, 'Broadcast World Announcement'),
      h('div', { style: 'display:flex;gap:8px' }, annIn,
        h('button', { class: 'btn small primary', onclick: async () => { if (!annIn.value.trim()) return; await post('/api/admin/world', { announcement: annIn.value.trim() }); toast(`📢 ${annIn.value.trim()}`, 6000); annIn.value = ''; } }, '📢 Broadcast')));
  }

  async function renderPropsTab() {
    const res = await get('/api/admin/rooms');
    const edits = res.world_edits || { props: [], npcs: [] };
    const pKind = h('select', { style: 'padding:7px;border-radius:6px;background:#0F1726;color:#fff;border:1px solid #2E4161' },
      ...['palm', 'lamp', 'bench', 'table', 'flower_bed', 'statue'].map(k => h('option', { value: k }, k)));
    const px = h('input', { type: 'number', value: '8', style: 'width:70px;padding:7px;border-radius:6px;background:#0F1726;color:#fff;border:1px solid #2E4161' });
    const pz = h('input', { type: 'number', value: '18', style: 'width:70px;padding:7px;border-radius:6px;background:#0F1726;color:#fff;border:1px solid #2E4161' });
    const nName = h('input', { placeholder: 'NPC Name (e.g. GUIDE NOVA)', style: 'padding:7px;border-radius:6px;background:#0F1726;color:#fff;border:1px solid #2E4161' });
    const nLine = h('input', { placeholder: 'Dialogue line…', style: 'flex:1;padding:7px;border-radius:6px;background:#0F1726;color:#fff;border:1px solid #2E4161' });
    fill(body,
      h('h3', { style: 'margin:0;color:#5CE1E6;font-size:14px' }, 'Spawn 3D Prop Live into World (around player or coords)'),
      h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, pKind, h('span', {}, 'X:'), px, h('span', {}, 'Z:'), pz,
        h('button', { class: 'btn small', onclick: () => { const p = W?.playerPos?.(); if (p) { px.value = Math.round(p.x + 2); pz.value = Math.round(p.z); } } }, '📍 Use My Pos'),
        h('button', { class: 'btn small primary', onclick: async () => { const r = await post('/api/admin/world', { spawn_prop: { kind: pKind.value, x: Number(px.value), z: Number(pz.value), label: pKind.value } }); W?.applyWorldEdits?.(r.world_edits); toast(`Placed ${pKind.value} at (${px.value}, ${pz.value})`); renderPropsTab(); } }, '+ Place Prop')),
      h('h3', { style: 'margin:8px 0 0;color:#F2C06B;font-size:14px' }, 'Spawn Live Interactive NPC'),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, nName, nLine,
        h('button', { class: 'btn small primary', onclick: async () => { const p = W?.playerPos?.() || { x: 4, z: 16 }; const r = await post('/api/admin/world', { spawn_npc: { name: nName.value || 'ADMIN BOT', x: Math.round(p.x + 2), z: Math.round(p.z), line: nLine.value || 'Welcome to Vibe Tribe!' } }); W?.applyWorldEdits?.(r.world_edits); toast('Spawned NPC near player!'); renderPropsTab(); } }, '+ Spawn Here')),
      h('h3', { style: 'margin:8px 0 0;color:#7EE04A;font-size:14px' }, `Active World Props (${edits.props?.length || 0})`),
      h('div', { style: 'display:grid;gap:5px' }, ...(edits.props || []).map(pr =>
        h('div', { style: 'background:#0F1726;padding:6px 10px;border-radius:6px;display:flex;justify-content:space-between;align-items:center' },
          h('span', { style: 'font-size:12.5px' }, `${pr.kind} · (${pr.x}, ${pr.z}) ${pr.label || ''}`),
          h('button', { class: 'btn small danger', onclick: async () => { const r = await post('/api/admin/world', { remove_prop_id: pr.id }); W?.applyWorldEdits?.(r.world_edits); renderPropsTab(); } }, 'Delete')))));
  }

  async function renderLogsTab() {
    const [logs, tools] = await Promise.all([get('/api/admin/activity'), get('/api/mcp/tools')]);
    fill(body,
      h('h3', { style: 'margin:0;color:#5CE1E6;font-size:14px' }, `MCP Server: ${tools.count} Live Tools Available`),
      h('div', { style: 'display:flex;flex-wrap:wrap;gap:4px' }, ...(tools.tools || []).map(t => h('span', { title: t.description, style: 'background:#0F1726;border:1px solid #2A3C5A;border-radius:4px;padding:2px 6px;font:600 11px monospace;color:#A8D8EA' }, t.name))),
      h('h3', { style: 'margin:8px 0 0;color:#F2C06B;font-size:14px' }, 'Recent System & Agent Audit Logs'),
      h('div', { style: 'display:grid;gap:4px' }, ...(logs || []).slice(0, 25).map(l =>
        h('div', { style: 'background:#0F1726;padding:6px 8px;border-radius:5px;font:11.5px monospace;color:#CBD6E6' },
          `${(l.created_at || '').slice(0, 19)} · [${l.actor}] ${l.username || '-'} · ${l.action}`))));
  }

  paintNav();
  loadTab();
  win.append(titleBar, nav, body, taskBar);
  activeModal = h('div', { style: 'position:fixed;inset:0;z-index:95;background:rgba(10,16,28,.65);display:grid;place-items:center', onclick: (e) => { if (e.target === activeModal) closeOS(); } }, win);
  document.body.append(activeModal);
}
