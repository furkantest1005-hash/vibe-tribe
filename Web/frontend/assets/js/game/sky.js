// Sky: time-of-day palette (dawn → noon → sunset → night), sky dome with sun/moon, stars,
// and soft volumetric-looking clouds (instanced billboards with baked self-shadowing, one draw call).
import * as THREE from 'three';

const K = [ // hour, palette
  [0, { top: '#060D24', horizon: '#1B2C55', bottom: '#0E1D3A', sun: '#9DB8FF', sunI: 0.5, hemiSky: '#34508E', hemiGround: '#151F33', hemiI: 0.5, fog: '#16264A', deep: '#0B3350', shallow: '#185F72', foam: '#8FCBE0', cloudLit: '#5A6C94', cloudShade: '#222E4C', lights: 1, stars: 1, bloom: 1.0 }],
  [5.2, { top: '#1A2350', horizon: '#6D5E8E', bottom: '#2A3560', sun: '#FFB48A', sunI: 0.6, hemiSky: '#6D73A8', hemiGround: '#2C2A3E', hemiI: 0.6, fog: '#5E5A82', deep: '#1E4A6A', shallow: '#3C7F8E', foam: '#C9D9F0', cloudLit: '#E3A6A0', cloudShade: '#4E4E78', lights: 0.8, stars: 0.4, bloom: 0.8 }],
  [6.6, { top: '#5FA6DE', horizon: '#FFC9A0', bottom: '#9CC9D9', sun: '#FFC58F', sunI: 1.6, hemiSky: '#CFE3F5', hemiGround: '#A89A86', hemiI: 0.95, fog: '#F2D6C2', deep: '#3A9FB0', shallow: '#86D3C9', foam: '#FFF4EA', cloudLit: '#FFE2CC', cloudShade: '#A49AB8', lights: 0.1, stars: 0, bloom: 0.5 }],
  [9, { top: '#6EC2EE', horizon: '#E1F6F2', bottom: '#BFEAE6', sun: '#FFF3DA', sunI: 2.25, hemiSky: '#EAF9FF', hemiGround: '#B8C9A0', hemiI: 1.2, fog: '#DDF2EE', deep: '#3DB3B5', shallow: '#86E0CF', foam: '#F4FFFB', cloudLit: '#FFFFFF', cloudShade: '#B7C6D8', lights: 0, stars: 0, bloom: 0.35 }],
  [15, { top: '#64BCEC', horizon: '#E6F6F0', bottom: '#BFEAE6', sun: '#FFF0D2', sunI: 2.3, hemiSky: '#EAF6FF', hemiGround: '#BBC79E', hemiI: 1.2, fog: '#DEF1EA', deep: '#36AEB4', shallow: '#86E0CF', foam: '#F4FFFB', cloudLit: '#FFFFFF', cloudShade: '#B5C3D6', lights: 0, stars: 0, bloom: 0.35 }],
  [18.1, { top: '#4F86C8', horizon: '#FFB27A', bottom: '#8FB7C4', sun: '#FF9D5C', sunI: 1.7, hemiSky: '#F5C9B0', hemiGround: '#8F7A6E', hemiI: 0.9, fog: '#F4BE9A', deep: '#2F8AA2', shallow: '#7CC3BC', foam: '#FFE9D6', cloudLit: '#FFC08F', cloudShade: '#8C7AA0', lights: 0.25, stars: 0, bloom: 0.6 }],
  [19.3, { top: '#2C3E7A', horizon: '#E07A6A', bottom: '#3A4A78', sun: '#FF7A5A', sunI: 0.9, hemiSky: '#8A7AA8', hemiGround: '#3A3448', hemiI: 0.7, fog: '#A06C7C', deep: '#1E5A78', shallow: '#4A8C96', foam: '#F2C9C2', cloudLit: '#F08C78', cloudShade: '#4C4470', lights: 0.8, stars: 0.2, bloom: 0.9 }],
  [20.6, { top: '#0B1534', horizon: '#2C3A6A', bottom: '#14224A', sun: '#9DB8FF', sunI: 0.55, hemiSky: '#3A5A9A', hemiGround: '#1A2438', hemiI: 0.55, fog: '#1C2C54', deep: '#0F3E5A', shallow: '#1F6A7A', foam: '#9FD9E8', cloudLit: '#56688F', cloudShade: '#1F2A48', lights: 1, stars: 0.9, bloom: 1.0 }],
  [24, null],
];
K[K.length - 1][1] = K[0][1];
const COLORS = ['top', 'horizon', 'bottom', 'sun', 'hemiSky', 'hemiGround', 'fog', 'deep', 'shallow', 'foam', 'cloudLit', 'cloudShade'];
const NUMS = ['sunI', 'hemiI', 'lights', 'stars', 'bloom'];
const cA = new THREE.Color(), cB = new THREE.Color();
/** Palette at hour h (0..24), colours as THREE.Color (linear). */
export function paletteAt(h) {
  h = ((h % 24) + 24) % 24;
  let i = 0; while (i < K.length - 2 && K[i + 1][0] <= h) i++;
  const [h0, a] = K[i], [h1, b] = K[i + 1], k = (h - h0) / (h1 - h0), s = k * k * (3 - 2 * k);
  const out = {};
  for (const c of COLORS) out[c] = new THREE.Color().copy(cA.set(a[c])).lerp(cB.set(b[c]), s);
  for (const n of NUMS) out[n] = a[n] + (b[n] - a[n]) * s;
  return out;
}
/** Sun direction for hour h; the moon is roughly opposite. */
export function sunDirAt(h) {
  const t = (h - 6) / 12 * Math.PI; // 0 at 6:00, π at 18:00
  const el = Math.sin(t), az = -0.6 + (h - 12) / 12 * 1.4;
  return new THREE.Vector3(Math.cos(az) * Math.cos(t) * -1, Math.max(-0.4, el) * 0.95 + 0.05, Math.sin(az) * 0.6 + 0.35).normalize();
}

export function createSky(scene) {
  const U = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, -1, 0) }, sunCol: { value: new THREE.Color() } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: U, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 top, horizon, bottom, sunDir, moonDir, sunCol;
      void main(){ vec3 d = normalize(vD); float h = d.y;
        vec3 c = h > 0.0 ? mix(horizon, top, pow(smoothstep(0.0, 0.62, h), 0.8)) : mix(horizon, bottom, smoothstep(0.0, -0.3, h));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sunCol * (pow(s, 900.0) * 3.0 + pow(s, 64.0) * 0.35 + pow(s, 6.0) * 0.12 * (1.0 - smoothstep(0.0, 0.5, h)));
        float m = max(dot(d, normalize(moonDir)), 0.0); c += vec3(0.85, 0.9, 1.0) * smoothstep(0.9993, 0.9996, m) * 0.9;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

  // stars
  const sp = []; for (let i = 0; i < 1800; i++) { const v = new THREE.Vector3().randomDirection(); if (v.y < 0.02) v.y = Math.abs(v.y) + 0.02; v.multiplyScalar(8500); sp.push(v.x, v.y, v.z); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: '#FFFFFF', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const stars = new THREE.Points(sg, starMat); stars.frustumCulled = false; stars.renderOrder = -9; scene.add(stars);

  const clouds = createClouds(scene);
  return {
    dome, stars, clouds,
    apply(pal, sunDir, camPos, t) {
      U.top.value.copy(pal.top); U.horizon.value.copy(pal.horizon); U.bottom.value.copy(pal.bottom); U.sunCol.value.copy(pal.sun);
      U.sunDir.value.copy(sunDir); U.moonDir.value.copy(sunDir).negate().setY(Math.abs(sunDir.y) * 0.6 + 0.25).normalize();
      starMat.opacity = pal.stars; stars.visible = pal.stars > 0.02;
      dome.position.copy(camPos); stars.position.copy(camPos);
      clouds.update(pal, t);
    },
  };
}

// ---------- clouds ----------
function cloudAtlas() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S * 2; const ctx = c.getContext('2d');
  const out = ctx.createImageData(S * 2, S * 2);
  for (let v = 0; v < 4; v++) {
    const ox = (v % 2) * S, oy = Math.floor(v / 2) * S;
    // density field from soft blobs
    const dens = new Float32Array(S * S), blobs = [];
    const n = 10 + v * 3;
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = Math.random() * 0.24; blobs.push([0.5 + Math.cos(a) * r * 1.2, 0.56 + Math.sin(a) * r * 0.55 - Math.random() * 0.1, 0.12 + Math.random() * 0.16]); }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let d = 0; const px = x / S, py = y / S;
      for (const [bx, by, br] of blobs) { const q = ((px - bx) ** 2 + (py - by) ** 2) / (br * br); if (q < 1) d += (1 - q) * (1 - q); }
      d *= 1 - Math.max(0, (py - 0.66) * 4); // flatter bottoms
      const nz = (Math.sin(px * 41 + v) * Math.sin(py * 37 - v) + Math.sin(px * 97) * Math.sin(py * 89) * 0.5) * 0.08;
      dens[y * S + x] = Math.max(0, d + nz * Math.min(1, d * 3));
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const d = dens[y * S + x], up = dens[Math.max(0, y - 6) * S + x];
      const a = Math.min(1, d * 1.6);
      const light = Math.min(1, Math.max(0, 0.95 - (up - d) * 2.2 - (y / S) * 0.55 + (1 - Math.min(1, d * 2)) * 0.35));
      const o = ((oy + y) * S * 2 + ox + x) * 4; out.data[o] = 255; out.data[o + 1] = Math.round(light * 255); out.data[o + 2] = 255; out.data[o + 3] = Math.round(Math.pow(a, 1.2) * 255);
    }
  }
  ctx.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t;
}
function createClouds(scene) {
  const puffs = [];
  const rnd = Math.random;
  for (let i = 0; i < 42; i++) {
    const cx = (rnd() - 0.5) * 2600, cz = (rnd() - 0.5) * 2600, base = 150 + rnd() * 75, L = 48 + rnd() * 85, W = 24 + rnd() * 32, n = 8 + Math.floor(rnd() * 8);
    for (let k = 0; k < n; k++) {
      const u = (rnd() - 0.5) * 2, mid = 1 - Math.abs(u);
      const s = (26 + rnd() * 28) * (0.6 + mid * 0.7);
      const y = base + rnd() * 14 * mid + s * 0.22;
      puffs.push({ cx, ox: u * L, y, z: cz + (rnd() - 0.5) * W * 2, s, shade: 0.55 + (y - base) / 40, tex: Math.floor(rnd() * 4), flip: rnd() > 0.5 ? -1 : 1 });
    }
  }
  const n = puffs.length;
  const geo = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 0.62);
  geo.index = q.index; geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv);
  const iPos = new Float32Array(n * 3), iOff = new Float32Array(n), iScale = new Float32Array(n * 2), iShade = new Float32Array(n), iTex = new Float32Array(n);
  puffs.forEach((p, i) => { iPos.set([p.cx, p.y, p.z], i * 3); iOff[i] = p.ox; iScale.set([p.s * p.flip, p.s], i * 2); iShade[i] = Math.min(1, p.shade); iTex[i] = p.tex; });
  geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(iPos, 3)); geo.setAttribute('iOff', new THREE.InstancedBufferAttribute(iOff, 1));
  geo.setAttribute('iScale', new THREE.InstancedBufferAttribute(iScale, 2));
  geo.setAttribute('iShade', new THREE.InstancedBufferAttribute(iShade, 1)); geo.setAttribute('iTex', new THREE.InstancedBufferAttribute(iTex, 1));
  geo.instanceCount = n;
  const U = { map: { value: cloudAtlas() }, wind: { value: 0 }, lit: { value: new THREE.Color('#fff') }, shade: { value: new THREE.Color('#B7C6D8') }, clearC: { value: new THREE.Vector2() }, clearR: { value: 0 }, opacity: { value: 0.9 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 iPos; attribute float iOff; attribute vec2 iScale; attribute float iShade; attribute float iTex; uniform float wind; uniform vec2 clearC; uniform float clearR;
      varying vec2 vUv; varying float vShade; varying float vTex; varying float vFade;
      void main(){ vec3 wp = iPos; wp.x = mod(wp.x + wind + 1300.0, 2600.0) - 1300.0 + iOff;
        vec4 mv = viewMatrix * vec4(wp, 1.0); mv.xy += position.xy * iScale;
        gl_Position = projectionMatrix * mv; vUv = vec2(iScale.x < 0.0 ? 1.0 - uv.x : uv.x, uv.y); vShade = iShade; vTex = iTex;
        float d = length(mv.xyz); vFade = smoothstep(55.0, 175.0, d) * (1.0 - smoothstep(1800.0, 3100.0, d)) * smoothstep(clearR, clearR + 120.0, length(wp.xz - clearC)); }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 lit, shade; uniform float opacity; varying vec2 vUv; varying float vShade; varying float vTex; varying float vFade;
      void main(){ float idx = floor(vTex + 0.5); vec2 tile = vec2(mod(idx, 2.0), 1.0 - floor(idx * 0.5));
        vec2 uv = clamp(vUv, 0.02, 0.98) * 0.5 + tile * 0.5; vec4 tx = texture2D(map, uv);
        float l = clamp(tx.g * (0.55 + 0.45 * vShade) + 0.1, 0.0, 1.0); vec3 c = mix(shade, lit, l);
        float a = tx.a * vFade * opacity; if (a < 0.02) discard; gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh);
  return {
    mesh, U,
    update(pal, t) { U.wind.value = t * 2.2; U.lit.value.copy(pal.cloudLit); U.shade.value.copy(pal.cloudShade); },
    setClear(x, z, r) { U.clearC.value.set(x, z); U.clearR.value = r; },
  };
}
