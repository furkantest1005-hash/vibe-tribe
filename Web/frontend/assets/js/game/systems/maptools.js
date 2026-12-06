// Map tools (own code): measure distances, growth view (how many votes each room needs for its next floor),
// layout preview of a sample room on a free plot, and a PNG snapshot of the current view.
import * as THREE from 'three';
import { makeBuilding } from '../buildings.js';

const WALK = 5.6, SPRINT = 10.5; // m/s, same numbers the room cards use
const fmtT = (s) => (s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s`);

export function createMapTools(core, { onMeasure = () => {} } = {}) {
  const { scene, gen, container } = core;
  const layer = document.createElement('div'); layer.className = 'maptools-layer';
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:6;overflow:hidden';
  container.append(layer);
  const tag = (css) => { const el = document.createElement('div'); el.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;font:800 12px system-ui;color:#fff;background:rgba(20,26,36,.9);border:2px solid #fff;border-radius:9px;padding:4px 8px;box-shadow:0 6px 16px rgba(0,0,0,.35);' + (css || ''); layer.append(el); return el; };
  const proj = new THREE.Vector3();
  const place = (el, x, y, z) => {
    proj.set(x, y, z).project(core.camera);
    if (proj.z > 1 || Math.abs(proj.x) > 1.1 || Math.abs(proj.y) > 1.1) { el.style.display = 'none'; return; }
    el.style.display = ''; el.style.transform = `translate(${((proj.x * 0.5 + 0.5) * container.clientWidth).toFixed(1)}px, ${((-proj.y * 0.5 + 0.5) * container.clientHeight).toFixed(1)}px) translate(-50%, -100%)`;
  };
  const groundY = (x, z) => Math.max(0, gen.groundAt?.(x, z, 60) ?? 0);

  // ---------------- measure ----------------
  const M = { on: false, pts: [], label: tag('border-color:#F2C06B') }; M.label.style.display = 'none';
  // the tape is an SVG overlay (projected every frame): always crisp and never hidden by roofs or fog
  const svgNS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;overflow:visible;display:none');
  const mk = (tagName, attrs) => { const e = document.createElementNS(svgNS, tagName); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); svg.append(e); return e; };
  const tapeBack = mk('line', { stroke: '#1F2630', 'stroke-width': 7, 'stroke-linecap': 'round' }), tape = mk('line', { stroke: '#F2C06B', 'stroke-width': 4, 'stroke-dasharray': '10 6', 'stroke-linecap': 'round' });
  const dots = [0, 1].map(() => mk('circle', { r: 7, fill: '#F2C06B', stroke: '#1F2630', 'stroke-width': 3 }));
  layer.append(svg);
  const scr = (p) => { proj.set(p.x, p.y + 0.3, p.z).project(core.camera); return [(proj.x * 0.5 + 0.5) * container.clientWidth, (-proj.y * 0.5 + 0.5) * container.clientHeight]; };
  function drawTape() {
    if (!M.pts.length || core.mode !== 'map') { svg.style.display = 'none'; return; }
    svg.style.display = ''; const a = scr(M.pts[0]), b = M.pts[1] ? scr(M.pts[1]) : a;
    for (const l of [tapeBack, tape]) { l.setAttribute('x1', a[0]); l.setAttribute('y1', a[1]); l.setAttribute('x2', b[0]); l.setAttribute('y2', b[1]); l.style.display = M.pts[1] ? '' : 'none'; }
    dots[0].setAttribute('cx', a[0]); dots[0].setAttribute('cy', a[1]); dots[1].setAttribute('cx', b[0]); dots[1].setAttribute('cy', b[1]); dots[1].style.display = M.pts[1] ? '' : 'none';
  }
  function clearMeasure() { M.pts = []; M.label.style.display = 'none'; svg.style.display = 'none'; }
  function addPoint(p) {
    if (M.pts.length >= 2) clearMeasure();
    M.pts.push(p);
    if (M.pts.length === 2) {
      const [a, b] = M.pts; const dist = Math.hypot(b.x - a.x, b.z - a.z);
      M.label.textContent = `📏 ${dist.toFixed(1)} m · walk ${fmtT(dist / WALK)} · sprint ${fmtT(dist / SPRINT)}`;
      onMeasure({ dist, walk: dist / WALK, sprint: dist / SPRINT });
    } else onMeasure(null);
  }
  core.addClick((e, { groundHit, mode }) => {
    if (!M.on || mode !== 'map') return false;
    const g = groundHit(e, 0); if (!g) return true; g.y = groundY(g.x, g.z); addPoint(g); return true;
  });

  // ---------------- growth view ----------------
  const G = { on: false, items: [] };
  const ghostMat = new THREE.MeshBasicMaterial({ color: '#7EE04A', transparent: true, opacity: 0.35, depthWrite: false, fog: false });
  const ghostEdge = new THREE.LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.9, fog: false });
  const FLOOR_H = 2.4;
  function buildGrowth() {
    for (const b of core.buildings) {
      const v = b.room.votes || {}, net = v.net ?? 0, tiles = v.tiles || 1, per = v.votes_per_tile || 10;
      const need = v.to_next_tile ?? (per - (Math.max(0, net) % per));
      const box = new THREE.BoxGeometry(b.built.w * 0.92, FLOOR_H, b.built.d * 0.92);
      const grp = new THREE.Group(); grp.position.set(b.x, (b.y ?? 0) + b.built.h + FLOOR_H / 2 + 0.15, b.z); grp.rotation.y = b.ry || 0;
      const m = new THREE.Mesh(box, ghostMat); m.position.z = b.built.dz || 0; const e = new THREE.LineSegments(new THREE.EdgesGeometry(box), ghostEdge); e.position.z = m.position.z;
      grp.add(m, e); grp.visible = false; scene.add(grp);
      const el = tag('border-color:#7EE04A'); el.textContent = `▲${need} → ${tiles + 1}F`; el.title = `${b.room.name}: ${net} net votes, ${tiles} floor${tiles === 1 ? '' : 's'}; ${need} more for floor ${tiles + 1}`; el.style.font = '800 10.5px system-ui'; el.style.padding = '2px 6px'; el.style.display = 'none';
      if (tiles >= 4) el.textContent = 'TOP FLOOR';
      G.items.push({ b, grp, el, top: (b.y ?? 0) + b.built.h + FLOOR_H + 0.6, max: tiles >= 4 });
    }
  }
  function setGrowth(on) {
    G.on = !!on; if (G.on && !G.items.length) buildGrowth();
    for (const it of G.items) { it.grp.visible = G.on && !it.max; if (!G.on) it.el.style.display = 'none'; }
    return G.items.length;
  }

  // ---------------- layout preview on a free plot ----------------
  let preview = null;
  function clearPreview() { if (!preview) return; scene.remove(preview.g); preview.el.remove(); preview = null; }
  function previewPlot(plot, { name = 'YOUR ROOM', accent = '#7EE04A', floors = 1 } = {}) {
    clearPreview();
    const room = { slug: 'preview', name, content: { room: { theme: { accent, sign_text: name.slice(0, 24) } } }, votes: { tiles: floors } };
    const built = makeBuilding(room); const g = built.group;
    g.position.set(plot.x, plot.y ?? groundY(plot.x, plot.z), plot.z); g.rotation.y = plot.ry ?? 0; scene.add(g);
    const el = tag('border-color:#7EE04A'); el.textContent = `PREVIEW · ${floors} floor${floors === 1 ? '' : 's'} · the admin picks the final cell`;
    preview = { g, el, top: (plot.y ?? 0) + built.h + 1.2, x: plot.x, z: plot.z };
    return { w: built.w, d: built.d, h: built.h };
  }

  core.addSystem({ update(dt, t) {
    const inMap = core.mode === 'map';
    drawTape();
    if (M.pts.length === 2 && inMap) { const [a, b] = M.pts; place(M.label, (a.x + b.x) / 2, Math.max(a.y, b.y) + 1.5, (a.z + b.z) / 2); } else M.label.style.display = 'none';
    if (G.on) { ghostMat.opacity = 0.26 + Math.sin(t * 3) * 0.1; for (const it of G.items) if (inMap) place(it.el, it.b.x, it.top, it.b.z); else it.el.style.display = 'none'; }
    if (preview) { if (inMap) place(preview.el, preview.x, preview.top, preview.z); else preview.el.style.display = 'none'; }
  } });

  return {
    measure(on) { M.on = on == null ? !M.on : !!on; if (!M.on) clearMeasure(); return M.on; },
    get measuring() { return M.on; },
    growth(on) { return setGrowth(on == null ? !G.on : on), G.on; },
    get growing() { return G.on; },
    previewPlot, clearPreview,
    get previewing() { return !!preview; },
    info() { return { measuring: M.on, points: M.pts.length, label: M.label.textContent, growth: G.on, ghosts: G.items.filter(i => i.grp.visible).length, preview: !!preview }; },
  };
}
