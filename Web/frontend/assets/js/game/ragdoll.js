// Simplified ragdoll for the procedural characters (own code, no physics library).
// The body is a rigid inverted pendulum pivoting at the feet: gravity tips it over once a push gives it enough angular
// speed, it bounces when it hits the ground, slides with friction and comes to rest. Every joint (head, spine, both
// shoulders/elbows, both hips/knees) is a spring-damper with joint-angle limits that lags behind the body's angular
// acceleration, so limbs fling, flop and bounce on their own. Then a three-stage get-up (push up / kneel / stand).
// A weak push only staggers: a restoring torque brings the body back upright.
import * as THREE from 'three';

const G = 10.5;                 // g / pendulum length (1/s²)
const JOINTS = {                // pose key: [min, max] joint limits (radians)
  hx: [-0.9, 0.8], hz: [-0.55, 0.55], sx: [-0.5, 0.75], sz: [-0.3, 0.3],
  lax: [-3.0, 1.2], laz: [-0.2, 2.8], le: [-2.4, 0], rax: [-3.0, 1.2], raz: [-0.2, 2.8], re: [-2.4, 0],
  ltx: [-1.9, 0.6], ltz: [-0.1, 0.8], lk: [0, 2.3], rtx: [-1.9, 0.6], rtz: [-0.1, 0.8], rk: [0, 2.3],
};
const KEYS = Object.keys(JOINTS);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => k * k * (3 - 2 * k);
const qTip = new THREE.Quaternion(), axis = new THREE.Vector3();

export function createRagdoll() {
  const j = Object.fromEntries(KEYS.map(k => [k, { x: 0, v: 0 }]));
  const rd = {
    phase: null, th: 0, w: 0, lx: 0, lz: 1, T: 0, vx: 0, vz: 0, lie: 1.5, seed: Math.random() * 10, onUp: null, env: null, from: null,
    get active() { return !!this.phase; },
    get down() { return this.phase === 'fall' || this.phase === 'lie' || this.phase === 'getup'; },
  };
  /** Push in world direction (dx,dz) with strength (≈ m/s of the impact). ≥ 5.5 knocks down, less staggers. */
  rd.knock = (root, dx, dz, strength, { env = null, onUp = null } = {}) => {
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const ry = root.rotation.y, c = Math.cos(ry), s = Math.sin(ry);
    rd.lx = dx * c - dz * s; rd.lz = dx * s + dz * c;       // push direction in the character's local frame
    const fall = strength >= 5.5;
    if (rd.down && rd.phase !== 'getup') { rd.w += strength * 0.08; rd.vx += dx * strength * 0.25; rd.vz += dz * strength * 0.25; return; }
    rd.phase = fall ? 'fall' : 'stagger'; rd.T = 0; rd.env = env; rd.onUp = onUp;
    rd.th = Math.max(0, rd.th); rd.w = fall ? 0.6 + strength * 0.22 : strength * 0.28;
    rd.vx = dx * strength * (fall ? 0.28 : 0.2); rd.vz = dz * strength * (fall ? 0.28 : 0.2);
    rd.lie = 1.3 + Math.random() * 0.9;
    for (const k of KEYS) j[k].v += (Math.random() - 0.5) * strength * 0.8; // impact jolt
    j.hx.v -= rd.lz * strength * 1.4;                                       // whiplash against the push
  };
  const targets = (cur, t) => {
    const f = rd.lz, side = Math.abs(rd.lx), o = {};
    if (rd.phase === 'fall' || rd.phase === 'stagger') {
      const k = rd.phase === 'fall' ? 1 : 0.55;
      o.laz = o.raz = (1.3 + side * 0.7) * k; o.lax = o.rax = (f > 0 ? -1.4 : -0.9) * k; o.le = o.re = -0.5 * k;
      o.ltx = o.rtx = (f < 0 ? -0.55 : 0.15) * k; o.lk = o.rk = 0.45 * k; o.hx = -f * 0.45; o.sx = f * 0.25 * k; o.hz = rd.lx * 0.3;
      o.ltz = o.rtz = 0.15 * k;
    } else if (rd.phase === 'lie') {
      const d = Math.sin(t * 2.3 + rd.seed);
      o.laz = 1.25; o.raz = 1.05; o.lax = 0.1; o.rax = -0.25; o.le = -0.35; o.re = -0.15;
      o.ltz = 0.28; o.rtz = 0.12; o.ltx = 0.05; o.rtx = -0.25; o.lk = 0.15; o.rk = 0.55;
      o.hx = 0.08; o.hz = 0.25 + d * 0.12; o.sx = 0; o.sz = d * 0.04;
    }
    return o;
  };
  /** Advance the simulation and write the pose into `cur`; returns true while the ragdoll drives the character. */
  rd.step = (dt, cur, t, root) => {
    if (!rd.phase) return false;
    rd.T += dt;
    const prevW = rd.w;
    if (rd.phase === 'fall') {
      rd.w += G * Math.sin(Math.max(0.05, rd.th)) * dt; rd.th += rd.w * dt;
      if (rd.th >= Math.PI / 2) {
        rd.th = Math.PI / 2;
        if (rd.w > 1.6) { rd.w = -rd.w * 0.3; rd.env?.thump?.(Math.min(1, prevW / 7)); for (const k of KEYS) j[k].v += (Math.random() - 0.4) * prevW * 2.2; }
        else { rd.w = 0; rd.phase = 'lie'; rd.T = 0; }
      }
    } else if (rd.phase === 'stagger') {
      rd.w += (G * Math.sin(rd.th) - 60 * rd.th - 7 * rd.w) * dt; rd.th += rd.w * dt;
      if (rd.T > 0.9 && Math.abs(rd.th) < 0.03 && Math.abs(rd.w) < 0.3) { rd.phase = null; rd.th = 0; rd.w = 0; settle(); rd.onUp?.('stagger'); return false; }
    } else if (rd.phase === 'lie') {
      if (rd.T > rd.lie) { rd.phase = 'getup'; rd.T = 0; rd.from = { ...Object.fromEntries(KEYS.map(k => [k, j[k].x])) }; }
    }
    const alpha = (rd.w - prevW) / Math.max(dt, 1e-3);
    // body slides along the ground with friction (more once it is lying)
    if (rd.phase !== 'getup') {
      const fr = Math.exp(-(rd.phase === 'lie' ? 9 : rd.phase === 'stagger' ? 5 : 2.6) * dt); rd.vx *= fr; rd.vz *= fr;
      if (root && (Math.abs(rd.vx) + Math.abs(rd.vz) > 0.01)) {
        let nx = root.position.x + rd.vx * dt, nz = root.position.z + rd.vz * dt;
        if (rd.env?.collide) [nx, nz] = rd.env.collide(nx, nz, 0.35, root.position.y);
        root.position.x = nx; root.position.z = nz;
        if (rd.env?.ground) { const g = rd.env.ground(nx, nz, root.position.y + 0.6); if (g != null) root.position.y = g + 0.08; }
      }
    }
    if (rd.phase === 'getup') return getup(dt, cur, t);
    // joints: spring-damper towards a limp target, pushed by the body's angular acceleration, clamped to limits
    const tg = targets(cur, t), loose = rd.phase === 'lie' ? 26 : rd.phase === 'fall' ? 34 : 48;
    for (const k of KEYS) {
      const q = j[k], [lo, hi] = JOINTS[k], goal = tg[k] ?? 0;
      const coupling = (k === 'hx' || k === 'sx') ? -rd.lz * 0.05 : (k === 'lax' || k === 'rax') ? rd.lz * 0.06 : (k === 'ltx' || k === 'rtx') ? rd.lz * 0.04 : (k === 'laz' || k === 'raz') ? 0.05 : 0;
      q.v += (loose * (goal - q.x) - 2 * Math.sqrt(loose) * 0.45 * q.v + coupling * alpha) * dt;
      q.x += q.v * dt;
      if (q.x < lo) { q.x = lo; q.v = -q.v * 0.3; } else if (q.x > hi) { q.x = hi; q.v = -q.v * 0.3; }
      cur[k] = q.x;
    }
    cur.y = Math.sin(clamp(rd.th, 0, Math.PI / 2)) * 0.17; cur.bx = cur.by = cur.bz = 0; cur.sy = 0; cur.ray = cur.lay = 0; cur.sq = 1;
    return true;
  };
  function settle() { for (const k of KEYS) { j[k].x = 0; j[k].v = 0; } }
  // three stages: (1) push up on the arms / sit up, (2) kneel on one knee, (3) stand and straighten
  function getup(dt, cur, t) {
    const T = rd.T, back = rd.lz < 0;
    const s1 = ease(clamp(T / 0.75, 0, 1)), s2 = ease(clamp((T - 0.75) / 0.7, 0, 1)), s3 = ease(clamp((T - 1.45) / 0.65, 0, 1));
    rd.th = Math.PI / 2 - s1 * (Math.PI / 2 - 1.15) - s2 * (1.15 - 0.42) - s3 * 0.42;
    const P = {};
    // stage 1
    if (back) { P.sx = 0.65; P.lax = P.rax = 0.55; P.le = P.re = -0.2; P.laz = P.raz = 0.35; P.hx = 0.35; }
    else { P.sx = -0.25; P.lax = P.rax = -1.45; P.le = P.re = -0.4 - (1 - s1) * 1.2; P.laz = P.raz = 0.25; P.hx = -0.35; }
    P.ltx = P.rtx = -1.1; P.lk = P.rk = 1.5; P.ltz = P.rtz = 0.1; P.hz = 0; P.sz = 0;
    // stage 2: one-knee kneel, hand on the knee
    const K = { sx: 0.3, hx: 0.15, ltx: -1.45, lk: 1.5, rtx: 0.3, rk: 1.85, lax: -0.6, le: -0.9, laz: 0.2, rax: -0.8, re: -0.35, raz: 0.15, ltz: 0, rtz: 0, hz: 0, sz: 0 };
    const S = { sx: 0, hx: -0.05, ltx: 0, lk: 0, rtx: 0, rk: 0, lax: 0, le: -0.12, laz: 0.09, rax: 0, re: -0.12, raz: 0.09, ltz: 0, rtz: 0, hz: 0, sz: 0 };
    for (const k of KEYS) {
      const a0 = rd.from[k], a1 = P[k] ?? 0, a2 = K[k] ?? 0, a3 = S[k] ?? 0;
      let v = a0 + (a1 - a0) * s1; v += (a2 - v) * s2; v += (a3 - v) * s3;
      cur[k] = clamp(v, JOINTS[k][0], JOINTS[k][1]); j[k].x = cur[k]; j[k].v = 0;
    }
    const kneelDrop = Math.sin(s2 * Math.PI * 0.5) * (1 - s3) * 0.42;
    cur.y = Math.sin(clamp(rd.th, 0, Math.PI / 2)) * 0.17 - kneelDrop; cur.bx = cur.by = cur.bz = 0; cur.sy = 0; cur.ray = cur.lay = 0; cur.sq = 1;
    if (T >= 2.1) { rd.phase = null; rd.th = 0; rd.w = 0; settle(); rd.onUp?.('fall'); return false; }
    return true;
  }
  /** Tilt the body group by the pendulum angle around the axis perpendicular to the push (after the pose is applied). */
  rd.orient = (body) => {
    if (!rd.phase || Math.abs(rd.th) < 1e-4) return;
    axis.set(rd.lz, 0, -rd.lx).normalize(); qTip.setFromAxisAngle(axis, rd.th); body.quaternion.premultiply(qTip);
  };
  return rd;
}

/** A punch overlay (0.5 s): wind-up with hip and shoulder turn, the strike with the shoulder driving through and the
 *  elbow snapping straight, then follow-through and recovery. side = +1 / -1 picks the arm. */
export function strikePose(cur, T, side) {
  const D = 0.5; if (T >= D) return false;
  const wind = ease(clamp(T / 0.13, 0, 1)), hit = ease(clamp((T - 0.11) / 0.09, 0, 1)), back = ease(clamp((T - 0.26) / 0.24, 0, 1));
  const amt = (1 - back), k = Math.min(1, T * 14) * amt;
  const R = side > 0, A = R ? 'r' : 'l', O = R ? 'l' : 'r';
  const turn = 0.42 * wind - 0.95 * hit;            // spine: cock back, then drive through
  const set = (key, v) => { cur[key] = cur[key] + (v - cur[key]) * k; };
  set('sy', turn * side); set('by', (0.18 * wind - 0.38 * hit) * side); set('bx', 0.06 + hit * 0.1); set('hy', -turn * side * 0.55); set('hx', 0.06);
  set(`${A}ax`, -1.25 - hit * 0.32); set(`${A}e`, -2.05 + hit * 1.98); set(`${A}az`, 0.18 - hit * 0.42); set(`${A}ay`, hit * 0.15);
  set(`${O}ax`, -1.2); set(`${O}e`, -2.15); set(`${O}az`, -0.12);   // guard hand stays up by the face
  set(R ? 'rtx' : 'ltx', -0.32); set(R ? 'ltx' : 'rtx', 0.28); set('lk', 0.28); set('rk', 0.28); set('y', cur.y - 0.05);
  return true;
}
