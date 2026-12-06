// Procedural character built from an outfit (same keys as the avatar editor, plus shop extras).
// Two-segment limbs (knees, elbows), blinking eyes, and a pose mixer: idle, walk/run cycles,
// jump (anticipation, stretch, tuck, fall, landing squash), double-jump flip, swim, sit and emotes.
import * as THREE from 'three';
import { M, G, mesh, mergeRigid, addShell, shade, INK, rng, hash } from './toon.js';
import { createRagdoll, strikePose } from './ragdoll.js';

export const DEFAULT_OUTFIT = { hat: 'none', hair: 'swoop', top: 'bomber', bottom: 'cargo', shoes: 'chunky', bag: 'backpack', glasses: 'none', neck: 'headphones', skin: '#F2C9A8', hair_color: '#2A2238', hat_color: '#7EE04A', top_color: '#2FA394', bottom_color: '#3A4150', shoes_color: '#F4F1EA', bag_color: '#F29A4A' };
const SKINS = ['#F7D9C2', '#F2C9A8', '#D9A47E', '#B97D57', '#8C5A3C', '#5E3A26'];
const TOPS = ['#E2574C', '#3D7FD9', '#F2C06B', '#4C9A4A', '#B07BE0', '#F3EEE2', '#2E3440', '#F29A4A', '#2FA394', '#E86AA6'];
const HAIR = ['#1E1E24', '#5B3A22', '#C98B4B', '#E8D08A', '#8C2F2F', '#2F2A44', '#D8D3CC'];

/** Deterministic outfit for an NPC (no personal data, just a look derived from a seed string). */
export function npcOutfit(seed, accent, role) {
  const r = rng(hash(seed) + 0.01), pick = (a) => a[Math.floor(r() * a.length)];
  const o = { hat: pick(['none', 'cap', 'none', 'bucket', 'beanie', 'none']), hair: pick(['cap', 'bob', 'spiky', 'bun', 'long', 'curly', 'swoop']), top: pick(['hoodie', 'sweater', 'jacket', 'tee', 'bomber', 'shirt']), bottom: pick(['jeans', 'trousers', 'shorts', 'cargo', 'skirt']),
    shoes: pick(['sneakers', 'boots', 'chunky']), bag: pick(['none', 'none', 'shoulder', 'backpack']), glasses: pick(['none', 'none', 'none', 'round', 'shades']), neck: pick(['none', 'none', 'scarf']), skin: pick(SKINS), hair_color: pick(HAIR), hat_color: accent || pick(TOPS), top_color: accent || pick(TOPS), bottom_color: pick(['#4F79B5', '#2E3440', '#8E6440', '#5D6672', '#3A4150']), shoes_color: pick(['#2E3440', '#7A5233', '#F4F1EA', '#E2574C']), bag_color: pick(TOPS) };
  if (role && ROLE_LOOKS[role]) Object.assign(o, ROLE_LOOKS[role]);
  return o;
}
/** Work clothes for the role-named NPCs (quest givers). */
export const ROLE_LOOKS = {
  keeper: { hat: 'captain', top: 'sweater', top_color: '#2E4A7A', bottom: 'trousers', neck: 'none' },
  captain: { hat: 'captain', top: 'jacket', top_color: '#1F3A5F', bottom: 'trousers', bottom_color: '#1F3A5F' },
  pilot: { hat: 'pilot', top: 'shirt', top_color: '#F4F1EA', bottom: 'trousers', bottom_color: '#2E3440', glasses: 'shades' },
  farmer: { hat: 'straw', top: 'overalls', top_color: '#4F79B5', bottom: 'jeans' },
  chef: { hat: 'chef', top: 'apron', top_color: '#F4F1EA', bottom: 'trousers', bottom_color: '#2E3440' },
  ranger: { hat: 'ranger', top: 'shirt', top_color: '#6B7F45', bottom: 'cargo', bottom_color: '#5B4A35' },
  lifeguard: { hat: 'none', top: 'tee', top_color: '#E2574C', bottom: 'shorts', bottom_color: '#F2C06B', glasses: 'shades' },
  dj: { hat: 'cap', top: 'hoodie', top_color: '#B07BE0', neck: 'headphones', glasses: 'shades' },
  shop: { hat: 'cap', top: 'apron', top_color: '#7EE04A', bottom: 'jeans' },
  mayor: { hat: 'tophat', top: 'suit', top_color: '#2E3440', bottom: 'trousers', bottom_color: '#2E3440' },
  artist: { hat: 'beret', top: 'shirt', top_color: '#F29A4A', bottom: 'trousers' },
  kid: { hat: 'cap', top: 'tee', bottom: 'shorts' },
  fisher: { hat: 'bucket', top: 'jacket', top_color: '#F2C06B', bottom: 'cargo' },
  guide: { hat: 'cap', top: 'tee', top_color: '#2FA394', bottom: 'shorts' },
  astronaut: { hat: 'none', hair: 'cap', top: 'jacket', top_color: '#F4F1EA', bottom: 'cargo', bottom_color: '#F4F1EA', shoes: 'boots', shoes_color: '#D8D3CC', bag: 'none', glasses: 'none', neck: 'none', helmet: 'space' },
  engineer: { hat: 'cap', hat_color: '#F2C06B', top: 'overalls', top_color: '#F29A4A', bottom: 'cargo', bottom_color: '#3A4150', hold: 'wrench' },
  diver: { hat: 'none', top: 'tee', top_color: '#2E3440', bottom: 'shorts', bottom_color: '#2E3440', glasses: 'shades', hold: 'fins' },
  busker: { hat: 'beanie', hat_color: '#E2574C', top: 'jacket', top_color: '#8E6440', bottom: 'jeans', hold: 'guitar' },
  elder: { hat: 'bucket', hair: 'bob', hair_color: '#E8E4DC', top: 'sweater', top_color: '#9C6C9C', bottom: 'trousers', bottom_color: '#5D6672', glasses: 'round', hold: 'cane' },
  jogger: { hat: 'none', top: 'tee', top_color: '#E86AA6', bottom: 'shorts', bottom_color: '#2E3440', shoes: 'sneakers', shoes_color: '#7EE04A', neck: 'headphones', bag: 'none' },
  volunteer: { hat: 'none', top: 'tee', top_color: '#B07BE0', bottom: 'jeans', hold: 'clipboard' },
  rough: { hat: 'beanie', hat_color: '#5D6672', top: 'jacket', top_color: '#6B5A48', bottom: 'trousers', bottom_color: '#4A4440', bag: 'backpack', bag_color: '#5D6672', neck: 'scarf' },
  cook: { hat: 'chef', top: 'apron', top_color: '#E2574C', bottom: 'trousers', bottom_color: '#2E3440', hold: 'spatula' },
  builder: { hat: 'cap', hat_color: '#F2C06B', top: 'shirt', top_color: '#3D7FD9', bottom: 'cargo', hold: 'hammer' },
  vet: { hat: 'none', top: 'shirt', top_color: '#2FA394', bottom: 'trousers', hold: 'clipboard' },
  tourist: { hat: 'bucket', hat_color: '#F2C06B', top: 'shirt', top_color: '#E86AA6', bottom: 'shorts', glasses: 'shades', hold: 'camera' },
  officer: { hat: 'captain', hat_color: '#1F3A5F', top: 'jacket', top_color: '#1F3A5F', bottom: 'trousers', bottom_color: '#1F3A5F' },
  police: { hat: 'captain', hat_color: '#172C4D', top: 'shirt', top_color: '#1D417A', bottom: 'trousers', bottom_color: '#15253E', glasses: 'shades', hold: 'flashlight' },
  medic: { hat: 'cap', hat_color: '#E2574C', top: 'jacket', top_color: '#F4F1EA', bottom: 'cargo', bottom_color: '#1F3A5F', hold: 'medkit' },
  guard: { hat: 'cap', hat_color: '#2E3440', top: 'jacket', top_color: '#3A4150', bottom: 'cargo', bottom_color: '#2E3440', glasses: 'shades', hold: 'clipboard' },
  prisoner: { hat: 'none', top: 'shirt', top_color: '#F27D32', bottom: 'trousers', bottom_color: '#E86B22', bag: 'none' },
  warden: { hat: 'captain', hat_color: '#2E3440', top: 'suit', top_color: '#2E3440', bottom: 'trousers', bottom_color: '#1A1E24', glasses: 'round', hold: 'clipboard' },
  firefighter: { hat: 'cap', hat_color: '#E2574C', top: 'jacket', top_color: '#2E3440', bottom: 'trousers', bottom_color: '#2E3440', hold: 'extinguisher' },
};
/** Small items a character can hold in the right hand (generic props). */
function heldItem(kind) {
  const g = new THREE.Group(), m = (geo, c, x, y, z, o) => g.add(mesh(geo, c, x, y, z, o));
  if (kind === 'cane') { m(G.cyl(0.025, 0.025, 0.95, 6), '#6E4B30', 0, -0.62, 0.05); m(G.torus(0.06, 0.025, 5, 8, Math.PI), '#6E4B30', 0.06, -0.15, 0.05); }
  if (kind === 'guitar') { m(G.sph(0.2, 1), '#C9773A', 0.05, -0.35, 0.18, { s: [1, 1.2, 0.35] }); m(G.box(0.06, 0.55, 0.04), '#5B3A22', 0.05, 0.05, 0.18); m(G.cyl(0.06, 0.06, 0.04, 10), INK, 0.05, -0.3, 0.25, { rx: Math.PI / 2, noOutline: true }); }
  if (kind === 'umbrella') { m(G.cyl(0.015, 0.015, 1.0, 5), INK, 0, 0.2, 0.04); m(G.cone(0.75, 0.32, 8), ['#E2574C', '#3D7FD9', '#F2C06B', '#2FA394'][Math.floor(Math.random() * 4)], 0, 0.8, 0.04); }
  if (kind === 'coffee') m(G.cyl(0.05, 0.04, 0.13, 8), '#F4F1EA', 0, -0.3, 0.07);
  if (kind === 'phone') m(G.box(0.07, 0.13, 0.015), INK, 0, -0.3, 0.08, { rx: -0.6 });
  if (kind === 'balloon') { m(G.cyl(0.004, 0.004, 1.2, 3), '#F4F1EA', 0, 0.3, 0.04, { noOutline: true }); m(G.sph(0.2, 1), '#E86AA6', 0, 0.98, 0.04, { s: [1, 1.15, 1] }); }
  if (kind === 'wrench') m(G.box(0.04, 0.3, 0.03), '#9AA3AD', 0, -0.38, 0.05);
  if (kind === 'hammer') { m(G.box(0.035, 0.3, 0.035), '#8E6440', 0, -0.36, 0.05); m(G.box(0.14, 0.06, 0.06), '#5D6672', 0, -0.52, 0.05); }
  if (kind === 'clipboard') m(G.box(0.18, 0.24, 0.02), '#B98757', 0.02, -0.3, 0.1, { rx: -0.5 });
  if (kind === 'spatula') m(G.box(0.05, 0.32, 0.015), '#9AA3AD', 0, -0.4, 0.05);
  if (kind === 'camera') m(G.box(0.16, 0.1, 0.08), INK, 0, -0.3, 0.1);
  if (kind === 'fins') m(G.box(0.16, 0.36, 0.03), '#F2C06B', 0, -0.4, 0.06);
  if (kind === 'extinguisher') { m(G.cyl(0.07, 0.07, 0.36, 8), '#E2574C', 0, -0.45, 0.06); m(G.box(0.04, 0.08, 0.1), INK, 0, -0.25, 0.1); }
  if (kind === 'blaster') { m(G.box(0.07, 0.1, 0.32), '#5D6672', 0, -0.3, 0.12); m(G.cyl(0.03, 0.03, 0.14, 6), M('#7EE8FF', { emissive: '#5AC8FF', emissiveIntensity: 1.4 }), 0, -0.28, 0.32, { rx: Math.PI / 2, noOutline: true }); }
  if (kind === 'food') { m(G.box(0.2, 0.16, 0.14), '#B98757', 0, -0.36, 0.08); m(G.box(0.18, 0.02, 0.12), '#E2574C', 0, -0.27, 0.08, { noOutline: true }); }
  if (kind === 'blanket') m(G.box(0.3, 0.2, 0.2), '#3D7FD9', 0, -0.35, 0.1);
  if (kind === 'flashlight') { m(G.cyl(0.035, 0.03, 0.26, 8), '#2E3440', 0, -0.34, 0.14, { rx: Math.PI / 2 }); m(G.cyl(0.05, 0.035, 0.06, 8), M('#FFF2B0', { glow: true }), 0, -0.34, 0.28, { rx: Math.PI / 2, noOutline: true }); }
  if (kind === 'medkit') { m(G.box(0.28, 0.2, 0.12), '#F4F1EA', 0, -0.36, 0.08); m(G.box(0.12, 0.04, 0.13), '#E2574C', 0, -0.36, 0.08, { noOutline: true }); m(G.box(0.04, 0.12, 0.13), '#E2574C', 0, -0.36, 0.08, { noOutline: true }); }
  return g;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => k * k * (3 - 2 * k);
const POSE_KEYS = ['y', 'bx', 'by', 'bz', 'sx', 'sy', 'sz', 'hx', 'hy', 'hz', 'ltx', 'ltz', 'lk', 'rtx', 'rtz', 'rk', 'lax', 'laz', 'lay', 'le', 'rax', 'raz', 'ray', 're', 'sq'];
const zero = () => Object.fromEntries(POSE_KEYS.map(k => [k, k === 'sq' ? 1 : 0]));
const mixInto = (out, p, w) => { if (w <= 0) return; for (const k of POSE_KEYS) out[k] += (p[k] - out[k]) * w; };

export function createCharacter(outfit = {}, { scale = 1, detail = 'hi', girth = 1, tall = 1 } = {}) {
  const o = { ...DEFAULT_OUTFIT, ...outfit };
  const lo = detail === 'lo', hero = detail === 'hero'; // hero: the player's own, extra-detailed build (merged per limb, so no extra draw calls)
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const part = (geo, color, x, y, z, opt) => mesh(geo, color, x, y, z, opt);
  const topC = o.top === 'apron' ? '#F4F1EA' : o.top_color, sleeveC = o.top === 'overalls' ? '#F3EEE2' : o.top === 'suit' ? o.top_color : topC;
  const hips = new THREE.Group(); hips.position.y = 0.66; body.add(hips);

  // ---------- legs ----------
  const skirt = o.bottom === 'skirt', shorts = o.bottom === 'shorts';
  const legs = [-1, 1].map(s => {
    const thigh = new THREE.Group(); thigh.position.set(s * 0.13, 0, 0); hips.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.3; thigh.add(knee);
    thigh.add(part(G.box(0.19, 0.32, 0.21), skirt ? o.skin : o.bottom_color, 0, -0.15, 0));
    if (o.bottom === 'cargo') thigh.add(part(G.box(0.04, 0.12, 0.14), shade(o.bottom_color, 0.82), s * 0.105, -0.17, 0.01, { noOutline: true }));
    const shinC = shorts || skirt ? o.skin : o.bottom_color;
    knee.add(part(G.box(0.17, 0.27, 0.19), shinC, 0, -0.12, 0));
    if (shorts || skirt) knee.add(part(G.box(0.175, 0.07, 0.195), '#F4F1EA', 0, -0.22, 0, { noOutline: true }));
    if (o.bottom === 'jeans' || o.bottom === 'cargo') knee.add(part(G.box(0.18, 0.05, 0.2), shade(o.bottom_color, 0.85), 0, -0.235, 0, { noOutline: true }));
    const boot = o.shoes === 'boots', chunky = o.shoes === 'chunky';
    knee.add(part(G.box(0.23, chunky ? 0.09 : 0.06, 0.36), chunky ? '#F4F1EA' : shade(o.shoes_color, 0.55), 0, chunky ? -0.315 : -0.33, 0.04));
    knee.add(part(G.box(0.21, boot ? 0.2 : 0.11, boot ? 0.27 : 0.31), o.shoes_color, 0, boot ? -0.22 : -0.24, 0.03));
    if (!boot) knee.add(part(G.box(0.12, 0.03, 0.12), chunky ? '#E2574C' : '#FFFFFF', 0, -0.18, 0.13, { noOutline: true }));
    if (hero) {
      for (let i = 0; i < 3; i++) knee.add(part(G.box(0.1, 0.012, 0.014), '#FFFFFF', 0, (boot ? -0.14 : -0.2) - i * 0.022, 0.19 - i * 0.03, { noOutline: true }));
      knee.add(part(G.box(0.08, 0.06, 0.02), shade(o.shoes_color, 0.7), 0, boot ? -0.18 : -0.22, -0.13, { noOutline: true }));
      knee.add(part(G.box(0.235, 0.014, 0.365), shade(o.shoes_color, 0.4), 0, chunky ? -0.27 : -0.3, 0.04, { noOutline: true }));
      if (!shorts && !skirt) { knee.add(part(G.box(0.012, 0.24, 0.195), shade(shinC, 0.8), s * 0.088, -0.11, 0, { noOutline: true })); thigh.add(part(G.box(0.012, 0.28, 0.215), shade(o.bottom_color, 0.8), s * 0.098, -0.15, 0, { noOutline: true })); }
    }
    if (lo) { for (const c of [...knee.children]) { c.position.y += knee.position.y; thigh.add(c); } }
    return { thigh, knee };
  });
  hips.add(part(G.box(0.46, 0.17, 0.3), skirt ? o.bottom_color : o.bottom_color, 0, 0.02, 0));
  if (skirt) hips.add(part(G.cyl(0.25, 0.36, 0.3, 10), o.bottom_color, 0, -0.1, 0));
  hips.add(part(G.box(0.47, 0.05, 0.31), o.bottom === 'trousers' ? '#2E3440' : '#5B4330', 0, 0.09, 0, { noOutline: true }));
  if (hero) {
    hips.add(part(G.box(0.08, 0.06, 0.02), '#D8C27A', 0, 0.09, 0.158, { noOutline: true }), part(G.box(0.04, 0.03, 0.022), '#5B4330', 0, 0.09, 0.16, { noOutline: true }));
    for (const s2 of [-1, 1]) { hips.add(part(G.box(0.13, 0.11, 0.02), shade(o.bottom_color, 0.8), s2 * 0.12, -0.01, -0.158, { noOutline: true })); hips.add(part(G.box(0.1, 0.015, 0.02), shade(o.bottom_color, 0.7), s2 * 0.15, 0.02, 0.156, { rz: s2 * 0.6, noOutline: true })); }
    for (const s2 of [-1, 1]) hips.add(part(G.box(0.03, 0.05, 0.02), shade(o.bottom === 'trousers' ? '#2E3440' : '#5B4330', 0.8), s2 * 0.17, 0.09, 0.158, { noOutline: true }));
  }

  // ---------- spine / chest ----------
  const spine = new THREE.Group(); spine.position.y = 0.08; hips.add(spine);
  const CH = 0.46;
  spine.add(part(G.box(0.5, CH, 0.32), topC, 0, CH / 2, 0));
  const tc = o.top;
  if (hero) {
    for (const s2 of [-1, 1]) spine.add(part(G.box(0.012, CH - 0.04, 0.325), shade(topC, 0.82), s2 * 0.251, CH / 2, 0, { noOutline: true }));
    if (tc !== 'hoodie' && tc !== 'suit') spine.add(part(G.torus(0.13, 0.025, 4, 12), shade(topC, 0.78), 0, CH + 0.005, 0.02, { rx: Math.PI / 2, noOutline: true }));
    spine.add(part(G.box(0.3, 0.012, 0.02), shade(topC, 0.85), 0, CH * 0.62, 0.162, { noOutline: true }));
  }
  if (tc === 'hoodie') { spine.add(part(G.box(0.42, 0.14, 0.18), shade(topC, 0.86), 0, CH - 0.02, -0.12, { noOutline: true }), part(G.box(0.3, 0.13, 0.04), shade(topC, 0.88), 0, 0.12, 0.17, { noOutline: true })); for (const s of [-1, 1]) spine.add(part(G.box(0.02, 0.16, 0.02), '#F4F1EA', s * 0.06, CH - 0.12, 0.17, { noOutline: true })); }
  if (tc === 'bomber') { spine.add(part(G.box(0.51, 0.07, 0.33), shade(topC, 0.7), 0, 0.035, 0, { noOutline: true }), part(G.box(0.36, 0.07, 0.34), shade(topC, 0.7), 0, CH - 0.03, 0, { noOutline: true }), part(G.box(0.025, CH - 0.08, 0.02), '#D8D3CC', 0, CH / 2, 0.165, { noOutline: true }), part(G.box(0.08, 0.06, 0.02), '#F2C06B', -0.15, CH - 0.12, 0.165, { noOutline: true })); }
  if (tc === 'jacket' || tc === 'suit') { spine.add(part(G.box(0.16, CH - 0.04, 0.02), tc === 'suit' ? '#F4F1EA' : '#F3EEE2', 0, CH / 2, 0.162, { noOutline: true })); for (const s of [-1, 1]) spine.add(part(G.box(0.08, 0.2, 0.03), shade(topC, 0.8), s * 0.1, CH - 0.1, 0.165, { rz: s * 0.4, noOutline: true })); if (tc === 'suit') spine.add(part(G.box(0.05, 0.2, 0.02), '#E2574C', 0, CH - 0.16, 0.172, { noOutline: true })); }
  if (tc === 'sweater') { spine.add(part(G.box(0.51, 0.08, 0.33), shade(topC, 0.8), 0, 0.04, 0, { noOutline: true })); for (let i = 0; i < 3; i++) spine.add(part(G.box(0.52, 0.025, 0.33), shade(topC, 1.15), 0, 0.17 + i * 0.08, 0, { noOutline: true })); }
  if (tc === 'shirt') { for (const s of [-1, 1]) spine.add(part(G.box(0.1, 0.06, 0.03), '#FFFFFF', s * 0.07, CH - 0.03, 0.16, { rz: s * 0.5, noOutline: true })); for (let i = 0; i < 3; i++) spine.add(part(G.box(0.025, 0.025, 0.02), shade(topC, 0.6), 0, 0.1 + i * 0.12, 0.166, { noOutline: true })); }
  if (tc === 'apron') spine.add(part(G.box(0.4, 0.42, 0.05), o.top_color, 0, 0.18, 0.17, { noOutline: true }));
  if (tc === 'overalls') { spine.add(part(G.box(0.36, 0.28, 0.04), o.top_color, 0, 0.14, 0.168, { noOutline: true })); for (const s of [-1, 1]) spine.add(part(G.box(0.06, 0.2, 0.34), o.top_color, s * 0.15, CH - 0.1, 0, { noOutline: true })); }
  if (o.neck === 'scarf') spine.add(part(G.torus(0.17, 0.06, 6, 12), '#E2574C', 0, CH + 0.02, 0, { rx: Math.PI / 2 }), part(G.box(0.1, 0.24, 0.05), '#E2574C', 0.08, CH - 0.12, 0.17, { rz: 0.15 }));
  if (o.neck === 'headphones') spine.add(part(G.torus(0.17, 0.035, 6, 14, Math.PI), INK, 0, CH + 0.01, 0.02, { rx: Math.PI / 2 }), part(G.cyl(0.07, 0.07, 0.06, 10), INK, -0.17, CH + 0.01, 0.06, { rz: Math.PI / 2 }), part(G.cyl(0.07, 0.07, 0.06, 10), INK, 0.17, CH + 0.01, 0.06, { rz: Math.PI / 2 }));
  if (o.bag === 'shoulder') spine.add(part(G.box(0.05, 0.6, 0.36), shade(o.bag_color, 0.7), 0, 0.24, 0, { rz: 0.7, noOutline: true }), part(G.box(0.26, 0.22, 0.12), o.bag_color, 0.27, 0.04, 0.12));
  if (o.bag === 'backpack') { spine.add(part(G.box(0.38, 0.42, 0.2), o.bag_color, 0, 0.24, -0.26), part(G.box(0.3, 0.16, 0.06), shade(o.bag_color, 0.8), 0, 0.12, -0.38, { noOutline: true })); for (const s of [-1, 1]) spine.add(part(G.box(0.05, 0.4, 0.04), shade(o.bag_color, 0.6), s * 0.14, 0.25, 0.165, { noOutline: true })); }

  // ---------- arms ----------
  const shortSleeve = tc === 'tee' || tc === 'apron' || tc === 'overalls';
  const arms = [-1, 1].map(s => {
    const sh = new THREE.Group(); sh.position.set(s * 0.31, CH - 0.07, 0); spine.add(sh);
    const el = new THREE.Group(); el.position.y = -0.23; sh.add(el);
    sh.add(part(G.sph(0.1, 1), sleeveC, 0, 0, 0, { s: [1, 0.9, 1] }));
    sh.add(part(G.box(0.14, shortSleeve ? 0.13 : 0.24, 0.16), sleeveC, 0, shortSleeve ? -0.07 : -0.11, 0));
    if (shortSleeve) sh.add(part(G.box(0.11, 0.13, 0.12), o.skin, 0, -0.17, 0));
    el.add(part(G.box(shortSleeve ? 0.1 : 0.13, 0.2, shortSleeve ? 0.11 : 0.14), shortSleeve ? o.skin : sleeveC, 0, -0.09, 0));
    if (!shortSleeve) el.add(part(G.box(0.135, 0.04, 0.145), shade(sleeveC, 0.75), 0, -0.18, 0, { noOutline: true }));
    if (hero) {
      el.add(part(G.box(0.1, 0.09, 0.12), o.skin, 0, -0.235, 0.01));
      el.add(part(G.box(0.095, 0.075, 0.1), shade(o.skin, 0.95), 0, -0.31, 0.02, { rx: 0.25 }));
      for (let i = 0; i < 3; i++) el.add(part(G.box(0.004, 0.06, 0.102), shade(o.skin, 0.8), -0.03 + i * 0.03, -0.315, 0.021, { rx: 0.25, noOutline: true }));
      el.add(part(G.box(0.04, 0.08, 0.045), o.skin, -s * 0.06, -0.24, 0.06, { rz: s * 0.5 }));
      if (s < 0) el.add(part(G.box(0.14, 0.035, 0.15), INK, 0, -0.175, 0, { noOutline: true }), part(G.box(0.05, 0.04, 0.02), '#7EE04A', 0, -0.175, 0.076, { noOutline: true }));
    } else el.add(part(G.sph(0.08, 1), o.skin, 0, -0.24, 0.01, { s: [0.9, 1, 1] }));
    if (lo) { for (const c of [...el.children]) { c.position.y += el.position.y; sh.add(c); } }
    return { sh, el };
  });

  // ---------- head ----------
  const neck = new THREE.Group(); neck.position.y = CH + 0.02; spine.add(neck);
  const head = new THREE.Group(); neck.add(head);
  head.add(part(G.cyl(0.08, 0.09, 0.08, 8), o.skin, 0, 0.02, 0, { noOutline: true }));
  head.add(part(G.sph(0.36, 2), o.skin, 0, 0.37, 0, { s: [1.06, 0.98, 0.98] }));
  for (const s of [-1, 1]) head.add(part(G.sph(0.07, 1), shade(o.skin, 0.94), s * 0.37, 0.34, 0, { s: [0.5, 1, 0.8] }));
  head.add(part(G.sph(0.035, 1), shade(o.skin, 0.9), 0, 0.31, 0.355, { noOutline: true }));
  if (hero) for (const s2 of [-1, 1]) head.add(part(G.sph(0.035, 1), shade(o.skin, 0.78), s2 * 0.392, 0.34, 0.01, { s: [0.4, 1, 0.7], noOutline: true }));
  for (const s of [-1, 1]) {
    head.add(part(G.sph(0.05, 1), M('#F29A9A', { transparent: true, opacity: 0.6 }), s * 0.22, 0.28, 0.29, { s: [1.3, 0.7, 0.5], noOutline: true, noShadow: true }));
    head.add(part(G.box(0.1, 0.022, 0.02), shade(o.hair_color, 0.9), s * 0.13, 0.5, 0.335, { rz: -s * 0.12, noOutline: true }));
  }
  // eyes (scaled for blinking)
  const eyes = new THREE.Group(); eyes.position.set(0, 0.395, 0.315); head.add(eyes);
  for (const s of [-1, 1]) {
    eyes.add(part(G.sph(0.062, 1), '#FFFFFF', s * 0.125, 0, 0, { s: [0.85, 1.15, 0.45], noOutline: true, noShadow: true }));
    eyes.add(part(G.sph(0.045, 1), INK, s * 0.125, -0.008, 0.022, { s: [0.85, 1.15, 0.5], noOutline: true, noShadow: true }));
    eyes.add(part(G.sph(0.014, 0), '#FFFFFF', s * 0.125 + 0.018, 0.02, 0.046, { noOutline: true, noShadow: true }));
  }
  mergeRigid(eyes);
  // mouth: smile arc + open mouth for talking
  const mouth = new THREE.Group(); mouth.position.set(0, 0.235, 0.335); mouth.userData.dynamic = true; head.add(mouth);
  const smile = new THREE.Mesh(G.torus(0.05, 0.012, 4, 10, Math.PI), M(INK)); smile.rotation.z = Math.PI; smile.position.y = 0.03; smile.userData.noOutline = true;
  const open = new THREE.Mesh(G.sph(0.045, 1), M('#7A2E35')); open.scale.set(1, 0.6, 0.4); open.visible = false; open.userData.noOutline = true;
  mouth.add(smile, open);
  // hair
  const hc = o.hair_color;
  const hairCap = (sy = 0.85, y = 0.42) => head.add(part(G.sph(0.375, 1), hc, 0, y, -0.05, { s: [1.02, sy, 0.96] }));
  if (o.hair === 'bob') { head.add(part(G.sph(0.41, 1), hc, 0, 0.36, -0.07, { s: [1.06, 0.98, 0.92] })); head.add(part(G.box(0.62, 0.14, 0.12), hc, 0, 0.6, 0.26, { rx: 0.35 })); }
  else if (o.hair === 'spiky') { hairCap(0.8, 0.44); for (let i = 0; i < 6; i++) head.add(part(G.cone(0.09, 0.28, 4), hc, -0.25 + i * 0.1, 0.74, -0.03 + (i % 2) * 0.05, { rz: (2.5 - i) * 0.22 })); }
  else if (o.hair === 'bun') { hairCap(0.86, 0.43); head.add(part(G.sph(0.15, 1), hc, 0, 0.8, -0.14)); }
  else if (o.hair === 'long') { hairCap(0.9, 0.42); head.add(part(G.box(0.66, 0.5, 0.22), hc, 0, 0.2, -0.22)); for (const s of [-1, 1]) head.add(part(G.box(0.1, 0.42, 0.18), hc, s * 0.34, 0.24, 0.05)); }
  else if (o.hair === 'curly') { for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2; head.add(part(G.sph(0.14, 0), hc, Math.cos(a) * 0.3, 0.6 + Math.sin(a * 2) * 0.05, Math.sin(a) * 0.26 - 0.06)); } hairCap(0.8, 0.45); }
  else if (o.hair === 'swoop') { hairCap(0.84, 0.43); head.add(part(G.sph(0.2, 1), hc, 0.12, 0.69, 0.16, { s: [1.5, 0.6, 1], rz: -0.3 })); head.add(part(G.box(0.36, 0.12, 0.12), hc, -0.1, 0.6, 0.28, { rx: 0.5, rz: 0.2 })); }
  else hairCap();
  if (hero && o.hat === 'none' && !o.helmet) for (let i = 0; i < 5; i++) head.add(part(G.box(0.05, 0.03, 0.3), shade(hc, 1.18), -0.2 + i * 0.1, 0.735 - Math.abs(i - 2) * 0.03, -0.05, { rz: (i - 2) * 0.18, noOutline: true }));
  if (o.hat === 'none' && !['spiky', 'bob', 'swoop', 'curly'].includes(o.hair)) head.add(part(G.box(0.5, 0.1, 0.1), hc, 0, 0.6, 0.27, { rx: 0.4, noOutline: true }));
  // hats
  const hat = o.hat_color;
  switch (o.hat) {
    case 'beanie': head.add(part(G.sph(0.39, 1), hat, 0, 0.5, 0, { s: [1, 0.78, 1] }), part(G.cyl(0.4, 0.4, 0.13, 14), shade(hat, 0.82), 0, 0.5, 0, { noOutline: true }), part(G.sph(0.1, 1), shade(hat, 1.1), 0, 0.82, 0)); break;
    case 'cap': head.add(part(G.sph(0.38, 1), hat, 0, 0.5, -0.01, { s: [1, 0.7, 1] }), part(G.box(0.4, 0.04, 0.26), shade(hat, 0.8), 0, 0.53, 0.38)); break;
    case 'bucket': head.add(part(G.cyl(0.3, 0.38, 0.28, 12), hat, 0, 0.66, 0), part(G.cyl(0.52, 0.52, 0.04, 14), shade(hat, 0.85), 0, 0.52, 0)); break;
    case 'crown': head.add(part(G.cyl(0.26, 0.24, 0.16, 8), '#F2C06B', 0, 0.78, 0)); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; head.add(part(G.cone(0.05, 0.14, 4), '#F2C06B', Math.cos(a) * 0.24, 0.92, Math.sin(a) * 0.24)); } head.add(part(G.sph(0.04, 0), '#E2574C', 0, 0.8, 0.25, { noOutline: true })); break;
    case 'cowboy': head.add(part(G.cyl(0.62, 0.62, 0.04, 16), hat, 0, 0.6, 0, { s: [1, 1, 0.85] }), part(G.cyl(0.24, 0.3, 0.3, 12), hat, 0, 0.76, 0), part(G.cyl(0.31, 0.31, 0.06, 12), shade(hat, 0.6), 0, 0.64, 0, { noOutline: true })); break;
    case 'tophat': head.add(part(G.cyl(0.46, 0.46, 0.04, 16), INK, 0, 0.62, 0), part(G.cyl(0.26, 0.26, 0.46, 14), INK, 0, 0.86, 0), part(G.cyl(0.265, 0.265, 0.07, 14), hat, 0, 0.68, 0, { noOutline: true })); break;
    case 'captain': head.add(part(G.cyl(0.36, 0.34, 0.18, 14), '#F4F1EA', 0, 0.7, 0), part(G.cyl(0.35, 0.35, 0.06, 14), '#1F3A5F', 0, 0.62, 0, { noOutline: true }), part(G.box(0.36, 0.035, 0.2), INK, 0, 0.6, 0.32, { rx: -0.2 }), part(G.sph(0.05, 0), '#F2C06B', 0, 0.68, 0.35, { noOutline: true })); break;
    case 'pilot': head.add(part(G.sph(0.38, 1), '#1F3A5F', 0, 0.52, 0, { s: [1, 0.66, 1] }), part(G.box(0.4, 0.04, 0.22), INK, 0, 0.56, 0.34), part(G.box(0.12, 0.06, 0.02), '#F2C06B', 0, 0.68, 0.37, { noOutline: true })); break;
    case 'straw': head.add(part(G.cyl(0.6, 0.6, 0.04, 16), '#E8C97A', 0, 0.6, 0), part(G.cyl(0.26, 0.32, 0.24, 12), '#E8C97A', 0, 0.72, 0), part(G.cyl(0.325, 0.325, 0.06, 12), '#E2574C', 0, 0.64, 0, { noOutline: true })); break;
    case 'chef': head.add(part(G.cyl(0.32, 0.3, 0.2, 12), '#FFFFFF', 0, 0.66, 0)); for (let i = 0; i < 5; i++) head.add(part(G.sph(0.17, 1), '#FFFFFF', Math.cos(i * 1.26) * 0.15, 0.94, Math.sin(i * 1.26) * 0.15)); break;
    case 'ranger': head.add(part(G.cyl(0.55, 0.55, 0.04, 16), '#8E7448', 0, 0.6, 0), part(G.cyl(0.24, 0.3, 0.28, 4), '#8E7448', 0, 0.74, 0, { ry: Math.PI / 4 })); break;
    case 'beret': head.add(part(G.sph(0.4, 1), hat, 0.06, 0.66, 0, { s: [1.05, 0.38, 1], rz: -0.2 }), part(G.cyl(0.02, 0.02, 0.06, 4), hat, 0.06, 0.78, 0)); break;
    case 'helmet': head.add(part(G.sph(0.41, 1), hat, 0, 0.5, -0.02, { s: [1, 0.85, 1.02] }), part(G.box(0.5, 0.18, 0.04), M('#9FD6EB', { transparent: true, opacity: 0.6 }), 0, 0.42, 0.37, { noOutline: true })); break;
    case 'halo': { const h = part(G.torus(0.26, 0.035, 6, 20), M('#FFE9A8', { emissive: '#FFE9A8', emissiveIntensity: 1.4 }), 0, 1.0, 0, { rx: Math.PI / 2, noOutline: true }); h.userData.dynamic = true; h.userData.halo = true; head.add(h); break; }
    case 'antenna': head.add(part(G.cyl(0.015, 0.015, 0.3, 4), INK, 0.12, 0.8, 0), part(G.sph(0.06, 1), M('#7EE04A', { emissive: '#7EE04A', emissiveIntensity: 0.8 }), 0.12, 0.96, 0)); hairCap(); break;
  }
  if (o.glasses === 'round') { for (const s of [-1, 1]) head.add(part(G.torus(0.075, 0.014, 4, 14), INK, s * 0.125, 0.4, 0.345, { noOutline: true })); head.add(part(G.box(0.1, 0.014, 0.014), INK, 0, 0.41, 0.35, { noOutline: true })); }
  if (o.glasses === 'shades') { head.add(part(G.box(0.46, 0.1, 0.03), M('#1B2030'), 0, 0.4, 0.345, { noOutline: true })); }
  if (o.glasses === 'star') { for (const s of [-1, 1]) head.add(part(G.cyl(0.08, 0.08, 0.03, 5), '#E86AA6', s * 0.125, 0.4, 0.345, { rx: Math.PI / 2, noOutline: true })); }

  if (o.helmet === 'space') {
    const glass = new THREE.Mesh(G.sph(0.55, 2), new THREE.MeshPhysicalMaterial({ color: '#BFE6FF', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, depthWrite: false }));
    glass.position.y = 0.38; glass.userData.noOutline = true; glass.userData.dynamic = true; head.add(glass);
    head.add(part(G.torus(0.42, 0.06, 6, 20), '#D8D3CC', 0, -0.02, 0, { rx: Math.PI / 2 }));
    spine.add(part(G.box(0.5, 0.56, 0.26), '#E8E4DC', 0, 0.3, -0.29), part(G.box(0.12, 0.12, 0.04), M('#7EE04A', { emissive: '#7EE04A', emissiveIntensity: 1 }), 0.12, 0.5, -0.43, { noOutline: true }), part(G.cyl(0.07, 0.07, 0.5, 8), '#9AA3AD', -0.14, 0.3, -0.45));
    spine.add(part(G.box(0.22, 0.14, 0.05), '#3D7FD9', 0, 0.38, 0.17, { noOutline: true }), part(G.box(0.08, 0.08, 0.05), '#E2574C', 0.15, 0.2, 0.17, { noOutline: true }));
  }
  if (o.hold) { const h = heldItem(o.hold); h.position.y = -0.24; h.userData.dynamic = true; arms[1].el.add(h); }
  for (const p of [hips, spine, head, ...legs.flatMap(l => [l.thigh, l.knee]), ...arms.flatMap(a => [a.sh, a.el])]) mergeRigid(p);
  if (lo) { addShell(head, 0.026); } else addShell(root, 0.026);
  root.traverse(m => { if (m.isMesh) { m.castShadow = !m.userData.hull && (!lo || m.parent === spine || m.parent === head); m.receiveShadow = false; } });
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.22, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; root.add(blob);
  root.scale.set(scale * girth, scale * tall, scale * girth);

  // ---------- animation ----------
  let t = Math.random() * 10, phase = 0, swimPh = 0, airborne = false, airT = 0, landK = 0, flipT = -1, antic = 0, leanZ = 0, leanX = 0, pedal = 0;
  let wave = 0, talk = 0, emote = null, emoteT = 0, emoteDur = 0, blinkT = 2 + Math.random() * 3, blink = 0;
  let lookY = 0, lookWant = 0, lookT = 2;
  const rag = createRagdoll(); let strikeT = -1, strikeSide = 1, strikeHit = null;
  const W = { air: 0, swim: 0, sit: 0, move: 0 };
  const cur = zero(), P = zero(), A = zero(), Sw = zero(), Si = zero(), E = zero();
  const apply = (p) => {
    body.position.y = p.y; body.rotation.set(p.bx, p.by, p.bz);
    body.scale.set(1 / Math.sqrt(p.sq), p.sq, 1 / Math.sqrt(p.sq));
    spine.rotation.set(p.sx, p.sy, p.sz); head.rotation.set(p.hx, p.hy, p.hz);
    legs[0].thigh.rotation.set(p.ltx, 0, -p.ltz); legs[0].knee.rotation.x = p.lk;
    legs[1].thigh.rotation.set(p.rtx, 0, p.rtz); legs[1].knee.rotation.x = p.rk;
    arms[0].sh.rotation.set(p.lax, -p.lay, -p.laz); arms[0].el.rotation.x = p.le;
    arms[1].sh.rotation.set(p.rax, p.ray, p.raz); arms[1].el.rotation.x = p.re;
    if (lo) { legs[0].thigh.rotation.x += p.lk * 0.35; legs[1].thigh.rotation.x += p.rk * 0.35; }
  };

  const api = {
    root, head, height: 1.9 * scale, outfit: o,
    /** speed m/s; air; vy; swim; sit (seat height offset handled by caller) */
    update(dt, { speed = 0, air = false, vy = 0, swim = false, sit = false, dive = false, turn = 0, accel = 0, ride = 0 } = {}) {
      t += dt;
      const run = clamp((speed - 3) / 4, 0, 1), sprint = clamp((speed - 8) / 3, 0, 1), moving = speed > 0.25;
      // stride frequency rises slower than speed above a jog: longer strides when sprinting instead of a frantic cadence
      if (moving && !air) phase += dt * (3.6 + Math.min(speed, 7) * 1.45 + Math.max(0, speed - 7) * 0.55);
      leanZ += (clamp(-turn * 0.07 * Math.min(1, speed / 6), -0.26, 0.26) - leanZ) * Math.min(1, dt * 8);
      leanX += (clamp(accel * 0.012, -0.16, 0.18) - leanX) * Math.min(1, dt * 6);
      // state weights
      const tw = (k, v, r = 10) => { W[k] += ((v ? 1 : 0) - W[k]) * Math.min(1, dt * r); };
      tw('air', air && !swim, 14); tw('swim', swim, 6); tw('sit', sit, 6); tw('move', moving, 8);
      if (!airborne && air && vy > 0) { airT = 0; antic = 1; }
      if (airborne && !air) { landK = clamp(Math.abs(api._lastVy) / 13, 0.25, 1); }
      airborne = air; api._lastVy = vy; airT += dt;
      landK = Math.max(0, landK - dt * 3.2); antic = Math.max(0, antic - dt * 9);

      // ground pose (idle / walk / run)
      const sp = Math.sin(phase), cp = Math.cos(phase), mk = W.move;
      const A1 = (0.48 + run * 0.42) * mk, K1 = mk;
      Object.assign(P, zero());
      P.y = mk * (1 - Math.cos(phase * 2)) * (0.025 + run * 0.035) + (1 - mk) * Math.sin(t * 2.1) * 0.006;
      P.bx = mk * (0.04 + run * 0.16); P.bz = (1 - mk) * Math.sin(t * 0.55) * 0.025;
      P.sy = sp * (0.1 + run * 0.08) * mk; P.sx = -run * 0.05;
      P.ltx = -sp * A1; P.rtx = sp * A1;
      P.lk = K1 * (0.08 + (0.25 + run * 0.95) * Math.max(0, cp)); P.rk = K1 * (0.08 + (0.25 + run * 0.95) * Math.max(0, -cp));
      P.lax = sp * (0.55 + run * 0.4) * mk; P.rax = -sp * (0.55 + run * 0.4) * mk;
      P.le = -(0.18 + run * 1.0) * mk - (1 - mk) * 0.12; P.re = P.le;
      P.laz = 0.09 + (1 - mk) * Math.sin(t * 2.1) * 0.02; P.raz = P.laz;
      P.hz = mk ? sp * 0.035 : Math.sin(t * 0.8) * 0.025; P.hx = -P.bx * 0.6;
      P.sq = 1 + (1 - mk) * Math.sin(t * 2.1) * 0.008;
      // idle look-around
      lookT -= dt; if (lookT < 0) { lookT = 2 + Math.random() * 4; lookWant = mk > 0.5 ? 0 : (Math.random() - 0.5) * 1.1; }
      lookY += (lookWant - lookY) * Math.min(1, dt * 3); P.hy = lookY * (1 - mk);
      mixInto(cur, P, 1);
      // lean into turns, forward when speeding up, back when braking; deeper drive and arm pump at a sprint
      cur.bz += leanZ * (1 - W.swim); cur.bx += (leanX + sprint * 0.1) * (1 - W.swim) * (1 - W.sit);
      if (sprint > 0) { cur.lax *= 1 + sprint * 0.35; cur.rax *= 1 + sprint * 0.35; cur.le -= sprint * 0.25; cur.re -= sprint * 0.25; cur.ltx *= 1 + sprint * 0.2; cur.rtx *= 1 + sprint * 0.2; }

      // air: rising stretch → apex tuck → falling spread
      if (W.air > 0.01) {
        const k = clamp(vy / 7, -1, 1), apex = 1 - Math.abs(k);
        Object.assign(A, zero());
        A.sq = 1 + Math.max(0, k) * 0.14 - apex * 0.04 + Math.max(0, -k) * 0.05;
        A.ltx = -0.9 * Math.max(0, k) - 1.1 * apex - 0.3 * Math.max(0, -k); A.lk = 1.3 * Math.max(0, k) + 1.6 * apex + 0.35 * Math.max(0, -k);
        A.rtx = 0.35 * Math.max(0, k) - 0.9 * apex - 0.1 * Math.max(0, -k); A.rk = 0.5 * Math.max(0, k) + 1.4 * apex + 0.2 * Math.max(0, -k);
        A.laz = 0.4 + 2.2 * Math.max(0, k) * 0.9 + 1.0 * apex + 1.5 * Math.max(0, -k); A.raz = A.laz;
        A.lax = 0.3 * Math.max(0, k) - 0.4 * apex; A.rax = A.lax;
        A.le = -0.3 - apex * 0.6; A.re = A.le;
        A.sx = 0.25 * apex - 0.08 * Math.max(0, k); A.hx = -0.15 * Math.max(0, k) + 0.1 * apex;
        if (Math.max(0, -k) > 0.2) { const f = Math.sin(t * 18) * 0.12 * Math.max(0, -k); A.laz += f; A.raz += f; }
        mixInto(cur, A, W.air);
      }
      // double jump flip (forward somersault, tucked)
      if (flipT >= 0) { flipT += dt; const k = clamp(flipT / 0.5, 0, 1); cur.bx -= ease(k) * Math.PI * 2; const tuck = Math.sin(k * Math.PI); cur.ltx -= tuck * 0.8; cur.rtx -= tuck * 0.8; cur.lk += tuck * 1.2; cur.rk += tuck * 1.2; cur.lax -= tuck * 0.9; cur.rax -= tuck * 0.9; cur.y += tuck * 0.35; if (k >= 1) flipT = -1; }
      // anticipation squash on take-off, landing squash with knee bend
      if (antic > 0) { cur.sq *= 1 - antic * 0.2; cur.lk += antic * 0.6; cur.rk += antic * 0.6; }
      if (landK > 0) { const l = Math.sin(Math.min(1, landK) * Math.PI * 0.5) * landK; cur.sq *= 1 - l * 0.24; cur.y -= l * 0.16; cur.ltx -= l * 0.5; cur.rtx -= l * 0.5; cur.lk += l * 1.0; cur.rk += l * 1.0; cur.laz += l * 0.5; cur.raz += l * 0.5; cur.sx += l * 0.25; }
      // swim: front crawl when moving (continuous arm circles, body roll, breathing turn, flutter kick),
      // treading water when idle (sculling arms, eggbeater legs), breaststroke glide when diving
      if (W.swim > 0.01) {
        const TAU = Math.PI * 2;
        swimPh += dt * (dive ? 3.2 : moving ? 4.2 + speed * 0.35 : 2.6); const s = Math.sin(swimPh), c = Math.cos(swimPh);
        Object.assign(Sw, zero());
        if (dive) {
          const p = (swimPh / TAU) % 1, pull = Math.sin(clamp(p / 0.45, 0, 1) * Math.PI), rec = clamp((p - 0.45) / 0.25, 0, 1), kick = Math.sin(clamp((p - 0.5) / 0.5, 0, 1) * Math.PI);
          Sw.bx = 1.45; Sw.y = 0.6; Sw.hx = -0.7;
          Sw.lax = Sw.rax = -Math.PI + pull * 1.5 * (1 - rec) + rec * 0.2; Sw.laz = Sw.raz = 0.15 + pull * 1.1 * (1 - rec); Sw.le = Sw.re = -0.2 - pull * 0.9 - Math.sin(rec * Math.PI) * 1.3;
          Sw.ltz = Sw.rtz = 0.2 + kick * 0.5; Sw.lk = Sw.rk = 0.2 + Math.sin(clamp((p - 0.3) / 0.3, 0, 1) * Math.PI) * 1.6 * (1 - kick * 0.6); Sw.ltx = Sw.rtx = -Sw.lk * 0.35;
          Sw.sq = 1 + kick * 0.04;
        } else if (moving) {
          const aL = swimPh % TAU, aR = (swimPh + Math.PI) % TAU; // 0..PI = underwater pull, PI..2PI = recovery over the back
          const recL = Math.max(0, -Math.sin(aL)), recR = Math.max(0, -Math.sin(aR));
          Sw.bx = 1.32; Sw.y = 0.58; Sw.by = Math.sin(swimPh) * 0.42; // roll toward the pulling arm
          Sw.lax = -Math.PI + aL; Sw.rax = -Math.PI + aR; Sw.laz = 0.12 + recL * 0.55; Sw.raz = 0.12 + recR * 0.55;
          Sw.le = -0.25 - recL * 1.35; Sw.re = -0.25 - recR * 1.35;
          const breathe = Math.pow(Math.max(0, Math.sin(swimPh * 0.5)), 6); Sw.hx = -0.55 + breathe * 0.15; Sw.hy = breathe * 1.0; Sw.hz = -breathe * 0.2;
          const k = Math.sin(t * 10.5); Sw.ltx = k * 0.32 - 0.05; Sw.rtx = -k * 0.32 - 0.05; Sw.lk = 0.12 + Math.max(0, k) * 0.3; Sw.rk = 0.12 + Math.max(0, -k) * 0.3;
          Sw.sy = -Sw.by * 0.3;
        } else {
          Sw.bx = 0.12 + s * 0.03; Sw.y = 0.08 + s * 0.04; Sw.hx = -0.12;
          Sw.laz = Sw.raz = 1.25; Sw.lax = Sw.rax = -0.35; Sw.lay = s * 0.55; Sw.ray = s * 0.55; Sw.le = Sw.re = -0.55 + c * 0.2;
          Sw.ltx = -0.45 + c * 0.45; Sw.rtx = -0.45 - c * 0.45; Sw.lk = 0.85 + s * 0.45; Sw.rk = 0.85 - s * 0.45; Sw.ltz = Sw.rtz = 0.25;
        }
        mixInto(cur, Sw, W.swim);
      }      // sit
      if (W.sit > 0.01) {
        Object.assign(Si, zero()); Si.y = -0.2; Si.ltx = -1.5; Si.rtx = -1.5; Si.lk = 1.45; Si.rk = 1.45; Si.lax = -0.45; Si.rax = -0.45; Si.le = -0.55; Si.re = -0.55; Si.laz = 0.12; Si.raz = 0.12; Si.hy = lookY * 0.6; Si.sx = 0.05; Si.hz = Math.sin(t * 0.7) * 0.03; Si.sq = 1 + Math.sin(t * 2) * 0.006;
        if (ride) { // on a bicycle: lean to the bars, hands forward, legs turning the pedals (opposite phase), body rocking with each stroke
          pedal += dt * ride * 1.9; const ps = Math.sin(pedal), pc = Math.cos(pedal);
          Si.y = -0.12; Si.bx = 0.32 + Math.min(1, ride / 12) * 0.12; Si.hx = -0.28;
          Si.ltx = -1.05 + ps * 0.42; Si.rtx = -1.05 - ps * 0.42; Si.lk = 1.15 + pc * 0.55; Si.rk = 1.15 - pc * 0.55;
          Si.lax = -1.15; Si.rax = -1.15; Si.le = -0.25; Si.re = -0.25; Si.laz = 0.22; Si.raz = 0.22; Si.bz = ps * 0.04 * Math.min(1, ride / 4);
        }
        mixInto(cur, Si, W.sit);
      }
      // emotes
      if (emote) {
        emoteT += dt; const k = Math.min(1, emoteT * 5, (emoteDur - emoteT) * 5);
        if (emoteT >= emoteDur) emote = null;
        else {
          Object.assign(E, cur);
          const b = t * 7;
          if (emote === 'cheer') { E.laz = 2.6 + Math.sin(b * 1.4) * 0.25; E.raz = 2.6 - Math.sin(b * 1.4) * 0.25; E.lax = E.rax = -0.2; E.le = E.re = -0.2; E.y += Math.abs(Math.sin(b * 0.9)) * 0.22; E.hx = -0.25; E.lk = E.rk = 0.25 * Math.abs(Math.cos(b * 0.9)); }
          if (emote === 'dance') { E.by = Math.sin(b * 0.5) * 0.6; E.bz = Math.sin(b) * 0.12; E.y += Math.abs(Math.sin(b)) * 0.08; E.lax = -1.2 + Math.sin(b) * 0.9; E.rax = -1.2 - Math.sin(b) * 0.9; E.le = E.re = -1.2; E.laz = E.raz = 0.5; E.lk = 0.3 + Math.max(0, Math.sin(b)) * 0.6; E.rk = 0.3 + Math.max(0, -Math.sin(b)) * 0.6; E.ltx = -E.lk * 0.5; E.rtx = -E.rk * 0.5; E.hz = Math.sin(b) * 0.18; E.hx = Math.sin(b * 2) * 0.1; }
          if (emote === 'clap') { E.lax = E.rax = -1.25; E.le = E.re = -0.7; E.lay = E.ray = 0.55 + Math.abs(Math.sin(b * 1.6)) * 0.35; E.laz = E.raz = -0.1; E.hx = -0.1; }
          if (emote === 'laugh') { E.sx = -0.18 + Math.sin(b * 2.2) * 0.06; E.hx = -0.35 + Math.sin(b * 2.2) * 0.08; E.lax = E.rax = -0.4; E.le = E.re = -1.4; E.laz = E.raz = 0.25; }
          if (emote === 'bow') { E.sx = 0.75 * ease(Math.min(1, emoteT * 2)); E.hx = 0.2; E.lax = E.rax = 0.1; E.laz = E.raz = 0.05; }
          if (emote === 'point') { E.rax = -1.55; E.re = 0; E.raz = 0.15; E.hy = -0.1; }
          if (emote === 'think') { E.rax = -1.5; E.re = -2.2; E.raz = -0.35; E.hz = 0.12; E.hx = -0.12; E.lax = -0.6; E.le = -1.5; E.laz = -0.3; }
          if (emote === 'shrug') { E.laz = E.raz = 0.6; E.le = E.re = -1.4; E.lay = E.ray = -0.5; E.hz = 0.15; E.y += 0.03; }
          if (emote === 'spin') { E.by = ease(Math.min(1, emoteT / emoteDur)) * Math.PI * 4; E.laz = E.raz = 1.4; E.y += Math.sin(emoteT / emoteDur * Math.PI) * 0.25; }
          // action emotes (street scuffles, pets, tools, space)
          if (emote === 'punch' || emote === 'guard') { const j = emote === 'punch' ? Math.sin(b * 1.3) : 0, L = Math.max(0, j), R = Math.max(0, -j); E.lax = -1.2 - L * 0.4; E.rax = -1.2 - R * 0.4; E.le = -1.9 + L * 1.8; E.re = -1.9 + R * 1.8; E.laz = E.raz = -0.15; E.by = j * 0.35; E.bx = 0.12; E.hx = 0.08; E.ltx = -0.25; E.rtx = 0.15; E.lk = E.rk = 0.3; E.y -= 0.05; E.y += Math.abs(Math.sin(b * 0.65)) * 0.05; }
          if (emote === 'stagger') { E.bx = -0.25 + Math.sin(b * 0.7) * 0.1; E.bz = Math.sin(b * 0.9) * 0.15; E.laz = E.raz = 0.9; E.le = E.re = -0.4; E.hx = 0.3; E.lk = E.rk = 0.3; }
          if (emote === 'kneel') { E.y = -0.45; E.ltx = -1.5; E.lk = 1.5; E.rtx = 0.25; E.rk = 1.9; E.bx = 0.35; E.rax = -0.9 + Math.sin(b) * 0.25; E.re = -0.3; E.hx = 0.3; }
          if (emote === 'salute') { E.rax = -1.0; E.raz = 1.1; E.re = -2.1; E.hx = -0.05; E.sx = -0.05; }
          if (emote === 'spray') { E.lax = E.rax = -1.35 + Math.sin(b * 0.8) * 0.12; E.le = E.re = -0.35; E.laz = 0.3; E.raz = -0.3; E.by = Math.sin(b * 0.4) * 0.4; E.bx = 0.12; E.ltx = -0.3; E.rtx = 0.2; }
          if (emote === 'dig' || emote === 'hammer') { const s2 = Math.sin(b * 1.1); E.rax = -1.9 - s2 * 0.9; E.lax = -1.6 - s2 * 0.7; E.le = E.re = -0.6; E.bx = 0.3 + Math.max(0, s2) * 0.25; E.lk = E.rk = 0.35; E.y -= 0.06; }
          if (emote === 'fly') { E.laz = E.raz = 1.45; E.lax = E.rax = 0; E.bz = Math.sin(b * 0.3) * 0.25; E.ltx = 0.2; E.rtx = -0.1; }
          if (emote === 'shiver') { E.lax = E.rax = -0.9; E.le = E.re = -2.0; E.laz = -0.35; E.raz = -0.35; E.hx = 0.25; E.y += Math.sin(t * 60) * 0.01; E.sx = 0.15; }
          mixInto(cur, E, k);
        }
      }
      if (wave > 0) { wave = Math.max(0, wave - dt); const k = Math.min(1, wave * 3, (2.2 - wave) * 6); cur.raz = cur.raz + (2.6 - cur.raz) * k; cur.rax *= 1 - k; cur.re = cur.re * (1 - k) - 0.35 * k; cur.ray = Math.sin(t * 14) * 0.4 * k; cur.hz += 0.08 * k; }
      // punch overlay, then the ragdoll (it owns the whole pose while active)
      if (strikeT >= 0) { strikeT += dt; if (strikeHit && strikeT >= 0.19) { const f = strikeHit; strikeHit = null; f(); } if (!strikePose(cur, strikeT, strikeSide)) strikeT = -1; }
      rag.step(dt, cur, t, root);
      apply(cur); rag.orient(body);
      // face
      blinkT -= dt; if (blinkT < 0) { blink = 0.16; blinkT = 2 + Math.random() * 3.5; }
      if (blink > 0) { blink = Math.max(0, blink - dt); eyes.scale.y = 0.1 + Math.abs(blink - 0.08) / 0.08 * 0.9; } else eyes.scale.y = landK > 0.4 ? 0.5 : 1;
      if (talk > 0) { talk = Math.max(0, talk - dt); open.visible = true; smile.visible = false; open.scale.y = 0.25 + Math.abs(Math.sin(t * 15)) * 0.8; cur.hx += Math.sin(t * 7) * 0.05; }
      else { open.visible = emote === 'laugh' || emote === 'cheer' || (W.air > 0.5 && vy > 3); smile.visible = !open.visible; if (open.visible) open.scale.y = 0.8; }
      if (rag.down) { eyes.scale.y = rag.phase === 'lie' ? 0.12 : 0.55; open.visible = rag.phase === 'fall'; smile.visible = !open.visible; if (open.visible) open.scale.y = 0.9; }
      blob.visible = W.swim < 0.5; blob.position.y = 0.03 - cur.y; blob.scale.setScalar(clamp(1 - cur.y * 0.3, 0.5, 1));
      for (const h of head.children) if (h.userData.halo) h.rotation.z = t;
    },
    wave(sec = 2.2) { wave = sec; },
    talk(sec = 1.5) { talk = sec; },
    emote(name, sec = 2.4) { emote = name; emoteT = 0; emoteDur = sec; },
    flip() { flipT = 0; },
    /** physical push in world direction (dx,dz); strength ≥ 5.5 knocks down (ragdoll + get-up), less staggers */
    knock(dx, dz, strength, opts) { strikeT = -1; strikeHit = null; emote = null; wave = 0; rag.knock(root, dx, dz, strength, opts); },
    /** punch with arm side (+1/-1); onHit fires at the moment of contact */
    strike(side = 1, onHit = null) { if (rag.active) return false; strikeT = 0; strikeSide = side; strikeHit = onHit; emote = null; return true; },
    get striking() { return strikeT >= 0; },
    get ragdoll() { return rag.active; },
    get down() { return rag.down; },
    get ragPhase() { return rag.phase; },
    stopEmote() { emote = null; },
    get emoting() { return emote; },
    get waving() { return wave > 0; },
  };
  api._lastVy = 0;
  return api;
}
