// Space art: procedural planet shaders (Earth, Moon, Saturn + rings, Neptune), starfield, Milky Way band,
// sun glow, the TRIBE-1 orbiter, alien saucers and drones. All shapes and textures are generated in code.
import * as THREE from 'three';
import { M, G, mesh, cyl, INK } from '../toon.js';
import { dotTex } from './kit.js';

export const NOISE = /* glsl */`
float h3(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5;} return s; }
float vor(vec3 p){ vec3 i=floor(p), f=fract(p); float d1=8.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=vec3(x,y,z); vec3 o=vec3(h3(i+g),h3(i+g+11.1),h3(i+g+27.3)); d1=min(d1,length(g+o-f)); } return d1; }
`;

const VERT = /* glsl */`
varying vec3 vP; varying vec3 vN; varying vec3 vW;
void main(){ vP = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

/** kind: 0 earth, 1 moon, 2 saturn, 3 neptune, 4 triton-like moon */
export function planetMaterial(kind) {
  return new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: new THREE.Vector3(1, 0.3, 0.4).normalize() }, t: { value: 0 }, kind: { value: kind } },
    vertexShader: VERT,
    fragmentShader: NOISE + /* glsl */`
uniform vec3 sunDir; uniform float t; uniform int kind;
varying vec3 vP; varying vec3 vN; varying vec3 vW;
void main(){
  vec3 N = normalize(vN), L = normalize(sunDir), V = normalize(cameraPosition - vW);
  float d = dot(N,L), lit = smoothstep(-0.08, 0.35, d);
  vec3 col; vec3 night = vec3(0.);
  if (kind == 0) {
    float h = fbm(vP*2.4 + vec3(3.,1.,7.));
    float land = smoothstep(0.515, 0.53, h);
    vec3 ocean = mix(vec3(0.02,0.09,0.25), vec3(0.06,0.32,0.55), smoothstep(0.42,0.515,h));
    float dry = fbm(vP*6.+2.); vec3 ground = mix(vec3(0.16,0.42,0.14), vec3(0.62,0.52,0.3), smoothstep(0.45,0.7,dry + abs(vP.y)*0.25 - 0.1));
    ground = mix(ground, vec3(0.38,0.34,0.3), smoothstep(0.62,0.72,h));
    col = mix(ocean, ground, land);
    float ice = smoothstep(0.78, 0.86, abs(vP.y) + (fbm(vP*8.)-.5)*0.15); col = mix(col, vec3(0.92,0.95,1.), ice);
    float spec = pow(max(dot(reflect(-L,N),V),0.), 40.) * (1.-land) * 0.8; col += spec * vec3(1.,0.9,0.7) * lit;
    float city = step(0.74, n3(vP*180.)) * land * (1.-ice) * smoothstep(0.45,0.6,fbm(vP*12.));
    night = vec3(1.,0.72,0.35) * city * 1.6 * (1.-smoothstep(-0.2,0.05,d));
  } else if (kind == 1 || kind == 4) {
    float m = fbm(vP*3.);
    col = mix(vec3(0.33,0.33,0.35), vec3(0.62,0.61,0.6), smoothstep(0.35,0.65,m));
    float mare = smoothstep(0.5,0.42,fbm(vP*1.4+5.)); col = mix(col, vec3(0.2,0.2,0.23), mare*0.75);
    for (int s=0; s<2; s++){ float sc = s==0 ? 5. : 13.; float r = vor(vP*sc); float rim = smoothstep(0.30,0.36,r)*(1.-smoothstep(0.36,0.44,r)); float bowl = 1.-smoothstep(0.15,0.32,r); col *= 1. - bowl*0.22 + rim*0.25; }
    if (kind == 4) col *= vec3(0.95,0.85,0.9);
  } else if (kind == 2) {
    float y = vP.y + (fbm(vP*vec3(2.,8.,2.) + vec3(t*0.004,0.,0.))-.5)*0.08;
    float b = sin(y*38.)*0.5+0.5, b2 = sin(y*91.+1.3)*0.5+0.5;
    col = mix(vec3(0.82,0.7,0.48), vec3(0.95,0.88,0.7), b); col = mix(col, vec3(0.7,0.56,0.38), b2*0.35);
    col = mix(col, vec3(0.55,0.62,0.7), smoothstep(0.82,0.95,abs(vP.y)));
  } else {
    float y = vP.y + (fbm(vP*vec3(2.,6.,2.) + vec3(t*0.006,0.,0.))-.5)*0.12;
    col = mix(vec3(0.12,0.25,0.72), vec3(0.28,0.5,0.95), sin(y*22.)*0.5+0.5);
    float streak = smoothstep(0.72,0.9, fbm(vec3(vP.x*3., vP.y*40., vP.z*3.)+t*0.01)); col = mix(col, vec3(0.85,0.92,1.), streak*0.7);
    vec3 spotDir = normalize(vec3(0.6,-0.35,0.72)); float sp = smoothstep(0.16,0.09, distance(vP, spotDir)); col = mix(col, vec3(0.05,0.1,0.35), sp);
  }
  float amb = kind == 1 || kind == 4 ? 0.015 : 0.04;
  vec3 c = col * (amb + lit * (0.25 + 0.85*max(d,0.)));
  c += night;
  if (kind == 0 || kind == 3) { float fr = pow(1.-max(dot(N,V),0.), 3.); c += (kind==0 ? vec3(0.35,0.6,1.) : vec3(0.4,0.6,1.)) * fr * smoothstep(-0.25,0.4,d) * 0.9; }
  gl_FragColor = vec4(c, 1.);
}`,
  });
}
export function cloudMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { sunDir: { value: new THREE.Vector3(1, 0.3, 0.4) }, t: { value: 0 } },
    vertexShader: VERT,
    fragmentShader: NOISE + /* glsl */`
uniform vec3 sunDir; uniform float t; varying vec3 vP; varying vec3 vN; varying vec3 vW;
void main(){ vec3 N = normalize(vN); float d = dot(N, normalize(sunDir));
  float c = fbm(vP*3.2 + vec3(t*0.01, 0., t*0.006)); c = smoothstep(0.5, 0.75, c + fbm(vP*9.)*0.15);
  gl_FragColor = vec4(vec3(1.)*(0.06 + smoothstep(-0.1,0.4,d)*0.95), c*0.85); }`,
  });
}
export function atmosphere(r, color) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    uniforms: { sunDir: { value: new THREE.Vector3(1, 0.3, 0.4) }, c: { value: new THREE.Color(color) } },
    vertexShader: VERT,
    fragmentShader: /* glsl */`uniform vec3 sunDir; uniform vec3 c; varying vec3 vP; varying vec3 vN; varying vec3 vW;
void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float rim = pow(1. - abs(dot(N, V)), 2.2); float l = smoothstep(-0.3, 0.5, dot(-N, normalize(sunDir)) * -1.);
  gl_FragColor = vec4(c * rim * (0.15 + l) * 1.4, 1.); }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(r * 1.045, 64, 32), m);
}
export function ringMaterial(planetR) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { sunDir: { value: new THREE.Vector3(1, 0.3, 0.4) }, center: { value: new THREE.Vector3() }, R: { value: planetR } },
    vertexShader: /* glsl */`varying vec3 vL; varying vec3 vW; void main(){ vL = position; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: NOISE + /* glsl */`uniform vec3 sunDir; uniform vec3 center; uniform float R; varying vec3 vL; varying vec3 vW;
void main(){ float r = length(vL.xy) / R; // 1.25 .. 2.6
  float k = (r - 1.25) / 1.35; float b = 0.55 + 0.45*sin(k*140.) * 0.5 + 0.3*sin(k*53.+1.) + (n3(vec3(k*90.,0.,0.))-.5)*0.6;
  float a = smoothstep(0.0,0.03,k) * (1.-smoothstep(0.97,1.,k)); a *= 1. - smoothstep(0.52,0.545,k)*(1.-smoothstep(0.585,0.61,k))*0.92; // the gap
  vec3 col = mix(vec3(0.75,0.66,0.5), vec3(0.95,0.9,0.78), clamp(b,0.,1.));
  vec3 L = normalize(sunDir); vec3 oc = vW - center; float tb = dot(oc, L); float shadow = 1.;
  if (tb < 0.) { float dd = length(oc - L*tb); shadow = smoothstep(R*0.97, R*1.03, dd) * 0.85 + 0.15; }
  gl_FragColor = vec4(col * shadow, a * clamp(0.35 + b*0.55, 0.15, 0.95)); }`,
  });
}

export function makeBody(kind, r) {
  const g = new THREE.Group();
  const seg = kind === 0 || kind === 2 ? 96 : 64;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg / 2), planetMaterial(kind)); g.add(ball); g.userData.ball = ball;
  if (kind === 0) { const cl = new THREE.Mesh(new THREE.SphereGeometry(r * 1.012, 96, 48), cloudMaterial()); g.add(cl); g.userData.clouds = cl; g.add(atmosphere(r, '#5AA8FF')); }
  if (kind === 3) g.add(atmosphere(r, '#6A9BFF'));
  if (kind === 2) { const ring = new THREE.Mesh(new THREE.RingGeometry(r * 1.25, r * 2.6, 256, 2), ringMaterial(r)); ring.rotation.x = -Math.PI / 2 + 0.12; g.add(ring); g.userData.ring = ring; g.rotation.z = 0.36; }
  return g;
}
export function setSun(root, dir) {
  root.traverse(o => { const u = o.material?.uniforms; if (u?.sunDir) u.sunDir.value.copy(dir); if (u?.center) o.getWorldPosition(u.center.value); });
}

export function starfield(n = 7000, R = 50000) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); const c = new THREE.Color();
  for (let i = 0; i < n; i++) { const v = new THREE.Vector3().randomDirection(); // denser near the galactic band
    if (Math.random() < 0.45) { v.y *= 0.18; v.normalize(); v.applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.5); }
    pos.set([v.x * R, v.y * R, v.z * R], i * 3); const tt = Math.random(); c.setHSL(tt < 0.2 ? 0.6 : tt < 0.3 ? 0.08 : 0.12, tt < 0.3 ? 0.6 : 0.1, 0.55 + Math.random() * 0.45); const b = 0.4 + Math.random() ** 3 * 1.6; col.set([c.r * b, c.g * b, c.b * b], i * 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, map: dotTex(), transparent: true, depthWrite: false, fog: false }));
  p.frustumCulled = false; p.renderOrder = -2; return p;
}
export function milkyWay(R = 60000) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {}, vertexShader: /* glsl */`varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: NOISE + /* glsl */`varying vec3 vD; void main(){ vec3 bn = normalize(vec3(0., cos(0.5), -sin(0.5)));
      float b = dot(vD, bn); float band = exp(-b*b/0.035); float n = fbm(vD*4.); float dust = smoothstep(0.45,0.7,fbm(vD*9.+3.))*exp(-b*b/0.006);
      vec3 c = mix(vec3(0.25,0.22,0.4), vec3(0.75,0.62,0.5), n) * band * (0.25 + n*0.5) * (1.-dust*0.8);
      c += vec3(0.08,0.03,0.12) * smoothstep(0.55,0.8,fbm(vD*2.5+7.)) ; c += vec3(0.02,0.05,0.1)*smoothstep(0.6,0.85,fbm(vD*3.+1.));
      gl_FragColor = vec4(c*0.55, 1.); }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 24), m); s.renderOrder = -3; s.frustumCulled = false; return s;
}
export function sunSprite(size = 9000) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, '#fff'); gr.addColorStop(0.08, '#fff8e0'); gr.addColorStop(0.2, 'rgba(255,220,150,.55)'); gr.addColorStop(0.5, 'rgba(255,170,90,.12)'); gr.addColorStop(1, 'rgba(255,150,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,240,210,.25)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI; g.beginPath(); g.moveTo(128 - Math.cos(a) * 128, 128 - Math.sin(a) * 128); g.lineTo(128 + Math.cos(a) * 128, 128 + Math.sin(a) * 128); g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.scale.setScalar(size); return s;
}

/** TRIBE-1 Space Fighter / Orbiter: sculpted fuselage, gold thermal shields, cockpit canopy, multi-weapon wing pods, twin laser barrels & missile bays. +z is forward. */
export function makeShip() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const W = '#F4F1EA', D = '#2E3440', A = '#7EE04A', MT = '#7A8490', GD = '#E8B44C';
  // fuselage + sculpted forward nose + gold heat-shield strakes
  body.add(
    mesh(G.cyl(1.15, 1.62, 6.8, 20), W, 0, 0, 0, { rx: Math.PI / 2 }),
    mesh(G.cone(1.15, 3.8, 20), W, 0, 0, 5.2, { rx: Math.PI / 2 }),
    mesh(G.cone(0.32, 0.9, 12), GD, 0, 0, 7.2, { rx: Math.PI / 2 }), // nose sensor spike
    mesh(G.box(2.1, 0.35, 3.8), D, 0, -0.78, 1.4), // ventral heat shield belly
    mesh(G.box(0.55, 0.25, 3.4), GD, 0, -0.92, 1.2, { noOutline: true }),
    mesh(G.cyl(1.66, 1.66, 0.36, 20), A, 0, 0, -1.5, { rx: Math.PI / 2 }),
    mesh(G.cyl(1.58, 1.58, 0.34, 20), D, 0, 0, 1.5, { rx: Math.PI / 2 }),
    // canopy glass + frame spine + cockpit instrument glare shield
    mesh(G.sph(1.02, 2), M('#8FD3FF', { emissive: '#2C7FBF', emissiveIntensity: 0.55 }), 0, 0.84, 2.35, { s: [0.95, 0.72, 1.85], noOutline: true }),
    mesh(G.box(0.12, 0.65, 2.5), D, 0, 1.15, 2.4, { noOutline: true }),
    mesh(G.box(0.95, 0.28, 0.65), D, 0, 0.76, 3.15, { noOutline: true }),
  );
  const wing = new THREE.Shape(); wing.moveTo(0, -2.0); wing.lineTo(5.8, -3.0); wing.lineTo(6.2, -1.7); wing.lineTo(0, 1.8);
  const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.2, bevelEnabled: false }); wg.rotateX(Math.PI / 2);
  for (const s of [-1, 1]) {
    body.add(mesh(wg, W, s * 1.15, -0.18, 0, { s: [s, 1, 1] }));
    // wingtip laser cannon pods + twin plasma barrels + underwing missile rack
    body.add(
      mesh(G.box(0.32, 1.05, 2.2), A, s * 6.95, 0.16, -2.2),
      mesh(G.cyl(0.18, 0.22, 3.1, 10), D, s * 6.95, 0.1, -0.35, { rx: Math.PI / 2 }),
      mesh(G.cyl(0.08, 0.08, 1.6, 8), M('#7EE8FF', { glow: true }), s * 6.95, 0.1, 1.55, { rx: Math.PI / 2, noOutline: true }),
      // inner wing twin heavy plasma blasters
      mesh(G.box(0.55, 0.42, 1.9), MT, s * 3.55, -0.45, 0.5),
      mesh(G.cyl(0.14, 0.14, 2.4, 8), D, s * 3.55, -0.48, 1.15, { rx: Math.PI / 2 }),
      // underwing homing missile tubes
      mesh(G.cyl(0.22, 0.22, 1.8, 10), GD, s * 4.85, -0.48, -0.4, { rx: Math.PI / 2 }),
      // forward canard fins
      mesh(G.box(1.5, 0.1, 0.9), A, s * 1.55, 0.18, 3.6, { ry: s * -0.35 }),
    );
  }
  // dorsal twin canted tail fins + comms spine
  for (const s of [-1, 1]) body.add(mesh(G.box(0.2, 2.1, 2.5), W, s * 1.1, 1.45, -2.4, { rz: s * -0.26 }));
  body.add(mesh(G.box(0.55, 0.35, 3.2), MT, 0, 1.35, -1.6));
  const flames = [];
  for (const [x, y] of [[0.85, 0.45], [-0.85, 0.45], [0, -0.62]]) {
    body.add(mesh(G.cyl(0.58, 0.44, 1.0, 14), D, x, y, -3.6, { rx: Math.PI / 2 }));
    const f = new THREE.Group(); f.position.set(x, y, -4.15);
    f.add(mesh(G.cone(0.52, 4.4, 12), M('#7EE8FF', { glow: true, transparent: true, opacity: 0.78 }), 0, 0, -2.2, { rx: -Math.PI / 2, noOutline: true, noShadow: true }), mesh(G.cone(0.26, 2.5, 10), M('#FFFFFF', { glow: true }), 0, 0, -1.25, { rx: -Math.PI / 2, noOutline: true, noShadow: true }));
    body.add(f); flames.push(f);
  }
  const navR = mesh(G.sph(0.18, 0), M('#FF4B40', { glow: true }), -7.0, 0.65, -2.2, { noOutline: true }), navG = mesh(G.sph(0.18, 0), M('#59FF8A', { glow: true }), 7.0, 0.65, -2.2, { noOutline: true });
  body.add(navR, navG);
  g.userData = {
    body, flames,
    guns: [new THREE.Vector3(3.55, -0.48, 2.4), new THREE.Vector3(-3.55, -0.48, 2.4), new THREE.Vector3(6.95, 0.1, 2.4), new THREE.Vector3(-6.95, 0.1, 2.4)],
    bays: [new THREE.Vector3(4.85, -0.48, 0.8), new THREE.Vector3(-4.85, -0.48, 0.8)],
    nav: [navR, navG],
  };
  return g;
}

/** Alien saucer (original design: disc, dome, rotating light ring). */
export function makeSaucer(color = '#7EE04A') {
  const g = new THREE.Group(); const spin = new THREE.Group(); g.add(spin);
  spin.add(mesh(G.sph(4, 2), '#A9B2BC', 0, 0, 0, { s: [1, 0.24, 1] }), mesh(G.sph(1.9, 2), M('#9BFFD0', { emissive: color, emissiveIntensity: 0.7, transparent: true, opacity: 0.8 }), 0, 0.7, 0, { s: [1, 0.75, 1], noOutline: true }));
  spin.add(mesh(G.torus(3.9, 0.22, 6, 28), '#5D6672', 0, -0.05, 0, { rx: Math.PI / 2 }));
  const lights = [];
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const l = mesh(G.sph(0.28, 0), M(i % 2 ? color : '#FFE36B', { glow: true }), Math.cos(a) * 3.3, -0.3, Math.sin(a) * 3.3, { noOutline: true }); spin.add(l); lights.push(l); }
  spin.add(mesh(G.cyl(1.3, 0.6, 0.6, 14), M('#FFB0F0', { glow: true, transparent: true, opacity: 0.85 }), 0, -0.9, 0, { noOutline: true }));
  g.userData = { spin, lights, hp: 3, r: 4.5 };
  return g;
}
/** Hovering alien drone for planet surfaces. */
export function makeDrone() {
  const g = new THREE.Group(); const core = new THREE.Group(); g.add(core);
  core.add(mesh(G.sph(0.8, 2), '#3A3F48'), mesh(G.sph(0.32, 1), M('#FF4B6E', { glow: true }), 0, 0.05, 0.68, { noOutline: true }));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; core.add(mesh(G.box(0.12, 0.12, 1.1), '#9AA3AD', Math.cos(a) * 0.85, -0.3, Math.sin(a) * 0.85, { ry: -a, rz: 0.6, noOutline: true })); }
  const ring = mesh(G.torus(1.15, 0.07, 5, 24), M('#FF4B6E', { glow: true }), 0, 0, 0, { rx: Math.PI / 2, noOutline: true }); core.add(ring);
  g.userData = { core, ring, hp: 2 };
  return g;
}
/** A small original alien (trader / crew) for surface scenes. */
export function makeAlien(skin = '#8FE07A') {
  const g = new THREE.Group();
  g.add(mesh(G.cyl(0.32, 0.45, 1.0, 10), '#5D3A9C', 0, 0.7, 0), mesh(G.sph(0.55, 2), skin, 0, 1.65, 0, { s: [1, 1.2, 1] }));
  for (const x of [-0.2, 0, 0.2]) g.add(mesh(G.sph(0.11, 1), '#11131A', x, 1.75 + (x === 0 ? 0.12 : 0), 0.47, { noOutline: true }));
  for (const s of [-1, 1]) { g.add(mesh(G.cyl(0.03, 0.03, 0.55, 5), skin, s * 0.25, 2.25, 0, { rz: -s * 0.4, noOutline: true }), mesh(G.sph(0.09, 1), M('#FFE36B', { glow: true }), s * 0.37, 2.5, 0, { noOutline: true })); g.add(mesh(G.cyl(0.08, 0.08, 0.8, 6), skin, s * 0.45, 0.85, 0, { rz: s * 0.3 })); g.add(mesh(G.cyl(0.1, 0.1, 0.4, 6), '#2E3440', s * 0.16, 0.2, 0)); }
  return g;
}
export function bolt(color) { const m = mesh(G.cyl(0.2, 0.2, 7, 6), M(color, { glow: true }), 0, 0, 0, { noOutline: true, noShadow: true }); const g = new THREE.Group(); m.rotation.x = Math.PI / 2; g.add(m); return g; }
export function plasmaOrb(color = '#FFB648') {
  const g = new THREE.Group();
  g.add(mesh(G.sph(0.65, 1), M(color, { glow: true }), 0, 0, 0, { noOutline: true, noShadow: true }),
    mesh(G.sph(1.05, 1), M(color, { glow: true, transparent: true, opacity: 0.35 }), 0, 0, 0, { noOutline: true, noShadow: true }));
  return g;
}
export function missileMesh() {
  const g = new THREE.Group();
  g.add(mesh(G.cyl(0.22, 0.22, 2.4, 8), '#F4F1EA', 0, 0, 0, { rx: Math.PI / 2, noOutline: true }),
    mesh(G.cone(0.24, 0.85, 8), '#E2574C', 0, 0, 1.55, { rx: Math.PI / 2, noOutline: true }),
    mesh(G.cone(0.25, 1.4, 6), M('#7EE8FF', { glow: true, transparent: true, opacity: 0.85 }), 0, 0, -1.7, { rx: -Math.PI / 2, noOutline: true }));
  return g;
}
export { cyl, INK };
