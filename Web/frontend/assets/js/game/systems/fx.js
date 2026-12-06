// Portal travel burst: a spiral of light sucks the player in (shockwave ring, FOV kick), and a second
// ring + spark fountain pops them out at the destination portal. Plus the waterfall animation.
import * as THREE from 'three';
import * as K from './kit.js';

export function createFx(core, game) {
  const sparks = K.particles(core.scene, { n: 1400, size: 0.55, drag: 1.4, gravity: -1 });
  const cols = ['#7EE04A', '#B07BE0', '#5AC8FF', '#FFFFFF'].map(c => new THREE.Color(c));
  const rings = [];
  const ringGeo = new THREE.RingGeometry(0.9, 1, 64);
  function ring(x, y, z, color, vertical, grow = 14, life = 0.7) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(x, y, z); if (!vertical) m.rotation.x = -Math.PI / 2; else m.lookAt(core.camera.position); core.scene.add(m); rings.push({ m, t: 0, grow, life }); }
  core.addPortalHook((phase, s, p) => {
    if (phase === 'out') {
      core.fovKick(28); core.shake(0.25);
      for (let i = 0; i < 160; i++) { const a = i / 160 * Math.PI * 8, r = 3.5 - i / 160 * 3; sparks.emit(p.x + Math.cos(a) * r, p.y + 0.2 + i / 160 * 3.2, p.z + Math.sin(a) * r, -Math.cos(a) * 3 - Math.sin(a) * 4, 2.5, -Math.sin(a) * 3 + Math.cos(a) * 4, 0.7, cols[i % 4]); }
      ring(p.x, p.y + 0.15, p.z, '#7EE04A', false, 18); ring(p.x, p.y + 1.2, p.z, '#B07BE0', true, 8, 0.45);
    } else {
      const y = (core.gen.groundAt(p.x, p.z) ?? 0);
      setTimeout(() => { ring(p.x, y + 0.15, p.z, '#5AC8FF', false, 22, 0.9); ring(p.x, y + 1.3, p.z, '#FFFFFF', true, 6, 0.35); core.shake(0.45);
        for (let i = 0; i < 220; i++) { const v = new THREE.Vector3().randomDirection(); v.y = Math.abs(v.y) * 1.4; v.multiplyScalar(K.rnd(4, 11)); sparks.emit(p.x, y + 1, p.z, v.x, v.y, v.z, K.rnd(0.5, 1.2), cols[i % 4]); } }, 40);
    }
  });
  // waterfall: animate the sheet, foam, mist and the rainbow (day only)
  const falls = core.gen.extra?.falls;
  core.addSystem({ update(dt, t) {
    sparks.update(dt);
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const k = r.t / r.life; r.m.scale.setScalar(0.5 + k * r.grow); r.m.material.opacity = Math.max(0, 0.9 * (1 - k)); if (k >= 1) { core.scene.remove(r.m); r.m.material.dispose(); rings.splice(i, 1); } }
    if (falls) {
      if (falls.u) { falls.u.t.value = t; if (falls.u.day) falls.u.day.value = 1 - core.nightK * 0.7; }
      if (Array.isArray(falls.foam)) falls.foam.forEach((f, i) => { const s = 1 + Math.sin(t * 5 + i * 1.7) * 0.12; f.scale.set(s * 1.1, 0.7 + Math.sin(t * 7 + i * 2.3) * 0.25, s); });
      const fd = Math.hypot(core.st.x - falls.x, core.st.z - falls.z);
      if (falls.mist?.geometry && fd < 220) { const a = falls.mist.geometry.attributes.position, seed = falls.mseed, cx = falls.x, cz = falls.z + 1.6; for (let i = 0; i < a.count; i++) { const k = (seed[i] + t * 0.22) % 1; a.setXYZ(i, cx + Math.sin(seed[i] * 50) * (1.5 + k * 6), 0.2 + k * 7, cz + Math.cos(seed[i] * 71) * (1 + k * 3.5)); } a.needsUpdate = true; falls.mist.material.opacity = 0.32 + Math.sin(t) * 0.06; }
      if (falls.rainbow) falls.rainbow.visible = core.nightK < 0.4 && core.sunDir.y > 0.1;
    }
  } });
  return { ring, sparks, fallsDist: () => falls ? Math.hypot(core.st.x - falls.x, core.st.z - falls.z) : 9999 };
}
