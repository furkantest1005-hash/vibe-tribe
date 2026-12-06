// Member buildings. One original style per kind of business; the room's theme colours paint it and its
// vote tiles add floors. Authored facing +z (door side) around the lot centre, 12 × 12 m lot.
import * as THREE from 'three';
import { M, G, mesh, boxB, cyl, canvasTex, shade, INK, hash, rng } from './toon.js';
import { drawPixelText, measure } from './pixelfont.js';
import { C, planter, bench, bush, bike, cone, bin, umbrellaTable } from './props.js';

const FH = 3.1; // floor height
const GLASS = () => M('#A9DCEB', { emissive: '#FFD98A', emissiveIntensity: 0, night: '#FFD98A' });
const FRAME = '#3A4150';

export const STYLE_RULES = [
  ['hangar', /deploy|launch|rocket|ship|cloud|devops|hosting/i],
  ['studio', /youtube|creator|video|podcast|stream|media|music|film/i],
  ['gym', /health|fitness|sport|gym|wellness|run/i],
  ['clubhouse', /community|club|social|tribe|members|dao/i],
  ['clocktower', /productiv|pomodoro|time|focus|calendar|habit/i],
  ['agency', /freelanc|agency|marketing|finance|invoice|consult|sales/i],
  ['tower', /communicat|messag|chat|voice|phone|mail/i],
  ['aframe', /web dev|website|web design|design|frontend/i],
  ['library', /educat|learn|school|course|book|tutor|vestige|history/i],
  ['gallery', /\bai\b|ai tools|art|canvas|gallery|creative/i],
  ['workshop', /developer|tools|code|software|maker|hardware|open source/i],
];
export const EXTERIOR_STYLES = ['auto', 'studio', 'workshop', 'agency', 'gallery', 'library', 'tower', 'clubhouse', 'aframe', 'gym', 'hangar', 'clocktower', 'kiosk'];
export const EXTERIOR_ROOFS = ['auto', 'flat', 'pitched', 'terrace', 'garden', 'dome', 'glass'];
export const EXTERIOR_FEATURES = ['awning', 'balcony', 'rooftop_garden', 'neon_sign', 'planters', 'bunting', 'patio_tables', 'solar_panels', 'flag', 'fountain', 'bike_rack', 'string_lights'];

export function styleFor(room) {
  const chosen = room.content?.room?.exterior?.style;
  if (chosen && chosen !== 'auto' && S[chosen]) return chosen;
  const cat = `${room.content?.profile?.category || ''} ${room.content?.profile?.tagline || ''}`;
  for (const [s, re] of STYLE_RULES) if (re.test(cat)) return s;
  return 'kiosk';
}

// ---------- parts ----------
function windows(w, floors, { cols, ww = 1.15, wh = 1.35, y0 = 0, door = false, frame = FRAME, sill = '#EFE9DC', fh = FH, shutters = null } = {}) {
  const g = new THREE.Group(); cols ??= Math.max(1, Math.round(w / 2.6));
  for (let f = 0; f < floors; f++) for (let i = 0; i < cols; i++) {
    const x = (i - (cols - 1) / 2) * (w / cols);
    if (door && f === 0 && Math.abs(x) < 1.7) continue;
    const y = y0 + f * fh + fh * 0.56;
    g.add(mesh(G.box(ww + 0.22, wh + 0.22, 0.1), frame, x, y, 0.03));
    g.add(mesh(G.box(ww, wh, 0.12), GLASS(), x, y, 0.06, { noOutline: true }));
    g.add(mesh(G.box(0.07, wh, 0.14), frame, x, y, 0.08, { noOutline: true }));
    if (sill) g.add(boxB(ww + 0.4, 0.1, 0.28, sill, x, y - wh / 2 - 0.2, 0.12));
    if (shutters) for (const s of [-1, 1]) g.add(boxB(0.36, wh, 0.08, shutters, x + s * (ww / 2 + 0.3), y - wh / 2, 0.06));
  }
  return g;
}
function door(color, { w = 1.5, h = 2.3, awning = null, step = true } = {}) {
  const g = new THREE.Group();
  g.add(boxB(w + 0.35, h + 0.2, 0.12, FRAME, 0, 0, 0.03), boxB(w, h, 0.16, color, 0, 0, 0.06));
  g.add(boxB(w * 0.42, h * 0.45, 0.18, GLASS(), -w * 0.23, h * 0.42, 0.06, { noOutline: true }), boxB(w * 0.42, h * 0.45, 0.18, GLASS(), w * 0.23, h * 0.42, 0.06, { noOutline: true }));
  g.add(mesh(G.sph(0.07, 0), '#F2C06B', w * 0.38, h * 0.45, 0.2, { noOutline: true }));
  if (step) g.add(boxB(w + 1, 0.16, 0.8, '#D8D2C4', 0, 0, 0.45));
  if (awning) g.add(stripedAwning(w + 1.2, awning, 0, h + 0.35, 0.55));
  return g;
}
function stripedAwning(w, color, x, y, z) {
  const g = new THREE.Group(), n = Math.max(3, Math.round(w / 0.55)), sw = w / n;
  for (let i = 0; i < n; i++) g.add(mesh(G.box(sw, 0.08, 1.1), i % 2 ? '#F7F3EA' : color, x - w / 2 + sw * (i + 0.5), y, z, { rx: 0.38 }));
  for (let i = 0; i < n; i++) g.add(mesh(G.cyl(sw / 2, sw / 2, 0.08, 8, 1, false, 0, Math.PI), i % 2 ? '#F7F3EA' : color, x - w / 2 + sw * (i + 0.5), y - 0.25, z + 0.55, { rz: Math.PI / 2, ry: Math.PI / 2, noOutline: true }));
  return g;
}
/** Name board with the pixel font. Kept dynamic (own texture). */
export function nameBoard(text, { bg = '#EFECE4', fg = INK, border = INK, accent = C.lime, w = 6, h = 1.2, depth = 0.22 } = {}) {
  const label = text.toUpperCase().slice(0, 22);
  const cw = 768, ch = Math.round(cw * h / w);
  const tex = canvasTex(cw, ch, (ctx) => {
    ctx.fillStyle = border; ctx.fillRect(0, 0, cw, ch); ctx.fillStyle = bg; ctx.fillRect(8, 8, cw - 16, ch - 16);
    ctx.fillStyle = accent; ctx.fillRect(8, ch - 26, cw - 16, 18);
    let px = 14; while (measure(label, px) > cw - 60 && px > 3) px--;
    drawPixelText(ctx, label, (cw - measure(label, px)) / 2, (ch - 18 - 7 * px) / 2, px, { color: fg, shadow: 'rgba(0,0,0,.18)' });
  });
  tex.magFilter = THREE.NearestFilter;
  const side = M(border);
  const m = new THREE.Mesh(G.box(w, h, depth), [side, side, side, side, new THREE.MeshBasicMaterial({ map: tex }), side]);
  m.userData.dynamic = true; m.castShadow = true;
  return m;
}
const rocket = (accent) => {
  const g = new THREE.Group();
  g.add(cyl(1.6, 1.8, 0.6, C.stone2, 0, 0, 0, { seg: 10 }));
  g.add(cyl(0.75, 0.75, 4.2, '#F4F1EA', 0, 0.6, 0, { seg: 12 }), cyl(0.76, 0.76, 0.5, accent, 0, 2.6, 0, { seg: 12 }));
  g.add(mesh(G.cone(0.75, 1.8, 12), accent, 0, 5.7, 0));
  g.add(mesh(G.cyl(0.32, 0.32, 0.1, 12), GLASS(), 0, 3.9, 0.72, { rx: Math.PI / 2, noOutline: true }));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.add(mesh(G.box(0.12, 1.3, 0.9), accent, Math.sin(a) * 0.9, 1.25, Math.cos(a) * 0.9, { ry: a })); }
  for (const x of [-1.3, 1.3]) g.add(boxB(0.18, 4.6, 0.18, '#C64B3E', x, 0.6, -0.4));
  return g;
};
const dish = (s = 1) => { const g = new THREE.Group(); g.add(cyl(0.12, 0.18, 0.9 * s, C.metal, 0, 0, 0, { seg: 6 })); g.add(mesh(G.sph(0.9 * s, 1), '#E8ECEF', 0, 1.2 * s, 0.1, { s: [1, 1, 0.35], rx: -0.6 })); g.add(cyl(0.04, 0.04, 0.8 * s, C.dark, 0, 1.1 * s, 0.45, { rx: -0.6, seg: 4 })); return g; };
const flag = (color, h = 4) => { const g = new THREE.Group(); g.add(cyl(0.06, 0.06, h, C.dark, 0, 0, 0, { seg: 5 })); const f = mesh(G.box(1.3, 0.8, 0.04), color, 0.68, h - 0.5, 0); f.userData.dynamic = true; f.userData.flag = true; g.add(f); return g; };
const bunting = (len, y, colors) => { const g = new THREE.Group(); const n = Math.floor(len / 0.6); for (let i = 0; i < n; i++) { const x = -len / 2 + (i + 0.5) * len / n, sag = Math.sin((i + 0.5) / n * Math.PI) * 0.45; g.add(mesh(G.cone(0.22, 0.45, 3), colors[i % colors.length], x, y - sag - 0.22, 0, { rx: Math.PI, noOutline: true, noShadow: true })); } return g; };

// ---------- styles ----------
// Each returns { g, w, d, h } with the building body centred at x=0, front face at z = d/2.
const S = {
  workshop(t, fl) {
    const g = new THREE.Group(), w = 9.4, d = 7.6, h = FH * fl + 0.6, wall = '#C96A4E';
    g.add(boxB(w, h, d, wall, 0, 0, 0), boxB(w + 0.3, 0.5, d + 0.3, '#A9533B', 0, 0, 0));
    for (let i = 0; i < 3; i++) { const tw = w / 3; g.add(mesh(G.roof(d - 0.4, 1.6, tw), i % 2 ? '#5C6675' : '#6B7686', -w / 2 + tw * (i + 0.5), h, 0, { ry: Math.PI / 2, s: [1, 1, 1] })); g.add(boxB(tw - 0.4, 1.2, 0.1, GLASS(), -w / 2 + tw * (i + 0.5), h + 0.1, -d / 2 + 0.55, { noOutline: true, rx: -0.5 })); }
    const gd = new THREE.Group(); gd.position.set(-1.9, 0, d / 2);
    gd.add(boxB(4.0, 3.2, 0.12, FRAME, 0, 0, 0.02)); for (let i = 0; i < 6; i++) gd.add(boxB(3.7, 0.46, 0.18, i % 2 ? '#E8E2D2' : t.accent, 0, 0.08 + i * 0.5, 0.06, { noOutline: i > 0 }));
    g.add(gd);
    const dr = door(t.accent, { w: 1.3 }); dr.position.set(2.6, 0, d / 2); g.add(dr);
    const ws = windows(w, fl - 1, { y0: FH + 0.6, cols: 3 }); ws.position.z = d / 2; g.add(ws);
    g.add(boxB(0.9, 3, 0.9, '#8E4A37', w / 2 - 1, h, -1.5), boxB(1.1, 0.3, 1.1, C.dark, w / 2 - 1, h + 3, -1.5));
    for (let i = 0; i < 3; i++) g.add(boxB(0.8, 0.8, 0.8, C.wood, w / 2 + 0.7, i === 2 ? 0.8 : 0, 2.8 - (i % 2) * 0.9));
    g.add(cyl(0.38, 0.38, 1, '#3E6E8E', -w / 2 - 0.6, 0, 3.0, { seg: 10 }), cyl(0.38, 0.38, 1, '#C64B3E', -w / 2 - 0.6, 0, 2.1, { seg: 10 }));
    // big wrench sign on the wall
    const wr = new THREE.Group(); wr.add(boxB(0.35, 2.4, 0.15, '#DDE3E8', 0, -1.2, 0), mesh(G.torus(0.45, 0.17, 6, 12, Math.PI * 1.5), '#DDE3E8', 0, 1.35, 0, { rz: -Math.PI * 0.25 }));
    wr.position.set(-w / 2 - 0.12, h * 0.55, 0); wr.rotation.set(0, -Math.PI / 2, 0.6); g.add(wr);
    return { g, w, d, h: h + 1.6, roofY: h, signY: 3.75, signX: -1.9 };
  },
  hangar(t, fl) {
    const g = new THREE.Group(), r = 3.6 + fl * 0.45, len = 8.4, w = r * 2;
    g.add(boxB(w + 0.6, 0.35, len + 0.4, C.stone2, 0, 0, -0.4));
    g.add(mesh(G.halfCyl(r, len, 18), '#D3D9DE', 0, 0.35, -0.4));
    for (let i = 0; i <= 5; i++) g.add(mesh(G.torus(r + 0.03, 0.08, 4, 20, Math.PI), '#9AA5B0', 0, 0.35, -0.4 - len / 2 + i * len / 5, { noOutline: true }));
    const front = new THREE.Mesh(new THREE.CircleGeometry(r, 20, 0, Math.PI), M(t.walls || '#EEF1F4')); front.position.set(0, 0.35, len / 2 - 0.4 + 0.01); g.add(front);
    g.add(boxB(r * 1.15, r * 0.78, 0.2, FRAME, 0, 0.35, len / 2 - 0.4), boxB(r * 1.0, r * 0.7, 0.24, '#2B3340', 0, 0.35, len / 2 - 0.4, { noOutline: true }));
    for (let i = 0; i < 4; i++) g.add(boxB(r * 1.0, 0.06, 0.3, t.accent, 0, 0.6 + i * 0.6, len / 2 - 0.3, { noOutline: true }));
    const rk = rocket(t.accent); rk.position.set(w / 2 + 1.0, 0, len / 2 - 1.8); rk.scale.setScalar(0.95); g.add(rk);
    const rGlow = mesh(G.cyl(0.55, 0.7, 0.25, 12), M('#FF8A2A', { emissive: '#FF5A2A', emissiveIntensity: 1.4 }), w / 2 + 1.0, 0.65, len / 2 - 1.8, { noOutline: true }); rGlow.userData.dynamic = true; rGlow.userData.blink = true; g.add(rGlow);
    g.add(cyl(0.05, 0.05, 4.5, C.dark, -w / 2 - 0.3, 0, 2.5, { seg: 5 }));
    const sock = mesh(G.cone(0.3, 1.4, 8), C.orange, -w / 2 + 0.3, 4.3, 2.5, { rz: Math.PI / 2, noOutline: true }); sock.userData.dynamic = true; sock.userData.sock = true; g.add(sock);
    return { g, w: w + 2, d: len, h: r + 0.4, roofY: r + 0.35, signY: r * 0.78 + 0.85, signW: r * 1.6 };
  },
  studio(t, fl) {
    const g = new THREE.Group(), w = 9.2, d = 8.0, h = FH * (fl + 1);
    g.add(boxB(w, h, d, '#3B4252', 0, 0, 0), boxB(w + 0.25, 0.42, d + 0.25, t.accent, 0, h, 0));
    for (const [cx, cz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) g.add(boxB(0.35, h + 0.3, 0.35, '#252B36', cx, 0, cz));
    for (let i = 0; i < Math.floor(h / 0.9); i++) g.add(boxB(w + 0.05, 0.08, d + 0.05, '#454D5F', 0, 0.45 + i * 0.9, 0, { noOutline: true }));
    const ws = windows(w, fl + 1, { door: true, cols: 3, frame: t.accent, sill: null }); ws.position.z = d / 2; g.add(ws);
    const dr = door('#E2574C', { awning: t.accent }); dr.position.z = d / 2; g.add(dr);
    const air = mesh(G.box(2.8, 0.96, 0.32), M('#FF5A4E', { emissive: '#FF3B30', emissiveIntensity: 0.7 }), 0, h - 1.0, d / 2 + 0.2); g.add(air);
    const airTex = canvasTex(256, 96, (ctx) => { ctx.fillStyle = '#FF3B30'; ctx.fillRect(0, 0, 256, 96); drawPixelText(ctx, 'ON AIR', 26, 24, 6.5, { color: '#FFFFFF', shadow: '#9E1F18' }); });
    const airFace = new THREE.Mesh(G.plane(2.65, 0.88), new THREE.MeshBasicMaterial({ map: airTex })); airFace.position.set(0, h - 1.0, d / 2 + 0.37); airFace.userData.dynamic = true; g.add(airFace);
    const ds = dish(1.2); ds.position.set(-w / 2 + 1.7, h + 0.4, -1.2); ds.userData.dynamic = true; ds.userData.spin = true; g.add(ds);
    g.add(boxB(0.12, 5, 0.12, C.metal, w / 2 - 1, h + 0.4, -2), boxB(1.4, 0.08, 0.08, C.metal, w / 2 - 1, h + 3.5, -2), boxB(1, 0.08, 0.08, C.metal, w / 2 - 1, h + 4.3, -2));
    const blink = mesh(G.sph(0.24, 0), M('#FF5A4E', { emissive: '#FF3B30', emissiveIntensity: 1.3 }), w / 2 - 1, h + 5.5, -2, { noOutline: true }); blink.userData.dynamic = true; blink.userData.blink = true; g.add(blink);
    // giant 3D camera + play button marquee on side + roof
    const pb = new THREE.Group(); pb.add(boxB(3.4, 2.3, 0.32, '#FF3B30', 0, 0, 0)); pb.add(mesh(G.cone(0.66, 1.15, 3), '#FFFFFF', 0, 1.15, 0.25, { rz: -Math.PI / 2, s: [1, 1, 0.3], noOutline: true }));
    pb.position.set(w / 2 + 0.22, h * 0.48, 0); pb.rotation.y = Math.PI / 2; g.add(pb);
    const roofCam = new THREE.Group(); roofCam.add(boxB(1.4, 0.9, 1.0, '#1B202A', 0, 0.6, 0), cyl(0.32, 0.38, 0.8, '#2D3442', 0, 0.65, 0.75, { rx: Math.PI / 2, seg: 12 }), mesh(G.sph(0.14, 0), M('#FF3B30', { emissive: '#FF3B30', emissiveIntensity: 1.4 }), 0.45, 1.1, 0.3, { noOutline: true }));
    roofCam.position.set(0, h + 0.45, 1.4); roofCam.userData.dynamic = true; roofCam.userData.spin = true; g.add(roofCam);
    return { g, w, d, h: h + 5.5, roofY: h, signY: FH + 0.4 };
  },
  gym(t, fl) {
    const g = new THREE.Group(), w = 9.6, d = 8, h = FH * fl + 0.8;
    const glass = M('#BFE6EE', { transparent: true, opacity: 0.55, emissive: '#C9A860', emissiveIntensity: 0, night: '#B89650' });
    g.add(boxB(w + 0.4, 0.4, d + 0.4, '#E3E7EA', 0, 0, 0));
    g.add(mesh(G.box(w - 0.3, h - 0.6, d - 0.3), glass, 0, 0.4 + (h - 0.6) / 2, 0, { noOutline: true }));
    g.add(boxB(w - 2, h - 0.6, d - 2, '#F3F5F7', 0, 0.4, -0.3));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(boxB(0.35, h - 0.4, 0.35, t.accent, x * (w / 2 - 0.2), 0.4, z * (d / 2 - 0.2)));
    for (let f = 1; f <= fl; f++) g.add(boxB(w + 0.2, 0.35, d + 0.2, f === fl ? t.accent : '#E3E7EA', 0, Math.min(h, 0.4 + f * FH), 0));
    for (let i = 0; i < 3; i++) { g.add(boxB(1.4, 0.35, 0.5, C.dark, -3 + i * 3, 0.4, d / 2 - 1.2)); g.add(boxB(0.12, 1.1, 0.12, C.dark, -3 + i * 3 + 0.5, 0.4, d / 2 - 1.2)); }
    const db = new THREE.Group(); db.add(cyl(0.18, 0.18, 4, '#C9CED3', 0, -2, 0, { seg: 10 })); for (const s of [-1, 1]) { db.add(cyl(1.0, 1.0, 0.5, C.dark, 0, s * 1.9 - 0.25, 0, { seg: 14 })); db.add(cyl(0.8, 0.8, 0.4, t.accent, 0, s * 1.45 - 0.2, 0, { seg: 14 })); }
    db.rotation.z = Math.PI / 2; db.position.set(0, h + 1.5, 0); db.userData.dynamic = true; db.userData.bob = true; g.add(db, boxB(0.5, 0.6, 0.5, C.dark, -1, h + 0.3, 0), boxB(0.5, 0.6, 0.5, C.dark, 1, h + 0.3, 0));
    const dr = door(t.accent, { awning: t.accent }); dr.position.z = d / 2; g.add(dr);
    g.add(flag(t.accent, 5).translateX(w / 2 + 0.8).translateZ(d / 2 - 0.5), flag('#FFFFFF', 4.2).translateX(w / 2 + 0.8).translateZ(d / 2 - 2.2));
    return { g, w, d, h: h + 2.6, roofY: h, signY: Math.min(h, 0.4 + FH) - 0.5 };
  },
  clubhouse(t, fl) {
    const g = new THREE.Group(), w = 9.6, d = 7.2, h = FH * fl + 0.4;
    g.add(boxB(w + 0.4, 0.6, d + 2.6, C.wood2, 0, 0, 1.1));
    for (let i = 0; i < Math.floor(h / 0.55); i++) g.add(boxB(w, 0.55, d, i % 2 ? '#B98757' : '#AA7A4C', 0, 0.6 + i * 0.55, 0, { noOutline: i % 3 !== 0 }));
    g.add(mesh(G.roof(w + 1.4, 3.4, d + 1.6), '#4C8E6A', 0, 0.6 + h, 0));
    g.add(mesh(G.roof(w + 1.5, 0.3, d + 1.8), INK, 0, 0.6 + h - 0.05, 0, { noOutline: true }));
    const ws = windows(w, fl, { door: true, cols: 4, y0: 0.6, shutters: t.accent, frame: '#5B4330' }); ws.position.z = d / 2; g.add(ws);
    const dr = door('#7A4E2E', { awning: null }); dr.position.set(0, 0.6, d / 2); g.add(dr);
    g.add(boxB(w, 0.2, 2.4, '#8E6440', 0, 3.4, d / 2 + 1.2));
    for (const x of [-w / 2 + 0.3, -1.8, 1.8, w / 2 - 0.3]) g.add(boxB(0.28, 2.8, 0.28, C.wood2, x, 0.6, d / 2 + 2.2));
    g.add(bunting(w, 3.3, [t.accent, C.gold, C.red, '#FFFFFF']).translateZ(d / 2 + 2.35));
    g.add(boxB(1.0, 2.5, 1.0, C.stone, w / 2 - 1.5, h, -1.2));
    const coin = mesh(G.cyl(1.1, 1.1, 0.24, 18), M('#F2C06B', { emissive: '#E4B24A', emissiveIntensity: 0.45 }), 0, 0.6 + h + 3.4, 0, { rx: Math.PI / 2 }); coin.userData.dynamic = true; coin.userData.spin = true; g.add(coin);
    g.add(flag(t.accent, 6).translateX(-w / 2 - 0.6).translateZ(d / 2 + 2));
    g.add(bench(0).translateX(3).translateZ(d / 2 + 1.4).translateY(0.6));
    return { g, w, d: d + 2.6, h: h + 4.8, roofY: 0.6 + h, signY: 3.75, signZ: d / 2 + 2.35, dz: 1.1 };
  },
  clocktower(t, fl) {
    const g = new THREE.Group(), w = 8.6, d = 7.2, h = FH * fl + 0.3, th = h + 6.5, wall = '#F0E4CF';
    g.add(boxB(w, h, d, wall, -1, 0, 0), mesh(G.roof(w + 0.6, 2.2, d + 0.6), '#C64B3E', -1, h, 0));
    const ws = windows(w, fl, { door: true, cols: 3, shutters: '#C64B3E' }); ws.position.set(-1, 0, d / 2); g.add(ws);
    const dr = door('#C64B3E', { awning: '#C64B3E' }); dr.position.set(-1, 0, d / 2); g.add(dr);
    const tx = w / 2 + 0.2; g.add(boxB(3.2, th, 3.2, '#E5D5B8', tx, 0, -0.5), boxB(3.5, 0.3, 3.5, '#C9B48F', tx, th, -0.5), boxB(3.5, 0.3, 3.5, '#C9B48F', tx, h, -0.5));
    g.add(mesh(G.cone(2.5, 3.2, 4), '#C64B3E', tx, th + 1.9, -0.5, { ry: Math.PI / 4 }), mesh(G.sph(0.3, 0), C.gold, tx, th + 3.6, -0.5));
    const face = canvasTex(256, 256, (ctx) => { ctx.fillStyle = '#1F2630'; ctx.beginPath(); ctx.arc(128, 128, 126, 0, 7); ctx.fill(); ctx.fillStyle = '#FFF8EA'; ctx.beginPath(); ctx.arc(128, 128, 112, 0, 7); ctx.fill(); ctx.fillStyle = '#E2574C'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.fillRect(128 + Math.sin(a) * 92 - 6, 128 - Math.cos(a) * 92 - 6, 12, 12); } });
    const hands = [];
    for (const [rx, z, x] of [[0, 1.16, 0], [Math.PI, -2.16, 0]]) {
      const dial = new THREE.Mesh(new THREE.CircleGeometry(1.25, 28), new THREE.MeshBasicMaterial({ map: face })); dial.position.set(tx + x, th - 1.6, z - 0.5 + 0.5 + (rx ? 0 : 0)); dial.rotation.y = rx; dial.userData.dynamic = true; g.add(dial);
      const hh = mesh(G.box(0.14, 0.7, 0.05), INK, 0, 0.3, 0.03, { noOutline: true }), mh = mesh(G.box(0.1, 1.0, 0.05), INK, 0, 0.45, 0.05, { noOutline: true });
      const ph = new THREE.Group(), pm = new THREE.Group(); ph.add(hh); pm.add(mh); dial.add(ph, pm); hands.push({ h: ph, m: pm });
    }
    g.userData.clock = hands;
    return { g, w: w + 4, d, h: th + 4, roofY: h, signY: FH + 0.3, signX: -1, bodyX: 1 };
  },
  agency(t, fl) {
    const g = new THREE.Group(), w = 9.2, d = 7.6, h1 = FH * fl, wall = '#F3F0E8';
    g.add(boxB(w, h1, d, wall, 0, 0, 0));
    g.add(boxB(w - 2.4, FH, d - 1.6, t.accent, -0.8, h1, -0.4), boxB(w - 2.2, 0.25, d - 1.4, INK, -0.8, h1 + FH, -0.4));
    for (let i = 0; i < 6; i++) g.add(boxB(0.18, FH - 0.2, 0.2, '#FFFFFF', -0.8 - (w - 2.4) / 2 + 0.6 + i * ((w - 3.6) / 5), h1 + 0.1, d / 2 - 1.1, { noOutline: true }));
    g.add(boxB(w + 0.3, 0.3, d + 0.3, INK, 0, h1, 0));
    g.add(mesh(G.box(w - 0.6, FH * 0.7, 0.14), GLASS(), 0, FH * 0.45, d / 2 + 0.02, { noOutline: true }));
    for (let i = 0; i < 5; i++) g.add(boxB(0.12, FH * 0.7, 0.18, FRAME, -w / 2 + 0.3 + i * (w - 0.6) / 4, FH * 0.1, d / 2 + 0.02));
    const ws = windows(w, fl - 1, { y0: FH, cols: 4, frame: INK, sill: null }); ws.position.z = d / 2; g.add(ws);
    g.add(stripedAwning(w - 0.4, t.accent, 0, FH * 0.95, d / 2 + 0.6));
    for (const x of [-3, 3]) g.add(bush(x).translateX(x).translateY(h1 + 0.3).translateZ(d / 2 - 0.6));
    g.add(umbrellaTable(t.accent).translateX(w / 2 + 0.8).translateZ(d / 2 + 0.3));
    return { g, w, d, h: h1 + FH + 0.3, roofY: h1 + FH, signY: FH + 0.6 };
  },
  tower(t, fl) {
    const g = new THREE.Group(), w = 8.2, d = 7.4, h = FH * (fl + 1), wall = '#E3EEF6';
    g.add(boxB(w, h, d, wall, 0, 0, 0));
    for (let f = 1; f <= fl + 1; f++) g.add(boxB(w + 0.3, 0.22, d + 0.3, t.accent, 0, f * FH - 0.1, 0, { noOutline: f !== fl + 1 }));
    const ws = windows(w, fl + 1, { door: true, cols: 3, frame: '#2F5F8A' }); ws.position.z = d / 2; g.add(ws);
    const ws2 = windows(d, fl + 1, { cols: 2, frame: '#2F5F8A' }); ws2.position.x = w / 2; ws2.rotation.y = Math.PI / 2; g.add(ws2);
    const dr = door(t.accent, { awning: t.accent }); dr.position.z = d / 2; g.add(dr);
    // giant speech bubble sculpture
    const bub = new THREE.Group(); bub.add(mesh(G.sph(1.6, 2), '#FFFFFF', 0, 0, 0, { s: [1.35, 1, 0.55] })); bub.add(mesh(G.cone(0.6, 1.2, 3), '#FFFFFF', -0.9, -1.2, 0, { rz: 0.6 }));
    for (let i = -1; i <= 1; i++) bub.add(mesh(G.sph(0.24, 1), t.accent, i * 0.7, 0.05, 0.85, { noOutline: true }));
    bub.position.set(-1, h + 2.6, 0); bub.userData.dynamic = true; bub.userData.bob = true; g.add(bub);
    g.add(boxB(0.3, 1.2, 0.3, C.metal, -1.4, h, 0), boxB(0.3, 0.9, 0.3, C.metal, -0.4, h, 0));
    // antenna mast
    g.add(boxB(0.12, 6, 0.12, C.metal, w / 2 - 1.2, h, -2.2)); for (let i = 0; i < 3; i++) g.add(boxB(1.6 - i * 0.4, 0.07, 0.07, C.metal, w / 2 - 1.2, h + 2 + i * 1.3, -2.2));
    const bl = mesh(G.sph(0.2, 0), M('#FF5A4E', { emissive: '#FF3B30', emissiveIntensity: 1 }), w / 2 - 1.2, h + 6.1, -2.2, { noOutline: true }); bl.userData.dynamic = true; bl.userData.blink = true; g.add(bl);
    return { g, w, d, h: h + 6, roofY: h, signY: FH + 0.3 };
  },
  aframe(t, fl) {
    const g = new THREE.Group(), w = 8.4, d = 8.4, h = 5.2 + fl * 1.6;
    g.add(boxB(w + 1.6, 0.5, d + 1.0, C.wood2, 0, 0, 0.5));
    const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.closePath();
    const body = new THREE.ExtrudeGeometry(sh, { depth: d - 1, bevelEnabled: false }); body.translate(0, 0, -(d - 1) / 2);
    g.add(mesh(body, '#F1E6D0', 0, 0.5, 0));
    for (const s of [-1, 1]) g.add(mesh(G.box(0.4, Math.hypot(w / 2, h) + 0.8, d + 0.3), t.accent, s * w / 4, 0.5 + h / 2, 0, { rz: s * Math.atan2(w / 2, h) }));
    const glassTri = new THREE.Shape(); glassTri.moveTo(-w / 2 + 1.2, 0); glassTri.lineTo(w / 2 - 1.2, 0); glassTri.lineTo(0, h - 1.8); glassTri.closePath();
    g.add(mesh(new THREE.ExtrudeGeometry(glassTri, { depth: 0.12, bevelEnabled: false }), GLASS(), 0, 0.5 + 0.3, (d - 1) / 2, { noOutline: true }));
    for (let i = 1; i < 4; i++) g.add(boxB(w - 2.4 - i * (w - 2.4) / 4 * 0.9, 0.1, 0.2, FRAME, 0, 0.5 + 0.3 + i * (h - 1.8) / 4, (d - 1) / 2 + 0.1, { noOutline: true }));
    g.add(boxB(0.12, h - 1.8, 0.2, FRAME, 0, 0.8, (d - 1) / 2 + 0.1, { noOutline: true }));
    const dr = door(t.accent, { step: false }); dr.position.set(0, 0.5, (d - 1) / 2 + 0.05); g.add(dr);
    for (const x of [-w / 2 - 0.4, w / 2 + 0.4]) g.add(boxB(0.12, 1, 0.12, C.wood2, x, 0.5, d / 2 + 0.9));
    g.add(boxB(w + 0.8, 0.08, 0.1, C.wood2, 0, 1.4, d / 2 + 0.9));
    g.add(cyl(0.14, 0.14, h * 0.45, '#5D6672', w / 4 + 0.6, 0.5 + h * 0.5, -1.5, { seg: 6 }));
    // glowing floating web orb above apex
    const wpOrb = mesh(G.torus(0.75, 0.16, 8, 20), M(t.accent, { emissive: t.accent, emissiveIntensity: 0.65 }), 0, h + 1.4, 0); wpOrb.userData.dynamic = true; wpOrb.userData.spin = true; g.add(wpOrb);
    g.add(bike(0.3).translateX(-w / 2 - 0.2).translateZ(d / 2 + 0.4));
    return { g, w: w + 1.6, d: d + 1, h: h + 2.4, signY: 0.5 + h * 0.48, signW: 4.2, signZ: (d - 1) / 2 + 0.22, dz: 0.5 };
  },
  library(t, fl) {
    const g = new THREE.Group(), w = 10, d = 7.8, h = FH * fl + 1, wall = '#EFE8DA';
    g.add(boxB(w + 1, 0.4, d + 2.2, C.stone, 0, 0, 0.8), boxB(w + 0.4, 0.4, d + 1.6, C.stone2, 0, 0.4, 0.6));
    g.add(boxB(w, h, d, wall, 0, 0.8, 0));
    for (let i = 0; i < 6; i++) { const x = -w / 2 + 0.7 + i * (w - 1.4) / 5; g.add(cyl(0.36, 0.42, h - 0.4, '#FAF6EC', x, 0.8, d / 2 + 0.9, { seg: 10 }), boxB(1, 0.3, 1, wall, x, 0.8 + h - 0.4, d / 2 + 0.9)); }
    g.add(boxB(w + 0.4, 0.5, 2.6, wall, 0, 0.8 + h - 0.1, d / 2 + 0.6));
    g.add(mesh(G.roof(w + 0.6, 1.8, 2.8), '#DDD2BC', 0, 0.8 + h + 0.4, d / 2 + 0.6, { ry: 0 }));
    g.add(mesh(G.roof(w + 0.2, 1.6, d), '#C9BBA0', 0, 0.8 + h, -0.4));
    g.add(cyl(2.0, 2.0, 1, wall, 0, 0.8 + h + 1.4, -0.8, { seg: 16 }), mesh(G.sph(2.0, 2), t.accent, 0, 0.8 + h + 2.4, -0.8, { s: [1, 0.85, 1] }));
    const finials = mesh(G.sph(0.32, 0), M(C.gold, { emissive: '#E4B24A', emissiveIntensity: 0.75 }), 0, 0.8 + h + 4.35, -0.8); finials.userData.dynamic = true; finials.userData.bob = true; g.add(finials);
    const ws = windows(w, fl, { door: true, cols: 4, y0: 0.8, wh: 1.8, frame: '#6B5A45' }); ws.position.z = d / 2; g.add(ws);
    const dr = door('#6B4A2E', { h: 2.6 }); dr.position.set(0, 0.8, d / 2); g.add(dr);
    const books = new THREE.Group(); ['#E2574C', '#3D7FD9', C.gold, '#4C9A4A', '#B07BE0'].forEach((c, i) => books.add(boxB(1.6 - i * 0.1, 0.35, 1.1, c, (i % 2) * 0.12, i * 0.35, 0, { ry: i * 0.18 })));
    books.position.set(w / 2 + 1.2, 0, d / 2 + 1.4); g.add(books);
    return { g, w, d: d + 2.2, h: h + 5, roofY: 0.8 + h, signY: 0.8 + h - 0.1, signZ: d / 2 + 1.95, dz: 0.8 };
  },
  gallery(t, fl) {
    const g = new THREE.Group(), w = 9.4, d = 7.6, h = FH * fl + 1.2;
    g.add(boxB(w, h, d, '#FAFAF7', 0, 0, 0), boxB(w + 0.2, 0.25, d + 0.2, INK, 0, h, 0));
    for (let i = 0; i < 4; i++) g.add(mesh(G.roof(d - 1, 1.2, 1.8), i % 2 ? t.accent : '#EDEAF5', -w / 2 + 1.3 + i * 2.25, h + 0.25, 0, { ry: Math.PI / 2 }));
    // tilted giant frame with a painted canvas + glowing rooftop AI cube
    const cube = mesh(G.box(1.6, 1.6, 1.6), M(t.accent, { emissive: t.accent, emissiveIntensity: 0.45 }), -2.4, h + 2.2, 0, { rx: 0.5, rz: 0.6 });
    cube.userData.dynamic = true; cube.userData.spin = true; g.add(cube);
    const art = canvasTex(256, 192, (ctx) => { ctx.fillStyle = '#FFFDF6'; ctx.fillRect(0, 0, 256, 192); const r = rng(hash(t.accent)); for (let i = 0; i < 9; i++) { ctx.fillStyle = [t.accent, t.screen || '#72C6BD', '#F2C06B', '#E2574C', '#1F2630'][i % 5]; ctx.beginPath(); ctx.arc(r() * 256, r() * 192, 18 + r() * 46, 0, 7); ctx.fill(); } });
    const fr = new THREE.Group(); fr.add(boxB(5.2, 3.9, 0.35, '#D9A441', 0, 0, 0)); const cv = new THREE.Mesh(G.plane(4.6, 3.3), new THREE.MeshBasicMaterial({ map: art })); cv.position.set(0, 1.95, 0.19); cv.userData.dynamic = true; fr.add(cv);
    fr.position.set(1.2, h * 0.42, d / 2 + 0.35); fr.rotation.z = -0.06; g.add(fr);
    const dr = door(INK); dr.position.set(-3, 0, d / 2); g.add(dr);
    for (let i = 0; i < 5; i++) g.add(mesh(G.sph(0.45 + i * 0.05, 1), [t.accent, '#F2C06B', '#E2574C', '#72C6BD', '#3D7FD9'][i], -w / 2 - 0.3, 0.35 + i * 0.05, d / 2 - 0.8 - i * 1.4, { s: [1, 0.35, 1], noOutline: true }));
    const ea = new THREE.Group(); ea.add(boxB(0.1, 2.4, 0.1, C.wood, -0.5, 0, 0, { rz: 0.15 }), boxB(0.1, 2.4, 0.1, C.wood, 0.5, 0, 0, { rz: -0.15 }), boxB(0.1, 2.3, 0.1, C.wood, 0, 0, -0.5, { rx: -0.3 }), boxB(1.3, 1, 0.08, '#FFFDF6', 0, 1.2, 0.08));
    ea.position.set(w / 2 + 0.8, 0, d / 2 + 0.2); ea.rotation.y = -0.5; g.add(ea);
    return { g, w, d, h: h + 3.2, roofY: h, signY: h - 0.2, signX: 0, signW: 6.4 };
  },
  kiosk(t, fl) {
    const g = new THREE.Group(), w = 6.4, d = 5, h = FH * fl;
    g.add(boxB(w, h, d, t.walls || '#F3EEE2', 0, 0, -1), boxB(w + 0.6, 0.3, d + 0.6, t.accent, 0, h, -1));
    const ws = windows(w, fl, { door: true, cols: 2 }); ws.position.z = d / 2 - 1; g.add(ws);
    const dr = door(t.accent, { awning: t.accent }); dr.position.z = d / 2 - 1; g.add(dr);
    g.add(boxB(2, 1, 0.8, C.wood, w / 2 + 1.4, 0, 1), cone().translateX(-w / 2 - 0.8).translateZ(2), bin().translateX(w / 2 + 1.3).translateZ(-0.5));
    return { g, w: w + 2, d, h: h + 0.4, roofY: h, signY: h - 0.5, dz: -1 };
  },
};

/**
 * Build a member building.
 * returns { group (unbaked, authored at origin facing +z), style, hit: {w,d,h}, doorZ, signTop }
 */
function addExteriorDecor(g, room, ext, theme, b) {
  const feats = new Set(ext.features || []);
  const fz = (b.dz || 0) + b.d / 2;
  const gw = ext.glow_color || theme.accent;
  const aw = ext.awning_color || theme.accent;
  const topY = b.roofY ?? b.h;
  // Rooftop treatments
  if (ext.roof === 'garden' || feats.has('rooftop_garden')) {
    const rw = Math.min(7.2, Math.max(4, b.w - 1.2)), rd = Math.min(5.8, Math.max(3.6, b.d - 1.2));
    g.add(boxB(rw, 0.14, rd, '#6EA84F', 0, topY - 0.12, b.dz || 0, { noOutline: true }));
    for (const [px, pz] of [[-rw / 2 + 0.5, -rd / 2 + 0.5], [rw / 2 - 0.5, -rd / 2 + 0.5], [-rw / 2 + 0.5, rd / 2 - 0.5], [rw / 2 - 0.5, rd / 2 - 0.5]]) {
      g.add(bush(0.75).translateX(px).translateY(topY).translateZ((b.dz || 0) + pz));
    }
    g.add(bench(0).translateX(0).translateY(topY).translateZ(b.dz || 0));
  } else if (ext.roof === 'terrace') {
    const rw = Math.min(7.8, b.w - 0.6), rd = Math.min(6.4, b.d - 0.6);
    for (const [x, z, w, d] of [[0, -rd / 2, rw, 0.08], [0, rd / 2, rw, 0.08], [-rw / 2, 0, 0.08, rd], [rw / 2, 0, 0.08, rd]]) {
      g.add(boxB(w, 0.85, d, FRAME, x, topY - 0.1, (b.dz || 0) + z));
    }
    g.add(umbrellaTable(aw).translateX(0).translateY(topY).translateZ(b.dz || 0));
  } else if (ext.roof === 'dome') {
    g.add(cyl(1.8, 2.0, 0.45, FRAME, 0, topY - 0.1, b.dz || 0, { seg: 16 }),
      mesh(G.sph(1.75, 2), GLASS(), 0, topY + 0.35, b.dz || 0, { s: [1, 0.75, 1], noOutline: true }),
      mesh(G.sph(0.2, 0), C.gold, 0, topY + 1.75, b.dz || 0));
  } else if (ext.roof === 'pitched') {
    g.add(mesh(G.roof(b.w * 0.72, 2.0, b.d * 0.76), ext.trim_color || theme.accent, 0, topY - 0.1, b.dz || 0));
  } else if (ext.roof === 'glass') {
    g.add(mesh(G.box(b.w * 0.65, 0.7, b.d * 0.65), GLASS(), 0, topY + 0.15, b.dz || 0, { noOutline: true }));
  }

  if (feats.has('solar_panels')) {
    for (const sx of [-1.8, 1.8]) {
      const sp = new THREE.Group();
      sp.add(boxB(2.2, 0.08, 1.5, '#C9D2DC', 0, 0.18, 0, { rx: 0.32 }),
        mesh(G.box(2.05, 0.04, 1.35), M('#1E4E79', { emissive: '#3C8DDB', emissiveIntensity: 0.18 }), 0, 0.24, 0, { rx: 0.32, noOutline: true }));
      sp.position.set(sx, topY - 0.05, (b.dz || 0) - 0.4); g.add(sp);
    }
  }
  if (feats.has('neon_sign')) {
    const halo = mesh(G.box(Math.min(6.4, b.w * 0.75), 0.16, 0.16), M(gw, { emissive: gw, emissiveIntensity: 1.4 }), 0, Math.min(b.signY + 0.85, topY - 0.2), fz + 0.22, { noOutline: true });
    g.add(halo);
  }
  if (feats.has('awning')) g.add(stripedAwning(3.2, aw, b.signX || 0, 2.7, fz + 0.48));
  if (feats.has('balcony') && b.h >= FH * 1.4) {
    const by = FH + 0.05;
    g.add(boxB(3.4, 0.14, 1.25, '#D8D2C4', 0, by, fz + 0.55));
    g.add(boxB(3.4, 0.75, 0.08, FRAME, 0, by + 0.14, fz + 1.12), boxB(0.08, 0.75, 1.25, FRAME, -1.66, by + 0.14, fz + 0.55), boxB(0.08, 0.75, 1.25, FRAME, 1.66, by + 0.14, fz + 0.55));
  }
  if (feats.has('patio_tables')) g.add(umbrellaTable(aw).translateX(Math.min(4.2, b.w / 2 + 0.7)).translateZ(Math.min(5.2, fz + 1.2)));
  if (feats.has('bike_rack')) g.add(bike(0.25).translateX(-Math.min(4.2, b.w / 2 + 0.6)).translateZ(Math.min(5.1, fz + 0.8)));
  if (feats.has('bunting')) g.add(bunting(Math.min(7.6, b.w - 0.6), Math.min(3.5, b.signY - 0.3), [gw, C.gold, '#FF5A8A', '#FFFFFF']).translateZ(fz + 0.32));
  if (feats.has('string_lights')) {
    for (let i = -3; i <= 3; i++) {
      g.add(mesh(G.sph(0.11, 0), M('#FFE7A8', { emissive: '#FFD97A', emissiveIntensity: 1.2 }), i * 0.85, 2.95 + Math.abs(i) * 0.06, fz + 0.35, { noOutline: true }));
    }
  }
  if (feats.has('flag')) g.add(flag(aw, 3.6).translateX(-b.w / 2 + 0.9).translateY(topY - 0.2).translateZ((b.dz || 0) - 0.4));
  if (feats.has('fountain')) {
    g.add(cyl(0.95, 1.05, 0.32, C.stone, -3.5, 0, Math.min(5.1, fz + 1.1), { seg: 12 }),
      cyl(0.75, 0.75, 0.1, '#72D8F2', -3.5, 0.26, Math.min(5.1, fz + 1.1), { seg: 12, noOutline: true }),
      cyl(0.16, 0.22, 0.75, C.stone2, -3.5, 0.3, Math.min(5.1, fz + 1.1), { seg: 8 }));
  }
}

export function makeBuilding(room) {
  const style = styleFor(room);
  const ext = room.content?.room?.exterior || {};
  const baseTheme = room.content?.room?.theme || {};
  const theme = {
    walls: ext.facade_color || baseTheme.walls || '#F3EEE2',
    accent: ext.trim_color || ext.awning_color || baseTheme.accent || '#5DBB63',
    sign: ext.glow_color || baseTheme.sign || '#F7F3EA',
    screen: ext.glow_color || baseTheme.screen || '#72C6BD',
    ...baseTheme,
    ...(ext.facade_color ? { walls: ext.facade_color } : {}),
    ...(ext.trim_color ? { accent: ext.trim_color } : {}),
  };
  const tiles = Math.max(room.votes?.tiles || 1, ext.preview_floors || 1);
  const fl = Math.max(1, Math.min(4, tiles)); // every vote tile adds a floor (max 4)
  const b = S[style](theme, fl);
  const g = new THREE.Group(); g.add(b.g);
  addExteriorDecor(g, room, ext, theme, b);
  // front yard path + planters
  const fz = (b.dz || 0) + b.d / 2;
  g.add(boxB(2.2, 0.05, Math.max(0.4, 6 - fz), '#E6DFCF', 0, 0.005, fz + (6 - fz) / 2, { noOutline: true }));
  const extPlanters = (ext.features || []).includes('planters');
  if (fz < 4.8 || extPlanters) g.add(planter(1.6, 0.8, hash(room.slug)).translateX(-2.6).translateZ(Math.min(5.3, fz + 1)), planter(1.6, 0.8, hash(room.slug) + 0.3).translateX(2.6).translateZ(Math.min(5.3, fz + 1)));
  // name board above the door
  const signTxt = room.content?.room?.sign_text || room.name;
  const nb = nameBoard(signTxt, { bg: theme.sign || '#EFECE4', accent: theme.accent, w: b.signW || Math.min(6.4, Math.max(4, signTxt.length * 0.42 + 1.4)) });
  nb.position.set(b.signX || 0, b.signY, (b.signZ ?? ((b.dz || 0) + b.d / 2)) + 0.14);
  g.add(nb);
  g.userData = { slug: room.slug, style, clock: b.g.userData.clock };
  return { group: g, style, w: b.w, d: b.d, dz: b.dz || 0, h: b.h + 1.5, doorZ: fz };
}
export { FH };
