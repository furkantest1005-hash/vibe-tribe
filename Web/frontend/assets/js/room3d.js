// Renders a vibetribe.room/1 JSON as a small 3D diorama (orthographic, yaw 45°, pitch 30°, key light upper-left).
// Used by the room builder, the admin 3D preview and profile art. Grid: x along the north wall, y (= world z) along the west wall.
import * as THREE from 'three';

const CELL = 1, WALL_H = 4;
const mats = new Map();
function mat(color, { emissive, rough = 0.85, metal = 0, opacity } = {}) {
  const key = `${color}|${emissive}|${rough}|${metal}|${opacity}`;
  if (!mats.has(key)) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true });
    if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = 0.9; }
    if (opacity != null) { m.transparent = true; m.opacity = opacity; }
    mats.set(key, m);
  }
  return mats.get(key);
}
function box(w, h, d, color, o = {}) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, o)); m.castShadow = m.receiveShadow = true; return m; }
function cyl(rt, rb, h, color, seg = 10, o = {}) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, o)); m.castShadow = m.receiveShadow = true; return m; }
function sph(r, color, o = {}) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(color, o)); m.castShadow = true; return m; }
const at = (obj, x, y, z) => { obj.position.set(x, y, z); return obj; };

function textTexture(text, { bg = '#10151D', fg = '#72C6BD', w = 256, h = 128, font = 'bold 44px "Arial Black", sans-serif' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = parseInt(font.match(/(\d+)px/)[1]);
  while (g.measureText(text).width > w - 20 && size > 12) { size -= 2; g.font = font.replace(/\d+px/, `${size}px`); }
  g.fillText(text, w / 2, h / 2);
  // scanlines for a "screen" feel
  g.fillStyle = 'rgba(255,255,255,0.05)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function screen(w, h, text, theme) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(text || '', { fg: theme.screen, w: 256, h: Math.round(256 * h / w) }) }));
  return m;
}

const WOOD = '#C9935F', DARK = '#2A2F3A', METAL = '#9AA3AD', WHITE = '#F7F3EA', PLANT = '#5DBB63', POT = '#D98E5F';

// Builders return a Group whose footprint is centred on the origin in the XZ plane and spans (w, d) cells.
const BUILD = {
  mainframe(o, t) {
    const g = new THREE.Group();
    g.add(at(box(1.74, 0.14, 1.44, t.accent), 0, 0.07, 0)); // base plinth
    g.add(at(box(1.66, 1.98, 1.12, '#E9EEF2'), 0, 1.06, -0.18)); // console housing
    g.add(at(box(1.68, 0.08, 1.16, DARK), 0, 2.06, -0.18)); // top trim cap
    // Angled keyboard deck + trackpad
    const deck = box(1.48, 0.12, 0.44, '#3A4150'); deck.position.set(0, 0.86, 0.5); deck.rotation.x = 0.18; g.add(deck);
    g.add(at(box(1.16, 0.03, 0.24, '#D8DEE6'), -0.08, 0.93, 0.5));
    // Recessed screen bezel & illuminated terminal screen
    g.add(at(box(1.52, 0.92, 0.08, DARK), 0, 1.48, 0.39));
    const s = screen(1.38, 0.78, '>_ PROFILE', t); s.position.set(0, 1.48, 0.435); g.add(s);
    // Front drive bay + LED diagnostic strip + cooling fins
    g.add(at(box(1.36, 0.42, 0.04, '#242A34'), 0, 0.42, 0.39));
    for (let i = 0; i < 6; i++) g.add(at(box(0.08, 0.07, 0.02, i % 2 ? '#5DBB63' : '#F2C06B', { emissive: i % 2 ? '#5DBB63' : '#F2C06B' }), -0.52 + i * 0.14, 0.46, 0.42));
    for (let v = 0; v < 4; v++) g.add(at(box(1.18, 0.03, 0.03, '#9AA3AD'), 0, 0.24 + v * 0.07, 0.4));
    // Telemetry antenna + beacon
    g.add(at(cyl(0.04, 0.04, 0.6, METAL), 0.68, 2.38, -0.4)); g.add(at(sph(0.09, t.accent, { emissive: t.accent }), 0.68, 2.7, -0.4));
    return g;
  },
  desk(o) { const g = new THREE.Group(); g.add(at(box(1.9, 0.08, 0.85, WOOD), 0, 0.76, 0)); g.add(at(box(1.82, 0.14, 0.06, '#8A6A4A'), 0, 0.65, -0.36)); for (const [x, z] of [[-0.88, -0.36], [0.88, -0.36], [-0.88, 0.36], [0.88, 0.36]]) g.add(at(box(0.07, 0.74, 0.07, '#8A6A4A'), x, 0.37, z)); return g; },
  monitor_desk(o, t) {
    const g = BUILD.desk(o);
    for (const x of [-0.46, 0.46]) {
      const scr = new THREE.Group();
      scr.add(at(box(0.8, 0.5, 0.05, DARK), 0, 0, 0));
      const s = screen(0.72, 0.42, o.label || '</>', t); s.position.set(0, 0, 0.03); scr.add(s);
      scr.position.set(x, 1.12, -0.18); scr.rotation.y = x < 0 ? 0.16 : -0.16; g.add(scr);
      g.add(at(box(0.06, 0.3, 0.06, DARK), x, 0.92, -0.22), at(box(0.24, 0.02, 0.18, DARK), x, 0.81, -0.2));
    }
    g.add(at(box(0.56, 0.03, 0.18, '#3A4150'), -0.06, 0.81, 0.16), at(box(0.2, 0.02, 0.24, t.accent), 0.44, 0.81, 0.16)); // keyboard + mouse mat
    g.add(at(cyl(0.05, 0.05, 0.11, WHITE, 8), -0.75, 0.86, 0.2)); // coffee mug
    return g;
  },
  chair(o, t) {
    const g = new THREE.Group();
    g.add(at(box(0.52, 0.09, 0.52, o.color || '#3A4150'), 0, 0.46, 0));
    g.add(at(box(0.5, 0.58, 0.08, o.color || '#3A4150'), 0, 0.78, -0.22));
    for (const x of [-0.26, 0.26]) g.add(at(box(0.05, 0.05, 0.38, DARK), x, 0.62, -0.02), at(box(0.05, 0.16, 0.05, METAL), x, 0.54, 0.12));
    g.add(at(cyl(0.04, 0.04, 0.42, METAL, 6), 0, 0.22, 0));
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; const arm = box(0.05, 0.04, 0.28, DARK); arm.position.set(Math.sin(a) * 0.14, 0.03, Math.cos(a) * 0.14); arm.rotation.y = a; g.add(arm); }
    return g;
  },
  armchair(o, t) { const g = new THREE.Group(); const c = o.color || t.accent; g.add(at(box(0.85, 0.36, 0.8, c), 0, 0.26, 0)); g.add(at(box(0.85, 0.56, 0.18, c), 0, 0.64, -0.32)); for (const x of [-0.38, 0.38]) g.add(at(box(0.12, 0.32, 0.8, c), x, 0.54, 0)); for (const [x, z] of [[-0.36, -0.34], [0.36, -0.34], [-0.36, 0.34], [0.36, 0.34]]) g.add(at(box(0.06, 0.08, 0.06, '#8A6A4A'), x, 0.04, z)); return g; },
  sofa(o, t) { const g = new THREE.Group(); const c = o.color || t.accent; g.add(at(box(2.8, 0.36, 0.85, c), 0, 0.26, 0)); g.add(at(box(2.8, 0.58, 0.2, c), 0, 0.64, -0.32)); for (const x of [-1.32, 1.32]) g.add(at(box(0.16, 0.34, 0.85, c), x, 0.54, 0)); for (const x of [-0.7, 0, 0.7]) g.add(at(box(0.62, 0.11, 0.6, '#FFFFFF', { opacity: 0.28 }), x, 0.49, 0.05)); for (const [x, z] of [[-1.3, -0.36], [1.3, -0.36], [-1.3, 0.36], [1.3, 0.36]]) g.add(at(box(0.07, 0.08, 0.07, '#8A6A4A'), x, 0.04, z)); return g; },
  bean_bag(o, t) { const g = new THREE.Group(); const s = sph(0.42, o.color || t.accent); s.scale.set(1, 0.7, 1); g.add(at(s, 0, 0.3, 0)); return g; },
  coffee_table(o) { const g = new THREE.Group(); g.add(at(box(1.6, 0.08, 0.72, WOOD), 0, 0.38, 0)); g.add(at(box(1.36, 0.05, 0.52, '#8A6A4A'), 0, 0.16, 0)); for (const [x, z] of [[-0.7, -0.28], [0.7, -0.28], [-0.7, 0.28], [0.7, 0.28]]) g.add(at(box(0.06, 0.36, 0.06, DARK), x, 0.18, z)); g.add(at(box(0.32, 0.03, 0.24, '#FFFFFF'), -0.25, 0.44, 0.05), at(cyl(0.05, 0.05, 0.09, '#72C6BD', 8), 0.35, 0.46, -0.05)); return g; },
  table(o) { const g = new THREE.Group(); g.add(at(cyl(0.85, 0.85, 0.08, WOOD, 16), 0, 0.75, 0)); g.add(at(cyl(0.08, 0.12, 0.72, '#8A6A4A', 8), 0, 0.36, 0)); if (o.label) { const p = box(0.5, 0.05, 0.35, '#EADBB8'); p.position.set(0.2, 0.81, 0); g.add(p); } return g; },
  meeting_table(o) { const g = new THREE.Group(); g.add(at(box(2.8, 0.08, 1.6, WHITE), 0, 0.75, 0)); g.add(at(box(2.2, 0.7, 0.2, '#C9CED4'), 0, 0.36, 0)); g.add(at(box(0.4, 0.02, 0.3, '#72C6BD', { emissive: '#72C6BD' }), 0, 0.8, 0)); return g; },
  counter(o, t) { const g = new THREE.Group(); g.add(at(box(2.8, 1.05, 0.8, WHITE), 0, 0.52, 0)); g.add(at(box(2.9, 0.08, 0.9, t.accent), 0, 1.08, 0)); g.add(at(box(2.8, 0.12, 0.02, t.accent, { emissive: t.accent }), 0, 0.5, 0.41)); if (o.label) { const s = screen(1.4, 0.3, o.label, t); s.position.set(0, 0.78, 0.415); g.add(s); } return g; },
  bookshelf(o) { const g = new THREE.Group(); g.add(at(box(1.9, 2.15, 0.45, '#8A6A4A'), 0, 1.08, -0.2)); const cols = ['#B5533C', '#3C7DDB', '#E4B24A', '#5DBB63', '#7A5AE0', '#F7F3EA']; for (let s = 0; s < 4; s++) for (let i = 0; i < 9; i++) { const hh = 0.32 + ((i * 7 + s * 3) % 5) * 0.03; g.add(at(box(0.15, hh, 0.32, cols[(i + s) % cols.length]), -0.8 + i * 0.2, 0.15 + s * 0.52 + hh / 2, 0.02)); } return g; },
  shelf(o, t) { const g = new THREE.Group(); for (let s = 0; s < 3; s++) g.add(at(box(1.9, 0.06, 0.45, WOOD), 0, 0.3 + s * 0.6, 0)); for (const x of [-0.92, 0.92]) g.add(at(box(0.06, 1.6, 0.45, '#8A6A4A'), x, 0.8, 0)); for (let i = 0; i < 5; i++) g.add(at(box(0.22, 0.25, 0.22, [t.accent, METAL, '#F29A4A'][i % 3]), -0.7 + i * 0.35, 0.46 + (i % 2) * 0.6, 0)); return g; },
  server_rack(o) { const g = new THREE.Group(); g.add(at(box(0.85, 2.05, 0.85, '#232833'), 0, 1.03, 0)); for (let i = 0; i < 8; i++) { g.add(at(box(0.7, 0.03, 0.02, '#3D4555'), 0, 0.3 + i * 0.22, 0.43)); g.add(at(box(0.05, 0.05, 0.02, i % 3 ? '#5DBB63' : '#4FC9B8', { emissive: i % 3 ? '#5DBB63' : '#4FC9B8' }), 0.28, 0.34 + i * 0.22, 0.44)); } return g; },
  camera_tripod(o) { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const l = cyl(0.025, 0.025, 1.3, DARK, 5); l.position.set(Math.cos(i * 2.1) * 0.22, 0.6, Math.sin(i * 2.1) * 0.22); l.rotation.set(Math.sin(i * 2.1) * 0.35, 0, -Math.cos(i * 2.1) * 0.35); g.add(l); } g.add(at(box(0.45, 0.3, 0.32, DARK), 0, 1.35, 0)); const lens = cyl(0.12, 0.14, 0.28, '#111', 12); lens.rotation.x = Math.PI / 2; g.add(at(lens, 0, 1.35, 0.28)); g.add(at(sph(0.04, '#E5484D', { emissive: '#E5484D' }), 0.15, 1.52, 0.1)); return g; },
  ring_light(o) { const g = new THREE.Group(); g.add(at(cyl(0.03, 0.03, 1.6, DARK, 6), 0, 0.8, 0)); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 8, 24), mat('#FFFFFF', { emissive: '#FFF4E0' })); ring.position.set(0, 1.7, 0); g.add(ring); g.add(at(cyl(0.25, 0.25, 0.03, DARK, 6), 0, 0.02, 0)); return g; },
  microphone(o) { const g = new THREE.Group(); g.add(at(cyl(0.025, 0.025, 1.35, METAL, 6), 0, 0.68, 0)); g.add(at(cyl(0.2, 0.2, 0.03, DARK, 8), 0, 0.02, 0)); const m = cyl(0.07, 0.07, 0.22, DARK, 10); m.rotation.x = 0.5; g.add(at(m, 0, 1.42, 0.05)); return g; },
  plant(o) { const g = new THREE.Group(); g.add(at(cyl(0.23, 0.17, 0.35, POT, 10), 0, 0.17, 0)); g.add(at(cyl(0.25, 0.24, 0.06, POT, 10), 0, 0.35, 0), at(cyl(0.21, 0.21, 0.03, '#4A3628', 8), 0, 0.37, 0)); for (let i = 0; i < 6; i++) g.add(at(sph(0.18 + (i % 2) * 0.04, i % 2 ? PLANT : '#4FA457'), Math.cos(i * 1.1) * 0.13, 0.52 + (i % 3) * 0.08, Math.sin(i * 1.1) * 0.13)); return g; },
  tall_plant(o) { const g = new THREE.Group(); g.add(at(cyl(0.26, 0.2, 0.45, '#E9EEF2', 10), 0, 0.22, 0), at(cyl(0.28, 0.27, 0.06, '#DDE3E8', 10), 0, 0.44, 0)); g.add(at(cyl(0.035, 0.045, 1.25, '#7A5A3A', 5), 0, 0.92, 0)); for (let i = 0; i < 8; i++) { const l = sph(0.26, i % 2 ? PLANT : '#3E9446'); l.scale.set(1.1, 0.55, 0.85); l.rotation.y = i * 0.8; g.add(at(l, Math.cos(i * 0.8) * 0.24, 1.15 + (i % 4) * 0.22, Math.sin(i * 0.8) * 0.24)); } return g; },
  lamp(o) { const g = new THREE.Group(); g.add(at(cyl(0.025, 0.025, 1.5, DARK, 6), 0, 0.75, 0)); g.add(at(cyl(0.12, 0.25, 0.3, '#FFF4E0', 10, { emissive: '#FFE7B0' }), 0, 1.55, 0)); g.add(at(cyl(0.2, 0.2, 0.03, DARK, 8), 0, 0.02, 0)); return g; },
  sculpture(o, t) { const g = new THREE.Group(); g.add(at(box(0.6, 0.9, 0.6, '#E8E1D2'), 0, 0.45, 0)); const c = o.color || '#D9D2C2'; g.add(at(cyl(0.16, 0.22, 0.45, c, 8), 0, 1.13, 0)); g.add(at(sph(0.16, c), 0, 1.5, 0)); return g; },
  column(o) { const g = new THREE.Group(); g.add(at(box(0.8, 0.2, 0.8, '#E8E1D2'), 0, 0.1, 0)); g.add(at(cyl(0.28, 0.3, 3.5, '#F3EEE3', 12), 0, 1.95, 0)); g.add(at(box(0.8, 0.25, 0.8, '#E8E1D2'), 0, 3.82, 0)); return g; },
  treadmill(o, t) { const g = new THREE.Group(); g.add(at(box(1.8, 0.18, 0.7, DARK), 0, 0.12, 0)); g.add(at(box(1.6, 0.03, 0.5, '#3A4150'), 0, 0.23, 0)); for (const z of [-0.3, 0.3]) g.add(at(box(0.05, 1.1, 0.05, METAL), -0.8, 0.7, z)); g.add(at(box(0.15, 0.3, 0.6, t.accent), -0.8, 1.25, 0)); return g; },
  weights_rack(o) { const g = new THREE.Group(); g.add(at(box(1.8, 0.06, 0.5, DARK), 0, 0.6, 0)); g.add(at(box(1.8, 0.06, 0.5, DARK), 0, 0.15, 0)); for (const x of [-0.85, 0.85]) g.add(at(box(0.06, 1.1, 0.5, DARK), x, 0.55, 0)); for (let i = 0; i < 5; i++) { const d = cyl(0.09, 0.09, 0.28, i % 2 ? '#E5484D' : '#3A4150', 10); d.rotation.z = Math.PI / 2; g.add(at(d, -0.6 + i * 0.3, 0.73, 0)); } return g; },
  water_station(o, t) { const g = new THREE.Group(); g.add(at(box(0.55, 1.0, 0.5, WHITE), 0, 0.5, 0)); g.add(at(cyl(0.2, 0.2, 0.45, '#9CD8F0', 12, { opacity: 0.75 }), 0, 1.23, 0)); g.add(at(box(0.3, 0.08, 0.05, '#3C7DDB', { emissive: '#3C7DDB' }), 0, 0.75, 0.26)); return g; },
  stage(o, t) { const g = new THREE.Group(); g.add(at(box(3.9, 0.38, 2.9, '#8A6A4A'), 0, 0.19, 0)); g.add(at(box(3.9, 0.04, 0.1, t.accent, { emissive: t.accent }), 0, 0.38, 1.43)); return g; },
  podium(o, t) { const g = new THREE.Group(); g.add(at(box(0.6, 1.1, 0.5, WOOD), 0, 0.55, 0)); g.add(at(box(0.7, 0.06, 0.55, t.accent), 0, 1.12, 0)); return g; },
  easel(o, t) { const g = new THREE.Group(); for (const x of [-0.25, 0.25]) { const l = box(0.05, 1.7, 0.05, WOOD); l.position.set(x, 0.85, 0); l.rotation.z = x > 0 ? -0.12 : 0.12; g.add(l); } const c = box(0.7, 0.55, 0.04, '#FFFFFF'); c.position.set(0, 1.25, 0.06); g.add(c); const s = screen(0.62, 0.47, o.label || 'WORK', { ...t, screen: t.accent }); s.position.set(0, 1.25, 0.085); g.add(s); return g; },
  trophy_case(o) { const g = new THREE.Group(); g.add(at(box(1.9, 1.85, 0.5, '#8A6A4A'), 0, 0.92, 0)); g.add(at(box(1.75, 1.6, 0.02, '#BDEFF0', { opacity: 0.35 }), 0, 1.0, 0.26)); for (let i = 0; i < 6; i++) { g.add(at(cyl(0.06, 0.1, 0.2, '#E4B24A', 8, { metal: 0.6, rough: 0.35 }), -0.6 + (i % 3) * 0.6, 0.6 + Math.floor(i / 3) * 0.7, 0)); g.add(at(sph(0.09, '#E4B24A', { metal: 0.6, rough: 0.35 }), -0.6 + (i % 3) * 0.6, 0.78 + Math.floor(i / 3) * 0.7, 0)); } return g; },
  whiteboard(o, t) { const g = new THREE.Group(); g.add(at(box(1.8, 1.0, 0.05, '#FFFFFF'), 0, 1.35, 0)); for (const x of [-0.85, 0.85]) g.add(at(box(0.05, 1.85, 0.05, METAL), x, 0.92, 0)); for (let i = 0; i < 4; i++) g.add(at(box(0.6 - i * 0.1, 0.03, 0.01, [t.accent, '#E5484D', '#3C7DDB', '#5DBB63'][i]), -0.3, 1.65 - i * 0.18, 0.03)); return g; },
  arcade(o, t) { const g = new THREE.Group(); g.add(at(box(0.8, 1.78, 0.8, t.accent), 0, 0.89, 0)); g.add(at(box(0.76, 0.22, 0.14, '#FFFFFF', { emissive: t.screen }), 0, 1.66, 0.36)); const bez = box(0.72, 0.52, 0.08, DARK); bez.position.set(0, 1.24, 0.36); bez.rotation.x = -0.22; g.add(bez); const s = screen(0.62, 0.42, 'PLAY', t); s.position.set(0, 1.25, 0.405); s.rotation.x = -0.22; g.add(s); g.add(at(box(0.76, 0.08, 0.24, DARK), 0, 0.94, 0.42)); g.add(at(cyl(0.025, 0.025, 0.12, METAL), -0.18, 1.02, 0.44), at(sph(0.045, '#E5484D'), -0.18, 1.09, 0.44)); for (let b = 0; b < 3; b++) g.add(at(cyl(0.03, 0.03, 0.03, ['#5DBB63', '#F2C06B', '#3C7DDB'][b]), 0.04 + b * 0.09, 0.99, 0.44)); return g; },
  kiosk(o, t) { const g = new THREE.Group(); g.add(at(box(0.5, 1.0, 0.4, WHITE), 0, 0.5, 0)); const p = box(0.7, 0.5, 0.06, DARK); p.position.set(0, 1.25, 0.05); p.rotation.x = -0.3; g.add(p); const s = screen(0.62, 0.42, o.label || 'INFO', t); s.position.set(0, 1.26, 0.09); s.rotation.x = -0.3; g.add(s); return g; },
  open_book(o) { const g = new THREE.Group(); g.add(at(cyl(0.3, 0.45, 0.8, '#8A6A4A', 6), 0, 0.4, 0)); for (const s of [-1, 1]) { const pg = box(0.75, 0.05, 1.0, '#F6EED8'); pg.position.set(s * 0.38, 0.92, 0); pg.rotation.z = s * -0.18; g.add(pg); } g.add(at(sph(0.06, '#F2C06B', { emissive: '#F2C06B' }), 0.2, 1.25, 0.1)); return g; },
  phone_sculpture(o, t) { const g = new THREE.Group(); g.add(at(cyl(0.7, 0.8, 0.3, WHITE, 16), 0, 0.15, 0)); g.add(at(box(0.9, 1.45, 0.12, DARK), 0, 1.05, 0)); const s = screen(0.78, 1.25, '☏ CALL', t); s.position.set(0, 1.05, 0.065); g.add(s); for (let i = 1; i <= 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.5 + i * 0.18, 0.02, 6, 32, Math.PI / 2), mat(t.accent, { emissive: t.accent })); r.position.set(0, 1.4, 0); r.rotation.z = Math.PI / 4; g.add(r); } return g; },
  timer_display(o, t) { const g = new THREE.Group(); g.add(at(box(1.6, 1.0, 0.3, WHITE), 0, 1.0, 0)); g.add(at(box(0.2, 0.5, 0.2, '#C9CED4'), 0, 0.25, 0)); const s = screen(1.4, 0.8, o.label || '25:00', { ...t, screen: t.accent }); s.position.set(0, 1.0, 0.16); g.add(s); return g; },
  rug(o, t) { const r = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.02, 2.9), mat(o.color || t.accent, { rough: 1 })); r.receiveShadow = true; r.position.y = 0.05; const g = new THREE.Group(); g.add(r); return g; },
};
BUILD.screen_wall = (o, t) => { const g = new THREE.Group(); g.add(at(box(2.8, 1.7, 0.08, DARK), 0, 0, 0)); const s = screen(2.6, 1.5, o.label || 'NOW SHOWING', t); s.position.z = 0.05; g.add(s); return g; };
BUILD.poster = (o, t) => { const g = new THREE.Group(); g.add(at(box(0.8, 1.1, 0.04, '#8A6A4A'), 0, 0, 0)); const s = screen(0.7, 1.0, o.label || '★', { ...t, screen: '#FFFFFF' }); s.material.map = textTexture(o.label || '★', { bg: o.color || t.accent, fg: '#FFFFFF', w: 128, h: 180, font: 'bold 28px "Arial Black", sans-serif' }); s.position.z = 0.03; g.add(s); return g; };
BUILD.sign = (o, t, room) => { const g = new THREE.Group(); g.add(at(box(1.9, 0.7, 0.08, DARK), 0, 0, 0)); const s = screen(1.8, 0.6, room.sign_text || 'OPEN', { ...t, screen: t.sign }); s.material.map = textTexture(room.sign_text || 'OPEN', { bg: '#1B2430', fg: t.sign, w: 320, h: 106 }); s.position.z = 0.05; g.add(s); return g; };
BUILD.window = () => { const g = new THREE.Group(); g.add(at(box(1.9, 1.5, 0.06, WHITE), 0, 0, 0)); g.add(at(box(1.7, 1.3, 0.02, '#A9DCF2', { emissive: '#BDEFF0' }), 0, 0, 0.03)); g.add(at(box(0.05, 1.3, 0.04, WHITE), 0, 0, 0.04)); return g; };
BUILD.shelf_wall = (o, t) => { const g = new THREE.Group(); g.add(at(box(1.9, 0.06, 0.35, WOOD), 0, 0, 0.15)); for (let i = 0; i < 4; i++) g.add(at(box(0.2, 0.25 + (i % 2) * 0.1, 0.2, [t.accent, METAL, '#F29A4A', '#5DBB63'][i]), -0.6 + i * 0.4, 0.17, 0.15)); return g; };
const WALL_Y = { screen_wall: 2.1, poster: 2.0, sign: 3.2, window: 2.1, shelf_wall: 1.6 };

export const CATALOG_SIZES = {
  mainframe: [2, 2], desk: [2, 1], monitor_desk: [2, 1], chair: [1, 1], armchair: [1, 1], sofa: [3, 1], bean_bag: [1, 1], coffee_table: [2, 1], table: [2, 2], meeting_table: [3, 2], counter: [3, 1],
  bookshelf: [2, 1], shelf: [2, 1], server_rack: [1, 1], camera_tripod: [1, 1], ring_light: [1, 1], microphone: [1, 1], plant: [1, 1], tall_plant: [1, 1], lamp: [1, 1], sculpture: [1, 1], column: [1, 1],
  treadmill: [2, 1], weights_rack: [2, 1], water_station: [1, 1], stage: [4, 3], podium: [1, 1], easel: [1, 1], trophy_case: [2, 1], whiteboard: [2, 1], arcade: [1, 1], kiosk: [1, 1], open_book: [2, 2],
  phone_sculpture: [2, 2], timer_display: [2, 1], rug: [3, 3], screen_wall: [3, 0], poster: [1, 0], sign: [2, 0], window: [2, 0], shelf_wall: [2, 0],
};
export const WALL_TYPES = new Set(['screen_wall', 'poster', 'sign', 'window', 'shelf_wall']);
export const PLATFORM_TYPES = new Set(['rug', 'stage']);

/** Build the full room group. Returns { group, byId: Map<id, Object3D> }. */
export function buildRoom(content) {
  const room = content.room || {}, theme = { floor: '#EFE6D2', walls: '#F7F3EA', accent: '#4FC9B8', sign: '#F2C06B', screen: '#72C6BD', ...(room.theme || {}) };
  const group = new THREE.Group(); const byId = new Map();
  // slab + floor tiles
  const slab = box(12.2, 0.4, 12.2, '#BFB6A4'); slab.position.set(6, -0.2, 6); group.add(slab);
  const floorC = new THREE.Color(theme.floor);
  for (let x = 0; x < 12; x++) for (let z = 0; z < 12; z++) {
    const c = floorC.clone().offsetHSL(0, 0, (x + z) % 2 ? -0.025 : 0);
    const tile = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.04, 0.98), new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    tile.position.set(x + 0.5, 0.02, z + 0.5); tile.receiveShadow = true; group.add(tile);
  }
  // back walls with trim, a door gap is on the open south side
  const wn = box(12, WALL_H, 0.25, theme.walls); wn.position.set(6, WALL_H / 2, -0.125); group.add(wn);
  const ww = box(0.25, WALL_H, 12, new THREE.Color(theme.walls).offsetHSL(0, 0, -0.04).getStyle()); ww.position.set(-0.125, WALL_H / 2, 6); group.add(ww);
  group.add(at(box(12.3, 0.18, 0.35, theme.accent), 6.03, WALL_H + 0.09, -0.15));
  group.add(at(box(0.35, 0.18, 12, theme.accent), -0.15, WALL_H + 0.09, 6));
  group.add(at(box(12, 0.25, 0.05, '#FFFFFF'), 6, 0.12, 0.03));
  group.add(at(box(0.05, 0.25, 12, '#FFFFFF'), 0.03, 0.12, 6));
  // entrance mat
  group.add(at(box(2, 0.03, 1.2, '#1B2430'), 6, 0.05, 11.3));

  const platformTop = new Map(); // cell -> height of platform under it
  const objs = [...(room.objects || [])].sort((a, b) => (PLATFORM_TYPES.has(b.type) ? 1 : 0) - (PLATFORM_TYPES.has(a.type) ? 1 : 0));
  for (const o of objs) {
    const make = BUILD[o.type]; if (!make) continue;
    const g = new THREE.Group(); g.add(make(o, theme, room)); g.userData = { id: o.id, type: o.type };
    const [w0, d0] = CATALOG_SIZES[o.type] || [1, 1];
    if (WALL_TYPES.has(o.type)) {
      const y = WALL_Y[o.type] || 2;
      if (o.wall === 'west') { g.rotation.y = Math.PI / 2; g.position.set(0.06, y, (o.y ?? 0) + w0 / 2); }
      else g.position.set((o.x ?? 0) + w0 / 2, y, 0.06);
    } else {
      const rot = o.rotation || 0;
      const [w, d] = rot % 180 === 0 ? [w0, d0] : [d0, w0];
      let lift = 0.04;
      if (!PLATFORM_TYPES.has(o.type)) for (let x = o.x; x < o.x + w; x++) for (let z = o.y; z < o.y + d; z++) lift = Math.max(lift, platformTop.get(`${x},${z}`) || 0.04);
      g.position.set(o.x + w / 2, PLATFORM_TYPES.has(o.type) ? 0 : lift, o.y + d / 2);
      g.rotation.y = -THREE.MathUtils.degToRad(rot);
      if (o.type === 'stage') for (let x = o.x; x < o.x + w; x++) for (let z = o.y; z < o.y + d; z++) platformTop.set(`${x},${z}`, 0.38);
    }
    if (o.interaction && o.interaction !== 'none') g.userData.interactive = true;
    group.add(g); byId.set(o.id, g);
  }
  return { group, byId, theme };
}

/** Mount an orthographic 3D preview into a container element. */
export function mountRoomPreview(container, content, { autoRotate = false, interactive = true, background = null } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: !background, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0; // keeps the cream/mint palette true
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); if (background) scene.background = new THREE.Color(background);
  scene.add(new THREE.HemisphereLight('#F2FFFA', '#C9BC9F', 2.2));
  const key = new THREE.DirectionalLight('#FFF4E0', 2.4); key.position.set(-6, 18, 7); // upper left as seen from the fixed camera, so the back walls catch light key.target.position.set(6, 0, 6);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 50 }); key.shadow.bias = -0.0005; key.shadow.radius = 3;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight('#E3FAF2', 1.1); fill.position.set(20, 10, 16); scene.add(fill);
  const cam = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);
  let yaw = Math.PI / 4, pitch = THREE.MathUtils.degToRad(30), zoom = 1, built = buildRoom(content);
  scene.add(built.group);
  function placeCam() {
    const r = 40, cx = 6, cz = 6;
    cam.position.set(cx + r * Math.cos(pitch) * Math.sin(yaw), r * Math.sin(pitch), cz + r * Math.cos(pitch) * Math.cos(yaw));
    cam.lookAt(cx, 1.2, cz); cam.zoom = zoom; cam.updateProjectionMatrix();
  }
  function resize() {
    const w = container.clientWidth || 300, h = container.clientHeight || 200;
    renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    // Fit the 12 x 12 room (screen half-width ~9.3 m, half-height ~7 m at yaw 45 / pitch 30) into whatever box we get.
    const aspect = w / h, halfH = Math.max(7.1, 9.4 / aspect), halfW = halfH * aspect;
    Object.assign(cam, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
    placeCam();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  let dragging = false, lx = 0, raf, t0 = performance.now(), idleSince = performance.now();
  if (interactive) {
    renderer.domElement.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; renderer.domElement.setPointerCapture(e.pointerId); });
    renderer.domElement.addEventListener('pointermove', e => { if (!dragging) return; yaw -= (e.clientX - lx) * 0.008; lx = e.clientX; idleSince = performance.now(); placeCam(); });
    renderer.domElement.addEventListener('pointerup', () => { dragging = false; });
    renderer.domElement.addEventListener('wheel', e => { e.preventDefault(); zoom = THREE.MathUtils.clamp(zoom * (e.deltaY > 0 ? 0.9 : 1.1), 0.6, 3); placeCam(); }, { passive: false });
  }
  let seen = false, api;
  function frame(t) {
    // Free the GPU context once the container has been removed from the page (profiles closed, admin re-rendered).
    if (container.isConnected) seen = true; else if (seen) { api.dispose(); return; }
    if (autoRotate && !dragging && t - idleSince > 1500) { yaw = Math.PI / 4 + Math.sin((t - t0) / 4000) * 0.35; placeCam(); }
    renderer.render(scene, cam); raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return api = {
    scene, camera: cam, renderer,
    get byId() { return built.byId; },
    update(next) { scene.remove(built.group); built = buildRoom(next); scene.add(built.group); },
    resetView() { yaw = Math.PI / 4; zoom = 1; placeCam(); },
    snapshot: () => renderer.domElement.toDataURL('image/png'),
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); },
  };
}
