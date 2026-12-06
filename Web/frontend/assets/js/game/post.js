// Post-processing: MSAA scene render → bloom (night lights, portals, sun glints) → colour grade + vignette → output.
// Quality levels: 'low' renders straight to screen; 'medium' grade only; 'high' adds bloom.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const Grade = {
  uniforms: { tDiffuse: { value: null }, vig: { value: 0.32 }, sat: { value: 1.08 }, warm: { value: 0.0 }, lift: { value: new THREE.Color(0, 0, 0) }, flash: { value: 0 }, t: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vig, sat, warm, flash, t; uniform vec3 lift; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); c.rgb = mix(vec3(l), c.rgb, sat);
      c.rgb += vec3(0.035, 0.012, -0.025) * warm; c.rgb += lift;
      vec2 p = vUv - 0.5; float v = 1.0 - dot(p, p) * vig * 2.4; c.rgb *= clamp(v, 0.0, 1.0);
      c.rgb = mix(c.rgb, vec3(1.0), flash);
      float n = fract(sin(dot(vUv * 913.0 + t, vec2(12.9898, 78.233))) * 43758.5453); c.rgb += (n - 0.5) * 0.012;
      gl_FragColor = c; }`,
};

const Sanitize = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0);
      gl_FragColor = vec4(clamp(c.rgb, 0.0, 48.0), 1.0); }`,
};

export function createPost(renderer, scene, camera) {
  const size = renderer.getSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 0 });
  const composer = new EffectComposer(renderer, rt);
  const pass = new RenderPass(scene, camera); composer.addPass(pass);
  // Bloom blurs every pixel into its neighbours, so a single NaN/Inf pixel from any shader would blank the whole frame.
  composer.addPass(new ShaderPass(Sanitize));
  const bw = Math.max(128, Math.floor(size.x / 4)), bh = Math.max(128, Math.floor(size.y / 4));
  const bloom = new UnrealBloomPass(new THREE.Vector2(bw, bh), 0.35, 0.55, 0.82); composer.addPass(bloom);
  const grade = new ShaderPass(Grade); composer.addPass(grade);
  composer.addPass(new OutputPass());
  let quality = 'high';
  return {
    composer, bloom, grade,
    get quality() { return quality; },
    setQuality(q) { quality = q; bloom.enabled = q === 'high'; },
    setSize(w, h) { composer.setSize(w, h); bloom.resolution.set(Math.max(128, Math.floor(w / 4)), Math.max(128, Math.floor(h / 4))); },
    render(sc, cam, dt) {
      if (quality === 'low') { renderer.render(sc, cam); return; }
      pass.scene = sc; pass.camera = cam; grade.uniforms.t.value += dt || 0.016; composer.render(dt);
    },
  };
}
