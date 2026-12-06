// Room directory for the world map (brief p.19 "Explore the city"): search by skill or industry, browse by country,
// saved rooms (bookmarks), newest rooms, jump to a random room, a guided map tour and a map snapshot.
// Every match is outlined in white on the map; hovering a result lifts its block, clicking flies the camera to it.
const BM_KEY = 'vt.bookmarks';
const bookmarks = () => { try { return new Set(JSON.parse(localStorage.getItem(BM_KEY) || '[]')); } catch { return new Set(); } };

const CSS = `
.mapdir{position:absolute;left:12px;top:64px;bottom:96px;width:300px;display:flex;flex-direction:column;gap:8px;z-index:6;
  background:rgba(16,21,29,.88);color:#F4F1E9;border:1px solid rgba(244,241,233,.18);border-radius:14px;padding:12px;
  box-shadow:0 10px 30px rgba(0,0,0,.35);backdrop-filter:blur(6px);font:500 13px var(--font-ui,system-ui)}
.mapdir.min{bottom:auto}
.mapdir.min .md-body{display:none}
.mapdir header{display:flex;align-items:center;gap:8px}
.mapdir header b{font:800 12px var(--font-ui,system-ui);letter-spacing:.12em;color:#F2C06B;flex:1}
.mapdir header button{background:none;border:1px solid rgba(244,241,233,.25);color:inherit;border-radius:8px;padding:2px 8px;cursor:pointer}
.mapdir .md-body{display:flex;flex-direction:column;gap:8px;min-height:0;flex:1}
.mapdir input,.mapdir select{width:100%;box-sizing:border-box;background:#0B0F15;color:#F4F1E9;border:1px solid rgba(244,241,233,.22);border-radius:9px;padding:7px 10px;font:inherit}
.mapdir input:focus,.mapdir select:focus{outline:2px solid #72C6BD;outline-offset:0}
.mapdir .chips{display:flex;flex-wrap:wrap;gap:5px}
.mapdir .chips button{background:#1B2330;color:#D9D4C8;border:1px solid transparent;border-radius:999px;padding:3px 9px;font:600 11.5px var(--font-ui,system-ui);cursor:pointer}
.mapdir .chips button.on{background:#F2C06B;color:#10151D}
.mapdir ol{list-style:none;margin:0;padding:0;overflow:auto;flex:1;min-height:60px;display:flex;flex-direction:column;gap:4px}
.mapdir li button{width:100%;text-align:left;display:grid;grid-template-columns:10px 1fr auto;gap:8px;align-items:center;background:#151C27;color:inherit;
  border:1px solid transparent;border-radius:10px;padding:7px 9px;cursor:pointer;font:inherit}
.mapdir li button:hover,.mapdir li button:focus-visible{border-color:#F4F1E9;background:#1C2533}
.mapdir li i{width:10px;height:10px;border-radius:3px;display:block}
.mapdir li b{display:block;font-weight:700;font-size:13px}
.mapdir li small{display:block;color:#AEB6C2;font-size:11.5px;margin-top:1px}
.mapdir li em{font-style:normal;font-size:11.5px;color:#72C6BD}
.mapdir .md-empty{color:#AEB6C2;padding:10px 4px}
.mapdir .md-foot{display:flex;gap:6px}
.mapdir .md-foot button{flex:1;background:#72C6BD;color:#10151D;border:0;border-radius:9px;padding:7px 6px;font:700 12px var(--font-ui,system-ui);cursor:pointer}
.mapdir .md-foot button.alt{background:#253041;color:#F4F1E9}
.md-tour{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);z-index:7;width:min(560px,92vw);background:rgba(16,21,29,.92);color:#F4F1E9;
  border:1px solid rgba(244,241,233,.2);border-radius:14px;padding:12px 14px;display:grid;grid-template-columns:1fr auto;gap:4px 12px;align-items:center;
  box-shadow:0 10px 30px rgba(0,0,0,.4);animation:mdIn .35s ease-out}
.md-tour small{color:#F2C06B;font:800 11px var(--font-ui,system-ui);letter-spacing:.12em}
.md-tour b{font-size:17px}
.md-tour p{margin:0;grid-column:1;color:#D9D4C8;font-size:13px}
.md-tour .ctl{grid-row:1/4;grid-column:2;display:flex;gap:6px}
.md-tour .ctl button{background:#253041;color:#F4F1E9;border:0;border-radius:9px;padding:8px 10px;cursor:pointer;font:700 13px var(--font-ui,system-ui)}
.md-tour .bar{grid-column:1/3;height:3px;background:#253041;border-radius:2px;overflow:hidden}
.md-tour .bar i{display:block;height:100%;background:#72C6BD;width:0}
@keyframes mdIn{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translate(-50%,0)}}
@media (max-width:760px){.mapdir{top:auto;bottom:86px;left:8px;right:8px;width:auto;max-height:46vh}}
`;

export function createDirectory({ W, data, h, onPick, toast, audio }) {
  if (!document.getElementById('mapdir-css')) { const s = document.createElement('style'); s.id = 'mapdir-css'; s.textContent = CSS; document.head.append(s); }
  let q = '', chip = 'all', country = '', tour = null, shown = false;
  const input = h('input', { type: 'search', placeholder: 'Search rooms, skills, industries…', 'aria-label': 'Search rooms', oninput: (e) => { q = e.target.value.trim().toLowerCase(); paint(); } });
  const sel = h('select', { 'aria-label': 'Filter by country', onchange: (e) => { country = e.target.value; paint(); } });
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter' });
  const list = h('ol', { 'aria-label': 'Rooms' });
  const count = h('b', {}, 'ROOM DIRECTORY');
  const minBtn = h('button', { type: 'button', 'aria-label': 'Collapse the directory', onclick: () => { el.classList.toggle('min'); minBtn.textContent = el.classList.contains('min') ? '▸' : '▾'; } }, '▾');
  const el = h('aside', { class: 'mapdir hidden', 'aria-label': 'Room directory' },
    h('header', {}, count, minBtn),
    h('div', { class: 'md-body' }, input, sel, chips, list,
      h('div', { class: 'md-foot' },
        h('button', { type: 'button', title: 'Fly from room to room with a short caption for each', onclick: () => startTour() }, '▶ Guided tour'),
        h('button', { type: 'button', class: 'alt', title: 'Jump to a random room', onclick: () => { const r = results(); const pool = r.length ? r : rooms(); if (pool.length) pick(pool[Math.floor(Math.random() * pool.length)]); } }, '🎲'),
        h('button', { type: 'button', class: 'alt', title: 'Save a snapshot of the map as a PNG', onclick: snapshot }, '📸'))));
  if (matchMedia('(max-width:760px)').matches) { el.classList.add('min'); minBtn.textContent = '▸'; }

  const rooms = () => (data()?.rooms || []);
  const prof = (r) => r.content?.profile || {};
  const accent = (r) => r.content?.room?.theme?.accent || '#7EE04A';
  const hay = (r) => { const p = prof(r); return [r.name, r.slug, p.category, p.tagline, p.headline, p.location, p.story, ...(p.featured || []).map(f => `${f.title || ''} ${f.text || ''}`)].join(' ').toLowerCase(); };
  function results() {
    const bm = bookmarks(); let rs = rooms().slice();
    if (chip === 'saved') rs = rs.filter(r => bm.has(r.slug));
    else if (chip === 'new') rs = rs.slice().reverse().slice(0, 5); // world list is in placement order: newest last
    else if (chip !== 'all') rs = rs.filter(r => prof(r).category === chip);
    if (country) rs = rs.filter(r => (prof(r).location || '').includes(country));
    if (q) { const words = q.split(/\s+/); rs = rs.filter(r => { const t = hay(r); return words.every(w => t.includes(w)); }); }
    return rs;
  }
  const filtered = () => !!(q || country || chip !== 'all');
  function paint() {
    const all = rooms();
    const cats = [...new Set(all.map(r => prof(r).category).filter(Boolean))].sort();
    const countries = [...new Set(all.map(r => (prof(r).location || '').split(',').pop().trim()).filter(Boolean))].sort();
    sel.replaceChildren(h('option', { value: '' }, 'Any country'), ...countries.map(c => h('option', { value: c, selected: c === country }, c)));
    const chipBtn = (id, label) => h('button', { type: 'button', class: chip === id ? 'on' : '', 'aria-pressed': String(chip === id), onclick: () => { chip = chip === id && id !== 'all' ? 'all' : id; paint(); } }, label);
    chips.replaceChildren(chipBtn('all', 'All'), chipBtn('saved', `★ Saved (${bookmarks().size})`), chipBtn('new', 'Newest'), ...cats.map(c => chipBtn(c, c)));
    const rs = results();
    count.textContent = `ROOM DIRECTORY · ${rs.length}/${all.length}`;
    list.replaceChildren(...(rs.length ? rs.map(r => { const p = prof(r);
      return h('li', {}, h('button', { type: 'button', onclick: () => pick(r), onmouseenter: () => W.select?.(r.slug), onmouseleave: () => W.select?.(null), onfocus: () => W.select?.(r.slug) },
        h('i', { style: `background:${accent(r)}` }), h('span', {}, h('b', {}, r.name), h('small', {}, [p.category, p.location].filter(Boolean).join(' · ') || 'Member room')),
        h('em', { title: 'net votes' }, `▲ ${r.votes?.net ?? 0}`))); })
      : [h('li', { class: 'md-empty' }, chip === 'saved' ? 'No saved rooms yet. Open a room card and press ☆ Save.' : 'No room matches. Try another word.')]));
    W.highlight?.(filtered() ? rs.map(r => r.slug) : []);
  }
  function pick(r) { stopTour(); W.focusRoom?.(r.slug); audio?.sfx?.tick?.(); const b = W.buildings.find(x => x.room.slug === r.slug); onPick?.(r, b); }

  // ---- guided map tour: camera glides to each room in turn, with its tagline as a caption
  function startTour() {
    const rs = results().length ? results() : rooms(); if (!rs.length) return;
    stopTour(); onPick?.(null);
    const cap = h('div', { class: 'md-tour', role: 'status', 'aria-live': 'polite' });
    document.body.append(cap);
    tour = { rs, i: -1, cap, timer: 0, paused: false, t0: 0 };
    next();
  }
  function next() {
    if (!tour) return; tour.i++; if (tour.i >= tour.rs.length) { stopTour(); toast?.('Tour finished. Click any block to open its room.'); return; }
    const r = tour.rs[tour.i], p = prof(r); W.focusRoom?.(r.slug); W.select?.(r.slug); audio?.sfx?.tick?.();
    const bar = h('i', {});
    tour.cap.replaceChildren(h('small', {}, `GUIDED TOUR · ${tour.i + 1}/${tour.rs.length}`), h('b', {}, r.name),
      h('p', {}, [p.category, p.location].filter(Boolean).join(' · ')), h('p', {}, p.tagline || p.headline || ''),
      h('div', { class: 'ctl' },
        h('button', { type: 'button', 'aria-label': 'Open this room', onclick: () => { const rr = r; stopTour(); pick(rr); } }, 'Open'),
        h('button', { type: 'button', 'aria-label': 'Pause or resume', onclick: (e) => { tour.paused = !tour.paused; e.target.textContent = tour.paused ? '▶' : '⏸'; if (!tour.paused) schedule(); else clearTimeout(tour.timer); } }, '⏸'),
        h('button', { type: 'button', 'aria-label': 'Next room', onclick: () => { clearTimeout(tour.timer); next(); } }, '⏭'),
        h('button', { type: 'button', 'aria-label': 'End the tour', onclick: () => stopTour() }, '✕')),
      h('div', { class: 'bar' }, bar));
    requestAnimationFrame(() => { bar.style.transition = 'width 5s linear'; bar.style.width = '100%'; });
    schedule();
  }
  function schedule() { clearTimeout(tour.timer); tour.timer = setTimeout(next, 5000); }
  function stopTour() { if (!tour) return; clearTimeout(tour.timer); tour.cap.remove(); tour = null; W.select?.(null); }

  function snapshot() {
    try {
      const url = W.snapshot(); const a = document.createElement('a'); a.href = url; a.download = `vibe-tribe-map-${new Date().toISOString().slice(0, 10)}.png`; document.body.append(a); a.click(); a.remove();
      toast?.('Map snapshot saved as a PNG.');
    } catch { toast?.('Snapshot is not available in this browser.'); }
  }
  addEventListener('keydown', (e) => { if (shown && e.key === '/' && document.activeElement !== input) { e.preventDefault(); input.focus(); } if (tour && e.key === 'Escape') stopTour(); }, true);
  return {
    el,
    show(on) { shown = on; el.classList.toggle('hidden', !on); if (on) paint(); else { stopTour(); W.highlight?.([]); } },
    refresh() { if (shown) paint(); },
    get touring() { return !!tour; },
  };
}
