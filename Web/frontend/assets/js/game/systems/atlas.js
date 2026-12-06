// The Atlas: a big holographic map table in Tribe Square (F to open, or M-map button "Atlas").
// The full-screen map animates every location in; click one to fly there with a sky-cam travel:
// the camera jumps up in three steps, glides across the islands, then drops back down in steps.
import * as THREE from 'three';
import { M, G, mesh, cyl } from '../toon.js';
import * as K from './kit.js';

export function createAtlas(core, game) {
  K.style();
  const st = core.st, gen = core.gen, ex = gen.extra || {};
  const AX = 0, AZ = 0; // central Plaza centerpiece (clear of trees, lamps & fountain; max 1 per island)
  const atlasIslands = new Set();
  const distId = gen.districtAt(AX, AZ)?.id || 'main';
  let table = null;
  const rings = [];
  let beamM = null;
  const tex = document.createElement('canvas'); tex.width = tex.height = 512; const ttex = new THREE.CanvasTexture(tex); ttex.colorSpace = THREE.SRGBColorSpace;
  if (!atlasIslands.has(distId)) {
    atlasIslands.add(distId);
    table = new THREE.Group(); table.position.set(AX, gen.groundAt(AX, AZ) ?? 0.14, AZ);
    table.add(cyl(2.6, 3, 0.9, '#2E3440', 0, 0, 0, { seg: 32 }), cyl(2.9, 2.9, 0.12, '#7EE04A', 0, 0.9, 0, { seg: 32 }));
    const top = new THREE.Mesh(new THREE.CircleGeometry(2.7, 48), new THREE.MeshBasicMaterial({ map: ttex, transparent: true, opacity: 0.95 })); top.rotation.x = -Math.PI / 2; top.position.y = 1.04; table.add(top);
    beamM = new THREE.MeshBasicMaterial({ color: '#7EE8FF', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 2.6, 48, 1, true), beamM); beam.position.y = 2.35; table.add(beam);
    for (let i = 0; i < 3; i++) { const r = mesh(G.torus(2.75 - i * 0.5, 0.03, 4, 64), M('#7EE8FF', { glow: true, transparent: true, opacity: 0.6 }), 0, 1.4 + i * 0.7, 0, { rx: Math.PI / 2, noOutline: true, noShadow: true }); table.add(r); rings.push(r); }
    const sign = mesh(G.box(3.4, 0.7, 0.08), M('#1F2630'), 0, 3.9, 0, { noOutline: true }); table.add(sign);
    core.scene.add(table);
    core.addCollide((x, z, r) => { const dx = x - AX, dz = z - AZ, d = Math.hypot(dx, dz), m = 3.1 + r; if (d < m && d > 1e-4) return [AX + dx / d * m, AZ + dz / d * m]; return [x, z]; });
    core.doors.push({ id: 'atlas', kind: 'atlas', action: 'atlas', name: 'THE ATLAS · TELEPORT & WORLD MAP', x: AX, z: AZ, interactR: 5.2, ry: 0, accent: '#7EE8FF', y: table.position.y });
    const atlasBox = new THREE.Box3(new THREE.Vector3(AX - 3.2, 0, AZ - 3.2), new THREE.Vector3(AX + 3.2, 4.2, AZ + 3.2)), hitTmp = new THREE.Vector3();
    core.addClick((e, { ray, setRay, mode }) => {
      if (mode !== 'walk') return false;
      setRay(e);
      if (ray.ray.intersectBox(atlasBox, hitTmp) && Math.hypot(st.x - AX, st.z - AZ) < 6.5) { open(); return true; }
      return false;
    });
  }
  const pins = []; // little 3D pins over the table
  // ---- locations
  function locations() {
    const L = [];
    for (const s of core.stations) if (s.type === 'portal') L.push({ id: s.id, name: titleCase(s.name), x: s.arch ? 0 : s.x + Math.sin(s.face || 0) * 3.0, z: s.arch ? 17 : s.z + Math.cos(s.face || 0) * 3.0, face: s.face || 0, kind: 'portal' });
    if (ex.rocket) L.push({ id: 'pad', name: 'Launch Pad · TRIBE-1', x: ex.rocket.pad.x + 11, z: ex.rocket.pad.z + 10, kind: 'star' });
    if (ex.falls) L.push({ id: 'falls', name: 'Waterfall Pool', x: ex.falls.x + 8, z: ex.falls.poolZ + 14, kind: 'star' });
    L.push({ id: 'coral', name: 'Coral Bay Square', x: -130, z: -300, kind: 'star' });
    L.push({ id: 'atlas', name: 'The Atlas (Tribe Square)', x: AX + 5, z: AZ + 3, kind: 'star' });
    for (const h of ex.helipads || []) L.push({ id: 'heli-' + h.id, name: `Helipad · ${titleCase(h.id.replace('-', ' '))}`, x: h.x + 4, z: h.z + 4, kind: 'heli' });
    const lh = core.doors.find(d => d.kind === 'lighthouse'); if (lh) L.push({ id: 'lh', name: 'Lighthouse Point', x: lh.x, z: lh.z + 4, kind: 'star' });
    return L;
  }
  const titleCase = (s) => String(s).toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

  // ---- full-screen interactive 2D / 2D-in-3D Atlas map
  let sheet = null, raf = 0;
  function open() {
    if (sheet) return; game.closeAll?.(); core.st.target = null; game.audio.sfx.skyUp?.();
    const locs = locations(); const t0 = performance.now();
    let hoverLoc = null, hoverHit = null, selectedHit = null, mapApi = null, tilt3d = true, theme = 'ocean', filter = '', pinMode = false, tileLayout = 'off';
    const layers = { grid: true, islands: true, buildings: true, portals: true, ferries: true, npcs: true, labels: true };
    const customPins = JSON.parse(localStorage.getItem('vt.atlasPins') || '[]');
    sheet = K.el('div', 'sx-sheet');
    sheet.style.cssText += ';perspective:1300px';
    const card = K.el('div', 'card');
    card.style.cssText = 'padding:12px 16px;width:min(1040px,95vw);max-height:94vh;overflow:hidden;transition:transform .35s ease;transform-style:preserve-3d';
    sheet.append(card);
    card.innerHTML = `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap">
      <h2 style="margin:0;font-size:17px">THE ATLAS · WORLD MAP</h2>
      <span class="muted">${locs.length} teleports</span>
      <input type="search" data-q placeholder="Filter rooms / places…" style="padding:4px 9px;border-radius:8px;border:1.5px solid #C8C1B0;font:600 12px system-ui;width:140px">
      <select data-th style="width:auto;padding:4px 8px;border-radius:8px;border:1.5px solid #C8C1B0;font:700 12px system-ui">
        <option value="ocean">Ocean Theme</option><option value="blueprint">Blueprint</option><option value="chart">Sea Chart</option><option value="dark">Night Radar</option>
      </select>
      <select data-tiles style="width:auto;padding:4px 8px;border-radius:8px;border:1.5px solid #C8C1B0;font:700 12px system-ui">
        <option value="off">Tiles: Off</option><option value="squares">Squares (2x2)</option><option value="triangles">Triangles</option><option value="hexagons">Hexagons</option>
      </select>
      <button class="sx-btn" data-3d style="background:#3D7FD9;color:#fff">2D-in-3D: ON</button>
      <button class="sx-btn" data-pin>Add Pin</button>
      <button class="sx-btn" data-boat>Order Boat</button>
      <span style="flex:1"></span>
      <button class="sx-btn" data-x>Close (Esc)</button>
    </div>
    <div data-ly style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;font:700 11.5px system-ui"></div>`;
    const lyRow = card.querySelector('[data-ly]');
    for (const [lk, ll] of [['grid', 'Grid'], ['buildings', 'Buildings'], ['labels', 'Island Names'], ['portals', 'Portals'], ['ferries', 'Ferries'], ['npcs', 'Quests']]) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sx-btn'; b.textContent = (layers[lk] ? '✓ ' : '') + ll;
      b.style.cssText = `padding:3px 9px;font-size:11.5px;opacity:${layers[lk] ? 1 : 0.55}`;
      b.onclick = () => { layers[lk] = !layers[lk]; b.textContent = (layers[lk] ? '✓ ' : '') + ll; b.style.opacity = layers[lk] ? '1' : '0.55'; };
      lyRow.append(b);
    }
    const stage = document.createElement('div'); stage.style.cssText = 'perspective:1200px;display:flex;justify-content:center';
    const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 700;
    const applyTilt = () => { cv.style.cssText = `width:100%;max-height:calc(100vh - 185px);aspect-ratio:1200/700;object-fit:contain;border-radius:12px;cursor:${pinMode ? 'cell' : 'crosshair'};display:block;background:#3E9FC0;transition:transform .35s ease;box-shadow:0 18px 40px rgba(0,0,0,.35);transform:${tilt3d ? 'rotateX(14deg) scale(0.96)' : 'none'}`; };
    applyTilt(); stage.append(cv); card.append(stage);
    const tip = K.el('div', 'muted', 'Hover any building, city or pin (white outline) · Click for map inspector & sky-teleport'); tip.style.marginTop = '6px';
    const selBar = K.el('div', ''); selBar.style.cssText = 'display:none;margin-top:6px;padding:8px 10px;background:#1A2230;color:#fff;border:2px solid #7EE04A;border-radius:10px;align-items:center;gap:8px;flex-wrap:wrap;font:700 12px system-ui';
    card.append(tip, selBar);
    document.body.append(sheet); game.setInput?.(false);
    const view = { cx: -40, cz: -60, span: 1150 };
    const showSel = (h) => {
      selectedHit = h;
      if (!h) { selBar.style.display = 'none'; return; }
      const d = Math.round(Math.hypot(h.item.x - st.x, h.item.z - st.z));
      const room = h.kind === 'building' ? core.buildings.find(b => b.room.name === h.item.name) : null;
      selBar.style.display = 'flex';
      selBar.innerHTML = `<span style="color:#7EE8FF;font-weight:900">${h.kind === 'building' ? '🏠' : '🏝'} ${h.item.name}</span><span style="opacity:.78">${d}m away</span><span style="flex:1"></span>`;
      const mkBtn = (txt, fn, bg = '#2E3A4E') => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'sx-btn'; b.textContent = txt;
        b.style.cssText = `background:${bg};color:${bg === '#7EE04A' ? '#12200D' : '#fff'};border:none;padding:4px 10px;font-size:11.5px`;
        b.onclick = () => { game.audio.sfx.click?.(); fn(); };
        selBar.append(b);
      };
      mkBtn('⚡ Sky-Teleport', () => { close(); travel({ name: h.item.name, x: h.item.x, z: h.item.z + (h.kind === 'building' ? 7 : (h.item.hz || 16) * 0.45), face: 0 }); }, '#7EE04A');
      mkBtn('🧭 GPS Waypoint', () => { game.setWaypoint?.({ x: h.item.x, z: h.item.z, label: h.item.name, slug: room?.room?.slug }); game.toast?.(`GPS Waypoint set to ${h.item.name}`); });
      if (room) {
        mkBtn('🚶 Walk', () => { close(); window.__vt?.walkTo(room.room.slug); });
        mkBtn('📋 Profile', () => { close(); game.openProfile?.(room.room.slug); }, '#3D7FD9');
      }
      mkBtn('🚨 911 Here', () => { close(); window.__vt?.S?.dispatch?.call911({ service: 'police', locationText: h.item.name, islandId: h.kind === 'land' ? h.item.id : 'current' }); }, '#E2574C');
    };
    let T = null;
    const draw = () => {
      raf = requestAnimationFrame(draw); const k = Math.min(1, (performance.now() - t0) / 850), e = 1 - Math.pow(1 - k, 3);
      T = game.drawMap(cv, { cx: view.cx, cz: view.cz, span: view.span * (1.45 - 0.45 * e), detail: true, live: core.event?.live, theme, layers, hover: hoverHit || selectedHit, customPins, filter, tileLayout });
      mapApi = T;
      const g = cv.getContext('2d'); const now = performance.now();
      g.save(); g.globalAlpha = 0.14; g.strokeStyle = '#ffffff'; for (let y = 0; y < cv.height; y += 5) { g.beginPath(); g.moveTo(0, y); g.lineTo(cv.width, y); g.stroke(); } g.restore();
      locs.forEach((l, i) => {
        const appear = K.clamp((now - t0 - 350 - i * 55) / 340, 0, 1); if (!appear) return; const x = T.X(l.x), y = T.Y(l.z), bounce = appear < 1 ? Math.sin(appear * Math.PI) * 18 * (1 - appear) : 0;
        const on = hoverLoc === l, col = l.kind === 'portal' ? '#B07BE0' : l.kind === 'heli' ? '#F2C06B' : '#7EE04A';
        const pulse = (now / 900 + i * 0.13) % 1; g.strokeStyle = col; g.globalAlpha = (1 - pulse) * appear; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6 + pulse * 20, 0, 7); g.stroke(); g.globalAlpha = appear;
        g.fillStyle = col; g.strokeStyle = on ? '#FFFFFF' : '#1F2630'; g.lineWidth = on ? 3 : 2; g.beginPath(); g.moveTo(x, y - bounce); g.arc(x, y - 16 - bounce, on ? 11 : 8, Math.PI * 0.8, Math.PI * 2.2); g.closePath(); g.fill(); g.stroke();
        if (on || appear === 1 && view.span < 1300) { g.font = `800 ${on ? 16 : 11.5}px system-ui`; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#1F2630'; g.strokeText(l.name, x, y - 32 - bounce); g.fillStyle = '#fff'; g.fillText(l.name, x, y - 32 - bounce); }
        g.globalAlpha = 1;
      });
    };
    draw();
    const pick = (e) => { if (!T) return null; const r = cv.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * cv.width, my = (e.clientY - r.top) / r.height * cv.height; let best = null, bd = 26; for (const l of locs) { const d = Math.hypot(T.X(l.x) - mx, T.Y(l.z) - 16 - my); if (d < bd) { bd = d; best = l; } } return { best, mx, my }; };
    cv.addEventListener('pointermove', (e) => {
      const p = pick(e); if (!p) return;
      const h = !p.best ? mapApi?.hit?.(p.mx, p.my) : null;
      if (p.best !== hoverLoc || h?.item !== hoverHit?.item) {
        hoverLoc = p.best; hoverHit = h;
        tip.textContent = hoverLoc ? `⚡ ${hoverLoc.name} · click to GTA-V sky-teleport` : hoverHit ? `${hoverHit.kind === 'building' ? '🏠' : '🏝'} ${hoverHit.item.name} · click to teleport nearby` : 'Hover any building, city or pin to highlight (white outline)';
        if (hoverLoc || hoverHit) game.audio.sfx.tick?.();
      }
    });
    cv.addEventListener('click', (e) => {
      const p = pick(e); if (!p) return;
      if (pinMode && T) {
        const wx = view.cx + (p.mx - cv.width / 2) / T.s, wz = view.cz + (p.my - cv.height / 2) / T.s;
        customPins.push({ x: wx, z: wz, label: `PIN ${customPins.length + 1}` });
        localStorage.setItem('vt.atlasPins', JSON.stringify(customPins));
        pinMode = false; card.querySelector('[data-pin]').textContent = 'Add Pin'; applyTilt(); return;
      }
      if (p.best) { close(); travel(p.best); return; }
      const h = mapApi?.hit?.(p.mx, p.my);
      if (h) { showSel(h); return; }
    });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); view.span = Math.max(220, Math.min(1600, view.span * (e.deltaY > 0 ? 1.12 : 0.89))); }, { passive: false });
    card.querySelector('[data-q]').oninput = (e) => { filter = e.target.value; };
    card.querySelector('[data-th]').onchange = (e) => { theme = e.target.value; };
    card.querySelector('[data-tiles]').onchange = (e) => { tileLayout = e.target.value; };
    card.querySelector('[data-3d]').onclick = (e) => { tilt3d = !tilt3d; e.target.textContent = `2D-in-3D: ${tilt3d ? 'ON' : 'OFF'}`; applyTilt(); };
    card.querySelector('[data-pin]').onclick = (e) => { pinMode = !pinMode; e.target.textContent = pinMode ? 'Click Map…' : 'Add Pin'; applyTilt(); };
    card.querySelector('[data-boat]').onclick = () => { close(); window.__vt?.S?.vessels?.openOrderModal?.(); };
    sheet.querySelector('[data-x]').onclick = () => close();
    sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); });
    escH = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }; addEventListener('keydown', escH, true);
  }
  let escH = null;
  function close() { cancelAnimationFrame(raf); sheet?.remove(); sheet = null; if (escH) removeEventListener('keydown', escH, true); escH = null; game.setInput?.(true); }

  // ---- sky-cam travel
  let trip = null;
  function travel(l) {
    if (core.mode !== 'walk') core.setMode('walk', { instant: true });
    const cam = core.persp, from = cam.position.clone(), p0 = new THREE.Vector3(st.x, st.y, st.z), p1 = new THREE.Vector3(l.x, gen.groundAt(l.x, l.z, 60) ?? 0, l.z);
    trip = { t: 0, l, from, p0, p1, steps: 0, moved: false, title: null };
    trip.title = K.el('div', 'sx-big', ''); trip.title.style.cssText += ';font-size:40px;top:70%;transition:opacity .4s;opacity:0'; core.container.append(trip.title);
    trip.grain = K.el('div', 'sx-tint'); trip.grain.style.cssText += ';mix-blend-mode:normal;background:repeating-linear-gradient(0deg,rgba(255,255,255,.05) 0 1px,transparent 1px 3px);opacity:1'; core.container.append(trip.grain);
    const ctl = { world: true, get camera() { return core.persp; }, update: stepTrip, ambience: () => ({ height: 200, shore: 40, coast: 40, map: true }), exit() { trip?.title?.remove(); trip?.grain?.remove(); trip = null; core.post.grade.uniforms.flash.value = 0; }, esc() {} };
    core.enterExt(ctl); core.setPlayerVisible(true);
  }
  const HS = [26, 110, 320];
  function stepTrip(dt) {
    const T = trip; T.t += dt; const t = T.t, cam = core.persp;
    const up = (i, s, e) => { const k = K.clamp((t - s) / (e - s), 0, 1); return k * k * (3 - 2 * k); };
    // phase 1: three hard jumps up over the start
    let pos = new THREE.Vector3(), look = new THREE.Vector3();
    if (t < 1.7) { const step = t < 0.5 ? 0 : t < 1.05 ? 1 : 2; const s0 = [0, 0.5, 1.05][step]; const k = up(0, s0, s0 + 0.28); const hPrev = step === 0 ? 0 : HS[step - 1], h = hPrev + (HS[step] - hPrev) * k;
      pos.set(T.p0.x + 0.01, T.p0.y + 4 + h, T.p0.z + 0.01 + (step === 0 ? 6 * (1 - k) : 0)); look.copy(T.p0);
      if (step !== T.steps || (t > 0 && !T.started)) { T.started = true; if (step !== T.steps) T.steps = step; game.audio.sfx.skyStep(step); core.flash(0.25); core.shake(0.15); } }
    // phase 2: glide across
    else if (t < 3.5) { const k = up(0, 1.7, 3.5); pos.lerpVectors(T.p0, T.p1, k); pos.y = Math.max(T.p0.y, T.p1.y) + 4 + HS[2]; look.copy(pos).setY(0); look.z += 0.01;
      if (!T.glide) { T.glide = true; game.audio.sfx.skyUp(); T.title.textContent = T.l.name.toUpperCase(); T.title.style.opacity = '1'; }
      if (!T.moved && k > 0.5) { T.moved = true; st.x = T.l.x; st.z = T.l.z; st.y = T.p1.y + 0.05; st.vy = 0; st.swim = false; st.face = T.l.face ?? 0; st.yaw = st.face + Math.PI; st.pitch = 0.3; st.dist = 9.5; core.player.root.position.set(st.x, st.y, st.z); core.player.root.rotation.y = st.face; } }
    // phase 3: three jumps down, then hand back to the walk camera
    else { const tt = t - 3.5; const step = tt < 0.45 ? 0 : tt < 0.95 ? 1 : 2; const s0 = [0, 0.45, 0.95][step]; const k = up(0, 3.5 + s0, 3.5 + s0 + 0.26); const hs = [HS[2], HS[1], HS[0], 0]; const h = hs[step] + (hs[step + 1] - hs[step]) * k;
      pos.set(T.p1.x, T.p1.y + 4 + h, T.p1.z + 0.01 + (step === 2 ? 6 * k : 0)); look.copy(T.p1);
      if (step !== T.downStep) { T.downStep = step; game.audio.sfx.skyStep(2 - step); core.flash(0.25); }
      if (tt > 1.35) { T.title.style.opacity = '0'; game.audio.sfx.skyLand(); core.exitExt(); game.onTravel?.(T.l); return; } }
    cam.position.copy(pos); cam.up.set(0, 0, -1); cam.lookAt(look); cam.up.set(0, 1, 0);
    if (t > 3.5 + 0.95) { const kk = K.clamp((t - 4.45) / 0.9, 0, 1); const behind = new THREE.Vector3(st.x + Math.sin(st.yaw) * 9, st.y + 4, st.z + Math.cos(st.yaw) * 9); cam.position.lerp(behind, kk); cam.up.set(0, 1, 0); cam.lookAt(new THREE.Vector3(st.x, st.y + 1.5, st.z)); }
    if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); }
    core.post.grade.uniforms.flash.value = Math.max(core.post.grade.uniforms.flash.value, 0);
    core.player.update(dt, { speed: 0 });
  }

  // ---- animate the table: draw the live map into its texture a few times a second
  let acc = 0;
  core.addSystem({ update(dt, t) {
    rings.forEach((r, i) => { r.rotation.z = t * (0.3 + i * 0.25) * (i % 2 ? -1 : 1); r.position.y = 1.4 + i * 0.7 + Math.sin(t * 1.4 + i) * 0.08; });
    beamM && (beamM.opacity = 0.1 + Math.sin(t * 2) * 0.03);
    acc += dt; const near = Math.hypot(st.x - AX, st.z - AZ) < 60; if (acc > 0.5 && near && core.mode === 'walk') { acc = 0; game.drawMap(tex, { cx: -40, cz: -60, span: 1150, round: true, detail: false }); const g = tex.getContext('2d'); g.fillStyle = 'rgba(126,232,255,.25)'; g.fillRect(0, 0, 512, 512); ttex.needsUpdate = true; }
  } });
  core.skyTravel = (l) => travel(l);
  return { open, close, travel, locations };
}
