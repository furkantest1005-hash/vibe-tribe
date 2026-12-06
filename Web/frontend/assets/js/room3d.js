// Renders a vibetribe.room/1 JSON as a small 3D diorama (orthographic, yaw 45°, pitch 30°, key light upper-left).
// Used by the room builder, the admin 3D preview and profile art. Grid: x along the north wall, y (= world z) along the west wall.
import * as THREE from 'three';
import { makeBuilding } from './game/buildings.js';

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
    g.add(at(box(1.8, 0.03, 0.04, t.accent, { emissive: t.accent }), 0, 0.72, -0.38)); // RGB underglow
    for (const [x, w, ry, lbl] of [[-0.58, 0.54, 0.28, 'CLI'], [0, 0.78, 0, o.label || '</>'], [0.58, 0.54, -0.28, 'LIVE']]) {
      const scr = new THREE.Group();
      scr.add(at(box(w, 0.48, 0.04, DARK), 0, 0, 0));
      const s = screen(w - 0.06, 0.4, lbl, t); s.position.set(0, 0, 0.025); scr.add(s);
      scr.position.set(x, 1.13, x === 0 ? -0.22 : -0.15); scr.rotation.y = ry; g.add(scr);
      g.add(at(box(0.05, 0.3, 0.05, DARK), x, 0.92, -0.24));
    }
    g.add(at(box(0.28, 0.02, 0.22, DARK), 0, 0.81, -0.22));
    g.add(at(box(0.58, 0.035, 0.2, '#242A34'), -0.06, 0.81, 0.16), at(box(0.52, 0.01, 0.14, t.accent, { emissive: t.accent }), -0.06, 0.828, 0.16)); // backlit mechanical keyboard
    g.add(at(box(0.22, 0.02, 0.26, t.accent), 0.44, 0.81, 0.16), at(box(0.08, 0.035, 0.12, '#F7F3EA'), 0.44, 0.83, 0.16)); // mouse
    g.add(at(box(0.22, 0.46, 0.44, '#1B202A'), 0.74, 0.25, 0), at(cyl(0.07, 0.07, 0.02, t.accent, 12, { emissive: t.accent }), 0.74, 0.32, 0.225)); // glowing PC tower
    g.add(at(cyl(0.05, 0.05, 0.11, WHITE, 8), -0.78, 0.86, 0.2));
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
  table(o, t) {
    const g = new THREE.Group();
    g.add(at(cyl(0.88, 0.88, 0.08, WOOD, 24), 0, 0.76, 0), at(cyl(0.9, 0.9, 0.03, '#8A6A4A', 24), 0, 0.72, 0));
    g.add(at(cyl(0.08, 0.13, 0.72, DARK, 12), 0, 0.36, 0), at(cyl(0.45, 0.48, 0.04, DARK, 16), 0, 0.02, 0));
    g.add(at(cyl(0.12, 0.1, 0.24, '#72C6BD', 10), -0.25, 0.92, -0.1), at(cyl(0.04, 0.04, 0.1, WHITE, 8), 0.15, 0.85, 0.2));
    if (o.label) { const p = box(0.55, 0.04, 0.38, '#F7F3EA'); p.position.set(0.24, 0.82, 0.06); g.add(p); }
    return g;
  },
  meeting_table(o, t) {
    const g = new THREE.Group();
    g.add(at(box(2.85, 0.08, 1.65, WHITE), 0, 0.76, 0), at(box(2.8, 0.04, 1.6, '#C9CED4'), 0, 0.71, 0));
    g.add(at(box(2.0, 0.7, 0.22, DARK), 0, 0.36, 0), at(box(0.55, 0.04, 1.0, DARK), -0.85, 0.02, 0), at(box(0.55, 0.04, 1.0, DARK), 0.85, 0.02, 0));
    g.add(at(box(0.5, 0.03, 0.32, '#3A4150', { emissive: t.screen }), 0, 0.81, 0));
    for (const x of [-0.95, 0.95]) g.add(at(box(0.42, 0.025, 0.28, '#B3BAC2'), x, 0.81, -0.35), at(box(0.38, 0.26, 0.02, DARK), x, 0.94, -0.49));
    return g;
  },
  counter(o, t) {
    const g = new THREE.Group();
    g.add(at(box(2.85, 1.04, 0.84, WHITE), 0, 0.52, 0), at(box(2.96, 0.09, 0.96, t.accent), 0, 1.08, 0), at(box(2.88, 0.1, 0.88, DARK), 0, 0.05, 0));
    g.add(at(box(2.7, 0.08, 0.03, t.accent, { emissive: t.accent }), 0, 0.52, 0.43));
    for (let x = -1.1; x <= 1.1; x += 0.55) g.add(at(box(0.04, 0.85, 0.03, '#D8D2C4'), x, 0.52, 0.425));
    // POS terminal + coffee cup on counter
    g.add(at(box(0.42, 0.04, 0.32, DARK), -0.8, 1.15, 0), at(box(0.38, 0.26, 0.03, DARK), -0.8, 1.3, -0.14), at(cyl(0.05, 0.04, 0.11, WHITE, 10), 0.9, 1.18, 0.1));
    if (o.label) { const s = screen(1.5, 0.34, o.label, t); s.position.set(0, 0.82, 0.435); g.add(s); }
    return g;
  },
  bookshelf(o, t) {
    const g = new THREE.Group();
    g.add(at(box(1.94, 2.2, 0.46, '#6E5035'), 0, 1.1, -0.18));
    for (const x of [-0.93, 0.93]) g.add(at(box(0.08, 2.2, 0.48, '#5C412A'), x, 1.1, -0.18));
    const cols = ['#B5533C', '#3C7DDB', '#E4B24A', '#5DBB63', '#7A5AE0', '#F7F3EA', '#E57C48'];
    for (let s = 0; s < 4; s++) {
      g.add(at(box(1.86, 0.05, 0.44, WOOD), 0, 0.14 + s * 0.52, -0.16));
      for (let i = 0; i < 9; i++) {
        const hh = 0.32 + ((i * 7 + s * 3) % 5) * 0.03;
        g.add(at(box(0.15, hh, 0.32, cols[(i + s) % cols.length]), -0.78 + i * 0.195, 0.16 + s * 0.52 + hh / 2, -0.08));
      }
    }
    return g;
  },
  shelf(o, t) {
    const g = new THREE.Group();
    for (let s = 0; s < 3; s++) g.add(at(box(1.9, 0.06, 0.45, WOOD), 0, 0.32 + s * 0.62, 0));
    for (const x of [-0.92, 0.92]) g.add(at(box(0.07, 1.75, 0.46, DARK), x, 0.88, 0));
    for (let i = 0; i < 5; i++) g.add(at(box(0.24, 0.28, 0.24, [t.accent, METAL, '#F29A4A', '#3C7DDB', '#5DBB63'][i]), -0.7 + i * 0.35, 0.5 + (i % 2) * 0.62, 0));
    return g;
  },
  server_rack(o, t) {
    const g = new THREE.Group();
    g.add(at(box(0.88, 2.1, 0.88, '#1B202A'), 0, 1.05, 0), at(box(0.82, 1.96, 0.03, '#88C8FF', { opacity: 0.2 }), 0, 1.05, 0.445));
    for (let i = 0; i < 8; i++) {
      g.add(at(box(0.74, 0.14, 0.04, '#2E3646'), 0, 0.28 + i * 0.22, 0.42));
      for (let b = 0; b < 3; b++) g.add(at(box(0.05, 0.04, 0.02, (i + b) % 2 ? '#5DBB63' : '#4FC9B8', { emissive: (i + b) % 2 ? '#5DBB63' : '#4FC9B8' }), 0.12 + b * 0.1, 0.28 + i * 0.22, 0.445));
    }
    return g;
  },
  camera_tripod(o) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const l = cyl(0.028, 0.022, 1.34, '#242A34', 8);
      l.position.set(Math.cos(i * 2.1) * 0.24, 0.6, Math.sin(i * 2.1) * 0.24);
      l.rotation.set(Math.sin(i * 2.1) * 0.35, 0, -Math.cos(i * 2.1) * 0.35);
      g.add(l);
      g.add(at(cyl(0.04, 0.05, 0.05, '#151920', 8), Math.cos(i * 2.1) * 0.44, 0.025, Math.sin(i * 2.1) * 0.44));
    }
    g.add(at(box(0.5, 0.32, 0.38, '#1B202A'), 0, 1.35, 0), at(box(0.14, 0.08, 0.32, DARK), 0, 1.56, 0)); // cinema body + handle
    const lens = cyl(0.13, 0.16, 0.36, '#11161E', 16, { metal: 0.45, rough: 0.25 }); lens.rotation.x = Math.PI / 2; g.add(at(lens, 0, 1.35, 0.32));
    g.add(at(box(0.32, 0.26, 0.1, '#11161E'), 0, 1.35, 0.5)); // matte box
    g.add(at(cyl(0.095, 0.095, 0.02, '#4FC9B8', 14, { emissive: '#4FC9B8' }), 0, 1.35, 0.48), at(sph(0.055, '#FF3B30', { emissive: '#FF3B30' }), 0.18, 1.58, 0.14)); // glass + REC tally
    g.add(at(box(0.24, 0.16, 0.03, DARK), -0.34, 1.4, 0.02), at(box(0.2, 0.12, 0.01, '#5CE1E6', { emissive: '#5CE1E6' }), -0.34, 1.4, 0.04)); // flip viewfinder
    return g;
  },
  ring_light(o) {
    const g = new THREE.Group();
    g.add(at(cyl(0.03, 0.03, 1.62, DARK, 8), 0, 0.8, 0), at(cyl(0.3, 0.34, 0.05, DARK, 14), 0, 0.025, 0));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 12, 32), mat('#FFFFFF', { emissive: '#FFF4E0' })); ring.position.set(0, 1.74, 0); g.add(ring);
    g.add(at(box(0.1, 0.18, 0.04, '#11161E'), 0, 1.74, 0.03), at(box(0.08, 0.14, 0.01, '#5AC8FF', { emissive: '#5AC8FF' }), 0, 1.74, 0.052));
    return g;
  },
  microphone(o) {
    const g = new THREE.Group();
    g.add(at(cyl(0.025, 0.025, 1.38, METAL, 8, { metal: 0.5, rough: 0.3 }), 0, 0.69, 0), at(cyl(0.24, 0.26, 0.05, DARK, 12), 0, 0.025, 0));
    const arm = box(0.04, 0.42, 0.04, DARK); arm.position.set(0, 1.48, -0.06); arm.rotation.x = 0.65; g.add(arm);
    const m = cyl(0.075, 0.075, 0.24, DARK, 14, { metal: 0.4, rough: 0.3 }); m.rotation.x = 0.5; g.add(at(m, 0, 1.44, 0.08));
    g.add(at(cyl(0.085, 0.085, 0.03, '#E5484D', 14, { emissive: '#E5484D' }), 0, 1.5, 0.12));
    const pop = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 16), mat('#222630')); pop.rotation.x = Math.PI / 2; pop.position.set(0, 1.4, 0.26); g.add(pop);
    return g;
  },
  plant(o) { const g = new THREE.Group(); g.add(at(cyl(0.24, 0.17, 0.36, POT, 12), 0, 0.18, 0), at(cyl(0.26, 0.25, 0.06, POT, 12), 0, 0.36, 0), at(cyl(0.21, 0.21, 0.03, '#4A3628', 10), 0, 0.38, 0)); for (let i = 0; i < 7; i++) g.add(at(sph(0.18 + (i % 2) * 0.04, i % 2 ? PLANT : '#4FA457'), Math.cos(i * 0.95) * 0.14, 0.52 + (i % 3) * 0.09, Math.sin(i * 0.95) * 0.14)); return g; },
  tall_plant(o) { const g = new THREE.Group(); g.add(at(cyl(0.27, 0.21, 0.46, '#E9EEF2', 14), 0, 0.23, 0), at(cyl(0.29, 0.28, 0.06, '#DDE3E8', 14), 0, 0.45, 0), at(cyl(0.24, 0.24, 0.03, '#4A3628', 10), 0, 0.47, 0)); g.add(at(cyl(0.04, 0.05, 1.28, '#7A5A3A', 6), 0, 0.94, 0)); for (let i = 0; i < 9; i++) { const l = sph(0.26, i % 2 ? PLANT : '#3E9446'); l.scale.set(1.15, 0.55, 0.85); l.rotation.y = i * 0.72; g.add(at(l, Math.cos(i * 0.72) * 0.24, 1.15 + (i % 4) * 0.22, Math.sin(i * 0.72) * 0.24)); } return g; },
  lamp(o, t) { const g = new THREE.Group(); g.add(at(cyl(0.03, 0.03, 1.54, METAL, 8, { metal: 0.4 }), 0, 0.77, 0), at(cyl(0.22, 0.24, 0.04, DARK, 12), 0, 0.02, 0), at(cyl(0.14, 0.28, 0.34, '#FFF4E0', 14, { emissive: '#FFE7B0' }), 0, 1.58, 0)); return g; },
  sculpture(o, t) { const g = new THREE.Group(); g.add(at(box(0.62, 0.92, 0.62, '#E8E1D2'), 0, 0.46, 0), at(box(0.68, 0.06, 0.68, WHITE), 0, 0.94, 0)); const c = o.color || t.accent; g.add(at(cyl(0.16, 0.24, 0.45, c, 12, { metal: 0.35, rough: 0.3 }), 0, 1.19, 0), at(sph(0.18, c, { metal: 0.35, rough: 0.3 }), 0, 1.56, 0)); return g; },
  column(o) { const g = new THREE.Group(); g.add(at(box(0.84, 0.22, 0.84, '#E8E1D2'), 0, 0.11, 0), at(cyl(0.28, 0.31, 3.48, '#F3EEE3', 16), 0, 1.96, 0), at(box(0.84, 0.26, 0.84, '#E8E1D2'), 0, 3.82, 0)); return g; },
  treadmill(o, t) { const g = new THREE.Group(); g.add(at(box(1.85, 0.18, 0.72, DARK), 0, 0.12, 0), at(box(1.65, 0.03, 0.54, '#3A4150'), 0, 0.23, 0)); for (const z of [-0.3, 0.3]) g.add(at(box(0.05, 1.12, 0.05, METAL), -0.8, 0.72, z)); g.add(at(box(0.16, 0.32, 0.62, t.accent), -0.8, 1.26, 0), at(box(0.02, 0.24, 0.48, '#7EE04A', { emissive: '#7EE04A' }), -0.71, 1.28, 0)); return g; },
  weights_rack(o) { const g = new THREE.Group(); g.add(at(box(1.82, 0.06, 0.52, DARK), 0, 0.6, 0), at(box(1.82, 0.06, 0.52, DARK), 0, 0.16, 0)); for (const x of [-0.86, 0.86]) g.add(at(box(0.06, 1.12, 0.52, DARK), x, 0.56, 0)); for (let i = 0; i < 5; i++) { const d = cyl(0.095, 0.095, 0.3, i % 2 ? '#E5484D' : '#3A4150', 12); d.rotation.z = Math.PI / 2; g.add(at(d, -0.6 + i * 0.3, 0.74, 0)); } return g; },
  water_station(o, t) { const g = new THREE.Group(); g.add(at(box(0.56, 1.02, 0.52, WHITE), 0, 0.51, 0), at(cyl(0.21, 0.21, 0.46, '#9CD8F0', 14, { opacity: 0.75 }), 0, 1.25, 0), at(box(0.32, 0.08, 0.05, '#3C7DDB', { emissive: '#3C7DDB' }), 0, 0.76, 0.27)); return g; },
  stage(o, t) { const g = new THREE.Group(); g.add(at(box(3.92, 0.38, 2.92, '#7D5E41'), 0, 0.19, 0), at(box(3.96, 0.05, 2.96, '#A6815C'), 0, 0.38, 0), at(box(3.92, 0.05, 0.1, t.accent, { emissive: t.accent }), 0, 0.38, 1.44)); return g; },
  podium(o, t) { const g = new THREE.Group(); g.add(at(box(0.62, 1.12, 0.52, WOOD), 0, 0.56, 0), at(box(0.72, 0.06, 0.58, t.accent), 0, 1.14, 0), at(cyl(0.02, 0.02, 0.22, DARK, 6), 0.15, 1.26, -0.15)); return g; },
  easel(o, t) { const g = new THREE.Group(); for (const x of [-0.25, 0.25]) { const l = box(0.05, 1.72, 0.05, WOOD); l.position.set(x, 0.86, 0); l.rotation.z = x > 0 ? -0.12 : 0.12; g.add(l); } g.add(at(box(0.74, 0.58, 0.04, '#FFFFFF'), 0, 1.25, 0.06)); const s = screen(0.64, 0.48, o.label || 'ARTWORK', { ...t, screen: t.accent }); s.position.set(0, 1.25, 0.085); g.add(s); return g; },
  trophy_case(o) { const g = new THREE.Group(); g.add(at(box(1.92, 1.88, 0.52, '#7A5A3C'), 0, 0.94, 0), at(box(1.76, 1.62, 0.02, '#BDEFF0', { opacity: 0.35 }), 0, 1.02, 0.27)); for (let i = 0; i < 6; i++) { g.add(at(cyl(0.06, 0.11, 0.22, '#E4B24A', 10, { metal: 0.7, rough: 0.25 }), -0.6 + (i % 3) * 0.6, 0.6 + Math.floor(i / 3) * 0.7, 0), at(sph(0.095, '#E4B24A', { metal: 0.7, rough: 0.25 }), -0.6 + (i % 3) * 0.6, 0.8 + Math.floor(i / 3) * 0.7, 0)); } return g; },
  whiteboard(o, t) { const g = new THREE.Group(); g.add(at(box(1.85, 1.04, 0.05, '#FFFFFF'), 0, 1.36, 0), at(box(1.88, 0.06, 0.1, METAL), 0, 0.84, 0.04)); for (const x of [-0.88, 0.88]) g.add(at(box(0.05, 1.88, 0.05, METAL), x, 0.94, 0)); for (let i = 0; i < 4; i++) g.add(at(box(0.68 - i * 0.1, 0.035, 0.01, [t.accent, '#E5484D', '#3C7DDB', '#5DBB63'][i]), -0.28, 1.65 - i * 0.18, 0.032)); return g; },
  arcade(o, t) { const g = new THREE.Group(); g.add(at(box(0.82, 1.8, 0.82, t.accent), 0, 0.9, 0)); g.add(at(box(0.78, 0.24, 0.16, '#FFFFFF', { emissive: t.screen }), 0, 1.68, 0.37)); const bez = box(0.74, 0.54, 0.08, DARK); bez.position.set(0, 1.24, 0.36); bez.rotation.x = -0.22; g.add(bez); const s = screen(0.64, 0.44, 'PLAY!', t); s.position.set(0, 1.25, 0.405); s.rotation.x = -0.22; g.add(s); g.add(at(box(0.78, 0.08, 0.26, DARK), 0, 0.94, 0.43), at(cyl(0.025, 0.025, 0.13, METAL), -0.18, 1.03, 0.45), at(sph(0.045, '#E5484D'), -0.18, 1.1, 0.45)); for (let b = 0; b < 3; b++) g.add(at(cyl(0.03, 0.03, 0.03, ['#5DBB63', '#F2C06B', '#3C7DDB'][b]), 0.04 + b * 0.09, 0.99, 0.45)); return g; },
  kiosk(o, t) { const g = new THREE.Group(); g.add(at(box(0.54, 1.02, 0.42, WHITE), 0, 0.51, 0)); const p = box(0.74, 0.52, 0.06, DARK); p.position.set(0, 1.27, 0.05); p.rotation.x = -0.3; g.add(p); const s = screen(0.64, 0.44, o.label || 'INFO', t); s.position.set(0, 1.28, 0.09); s.rotation.x = -0.3; g.add(s); return g; },
  open_book(o, t) {
    const g = new THREE.Group();
    g.add(at(box(0.95, 0.12, 0.95, '#6E5035'), 0, 0.06, 0), at(cyl(0.28, 0.4, 0.8, '#8A6A4A', 12), 0, 0.46, 0), at(box(1.55, 0.08, 1.1, '#6E5035'), 0, 0.88, 0));
    for (const s of [-1, 1]) { const pg = box(0.76, 0.06, 1.02, '#FAF2DE'); pg.position.set(s * 0.39, 0.96, 0); pg.rotation.z = s * -0.18; g.add(pg); }
    g.add(at(box(0.08, 0.04, 1.1, t?.accent || '#E4B24A'), 0, 0.93, 0.04));
    g.add(at(sph(0.09, '#F2C06B', { emissive: '#F2C06B' }), 0, 1.32, 0));
    return g;
  },
  phone_sculpture(o, t) {
    const g = new THREE.Group();
    g.add(at(cyl(0.76, 0.88, 0.34, WHITE, 24), 0, 0.17, 0), at(cyl(0.7, 0.72, 0.04, t.accent, 24, { emissive: t.accent }), 0, 0.35, 0));
    g.add(at(box(0.96, 1.56, 0.14, '#12161D'), 0, 1.12, 0));
    const s = screen(0.84, 1.36, 'AI RECEPTION', t); s.position.set(0, 1.12, 0.075); g.add(s);
    g.add(at(box(0.32, 0.07, 0.02, '#000000'), 0, 1.72, 0.08)); // Dynamic Island
    for (let i = 1; i <= 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.55 + i * 0.2, 0.026, 8, 32, Math.PI / 2), mat(t.accent, { emissive: t.accent })); r.position.set(0, 1.45, 0); r.rotation.z = Math.PI / 4; g.add(r); }
    return g;
  },
  timer_display(o, t) {
    const g = new THREE.Group();
    g.add(at(box(1.78, 1.12, 0.34, '#2A2F3A'), 0, 1.06, 0), at(box(1.7, 1.04, 0.36, '#F7F3EA'), 0, 1.06, -0.02), at(box(0.28, 0.56, 0.24, '#C9CED4'), 0, 0.28, 0));
    const s = screen(1.5, 0.86, o.label || '25:00', { ...t, screen: t.accent }); s.position.set(0, 1.06, 0.18); g.add(s);
    g.add(at(box(1.4, 0.06, 0.04, t.accent, { emissive: t.accent }), 0, 0.56, 0.18));
    return g;
  },
  rug(o, t) {
    const g = new THREE.Group(), c = o.color || t.accent;
    const r = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.025, 2.9), mat(c, { rough: 1 })); r.receiveShadow = true; r.position.y = 0.048;
    const inner = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.028, 2.45), mat(WHITE, { rough: 1, opacity: 0.2 })); inner.receiveShadow = true; inner.position.y = 0.05;
    g.add(r, inner); return g;
  },
};
BUILD.screen_wall = (o, t) => { const g = new THREE.Group(); g.add(at(box(2.85, 1.75, 0.09, DARK), 0, 0, 0), at(box(2.78, 1.68, 0.02, t.screen, { emissive: t.screen, opacity: 0.2 }), 0, 0, -0.05)); const s = screen(2.65, 1.54, o.label || 'NOW SHOWING', t); s.position.z = 0.055; g.add(s); return g; };
BUILD.poster = (o, t) => { const g = new THREE.Group(); g.add(at(box(0.84, 1.14, 0.05, '#7A5A3A'), 0, 0, 0), at(box(0.76, 1.06, 0.055, '#FAF6EC'), 0, 0, 0.005)); const s = screen(0.68, 0.98, o.label || '★', { ...t, screen: '#FFFFFF' }); s.material.map = textTexture(o.label || '★', { bg: o.color || t.accent, fg: '#FFFFFF', w: 128, h: 180, font: 'bold 28px "Arial Black", sans-serif' }); s.position.z = 0.036; g.add(s); return g; };
BUILD.sign = (o, t, room) => { const g = new THREE.Group(); g.add(at(box(1.94, 0.74, 0.09, DARK), 0, 0, 0)); const s = screen(1.82, 0.62, room.sign_text || 'OPEN', { ...t, screen: t.sign }); s.material.map = textTexture(room.sign_text || 'OPEN', { bg: '#1B2430', fg: t.sign, w: 320, h: 106 }); s.position.z = 0.055; g.add(s); return g; };
BUILD.window = () => { const g = new THREE.Group(); g.add(at(box(1.94, 1.54, 0.07, WHITE), 0, 0, 0), at(box(1.74, 1.34, 0.02, '#A9DCF2', { emissive: '#BDEFF0' }), 0, 0, 0.03), at(box(0.06, 1.34, 0.04, WHITE), 0, 0, 0.04), at(box(1.74, 0.06, 0.04, WHITE), 0, 0.1, 0.04), at(box(2.04, 0.09, 0.14, WHITE), 0, -0.78, 0.04)); return g; };
BUILD.shelf_wall = (o, t) => { const g = new THREE.Group(); g.add(at(box(1.9, 0.06, 0.36, WOOD), 0, 0, 0.15)); for (const x of [-0.7, 0.7]) g.add(at(box(0.05, 0.16, 0.24, DARK), x, -0.1, 0.1)); for (let i = 0; i < 4; i++) g.add(at(box(0.2, 0.25 + (i % 2) * 0.1, 0.2, [t.accent, METAL, '#F29A4A', '#5DBB63'][i]), -0.6 + i * 0.4, 0.17, 0.15)); return g; };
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
export function buildRoom(content, opts = {}) {
  const room = content.room || {}, theme = { floor: '#EFE6D2', walls: '#F7F3EA', accent: '#4FC9B8', sign: '#F2C06B', screen: '#72C6BD', ...(room.theme || {}) };
  const SW = opts.shellW || 12, SD = opts.shellD || 12, WH = opts.wallH || WALL_H;
  const group = new THREE.Group(); const byId = new Map();
  // slab + floor tiles
  const slab = box(SW + 0.2, 0.4, SD + 0.2, '#BFB6A4'); slab.position.set(SW / 2, -0.2, SD / 2); group.add(slab);
  const floorC = new THREE.Color(theme.floor);
  for (let x = 0; x < SW; x++) for (let z = 0; z < SD; z++) {
    const c = floorC.clone().offsetHSL(0, 0, (x + z) % 2 ? -0.025 : 0);
    const tile = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.04, 0.98), new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    tile.position.set(x + 0.5, 0.02, z + 0.5); tile.receiveShadow = true; group.add(tile);
  }
  // back walls with trim, wainscoted molding, glowing cove LED strip & ceiling track lights
  const wn = box(SW, WH, 0.25, theme.walls); wn.position.set(SW / 2, WH / 2, -0.125); group.add(wn);
  const ww = box(0.25, WH, SD, new THREE.Color(theme.walls).offsetHSL(0, 0, -0.04).getStyle()); ww.position.set(-0.125, WH / 2, SD / 2); group.add(ww);
  group.add(at(box(SW + 0.3, 0.2, 0.35, theme.accent), SW / 2 + 0.03, WH + 0.1, -0.15));
  group.add(at(box(0.35, 0.2, SD, theme.accent), -0.15, WH + 0.1, SD / 2));
  group.add(at(box(SW, 0.3, 0.05, '#FFFFFF'), SW / 2, 0.15, 0.03), at(box(0.05, 0.3, SD, '#FFFFFF'), 0.03, 0.15, SD / 2));
  group.add(at(box(SW - 0.8, 0.06, 0.04, theme.accent, { emissive: theme.accent }), SW / 2, WH - 0.14, 0.04));
  group.add(at(box(0.04, 0.06, SD - 0.8, theme.accent, { emissive: theme.accent }), 0.04, WH - 0.14, SD / 2));
  // studio ceiling rail + glowing spotlights
  group.add(at(box(SW - 1.5, 0.06, 0.06, DARK), SW / 2, WH - 0.16, 0.65));
  for (const lx of [2.5, SW * 0.4, SW * 0.65, SW - 2.5]) {
    group.add(at(cyl(0.08, 0.1, 0.18, DARK, 10), lx, WH - 0.22, 0.68), at(sph(0.06, '#FFE8A8', { emissive: '#FFE8A8' }), lx, WH - 0.32, 0.7));
  }
  // entrance mat centered on the south door
  group.add(at(box(2.4, 0.03, 1.3, '#1B2430'), SW / 2, 0.05, SD - 0.7));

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

/** Mount an orthographic 3D preview into a container element (supports interior or exterior building mode). */
export function mountRoomPreview(container, content, { autoRotate = false, interactive = true, background = null, viewMode = 'inside' } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: !background, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0; // keeps the cream/mint palette true
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); if (background) scene.background = new THREE.Color(background);
  scene.add(new THREE.HemisphereLight('#F2FFFA', '#C9BC9F', 2.2));
  const key = new THREE.DirectionalLight('#FFF4E0', 2.4); key.position.set(-6, 18, 7);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 }); key.shadow.bias = -0.0005; key.shadow.radius = 2;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight('#E3FAF2', 1.1); fill.position.set(20, 10, 16); scene.add(fill);
  const cam = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);
  let curMode = viewMode, yaw = Math.PI / 4, pitch = THREE.MathUtils.degToRad(30), zoom = 1;
  let curContent = content;
  function buildViewGroup(c) {
    if (curMode === 'exterior') {
      const wrap = new THREE.Group();
      const ground = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.35, 12.6), new THREE.MeshStandardMaterial({ color: '#9BD97D', roughness: 0.95 }));
      ground.position.set(0, -0.18, 0); ground.receiveShadow = true; wrap.add(ground);
      const b = makeBuilding({ name: c?.profile?.name || 'Your Studio', slug: 'preview-room', votes: { tiles: c?.room?.exterior?.preview_floors || 1 }, content: c });
      b.group.position.set(0, 0, 0); wrap.add(b.group);
      return wrap;
    }
    return buildRoom(c).group;
  }
  let builtGroup = buildViewGroup(curContent);
  scene.add(builtGroup);
  function placeCam() {
    const ext = curMode === 'exterior';
    const r = ext ? 48 : 40, cx = ext ? 0 : 6, cy = ext ? 3.2 : 1.2, cz = ext ? 0 : 6;
    cam.position.set(cx + r * Math.cos(pitch) * Math.sin(yaw), cy + r * Math.sin(pitch), cz + r * Math.cos(pitch) * Math.cos(yaw));
    cam.lookAt(cx, cy, cz); cam.zoom = ext ? zoom * 0.85 : zoom; cam.updateProjectionMatrix();
  }
  function resize() {
    const w = container.clientWidth || 300, h = container.clientHeight || 200;
    renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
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
    renderer.domElement.addEventListener('wheel', e => { e.preventDefault(); zoom = THREE.MathUtils.clamp(zoom * (e.deltaY > 0 ? 0.9 : 1.1), 0.5, 3); placeCam(); }, { passive: false });
  }
  let seen = false, api;
  function frame(t) {
    if (container.isConnected) seen = true; else if (seen) { api.dispose(); return; }
    if ((autoRotate || curMode === 'exterior') && !dragging && t - idleSince > 1200) { yaw = Math.PI / 4 + Math.sin((t - t0) / 5000) * 0.45; placeCam(); }
    renderer.render(scene, cam); raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return api = {
    scene, camera: cam, renderer,
    setViewMode(m) { curMode = m === 'exterior' ? 'exterior' : 'inside'; scene.remove(builtGroup); builtGroup = buildViewGroup(curContent); scene.add(builtGroup); placeCam(); },
    update(next) { curContent = next; scene.remove(builtGroup); builtGroup = buildViewGroup(next); scene.add(builtGroup); placeCam(); },
    resetView() { yaw = Math.PI / 4; zoom = 1; placeCam(); },
    snapshot: () => renderer.domElement.toDataURL('image/png'),
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); },
  };
}
