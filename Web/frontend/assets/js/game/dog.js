// Stylised dogs (original designs, invented breed names). makeDog returns { root, update(dt, {speed, sit, wag, bark}) }.
import * as THREE from 'three';
import { M, G, mesh, INK, addShell, mergeRigid } from './toon.js';

export const BREEDS = {
  corgi: { name: 'Biscuit corgi', body: '#E39A4E', belly: '#F7EEDD', ear: 'up', legs: 0.55, len: 1.0, size: 0.8, tail: 'stub' },
  lab: { name: 'Sunny retriever', body: '#E8C27A', belly: '#F3DDB0', ear: 'flop', legs: 0.85, len: 1.1, size: 1.0, tail: 'long' },
  dal: { name: 'Spotty', body: '#F4F1EA', belly: '#FFFFFF', ear: 'flop', legs: 0.9, len: 1.05, size: 1.0, tail: 'long', spots: true },
  husky: { name: 'Frost husky', body: '#8D98A6', belly: '#F4F1EA', ear: 'up', legs: 0.9, len: 1.05, size: 1.05, tail: 'curl', mask: true },
  pug: { name: 'Pudding pug', body: '#D9C29C', belly: '#E8D7B8', ear: 'fold', legs: 0.45, len: 0.75, size: 0.7, tail: 'curl', snout: 'flat' },
  black: { name: 'Shadow shepherd', body: '#2E3440', belly: '#B98757', ear: 'up', legs: 0.95, len: 1.15, size: 1.1, tail: 'long' },
  poodle: { name: 'Cloud poodle', body: '#F2E9F4', belly: '#F2E9F4', ear: 'fluff', legs: 0.9, len: 0.9, size: 0.85, tail: 'pom', fluffy: true },
  dach: { name: 'Noodle dachshund', body: '#8A4F2A', belly: '#B5703F', ear: 'flop', legs: 0.32, len: 1.35, size: 0.75, tail: 'long' },
};
export const BREED_KEYS = Object.keys(BREEDS);

export function makeDog(breed = 'lab', opts = {}) {
  const B = BREEDS[breed] || BREEDS.lab, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const s = B.size, L = B.len * 0.9, legH = B.legs * 0.5;
  const fur = M(B.body), belly = M(B.belly), dark = M(INK);
  body.position.y = legH + 0.22;
  const torso = mesh(B.fluffy ? G.sph(0.32, 1) : G.box(0.42, 0.38, L), fur, 0, 0, 0, B.fluffy ? { s: [1.05, 1, L * 1.9] } : {}); body.add(torso);
  if (!B.fluffy) body.add(mesh(G.box(0.36, 0.08, L * 0.8), belly, 0, -0.17, 0.02, { noOutline: true }));
  if (B.spots) for (let i = 0; i < 7; i++) body.add(mesh(G.sph(0.07, 0), dark, (i % 2 ? 1 : -1) * 0.212, -0.05 + (i % 3) * 0.08, -L * 0.4 + i * L * 0.13, { s: [0.3, 1, 1], noOutline: true }));
  // head on a neck pivot
  const neck = new THREE.Group(); neck.position.set(0, 0.16, L / 2 + 0.02); body.add(neck);
  const head = new THREE.Group(); head.position.set(0, 0.2, 0.08); neck.add(head);
  head.add(mesh(B.fluffy ? G.sph(0.24, 1) : G.box(0.36, 0.32, 0.34), fur, 0, 0, 0));
  const snoutL = B.snout === 'flat' ? 0.1 : 0.26;
  head.add(mesh(G.box(0.2, 0.16, snoutL), belly, 0, -0.07, 0.17 + snoutL / 2), mesh(G.box(0.09, 0.07, 0.06), dark, 0, -0.01, 0.18 + snoutL, { noOutline: true }));
  if (B.mask) head.add(mesh(G.box(0.37, 0.12, 0.1), belly, 0, -0.03, 0.14, { noOutline: true }));
  for (const sx of [-1, 1]) head.add(mesh(G.sph(0.045, 0), dark, sx * 0.09, 0.06, 0.175, { noOutline: true }), mesh(G.sph(0.015, 0), M('#FFFFFF'), sx * 0.08, 0.075, 0.21, { noOutline: true }));
  const tongue = mesh(G.box(0.07, 0.02, 0.12), '#E86A7A', 0, -0.16, 0.24 + snoutL * 0.6, { noOutline: true, rx: 0.5 }); head.add(tongue);
  const ears = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(sx * 0.13, 0.15, -0.02); head.add(e); ears.push(e);
    if (B.ear === 'up') e.add(mesh(G.cone(0.08, 0.2, 4), fur, 0, 0.1, 0, { ry: Math.PI / 4 }));
    else if (B.ear === 'fluff') e.add(mesh(G.sph(0.1, 1), fur, sx * 0.05, -0.12, 0, { s: [0.8, 1.3, 0.8] }));
    else if (B.ear === 'fold') e.add(mesh(G.box(0.1, 0.06, 0.12), INK === '#000' ? fur : M('#5B4330'), sx * 0.03, 0.02, 0.03, { rz: sx * 0.5 }));
    else e.add(mesh(G.box(0.06, 0.24, 0.14), B.body === '#F4F1EA' ? dark : M('#9C6C3C'), sx * 0.05, -0.1, 0, { rz: sx * 0.15 }));
  }
  // collar + tag
  const collar = mesh(G.torus(0.17, 0.035, 5, 12), opts.collar || '#E2574C', 0, 0.06, 0.05, { rx: Math.PI / 2 - 0.4, noOutline: true }); neck.add(collar);
  neck.add(mesh(G.cyl(0.04, 0.04, 0.015, 8), '#F2C06B', 0, -0.06, 0.2, { rx: Math.PI / 2, noOutline: true }));
  // legs: hip pivots so they can swing
  const legs = [];
  for (const [x, z] of [[-0.14, L / 2 - 0.08], [0.14, L / 2 - 0.08], [-0.14, -L / 2 + 0.1], [0.14, -L / 2 + 0.1]]) {
    const hip = new THREE.Group(); hip.position.set(x, -0.1, z); body.add(hip);
    hip.add(mesh(G.box(0.12, legH + 0.12, 0.12), fur, 0, -(legH + 0.12) / 2, 0), mesh(G.box(0.13, 0.06, 0.16), belly, 0, -legH - 0.1, 0.02, { noOutline: true }));
    legs.push(hip);
  }
  // tail
  const tail = new THREE.Group(); tail.position.set(0, 0.1, -L / 2); body.add(tail);
  if (B.tail === 'stub') tail.add(mesh(G.sph(0.07, 0), fur, 0, 0.02, -0.04));
  else if (B.tail === 'pom') tail.add(mesh(G.cyl(0.03, 0.03, 0.2, 5), fur, 0, 0.1, -0.03, { rx: -0.5 }), mesh(G.sph(0.09, 1), fur, 0, 0.2, -0.09));
  else if (B.tail === 'curl') tail.add(mesh(G.torus(0.08, 0.035, 5, 10, Math.PI * 1.5), fur, 0, 0.1, -0.02, { ry: Math.PI / 2 }));
  else tail.add(mesh(G.box(0.07, 0.07, 0.42), fur, 0, 0.1, -0.18, { rx: -0.6 }));
  for (const p of [body, neck, head, tail, ...legs]) mergeRigid(p);
  addShell(head, 0.022); addShell(body, 0.022);
  root.traverse(m => { if (m.isMesh) m.castShadow = !m.userData.hull && (m === torso || m.parent === body || m.parent === head); });
  root.scale.setScalar(s);

  let t = Math.random() * 10, ph = 0, barkT = 0, sitK = 0;
  return {
    root, breed, info: B,
    update(dt, { speed = 0, sit = false, wag = 1, bark = false, beg = false } = {}) {
      t += dt; ph += dt * (4 + speed * 3.2);
      const mv = Math.min(1, speed / 1.2); sitK += ((sit ? 1 : 0) - sitK) * Math.min(1, dt * 6);
      const a = Math.sin(ph) * 0.6 * mv;
      legs[0].rotation.x = a; legs[3].rotation.x = a; legs[1].rotation.x = -a; legs[2].rotation.x = -a;
      body.position.y = legH + 0.22 + Math.abs(Math.sin(ph)) * 0.04 * mv - sitK * legH * 0.45;
      body.rotation.x = -sitK * 0.45 + (beg ? -0.3 : 0);
      legs[2].rotation.x -= sitK * 1.2; legs[3].rotation.x -= sitK * 1.2; legs[0].rotation.x += sitK * 0.45; legs[1].rotation.x += sitK * 0.45;
      tail.rotation.y = Math.sin(t * (10 + wag * 8)) * 0.6 * wag; tail.rotation.x = -0.2 * wag;
      neck.rotation.x = sitK * 0.35 + Math.sin(t * 1.3) * 0.05 - (barkT > 0 ? 0.25 : 0);
      neck.rotation.y = Math.sin(t * 0.7) * 0.25 * (1 - mv);
      for (const e of ears) e.rotation.x = Math.sin(ph * 2) * 0.15 * mv;
      if (bark) barkT = 0.35; barkT = Math.max(0, barkT - dt); head.rotation.x = barkT > 0 ? -Math.sin(barkT * 30) * 0.15 : 0;
      tongue.visible = mv > 0.4 || sitK > 0.5 || barkT > 0;
    },
  };
}
