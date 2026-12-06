// Big set pieces: lighthouse, portals, ferris wheel, windmill, carousel, stage, airport tower, lookout, campfire.
// Moving parts are flagged userData.dynamic and exposed on userData for the animation loop.
import * as THREE from 'three';
import { M, G, mesh, boxB, cyl, canvasTex, INK, rng } from './toon.js';
import { drawPixelText, measure } from './pixelfont.js';
import { C, rock } from './props.js';

const dyn = (o, extra = {}) => { o.userData.dynamic = true; Object.assign(o.userData, extra); return o; };
const glow = (c, i = 1.5) => M(c, { emissive: c, emissiveIntensity: i });

/** Soft additive light shaft (cone along +y from the apex at the origin). */
export function beamMaterial(color = '#FFF2B0', strength = 0.5) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: strength } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    // lengths are guarded: with the camera at the lamp (gallery) vV can be ~0 and normalize() would return NaN, which bloom spreads over the whole frame
    fragmentShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform vec3 c; uniform float k; void main(){ vec3 n = vN / max(length(vN), 1e-4), v = vV / max(length(vV), 1e-4); float edge = pow(clamp(abs(dot(n, v)), 0.0, 1.0), 1.6); float along = pow(vUv.y, 1.4); gl_FragColor = vec4(c * k * edge * along, 1.0); }',
  });
}

export function lighthouse() {
  const g = new THREE.Group(), H = 24;
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; const r = rock(i * 0.13, 1.4 + (i % 3) * 0.5); r.position.set(Math.cos(a) * 7, -0.6, Math.sin(a) * 7); g.add(r); }
  g.add(cyl(5.4, 6, 1.6, '#B3AC9D', 0, 0, 0, { seg: 18 }), cyl(5.6, 5.6, 0.25, '#8E877A', 0, 1.6, 0, { seg: 18 }));
  const bands = 6, bh = (H - 2) / bands;
  for (let i = 0; i < bands; i++) { const r0 = 3.1 - i * 0.22, r1 = 3.1 - (i + 1) * 0.22; g.add(cyl(r1, r0, bh, i % 2 ? '#F7F3EA' : '#D9483E', 0, 1.8 + i * bh, 0, { seg: 20 })); }
  for (let i = 0; i < 7; i++) { const a = i * 1.9, y = 4 + i * 2.8, r = 3.05 - (y / H) * 1.3; g.add(mesh(G.box(0.55, 0.9, 0.12), M('#2B3340', { emissive: '#FFD98A', emissiveIntensity: 0, night: '#FFD98A' }), Math.cos(a) * r, y, Math.sin(a) * r, { ry: -a + Math.PI / 2, noOutline: true })); }
  g.add(boxB(1.4, 2.4, 0.3, '#5B4330', 0, 1.8, 3.05), mesh(G.halfCyl(0.7, 0.3, 10), '#5B4330', 0, 4.2, 3.05, { rx: Math.PI / 2, ry: 0 }));
  const top = H; g.add(cyl(2.9, 2.2, 0.5, '#2E3440', 0, top, 0, { seg: 20 }));
  for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; g.add(boxB(0.08, 1.1, 0.08, '#2E3440', Math.cos(a) * 2.75, top + 0.5, Math.sin(a) * 2.75)); }
  g.add(mesh(G.torus(2.75, 0.06, 4, 32), '#2E3440', 0, top + 1.6, 0, { rx: Math.PI / 2 }));
  g.add(cyl(1.55, 1.55, 0.4, '#2E3440', 0, top + 0.5, 0, { seg: 16 }));
  g.add(mesh(G.cyl(1.5, 1.5, 2.4, 16), M('#D8F4FF', { transparent: true, opacity: 0.35 }), 0, top + 2.1, 0, { noOutline: true }));
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.add(boxB(0.08, 2.4, 0.08, '#2E3440', Math.cos(a) * 1.5, top + 0.9, Math.sin(a) * 1.5)); }
  g.add(mesh(G.sph(1.75, 2), '#D9483E', 0, top + 3.3, 0, { s: [1, 0.6, 1] }), mesh(G.sph(0.35, 1), '#2E3440', 0, top + 4.4, 0), cyl(0.04, 0.04, 1.4, '#2E3440', 0, top + 4.6, 0, { seg: 4 }));
  // rotating lamp + light beams
  const lamp = dyn(new THREE.Group(), { spin: 0.9 }); lamp.position.y = top + 2.1;
  lamp.add(new THREE.Mesh(G.cyl(0.6, 0.6, 1.1, 12), glow('#FFF4C2', 2.2)));
  const bm = beamMaterial('#FFF1B8', 0.42);
  for (const s of [-1, 1]) { const geo = new THREE.ConeGeometry(4.5, 70, 24, 1, true); geo.translate(0, -35, 0); const c = new THREE.Mesh(geo, bm); c.rotation.z = s * Math.PI / 2 * -1; c.rotation.z = s > 0 ? Math.PI / 2 : -Math.PI / 2; lamp.add(c); }
  g.add(lamp); g.userData.lamp = lamp; g.userData.beam = bm; g.userData.top = top;
  return g;
}

/** Portal gate v2: rune ring, floating crystals, layered swirl and inward particles. */
export function portalGate(accent = '#7EE04A', label = 'PORTAL') {
  const g = new THREE.Group(), R = 3.6;
  g.add(cyl(4.6, 5, 0.5, '#B3AC9D', 0, 0, 0, { seg: 24 }), cyl(3.8, 4.2, 0.35, '#C9C3B5', 0, 0.5, 0, { seg: 24 }));
  const n = 16;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a) * (R + 0.55), y = 0.85 + R + Math.sin(a) * (R + 0.55); g.add(mesh(G.box(1.3, 1.05, 1.1), i % 4 === 0 ? '#9C9688' : '#C9C3B5', x, y, 0, { rz: a + Math.PI / 2 })); if (i % 2 === 0) g.add(mesh(G.box(0.4, 0.4, 1.16), glow(accent, 1.4), x * 0.995, y, 0, { rz: a + Math.PI / 4, noOutline: true })); }
  for (const s of [-1, 1]) { g.add(boxB(1.2, 3, 1.2, '#B3AC9D', s * (R + 2.2), 0.5, 0)); const cr = dyn(mesh(G.sph(0.6, 0), glow(accent, 1.8), s * (R + 2.2), 5, 0, { s: [0.7, 1.4, 0.7], noOutline: true }), { float: s }); g.add(cr); }
  const U = { t: { value: 0 }, a: { value: 1 }, c1: { value: new THREE.Color('#E8FFF4') }, c2: { value: new THREE.Color(accent) }, c3: { value: new THREE.Color('#2FA394') } };
  const swirl = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float t, a; uniform vec3 c1, c2, c3;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float ang = atan(p.y, p.x);
        float sw = ang + r * 5.0 - t * 1.6; vec2 q = vec2(cos(sw), sin(sw)) * r * 3.0;
        float f = n(q * 2.0 + t * 0.3) * 0.6 + n(q * 5.0 - t * 0.5) * 0.4;
        float arms = sin(ang * 5.0 + r * 12.0 - t * 4.0) * 0.5 + 0.5;
        vec3 col = mix(c3, c2, f); col = mix(col, c1, arms * (1.0 - r) * 0.8); col += c1 * smoothstep(0.35, 0.0, r) * 1.2;
        col += c2 * smoothstep(0.82, 1.0, r) * 1.5;
        float alpha = a * smoothstep(1.0, 0.93, r) * (0.75 + f * 0.25);
        gl_FragColor = vec4(col * 1.25, alpha); }` });
  const disc = dyn(new THREE.Mesh(new THREE.CircleGeometry(R, 48), swirl), { portal: U }); disc.position.y = 0.85 + R; g.add(disc);
  // particles spiralling inward
  const N = 140, pp = new Float32Array(N * 3), seeds = new Float32Array(N);
  for (let i = 0; i < N; i++) seeds[i] = Math.random();
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const pts = dyn(new THREE.Points(pg, new THREE.PointsMaterial({ color: accent, size: 0.22, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })), { seeds, R, cy: 0.85 + R });
  pts.frustumCulled = false; g.add(pts);
  // light pillar
  const pil = new THREE.ConeGeometry(R * 0.9, 40, 24, 1, true); pil.rotateX(Math.PI); pil.translate(0, 20, 0);
  const pillar = dyn(new THREE.Mesh(pil, beamMaterial(accent, 0.18))); pillar.position.y = 0.85 + R * 2; g.add(pillar);
  // name plate
  const tex = canvasTex(512, 96, (ctx) => { ctx.fillStyle = '#1F2630'; ctx.fillRect(0, 0, 512, 96); let px = 9; while (measure(label, px) > 470) px--; drawPixelText(ctx, label, (512 - measure(label, px)) / 2, (96 - 7 * px) / 2, px, { color: '#FFFFFF', shadow: accent }); });
  const plate = dyn(new THREE.Mesh(G.box(4, 0.75, 0.15), [M(INK), M(INK), M(INK), M(INK), new THREE.MeshBasicMaterial({ map: tex }), M(INK)])); plate.position.set(0, 0.95 + R * 2 + 1.3, 0.2); g.add(plate);
  g.userData.portal = { U, pts, disc, pillar };
  return g;
}

export function ferrisWheel(R = 14) {
  const g = new THREE.Group(), hub = R + 3;
  for (const z of [-2.2, 2.2]) for (const s of [-1, 1]) g.add(mesh(G.box(0.6, hub + 1, 0.6), '#F7F3EA', s * 5, hub / 2, z, { rz: -s * 0.3 }));
  g.add(boxB(14, 0.8, 6.5, '#B3AC9D', 0, 0, 0), cyl(0.6, 0.6, 5, '#5D6672', 0, hub - 2.5, 0, { rx: Math.PI / 2, seg: 10 }));
  const wheel = dyn(new THREE.Group(), { spin: 0.12 }); wheel.position.set(0, hub, 0);
  for (const z of [-1.6, 1.6]) { wheel.add(new THREE.Mesh(G.torus(R, 0.18, 6, 48), M('#E2574C')).translateZ(z)); wheel.add(new THREE.Mesh(G.torus(R * 0.6, 0.12, 6, 36), M('#F7F3EA')).translateZ(z)); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; for (const z of [-1.6, 1.6]) { const s = new THREE.Mesh(G.box(0.12, R, 0.12), M('#F7F3EA')); s.position.set(Math.cos(a) * R / 2, Math.sin(a) * R / 2, z); s.rotation.z = a - Math.PI / 2; wheel.add(s); } }
  const bulbs = glow('#FFE9A8', 1.6); for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; wheel.add(new THREE.Mesh(G.sph(0.18, 0), bulbs).translateX(Math.cos(a) * R).translateY(Math.sin(a) * R).translateZ(1.85)); }
  const cars = [], cols = ['#E2574C', '#3D7FD9', '#F2C06B', '#4C9A4A', '#B07BE0', '#F29A4A'];
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const car = new THREE.Group(); car.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
    car.add(new THREE.Mesh(G.box(0.08, 1.3, 0.08), M('#5D6672')).translateY(-0.65)); const cab = new THREE.Mesh(G.box(1.8, 1.4, 2.2), M(cols[i % 6])); cab.position.y = -1.9; car.add(cab, new THREE.Mesh(G.box(2, 0.2, 2.4), M('#F7F3EA')).translateY(-1.1));
    wheel.add(car); cars.push(car); }
  g.add(wheel); g.userData.wheel = wheel; g.userData.cars = cars;
  return g;
}
export function windmill() {
  const g = new THREE.Group();
  g.add(cyl(2.4, 3.4, 11, '#F1E6D0', 0, 0, 0, { seg: 8 }), mesh(G.cone(2.9, 2.6, 8), '#8E4A37', 0, 12.3, 0), boxB(1.2, 2, 0.2, '#6B4A2E', 0, 0, 3.15));
  for (let i = 0; i < 3; i++) g.add(mesh(G.box(0.8, 0.9, 0.1), M('#2B3340', { emissive: '#FFD98A', emissiveIntensity: 0, night: '#FFD98A' }), 0, 4 + i * 2.5, 2.9 - i * 0.25, { noOutline: true }));
  const rotor = dyn(new THREE.Group(), { spinZ: 0.6 }); rotor.position.set(0, 10.5, 3.2);
  rotor.add(new THREE.Mesh(G.cyl(0.4, 0.4, 0.8, 8), M('#5D6672')).rotateX(Math.PI / 2));
  for (let i = 0; i < 4; i++) { const b = new THREE.Group(); b.rotation.z = i * Math.PI / 2; b.add(new THREE.Mesh(G.box(0.25, 8, 0.15), M('#8E6440')).translateY(4.2)); const sail = new THREE.Mesh(G.box(1.6, 6.5, 0.06), M('#F7F3EA')); sail.position.set(0.95, 4.8, 0.08); b.add(sail); rotor.add(b); }
  g.add(rotor); g.userData.rotor = rotor; return g;
}
export function carousel() {
  const g = new THREE.Group();
  g.add(cyl(6.4, 6.6, 0.5, '#F7F3EA', 0, 0, 0, { seg: 24 }));
  const top = dyn(new THREE.Group(), { spin: 0.5 }); top.position.y = 0.5;
  top.add(new THREE.Mesh(G.cyl(6, 6, 0.3, 24), M('#B07BE0')).translateY(0.15), new THREE.Mesh(G.cyl(0.5, 0.5, 5, 10), M('#F2C06B')).translateY(2.6));
  const canopy = new THREE.Mesh(G.cone(7, 2.6, 16), M('#E2574C')); canopy.position.y = 6.2; top.add(canopy, new THREE.Mesh(G.cyl(7, 7, 0.6, 16), M('#F7F3EA')).translateY(4.8));
  const horses = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, h = new THREE.Group(); h.position.set(Math.cos(a) * 4.4, 1.2, Math.sin(a) * 4.4); h.rotation.y = -a;
    h.add(new THREE.Mesh(G.box(0.08, 4.6, 0.08), M('#F2C06B')).translateY(1.5)); const body = new THREE.Mesh(G.box(0.5, 0.7, 1.6), M(['#FFFFFF', '#F2C06B', '#8E6440', '#3D7FD9'][i % 4])); h.add(body, new THREE.Mesh(G.box(0.4, 0.8, 0.5), M('#FFFFFF')).translateY(0.6).translateZ(0.8)); top.add(h); horses.push(h); }
  g.add(top); g.userData.top = top; g.userData.horses = horses; return g;
}
export function stage(screenText = 'LIVE TONIGHT') {
  const g = new THREE.Group();
  g.add(boxB(18, 1.4, 10, '#2E3440', 0, 0, 0), boxB(18.4, 0.15, 10.4, '#7EE04A', 0, 1.4, 0, { noOutline: true }));
  for (const [x, z] of [[-9, -5], [9, -5], [-9, 4.5], [9, 4.5]]) g.add(boxB(0.4, 10, 0.4, '#8A939C', x, 1.4, z));
  g.add(boxB(18.4, 0.6, 0.6, '#8A939C', 0, 11.4, -5), boxB(18.4, 0.6, 0.6, '#8A939C', 0, 11.4, 4.5), boxB(0.6, 0.6, 10, '#8A939C', -9, 11.4, 0), boxB(0.6, 0.6, 10, '#8A939C', 9, 11.4, 0));
  for (const s of [-1, 1]) { g.add(boxB(2.4, 5, 2, INK, s * 11, 0, 2)); for (let i = 0; i < 2; i++) g.add(mesh(G.cyl(0.6 - i * 0.2, 0.6 - i * 0.2, 0.1, 12), '#5D6672', s * 11, 1.4 + i * 2.2, 3.02, { rx: Math.PI / 2, noOutline: true })); }
  const scr = canvasTex(512, 256, (ctx) => { const gr = ctx.createLinearGradient(0, 0, 512, 256); gr.addColorStop(0, '#2F1F5A'); gr.addColorStop(1, '#0E4A5A'); ctx.fillStyle = gr; ctx.fillRect(0, 0, 512, 256); let px = 10; while (measure(screenText, px) > 470) px--; drawPixelText(ctx, screenText, (512 - measure(screenText, px)) / 2, 100, px, { color: '#FFFFFF', shadow: '#7EE04A' }); });
  const screen = dyn(new THREE.Mesh(G.plane(14, 7), new THREE.MeshBasicMaterial({ map: scr }))); screen.position.set(0, 6.4, -4.8); g.add(screen);
  const lights = [];
  for (let i = 0; i < 6; i++) { const L = dyn(new THREE.Group(), { stageLight: i }); L.position.set(-7.5 + i * 3, 11.1, 4.2); const cone = new THREE.ConeGeometry(1.6, 12, 16, 1, true); cone.translate(0, -6, 0); const c = new THREE.Mesh(cone, beamMaterial(['#FF5A8A', '#7EE04A', '#5AC8FF', '#F2C06B', '#B07BE0', '#FF8A3D'][i], 0.35)); L.add(new THREE.Mesh(G.box(0.5, 0.6, 0.6), M('#2E3440')), c); L.userData.cone = c; g.add(L); lights.push(L); }
  g.userData.lights = lights; g.userData.screen = screen;
  return g;
}
export function controlTower() {
  const g = new THREE.Group();
  g.add(boxB(8, 4, 8, '#E3E7EA', 0, 0, 0), cyl(1.8, 2.2, 18, '#F4F1EA', 0, 4, 0, { seg: 12 }));
  g.add(cyl(4.2, 3.2, 1, '#E3E7EA', 0, 22, 0, { seg: 12 }), mesh(G.cyl(4, 4, 3, 12), M('#9FD6EB', { emissive: '#BFF0FF', emissiveIntensity: 0, night: '#BFF0FF' }), 0, 24.5, 0, { noOutline: true }), cyl(4.6, 4.2, 0.6, '#2E3440', 0, 26, 0, { seg: 12 }));
  const radar = dyn(new THREE.Group(), { spin: 1.2 }); radar.position.y = 27; radar.add(new THREE.Mesh(G.cyl(0.15, 0.15, 1.4, 6), M('#5D6672')).translateY(0.7), new THREE.Mesh(G.box(3, 0.9, 0.2), M('#F4F1EA')).translateY(1.6));
  g.add(radar); const bl = dyn(mesh(G.sph(0.25, 0), glow('#FF4B40', 2), 0, 29.4, 0, { noOutline: true }), { blink: true }); g.add(bl);
  return g;
}
export function lookout() {
  const g = new THREE.Group(), h = 14;
  for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) g.add(mesh(G.box(0.35, h, 0.35), '#8E6440', x * 0.8, h / 2, z * 0.8, { rx: z * 0.03, rz: -x * 0.03 }));
  for (let y = 2; y < h; y += 3) { g.add(boxB(3.6, 0.15, 0.15, '#8E6440', 0, y, -1.6), boxB(3.6, 0.15, 0.15, '#8E6440', 0, y, 1.6), boxB(0.15, 0.15, 3.6, '#8E6440', -1.6, y, 0), boxB(0.15, 0.15, 3.6, '#8E6440', 1.6, y, 0)); }
  g.add(boxB(5, 0.3, 5, '#B98757', 0, h, 0), mesh(G.cone(3.8, 2.4, 4), '#4C8E6A', 0, h + 3.6, 0, { ry: Math.PI / 4 }));
  for (const [x, z] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]]) g.add(boxB(0.2, 2.5, 0.2, '#8E6440', x, h, z));
  for (const s of [-1, 1]) { g.add(boxB(4.8, 0.1, 0.1, '#8E6440', 0, h + 1, s * 2.3), boxB(0.1, 0.1, 4.8, '#8E6440', s * 2.3, h + 1, 0)); }
  return g;
}
export function campfire() {
  const g = new THREE.Group();
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.add(mesh(G.sph(0.32, 0), '#9C9688', Math.cos(a) * 1.1, 0.15, Math.sin(a) * 1.1)); }
  for (let i = 0; i < 4; i++) g.add(mesh(G.cyl(0.14, 0.14, 1.6, 6), '#6B4A2E', 0, 0.35, 0, { rz: Math.PI / 2 - 0.35, ry: i * Math.PI / 4 }));
  const fl = []; for (let i = 0; i < 3; i++) { const f = dyn(mesh(G.cone(0.35 - i * 0.08, 1.2 - i * 0.2, 6), glow(['#FF8A2A', '#FFB648', '#FFE9A8'][i], 2.2), 0, 0.8, 0, { noOutline: true, noShadow: true }), { flame: i }); g.add(f); fl.push(f); }
  g.userData.flames = fl;
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.4; g.add(mesh(G.cyl(0.35, 0.35, 2.4, 8), '#8E6440', Math.cos(a) * 3, 0.35, Math.sin(a) * 3, { rz: Math.PI / 2, ry: -a + Math.PI / 2 })); }
  return g;
}
export function windsock() { const g = new THREE.Group(); g.add(cyl(0.08, 0.08, 6, '#5D6672', 0, 0, 0, { seg: 6 })); const s = dyn(mesh(G.cone(0.45, 2.2, 10), '#F29A4A', 0.9, 5.7, 0, { rz: Math.PI / 2, noOutline: true }), { sock: true }); g.add(s); return g; }
