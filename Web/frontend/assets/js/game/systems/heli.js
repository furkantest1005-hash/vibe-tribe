// Flyable helicopters parked on every helipad (F to board), plus sky life: fighter-jet passes with
// afterburners, contrails and a sonic boom, and airliners cruising high with long contrails.
import * as THREE from 'three';
import { M, G, mesh, boxB, cyl, mergeRigid, addShell } from '../toon.js';
import * as K from './kit.js';

export { makeHeli };
function makeHeli(color = '#E2574C') {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const D = '#2E3440', W = '#F4F1EA', MT = '#7A8490', YL = '#F2C06B';
  const glass = M('#86CBE6', { emissive: '#1D5B8A', emissiveIntensity: 0.16 });
  const darkGlass = M('#2B485E', { emissive: '#14324A', emissiveIntensity: 0.1 });

  // ---- landing skids (ground contact y = 0)
  for (const s of [-1, 1]) {
    const sx = s * 1.15;
    body.add(
      mesh(G.cyl(0.065, 0.065, 3.8, 8), D, sx, 0.07, 0.3, { rx: Math.PI / 2 }),
      mesh(G.cyl(0.06, 0.06, 0.72, 8), D, sx, 0.25, 2.45, { rx: Math.PI / 2 - 0.52 }),
      mesh(G.sph(0.07, 0), YL, sx, 0.42, 2.76, { noOutline: true }),
      mesh(G.sph(0.07, 0), D, sx, 0.07, -1.6, { noOutline: true }),
      // boarding step bar
      boxB(0.14, 0.05, 1.35, MT, s * 1.25, 0.44, 0.55),
    );
    for (const z of [-0.65, 1.35]) {
      body.add(mesh(G.cyl(0.05, 0.05, 0.96, 6), MT, s * 0.96, 0.5, z, { rz: s * 0.36 }));
      body.add(mesh(G.cyl(0.07, 0.07, 0.18, 6), D, sx, 0.11, z, { noOutline: true }));
    }
  }

  // ---- lower belly & sponson fairings
  body.add(
    boxB(1.75, 0.42, 3.3, D, 0, 0.84, 0.25),
    mesh(G.box(1.55, 0.34, 1.1), color, 0, 1.08, 2.15, { rx: -0.22 }),
    // front searchlight under chin
    mesh(G.cyl(0.16, 0.2, 0.24, 10), D, 0, 0.96, 2.66, { rx: Math.PI / 2 }),
    mesh(G.sph(0.13, 1), M('#FFF2B8', { emissive: '#FFE490', emissiveIntensity: 0.7 }), 0, 0.96, 2.78, { s: [1, 1, 0.4], noOutline: true }),
  );
  for (const s of [-1, 1]) {
    body.add(
      boxB(0.32, 0.36, 1.7, W, s * 0.96, 0.98, 0.15),
      mesh(G.sph(0.18, 1), color, s * 0.96, 1.16, 1.0, { s: [0.85, 0.95, 1.1], noOutline: true }),
    );
  }

  // ---- main cabin hull (sculpted nose + doors + recessed cockpit glass, zero z-fighting)
  body.add(
    boxB(1.94, 1.35, 2.55, color, 0, 1.24, -0.05),
    boxB(1.98, 0.16, 2.62, W, 0, 1.48, -0.04, { noOutline: true }), // side accent stripe
    // cabin roof & cockpit brow
    boxB(1.76, 0.32, 2.4, color, 0, 2.54, 0.08),
    mesh(G.box(1.68, 0.3, 1.15), color, 0, 2.42, 1.55, { rx: 0.34 }),
    // sculpted lower nose hood (sits below windshield, doesn't overlap glass)
    mesh(G.box(1.66, 0.62, 1.25), color, 0, 1.5, 1.75, { rx: 0.18 }),
    mesh(G.sph(0.84, 2), color, 0, 1.46, 2.25, { s: [0.98, 0.66, 0.92] }),
    // nose pitot tube & lower wire-strike cutter + chin FLIR sensor turret
    mesh(G.cyl(0.02, 0.02, 0.45, MT, 0, 1.42, 3.05, { rx: Math.PI / 2, noOutline: true })),
    mesh(G.box(0.04, 0.32, 0.22), D, 0, 0.82, 2.38, { rx: 0.4, noOutline: true }), // lower wire cutter
    mesh(G.sph(0.19, 1), D, 0, 0.84, 2.02), // chin FLIR camera ball
    mesh(G.sph(0.07, 0), M('#7EE8FF', { emissive: '#38B8E0', emissiveIntensity: 0.65 }), 0, 0.84, 2.18, { noOutline: true }),
    // cockpit dashboard + MFD screens + pilot seats + collective/cyclic sticks
    boxB(1.36, 0.28, 0.55, D, 0, 1.68, 1.55, { noOutline: true }),
    mesh(G.box(0.96, 0.14, 0.05), M('#7EE8FF', { emissive: '#38B8E0', emissiveIntensity: 0.7 }), 0, 1.85, 1.5, { rx: -0.25, noOutline: true }),
    boxB(0.42, 0.62, 0.35, D, -0.38, 1.65, 0.85, { noOutline: true }),
    boxB(0.42, 0.62, 0.35, D, 0.38, 1.65, 0.85, { noOutline: true }),
    boxB(0.04, 0.32, 0.04, D, -0.38, 1.62, 1.24, { rx: 0.18, noOutline: true }),
    boxB(0.04, 0.32, 0.04, D, 0.38, 1.62, 1.24, { rx: 0.18, noOutline: true }),
    // starboard rescue hoist winch drum & cable hook + upper wire-strike cutter
    boxB(0.32, 0.22, 0.38, MT, 1.06, 2.48, 0.35),
    mesh(G.cyl(0.14, 0.14, 0.28, 8), YL, 1.24, 2.48, 0.35, { rz: Math.PI / 2, noOutline: true }),
    mesh(G.box(0.04, 0.38, 0.26), D, 0, 2.78, 1.65, { rx: -0.4, noOutline: true }),
    // wrap-around cockpit windshield + center mullion + side pillars
    mesh(G.box(1.52, 0.72, 0.08), glass, 0, 2.08, 1.98, { rx: -0.58, noOutline: true }),
    mesh(G.box(0.07, 0.76, 0.11), D, 0, 2.08, 2.0, { rx: -0.58, noOutline: true }),
    mesh(G.box(0.09, 0.76, 0.11), D, -0.78, 2.08, 1.96, { rx: -0.58, noOutline: true }),
    mesh(G.box(0.09, 0.76, 0.11), D, 0.78, 2.08, 1.96, { rx: -0.58, noOutline: true }),
    // overhead tinted cockpit skylight panels
    mesh(G.box(0.62, 0.05, 0.62), darkGlass, -0.38, 2.74, 1.18, { rx: 0.15, noOutline: true }),
    mesh(G.box(0.62, 0.05, 0.62), darkGlass, 0.38, 2.74, 1.18, { rx: 0.15, noOutline: true }),
  );
  for (const s of [-1, 1]) {
    body.add(
      // forward cockpit side window + sliding cabin door window + trim + handle
      mesh(G.box(0.06, 0.56, 0.72), glass, s * 0.96, 2.1, 1.38, { ry: s * -0.14, noOutline: true }),
      mesh(G.box(0.06, 0.58, 1.12), glass, s * 0.99, 2.1, 0.25, { noOutline: true }),
      boxB(0.05, 0.7, 0.06, D, s * 0.99, 1.76, 0.84, { noOutline: true }),
      boxB(0.05, 0.7, 0.06, D, s * 0.99, 1.76, -0.34, { noOutline: true }),
      boxB(0.05, 0.06, 1.24, D, s * 0.99, 1.75, 0.25, { noOutline: true }),
      boxB(0.05, 0.06, 1.24, D, s * 0.99, 2.42, 0.25, { noOutline: true }),
      // rear quarter window
      mesh(G.box(0.06, 0.44, 0.62), glass, s * 0.99, 2.14, -0.78, { noOutline: true }),
      // door handle
      boxB(0.06, 0.06, 0.2, MT, s * 1.0, 1.56, 0.68, { noOutline: true }),
      // port/starboard nav lights
      mesh(G.sph(0.07, 0), M(s < 0 ? '#FF4B40' : '#3BE06A', { emissive: s < 0 ? '#FF3B30' : '#2BD05A', emissiveIntensity: 0.9 }), s * 1.12, 1.2, 0.8, { noOutline: true }),
    );
  }

  // ---- twin-turbine roof cowling, intakes, exhausts & mast
  body.add(
    boxB(1.18, 0.52, 2.5, W, 0, 2.82, -0.2),
    boxB(1.22, 0.14, 2.3, color, 0, 3.04, -0.2, { noOutline: true }),
    mesh(G.cyl(0.46, 0.56, 0.9, 12), W, 0, 3.3, 0.05, { noOutline: true }),
    boxB(0.9, 0.14, 0.5, D, 0, 3.24, -0.85, { noOutline: true }), // cooling grille
    mesh(G.cyl(0.18, 0.22, 0.45, 10), D, 0, 3.48, 0.05), // rotor mast
    mesh(G.cyl(0.32, 0.32, 0.08, 12), MT, 0, 3.55, 0.05, { noOutline: true }), // swashplate
  );
  for (const s of [-1, 1]) {
    body.add(
      // intake scoops
      boxB(0.36, 0.34, 0.55, MT, s * 0.34, 2.94, 1.1),
      boxB(0.26, 0.24, 0.08, D, s * 0.34, 2.99, 1.38, { noOutline: true }),
      // twin exhaust nozzles
      mesh(G.cyl(0.14, 0.18, 0.52, 10), MT, s * 0.34, 3.12, -1.55, { rx: Math.PI / 2 + 0.15 }),
      mesh(G.cyl(0.1, 0.1, 0.06, 10), D, s * 0.34, 3.16, -1.8, { rx: Math.PI / 2 + 0.15, noOutline: true }),
    );
  }

  // ---- tapered tail boom, horizontal stabilizers, vertical fin & antenna
  body.add(
    mesh(G.cyl(0.18, 0.44, 5.2, 12), color, 0, 2.48, -3.75, { rx: Math.PI / 2 - 0.075 }),
    mesh(G.box(0.06, 0.12, 4.4), W, 0, 2.66, -3.6, { rx: -0.075, noOutline: true }), // boom stripe
    mesh(G.cyl(0.015, 0.015, 0.95, 4), D, 0, 3.15, -3.1, { rx: -0.25, noOutline: true }), // whip antenna
    // horizontal stabilizers + endplate fins
    mesh(G.box(2.3, 0.09, 0.62), W, 0, 2.62, -5.25),
    mesh(G.box(0.08, 0.58, 0.64), color, -1.16, 2.66, -5.25),
    mesh(G.box(0.08, 0.58, 0.64), color, 1.16, 2.66, -5.25),
    // swept vertical tail fin + ventral tail skid
    mesh(G.box(0.14, 1.75, 1.05), color, 0, 3.38, -6.12, { rx: -0.28 }),
    mesh(G.box(0.16, 0.32, 0.92), W, 0, 4.05, -6.32, { rx: -0.28, noOutline: true }),
    mesh(G.box(0.1, 0.65, 0.45), color, 0, 2.28, -5.95, { rx: 0.35 }),
    mesh(G.cyl(0.04, 0.04, 0.65, 6), D, 0, 1.98, -5.95, { rx: 0.5, noOutline: true }),
    // tail strobe
    mesh(G.sph(0.06, 0), M('#FFFFFF', { emissive: '#FFFFFF', emissiveIntensity: 0.9 }), 0, 2.74, -6.48, { noOutline: true }),
  );
  mergeRigid(body);
  addShell(body, 0.04);

  // ---- main rotor hub + 4 blades with yellow safety tips
  const rotor = new THREE.Group(); rotor.position.set(0, 3.72, 0.05);
  rotor.add(
    mesh(G.cyl(0.24, 0.28, 0.16, 12), D, 0, 0, 0),
    mesh(G.sph(0.24, 1), W, 0, 0.1, 0, { s: [1, 0.6, 1] }),
  );
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, sa = Math.sin(a), ca = Math.cos(a);
    rotor.add(
      mesh(G.box(0.16, 0.08, 0.55), MT, sa * 0.45, 0, ca * 0.45, { ry: a, noOutline: true }),
      mesh(G.box(0.32, 0.04, 4.95), D, sa * 3.05, 0.01, ca * 3.05, { ry: a, noOutline: true }),
      mesh(G.box(0.33, 0.045, 0.45), YL, sa * 5.3, 0.01, ca * 5.3, { ry: a, noOutline: true }),
    );
  }
  mergeRigid(rotor);
  body.add(rotor);

  const disc = mesh(new THREE.CircleGeometry(5.6, 40), M('#ffffff', { transparent: true, opacity: 0 }), 0, 3.73, 0.05, { rx: -Math.PI / 2, noOutline: true, noShadow: true });
  disc.material = new THREE.MeshBasicMaterial({ color: '#cfd6dd', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  body.add(disc);

  // ---- 4-blade tail rotor with hub & yellow tips
  const tail = new THREE.Group(); tail.position.set(0.2, 3.35, -6.18);
  tail.add(mesh(G.cyl(0.12, 0.12, 0.1, 10), MT, -0.03, 0, 0, { rz: Math.PI / 2, noOutline: true }));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, sa = Math.sin(a), ca = Math.cos(a);
    tail.add(
      mesh(G.box(0.04, 0.68, 0.13), D, 0.02, ca * 0.34, sa * 0.34, { rx: -a, noOutline: true }),
      mesh(G.box(0.045, 0.14, 0.14), YL, 0.02, ca * 0.62, sa * 0.62, { rx: -a, noOutline: true }),
    );
  }
  mergeRigid(tail);
  body.add(tail);

  const beacon = mesh(G.sph(0.11, 0), M('#FF4B40', { glow: true }), 0, 4.35, -6.38, { noOutline: true });
  body.add(beacon);
  g.userData = { body, rotor, tail, disc, beacon };
  return g;
}
function plainMat(c, glow = false) { return glow ? new THREE.MeshBasicMaterial({ color: c, fog: false }) : new THREE.MeshToonMaterial({ color: c, fog: false }); }
function makeJet() {
  const g = new THREE.Group(), grey = plainMat('#7D8A96'), dark = plainMat('#242A34'), accent = plainMat('#E2574C'), glass = plainMat('#4EA8DB'), gold = plainMat('#F2C06B'), white = plainMat('#F4F1EA'), silver = plainMat('#C8D1DB');
  const addM = (geo, mat, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, noOutline = false } = {}) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); if (sx !== 1 || sy !== 1 || sz !== 1) m.scale.set(sx, sy, sz);
    if (noOutline) m.userData.noOutline = true; g.add(m); return m;
  };
  const extrMir = (pts, depth, mir) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(mir ? -x : x, y))); const eg = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); eg.rotateX(Math.PI / 2); return eg; };
  // Fuselage barrel, dorsal avionics spine, stealth LERX strakes, radome nose & pitot
  addM(new THREE.CylinderGeometry(0.55, 0.92, 14.5, 14), grey, 0, 0, 0, { rx: Math.PI / 2 });
  addM(new THREE.BoxGeometry(0.68, 0.34, 8.2), grey, 0, 0.68, -2.1); // dorsal avionics spine
  addM(new THREE.BoxGeometry(2.3, 0.22, 6.2), dark, 0, 0.05, 1.8); // LERX strakes
  addM(new THREE.ConeGeometry(0.56, 4.5, 14), dark, 0, 0, 9.4, { rx: Math.PI / 2 });
  addM(new THREE.CylinderGeometry(0.018, 0.032, 1.35, 6), silver, 0, 0, 12.1, { rx: Math.PI / 2, noOutline: true }); // nose pitot boom
  // Bubble canopy, bow frame, twin ejector seats & glowing green HUD
  addM(new THREE.SphereGeometry(0.64, 14, 10), glass, 0, 0.66, 4.4, { sx: 0.82, sy: 0.65, sz: 2.75 });
  addM(new THREE.BoxGeometry(0.95, 0.14, 0.14), dark, 0, 0.88, 3.9, { noOutline: true }); // canopy bow hoop
  addM(new THREE.BoxGeometry(0.32, 0.45, 0.26), dark, 0, 0.62, 4.1, { noOutline: true }); // ejection seat headrest
  addM(new THREE.BoxGeometry(0.28, 0.22, 0.04), plainMat('#7EE04A', true), 0, 0.85, 5.2, { rx: -0.5, noOutline: true });
  // Centerline drop fuel tank & belly arrestor hook
  addM(new THREE.CylinderGeometry(0.24, 0.24, 4.2, 10), grey, 0, -0.92, -0.4, { rx: Math.PI / 2 });
  addM(new THREE.BoxGeometry(0.08, 0.08, 1.9), dark, 0, -0.78, -6.2, { rx: 0.16, noOutline: true });
  // Symmetrical swept delta wings, horizontal stabilators, canted twin fins, twin turbofans & pylons/missiles
  const wingPts = [[0, 3.2], [7.4, -2.4], [7.4, -3.9], [0, -3.8]];
  const stabPts = [[0, 0.9], [3.1, -0.9], [3.1, -1.7], [0, -1.5]];
  for (const mir of [false, true]) {
    const s = mir ? -1 : 1;
    addM(extrMir(wingPts, 0.14, mir), grey, s * 0.45, -0.05, 0);
    addM(extrMir(stabPts, 0.1, mir), grey, s * 0.65, -0.05, -5.4);
    addM(new THREE.BoxGeometry(0.12, 2.8, 2.6), dark, s * 0.98, 1.4, -5.5, { rz: s * 0.36 }); // canted twin fin
    addM(new THREE.BoxGeometry(0.14, 0.42, 1.8), accent, s * 1.42, 2.48, -5.85, { rz: s * 0.36, noOutline: true }); // fin tip flash
    addM(new THREE.BoxGeometry(0.68, 0.62, 4.6), dark, s * 0.85, -0.15, 2.0); // air intake trunk
    addM(new THREE.BoxGeometry(0.7, 0.64, 0.14), accent, s * 0.85, -0.15, 4.3, { noOutline: true });
    addM(new THREE.CylinderGeometry(0.11, 0.11, 3.1, 8), accent, s * 7.5, -0.05, -3.1, { rx: Math.PI / 2 }); // wingtip rail
    addM(new THREE.BoxGeometry(0.08, 0.32, 0.95), white, s * 4.4, -0.18, -1.7, { noOutline: true }); // weapon pylon
    addM(new THREE.CylinderGeometry(0.12, 0.12, 2.9, 8), white, s * 4.4, -0.38, -1.7, { rx: Math.PI / 2 }); // underwing missile
    addM(new THREE.ConeGeometry(0.12, 0.36, 8), gold, s * 4.4, -0.38, -0.08, { rx: Math.PI / 2, noOutline: true }); // seeker cone
    addM(new THREE.CylinderGeometry(0.45, 0.56, 1.0, 12), dark, s * 0.48, 0, -7.2, { rx: Math.PI / 2 }); // exhaust petals
    addM(new THREE.SphereGeometry(0.12, 6, 4), plainMat(s < 0 ? '#FF4B40' : '#3BE06A', true), s * 7.5, -0.05, -1.5, { noOutline: true }); // wingtip nav
  }
  mergeRigid(g);
  const ab = new THREE.Group(); ab.userData.dynamic = true;
  for (const s of [-0.48, 0.48]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.42, 4.6, 12), new THREE.MeshBasicMaterial({ color: '#FFB648', transparent: true, opacity: 0.88, fog: false, blending: THREE.AdditiveBlending, depthWrite: false }));
    c.rotation.x = -Math.PI / 2; c.position.set(s, 0, -9.8); ab.add(c);
  }
  g.add(ab); g.userData.ab = ab; return g;
}
function makeLiner() {
  const g = new THREE.Group(), w = plainMat('#F4F1EA'), b = plainMat('#3D7FD9'), d = plainMat('#242A34'), m = plainMat('#C8D1DB'), gl = plainMat('#78C7E8');
  const addM = (geo, mat, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, noOutline = false } = {}) => {
    const me = new THREE.Mesh(geo, mat); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); if (sx !== 1 || sy !== 1 || sz !== 1) me.scale.set(sx, sy, sz);
    if (noOutline) me.userData.noOutline = true; g.add(me); return me;
  };
  const extrMir = (pts, depth, mir) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(mir ? -x : x, y))); const eg = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); eg.rotateX(Math.PI / 2); return eg; };
  addM(new THREE.CylinderGeometry(2.15, 2.15, 38, 16), w, 0, 0, 0, { rx: Math.PI / 2 });
  const noseGeo = new THREE.SphereGeometry(2.15, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); noseGeo.rotateX(Math.PI / 2); noseGeo.scale(1, 0.92, 2.2);
  addM(noseGeo, w, 0, 0, 19);
  addM(new THREE.CylinderGeometry(2.15, 0.55, 10, 16), w, 0, 0, -24, { rx: Math.PI / 2 });
  addM(new THREE.CylinderGeometry(0.45, 0.3, 0.9, 10), d, 0, 0.15, -29.2, { rx: Math.PI / 2, noOutline: true }); // APU cone
  addM(new THREE.BoxGeometry(2.7, 0.58, 1.0), gl, 0, 0.92, 21.8, { rx: -0.3, noOutline: true }); // flight deck windows
  addM(new THREE.BoxGeometry(4.32, 0.46, 38), b, 0, -0.35, 0, { noOutline: true });
  addM(new THREE.SphereGeometry(0.65, 8, 6), w, 0, 2.22, 4.5, { sx: 0.9, sy: 0.35, sz: 2.0, noOutline: true }); // SATCOM hump
  for (let i = 0; i < 20; i++) for (const s of [-1, 1]) addM(new THREE.BoxGeometry(0.06, 0.32, 0.3), gl, s * 2.14, 0.42, -16 + i * 1.65, { noOutline: true });
  for (const dz of [16.5, -17.5]) for (const s of [-1, 1]) addM(new THREE.BoxGeometry(0.08, 1.6, 0.8), m, s * 2.14, 0.1, dz, { noOutline: true });
  const wSh = [[0, 4.2], [25, -6.2], [25, -8.5], [0, -4.5]];
  for (const mir of [false, true]) {
    const s = mir ? -1 : 1;
    addM(extrMir(wSh, 0.44, mir), w, s * 1.4, -0.5, 1);
    addM(new THREE.BoxGeometry(0.32, 3.0, 1.9), b, s * 26.4, 1.0, -6.8, { rz: s * -0.22 }); // scimitar winglet
    addM(new THREE.SphereGeometry(0.28, 6, 4), plainMat(s < 0 ? '#FF4B40' : '#3BE06A', true), s * 26.4, 2.2, -6.8, { noOutline: true });
    for (const fx of [5.5, 11.2, 17.5, 21.5]) addM(new THREE.ConeGeometry(0.22, 2.6, 8), m, s * fx, -0.92, -3.5 - fx * 0.22, { rx: -Math.PI / 2, noOutline: true });
    for (const ex of [8.2, 16.0]) {
      addM(new THREE.BoxGeometry(0.36, 1.1, 3.2), m, s * ex, -0.95, 1.0 - ex * 0.25, { noOutline: true }); // engine pylon
      addM(new THREE.CylinderGeometry(1.15, 1.02, 4.8, 12), m, s * ex, -1.65, 1.6 - ex * 0.25, { rx: Math.PI / 2 });
      addM(new THREE.CylinderGeometry(0.95, 0.95, 0.2, 12), d, s * ex, -1.65, 4.0 - ex * 0.25, { rx: Math.PI / 2, noOutline: true });
      addM(new THREE.ConeGeometry(0.28, 0.65, 8), w, s * ex, -1.65, 4.18 - ex * 0.25, { rx: Math.PI / 2, noOutline: true }); // nose spinner
    }
    addM(new THREE.BoxGeometry(8.5, 0.25, 3.3), w, s * 5.2, 0.4, -22.5, { ry: s * -0.32 });
  }
  addM(new THREE.BoxGeometry(0.48, 9.0, 5.6), b, 0, 5.4, -21.5, { rx: -0.25 });
  mergeRigid(g);
  return g;
}
function trail(scene, n, color, size) {
  const pos = new Float32Array(n * 3).fill(-9999), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.55, depthWrite: false, fog: false, map: K.dotTex() })); pts.frustumCulled = false; scene.add(pts);
  let i = 0; return { pts, push(p) { pos.set([p.x, p.y, p.z], (i++ % n) * 3); geo.attributes.position.needsUpdate = true; }, clear() { pos.fill(-9999); geo.attributes.position.needsUpdate = true; } };
}

export function createHeli(core, game) {
  K.style();
  const st = core.st, gen = core.gen, pads = core.gen.extra?.helipads || [];
  const colors = ['#E2574C', '#3D7FD9', '#F2C06B', '#2FA394', '#B07BE0'];
  const helis = pads.map((p, i) => {
    const h = makeHeli(colors[i % colors.length]);
    h.position.set(p.x, p.y, p.z); h.rotation.y = i * 0.7; core.scene.add(h);
    const door = { id: 'heli-' + p.id, kind: 'heli', action: 'heli', heli: i, name: 'HELICOPTER · BOARD (F)', x: p.x, z: p.z, interactR: 5.2, ry: 0, accent: '#F2C06B', y: p.y };
    core.doors.push(door);
    return { obj: h, pad: p, door, idle: true };
  });
  const hBox = new THREE.Box3(), hHit = new THREE.Vector3();
  core.addClick((e, { setRay, ray, mode }) => {
    if (mode !== 'walk' || cur) return false;
    setRay(e);
    for (let i = 0; i < helis.length; i++) {
      const H = helis[i];
      hBox.setFromCenterAndSize(H.obj.position.clone().add(new THREE.Vector3(0, 2, 0)), new THREE.Vector3(6.4, 4.4, 8.2));
      if (ray.ray.intersectBox(hBox, hHit) && Math.hypot(st.x - H.obj.position.x, st.z - H.obj.position.z) < 9.5) {
        board(i); return true;
      }
    }
    return false;
  });
  let cur = null, ctl = null, hud = null; const v = new THREE.Vector3(); let yawV = 0, rotorK = 0, alt = 0;
  const dust = K.particles(core.scene, { n: 600, size: 2.5, color: '#E8DCC8', additive: false, drag: 1.2 });
  function board(i) {
    const H = helis[i]; if (!H || cur) return; cur = H; v.set(0, 0, 0); yawV = 0; rotorK = 0.3; core.setPlayerVisible(false);
    hud = K.el('div', 'sx-hud'); hud.style.cssText = 'left:14px;top:118px'; core.container.append(hud); hud.alt = K.meter(hud, 'ALT'); hud.spd = K.meter(hud, 'SPEED');
    hud.keys = K.keysBar(core.container, [['W/S', 'forward / back'], ['A/D', 'turn'], ['Q/E', 'strafe'], ['Space', 'climb'], ['C', 'descend'], ['Shift', 'fast'], ['F', 'land & get out'], ['drag', 'look']]);
    ctl = { world: true, get camera() { return core.persp; }, update: fly, ambience: () => ({ rotor: rotorK, height: Math.max(0, cur.obj.position.y), shore: 30, coast: 30 }), exit: leave, esc() { tryLand(true); } };
    core.enterExt(ctl); st.yaw = cur.obj.rotation.y + Math.PI; st.pitch = 0.25; st.dist = 16; game.audio.sfx.thrust(); game.unlock?.('heli');
  }
  function tryLand(force = false) {
    if (!cur) return; const o = cur.obj, g = gen.groundAt(o.position.x, o.position.z, o.position.y + 1);
    if (!force && (g == null || o.position.y - g > 1.2 || v.length() > 3)) { K.alert(core.container, g == null ? 'FIND SOLID GROUND TO LAND (NOT WATER)' : 'DESCEND (C) AND SLOW DOWN TO LAND', 'info', 2); return; }
    if (force && g == null) { K.alert(core.container, 'Can\'t get out over the water', 'info', 1.6); return; }
    core.exitExt();
  }
  function leave() {
    const o = cur.obj; const a = o.rotation.y; st.x = o.position.x + Math.cos(a) * 2.6; st.z = o.position.z - Math.sin(a) * 2.6; st.y = gen.groundAt(st.x, st.z, o.position.y + 2) ?? o.position.y; st.face = a; core.setPlayerVisible(true);
    o.rotation.x = o.rotation.z = 0; cur.parked = true; cur = null; hud?.keys?.remove(); hud?.remove(); hud = null; ctl = null; rotorK = 0;
  }
  function fly(dt, t) {
    const k = core.keys, o = cur.obj, fast = k.has('shift');
    rotorK = K.damp(rotorK, 1, 1.5, dt);
    const fwd = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) - core.stick.y, side = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0), turn = (k.has('a') || k.has('arrowleft') ? 1 : 0) - (k.has('d') || k.has('arrowright') ? 1 : 0) - core.stick.x, lift = (k.has(' ') ? 1 : 0) - (k.has('c') ? 1 : 0);
    yawV = K.damp(yawV, turn * 1.4, 3, dt); o.rotation.y += yawV * dt;
    const a = o.rotation.y, top = fast ? 38 : 22, acc = new THREE.Vector3(Math.sin(a) * fwd * top + Math.cos(a) * side * top * 0.6, lift * 9, Math.cos(a) * fwd * top - Math.sin(a) * side * top * 0.6);
    v.x = K.damp(v.x, acc.x, 1.1, dt); v.z = K.damp(v.z, acc.z, 1.1, dt); v.y = K.damp(v.y, acc.y, 2.2, dt);
    o.position.addScaledVector(v, dt);
    const g = gen.groundAt(o.position.x, o.position.z, o.position.y + 1); const floor = (g ?? core.WATER_Y + 0.5);
    if (o.position.y < floor) { o.position.y = floor; v.y = Math.max(0, v.y); if (g == null) { v.x *= 0.9; v.z *= 0.9; } }
    o.position.y = Math.min(o.position.y, 320); const R = Math.hypot(o.position.x + 40, o.position.z + 60); if (R > 1100) { o.position.x *= 0.999; o.position.z *= 0.999; K.alert(core.container, 'EDGE OF THE MAP · TURN BACK', 'info', 1); }
    // body tilt follows the controls, rotor + tail spin
    const loc = new THREE.Vector3(v.x, 0, v.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -a);
    o.rotation.x = K.damp(o.rotation.x, K.clamp(loc.z * 0.012, -0.35, 0.35), 3, dt); o.rotation.z = K.damp(o.rotation.z, K.clamp(-loc.x * 0.02 - yawV * 0.12, -0.4, 0.4), 3, dt);
    const U = o.userData; U.rotor.rotation.y += dt * 38 * rotorK; U.tail.rotation.x += dt * 60 * rotorK; U.disc.material.opacity = 0.18 * rotorK; U.beacon.visible = Math.sin(t * 6) > 0;
    alt = o.position.y - floor; if (alt < 8) for (let i = 0; i < 3; i++) { const an = Math.random() * 6.28, r = K.rnd(2, 6); dust.emit(o.position.x + Math.cos(an) * r, floor + 0.3, o.position.z + Math.sin(an) * r, Math.cos(an) * 6, 0.6, Math.sin(an) * 6, 1, g == null ? new THREE.Color('#EAF6FF') : new THREE.Color('#E8DCC8')); }
    // camera chase
    const head = new THREE.Vector3(o.position.x, o.position.y + 3, o.position.z), cp = Math.cos(st.pitch), d = st.dist; const want = new THREE.Vector3(head.x + Math.sin(st.yaw) * cp * d, head.y + Math.sin(st.pitch) * d, head.z + Math.cos(st.yaw) * cp * d);
    const gc = gen.groundAt(want.x, want.z); want.y = Math.max(want.y, (gc ?? core.WATER_Y) + 1.5); core.persp.position.lerp(want, Math.min(1, dt * 5)); core.persp.lookAt(head);
    st.yaw += K.angDiff(st.yaw, a + Math.PI) * Math.min(1, dt * (fwd ? 1.2 : 0.2));
    st.x = o.position.x; st.z = o.position.z; st.y = o.position.y; // keeps proximity, districts and the minimap in step
    hud.alt.set(Math.min(1, alt / 150), `${Math.round(alt)} m`); hud.spd.set(Math.min(1, v.length() / 38), `${Math.round(v.length() * 3.6)} km/h`);
  }
  // ---------------- sky life
  const jets = [0, 1, 2].map(() => { const j = makeJet(); j.visible = false; core.scene.add(j); return { o: j, trail: trail(core.scene, 400, '#FFFFFF', 3.5) }; });
  let pass = null, nextPass = 25;
  const liners = [0, 1].map((i) => { const l = makeLiner(); core.scene.add(l); return { o: l, trail: trail(core.scene, 700, '#FFFFFF', 7), ph: i * 3, acc: 0 }; });
  function sky(dt, t) {
    const outside = core.mode === 'walk' || core.mode === 'ride' || (core.mode === 'ext' && core.ext?.world);
    nextPass -= dt;
    if (!pass && nextPass <= 0 && outside) { nextPass = K.rnd(70, 120); const a = Math.random() * 6.28, dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); const perp = new THREE.Vector3(-dir.z, 0, dir.x); const off = K.rnd(-120, 120); const h = K.rnd(90, 170); const c = new THREE.Vector3(st.x, 0, st.z).addScaledVector(perp, off); pass = { dir, perp, c, h, t: 0, boom: false, heard: false }; jets.forEach(j => { j.o.visible = true; j.trail.clear(); }); }
    if (pass) {
      pass.t += dt; const s = (pass.t - 6) * 230;
      jets.forEach((j, i) => { const p = pass.c.clone().addScaledVector(pass.dir, s - i * 22).addScaledVector(pass.perp, (i - 1) * 16 * (i === 1 ? 0 : 1)); p.y = pass.h + (i === 1 ? 6 : 0) + Math.sin(pass.t * 0.6) * 4; j.o.position.copy(p); j.o.lookAt(p.clone().add(pass.dir)); j.o.rotateZ(Math.sin(pass.t * 0.5) * 0.25); j.o.userData.ab.scale.set(1, 0.8 + Math.random() * 0.5, 1); if (Math.random() < 0.9) j.trail.push(p.clone().addScaledVector(pass.dir, -9)); });
      const lead = jets[1].o.position, dist = Math.hypot(lead.x - st.x, lead.z - st.z, lead.y - st.y);
      if (!pass.heard && s > -900) { pass.heard = true; core.sound('jetpass', { pos: [lead.x, lead.y, lead.z] }); }
      if (!pass.boom && s > 0) { pass.boom = true; setTimeout(() => core.sound('sonic', { pos: [st.x, st.y + 80, st.z] }), 400); if (dist < 260) core.shake(0.35); }
      if (pass.t > 16) { pass = null; jets.forEach(j => { j.o.visible = false; }); }
    }
    for (const L of liners) { L.ph += dt * 0.012; const r = 1700, h = 700 + L.ph % 1 * 0; const p = new THREE.Vector3(Math.cos(L.ph + L.ph * 0) * r - 40, 720 + (L === liners[1] ? 140 : 0), Math.sin(L.ph * (L === liners[1] ? -1 : 1)) * r * 0.6 - 60); const n = new THREE.Vector3(Math.cos(L.ph + 0.01) * r - 40, p.y, Math.sin((L.ph + 0.01) * (L === liners[1] ? -1 : 1)) * r * 0.6 - 60); L.o.position.copy(p); L.o.lookAt(n); L.acc += dt; if (L.acc > 0.15) { L.acc = 0; L.trail.push(p.clone().sub(n.clone().sub(p).normalize().multiplyScalar(26))); } L.o.visible = core.mode !== 'map'; L.trail.pts.visible = L.o.visible; }
    for (const H of helis) if (H !== cur) { const U = H.obj.userData; if (H.parked) { U.rotor.rotation.y += dt * 8 * Math.max(0, (H.spin = (H.spin ?? 1) - dt * 0.2)); } U.beacon.visible = Math.sin(t * 3 + H.pad.x) > 0.6; H.door.x = H.obj.position.x; H.door.z = H.obj.position.z; H.door.y = gen.groundAt(H.obj.position.x, H.obj.position.z, H.obj.position.y + 1) ?? H.obj.position.y; }
    dust.update(dt);
  }
  K.onKeys(core, (k) => { if (core.ext === ctl && ctl && k === 'f') tryLand(); });
  core.addSystem({ update: sky });
  function spawnAt(x, z, col = '#2FA394') {
    const y = (gen.groundAt(x, z, 40) ?? 0) + 0.05;
    const obj = makeHeli(col);
    obj.position.set(x, y, z); obj.rotation.y = Math.random() * 6.28;
    core.scene.add(obj);
    const idx = helis.length;
    const door = { id: 'heli-order-' + idx, kind: 'heli', action: 'heli', heli: idx, name: 'ORDERED HELICOPTER · BOARD (F)', x, z, interactR: 5.5, ry: 0, accent: col, y };
    core.doors.push(door);
    helis.push({ obj, pad: { id: 'order-' + idx, x, z, y }, door, idle: false, parked: true, spin: 1.5 });
    core.dust?.(x, z, 0.5, y);
    return idx;
  }
  // ---------------- call a helicopter: the nearest parked one flies an arc to solid ground next to the player and lands
  let call = null;
  function summon() {
    if (cur || call || !helis.length) return null;
    let best = -1, bd = 1e9; helis.forEach((H, i) => { const d = Math.hypot(H.obj.position.x - st.x, H.obj.position.z - st.z); if (d < bd) { bd = d; best = i; } });
    let tx = null, tz = null, ty = 0;
    for (let k = 0; k < 16 && tx == null; k++) { const an = st.face + Math.PI / 2 + k * 0.4, r = 7 + (k % 3) * 2; const x = st.x + Math.sin(an) * r, z = st.z + Math.cos(an) * r, g = gen.groundAt(x, z, st.y + 6); if (g != null && Math.abs(g - st.y) < 2.5) { tx = x; tz = z; ty = g + 0.05; } }
    if (tx == null) return null;
    const H = helis[best]; const from = H.obj.position.clone(), dist = Math.hypot(tx - from.x, tz - from.z);
    if (dist < 3) return { eta: 0, heli: best };
    call = { H, i: best, from, to: new THREE.Vector3(tx, ty, tz), t: 0, dur: Math.max(5, Math.min(22, dist / 26)), yaw: Math.atan2(tx - from.x, tz - from.z) };
    game.audio.sfx.thrust?.();
    return { eta: call.dur, heli: best, dist };
  }
  core.addSystem({ update(dt) {
    if (!call) return; const C = call; C.t += dt; const k = Math.min(1, C.t / C.dur), e = k * k * (3 - 2 * k), o = C.H.obj;
    o.position.lerpVectors(C.from, C.to, e); o.position.y += Math.sin(Math.PI * k) * Math.min(60, 12 + C.from.distanceTo(C.to) * 0.15);
    o.rotation.y += K.angDiff(o.rotation.y, C.yaw) * Math.min(1, dt * 3); o.rotation.x = Math.sin(Math.PI * k) * 0.18;
    const U = o.userData; U.rotor.rotation.y += dt * 38; U.tail.rotation.x += dt * 60; U.disc.material.opacity = 0.18 * (1 - Math.max(0, k - 0.9) * 10); U.beacon.visible = Math.sin(C.t * 6) > 0;
    if (k >= 1) { o.rotation.x = 0; Object.assign(C.H.door, { x: o.position.x, z: o.position.z, y: o.position.y, interactR: 9 }); call = null; K.alert(core.container, 'YOUR HELICOPTER HAS LANDED · PRESS F TO BOARD', 'info', 3); }
  } });
  return { board, spawnAt, summon, skipCall() { if (call) call.t = call.dur; }, get calling() { return !!call; }, get callInfo() { return call && { t: +call.t.toFixed(2), dur: +call.dur.toFixed(2), pos: call.H.obj.position.toArray().map(Math.round) }; }, get flying() { return !!cur; }, get count() { return helis.length; }, jetsNow: () => !!pass };
}
