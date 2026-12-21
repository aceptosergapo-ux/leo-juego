// Modelos 3D procedurales (respaldo) y carga de modelos GLB de Meshy si existen.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const matCache = new Map();
export function mat(color, opt = {}) {
  const key = color + JSON.stringify(opt);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...opt }));
  return matCache.get(key);
}
function mesh(geo, m, x = 0, y = 0, z = 0, parent) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z);
  if (parent) parent.add(o);
  return o;
}
const sph = (r, w = 20, h = 16) => new THREE.SphereGeometry(r, w, h);
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14);
const cyl = (rt, rb, h, s = 20) => new THREE.CylinderGeometry(rt, rb, h, s);
function rbox(w, h, d, r = 0.03) {
  // caja redondeada sencilla
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.6, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(d - 2 * r) / 2);
  return g;
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------- personajes ----------
const SKIN = '#f4c9a8';
function face(head, r, eyeSize, opts = {}) {
  const eyeW = mat('#ffffff'), eyeB = mat('#3a2418', { roughness: 0.3 }), hl = mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.6 });
  for (const s of [-1, 1]) {
    const e = mesh(sph(eyeSize), eyeW, s * r * 0.36, r * 0.08, r * 0.86, head); e.scale.set(1, 1.1, 0.6);
    const p = mesh(sph(eyeSize * 0.78), eyeB, s * r * 0.36, r * 0.07, r * 0.86 + eyeSize * 0.3, head); p.scale.set(1, 1.1, 0.6);
    mesh(sph(eyeSize * 0.25), hl, s * r * 0.36 + eyeSize * 0.3, r * 0.07 + eyeSize * 0.35, r * 0.86 + eyeSize * 0.75, head);
    if (opts.cheeks) { const ch = mesh(sph(r * 0.16), mat('#ff9f9a', { transparent: true, opacity: 0.55 }), s * r * 0.58, -r * 0.22, r * 0.72, head); ch.scale.set(1, 0.7, 0.4); }
    const ear = mesh(sph(r * 0.2), mat(SKIN), s * r * 0.98, 0, 0, head); ear.scale.set(0.5, 1, 0.8);
    const brow = mesh(cap(r * 0.035, r * 0.22), mat('#2b1d17'), s * r * 0.36, r * 0.36, r * 0.86, head); brow.rotation.z = Math.PI / 2 + s * 0.12;
  }
  const nose = mesh(sph(r * 0.11), mat('#efb595'), 0, -r * 0.12, r * 0.98, head); nose.scale.set(1.1, 0.8, 0.7);
  const smile = mesh(new THREE.TorusGeometry(r * 0.2, r * 0.035, 8, 20, Math.PI), mat('#b8524f'), 0, -r * 0.34, r * 0.9, head);
  smile.rotation.z = Math.PI; smile.rotation.x = -0.25;
}
function hair(head, r, color, curls, seed = 1) {
  const m = mat(color, { roughness: 0.9 });
  let s = seed; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const cap1 = mesh(sph(r * 1.04), m, 0, r * 0.08, -r * 0.06, head); cap1.scale.set(1, 0.92, 1);
  // recorta el frente del casco de pelo
  cap1.geometry = new THREE.SphereGeometry(r * 1.04, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
  cap1.rotation.x = -0.35;
  for (let i = 0; i < curls; i++) {
    const th = rnd() * Math.PI * 2, ph = rnd() * Math.PI * 0.5;
    const v = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
    if (v.z > 0.55 && v.y < 0.75) continue; // deja libre la cara
    const c = mesh(sph(r * (0.17 + rnd() * 0.12), 10, 8), m, v.x * r * 1.02, v.y * r * 1.0 + r * 0.06, v.z * r * 1.02 - r * 0.05, head);
    c.scale.set(1, 0.8, 1);
  }
}
function limb(parent, x, y, len, r, m, tipGeo, tipMat) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, 0); parent.add(pivot);
  mesh(cap(r, len), m, 0, -len / 2 - r * 0.4, 0, pivot);
  if (tipGeo) { const t = mesh(tipGeo, tipMat, 0, -len - r * 0.9, 0.02, pivot); pivot.userData.tip = t; }
  return pivot;
}

export function buildLeo() {
  const g = new THREE.Group(); const body = new THREE.Group(); g.add(body);
  const jacket = mat('#d1a46c'), cuff = mat('#5f9e78'), pants = mat('#a6ddd3'), shoe = mat('#ffffff', { roughness: 0.5 });
  // piernas
  const legs = [];
  for (const s of [-1, 1]) {
    const L = limb(body, s * 0.075, 0.34, 0.17, 0.075, pants);
    const sh = mesh(rbox(0.13, 0.08, 0.2, 0.035), shoe, 0, -0.3, 0.035, L);
    for (const k of [-1, 0, 1]) mesh(new THREE.BoxGeometry(0.008, 0.05, 0.02), mat('#3f8f5a'), s * 0.066, -0.3, 0.035 + k * 0.03, L).rotation.x = 0.4;
    sh.userData.isShoe = true; legs.push(L);
  }
  // torso / chamarra
  const torso = mesh(cap(0.17, 0.16), jacket, 0, 0.5, 0, body); torso.scale.set(1, 1, 0.82);
  mesh(new THREE.BoxGeometry(0.13, 0.22, 0.05), mat('#9cc3e6'), 0, 0.5, 0.13, body);
  const collar = mesh(new THREE.TorusGeometry(0.11, 0.045, 10, 22), mat('#efe3cc', { roughness: 1 }), 0, 0.66, 0.0, body); collar.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), mat('#b98a55'), s * 0.09, 0.53, 0.14, body);
  // brazos
  const arms = [];
  for (const s of [-1, 1]) {
    const A = limb(body, s * 0.2, 0.62, 0.15, 0.06, jacket, sph(0.05), mat(SKIN));
    mesh(cyl(0.064, 0.064, 0.05), cuff, 0, -0.22, 0, A);
    arms.push(A);
  }
  // cabeza
  const head = new THREE.Group(); head.position.set(0, 0.88, 0.01); body.add(head);
  mesh(sph(0.2, 28, 22), mat(SKIN), 0, 0, 0, head).scale.set(1, 0.98, 0.95);
  face(head, 0.2, 0.045, { cheeks: true });
  hair(head, 0.2, '#4a3124', 40, 7);
  g.userData = { body, legs, arms, head, kind: 'leo', h: 1.1 };
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return g;
}

export function buildPapa() {
  const g = new THREE.Group(); const body = new THREE.Group(); g.add(body);
  const tee = mat('#7d7e82'), jeans = mat('#43689b'), shoe = mat('#55575c');
  const legs = [];
  for (const s of [-1, 1]) {
    const L = limb(body, s * 0.11, 0.86, 0.66, 0.085, jeans);
    mesh(rbox(0.14, 0.09, 0.3, 0.04), shoe, 0, -0.84, 0.05, L); legs.push(L);
  }
  const torso = mesh(cap(0.2, 0.42), tee, 0, 1.17, 0, body); torso.scale.set(1.05, 1, 0.7);
  mesh(cyl(0.2, 0.19, 0.08), jeans, 0, 0.9, 0, body).scale.set(1.05, 1, 0.7);
  const arms = [];
  for (const s of [-1, 1]) {
    const A = limb(body, s * 0.28, 1.4, 0.5, 0.062, mat('#e8b996'), sph(0.06), mat('#e8b996'));
    mesh(cap(0.08, 0.12), tee, 0, -0.08, 0, A);
    if (s > 0) mesh(cyl(0.07, 0.07, 0.05), mat('#26262a'), 0, -0.52, 0, A);
    arms.push(A);
  }
  mesh(cyl(0.06, 0.07, 0.1), mat('#e8b996'), 0, 1.52, 0, body);
  const head = new THREE.Group(); head.position.set(0, 1.7, 0.01); body.add(head);
  mesh(sph(0.15, 26, 20), mat('#e8b996'), 0, 0, 0, head).scale.set(0.92, 1.08, 0.95);
  face(head, 0.15, 0.028, {});
  hair(head, 0.155, '#1f1714', 30, 3);
  g.userData = { body, legs, arms, head, kind: 'papa', h: 1.85 };
  return g;
}

export function buildArdilla() {
  const g = new THREE.Group(); const fur = mat('#c87a3f'), belly = mat('#f7ead9');
  const b = mesh(sph(0.13), fur, 0, 0.17, 0, g); b.scale.set(0.9, 1.15, 0.85);
  mesh(sph(0.09), belly, 0, 0.17, 0.06, g).scale.set(0.8, 1.2, 0.6);
  const head = mesh(sph(0.1), fur, 0, 0.38, 0.03, g);
  const hd = new THREE.Group(); hd.position.copy(head.position); g.add(hd);
  for (const s of [-1, 1]) {
    mesh(new THREE.ConeGeometry(0.035, 0.08, 10), fur, s * 0.055, 0.1, -0.01, hd);
    mesh(sph(0.022), mat('#1c120d', { roughness: 0.3 }), s * 0.045, 0.02, 0.085, hd);
    mesh(sph(0.007), mat('#ffffff', { emissive: '#fff' }), s * 0.045 + 0.007, 0.03, 0.105, hd);
    mesh(sph(0.03), fur, s * 0.07, 0.03 - 0.25, 0.07, hd);
  }
  mesh(sph(0.04), belly, 0, -0.04, 0.08, hd).scale.set(1, 0.8, 0.8);
  mesh(sph(0.014), mat('#5a3a2a'), 0, -0.01, 0.115, hd);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.08, -0.1), new THREE.Vector3(0, 0.1, -0.25), new THREE.Vector3(0, 0.35, -0.28), new THREE.Vector3(0, 0.5, -0.15), new THREE.Vector3(0, 0.48, -0.05)]);
  const tail = mesh(new THREE.TubeGeometry(curve, 30, 0.075, 12, false), mat('#b86d36', { roughness: 1 }), 0, 0, 0, g);
  tail.scale.set(1.3, 1, 1);
  g.userData = { kind: 'ardilla', tail, h: 0.55 };
  return g;
}

// ---------- objetos ----------
export function buildPlatano() {
  const g = new THREE.Group();
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.16, 0.12, 0), new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.16, 0.12, 0));
  const geo = new THREE.TubeGeometry(curve, 24, 0.05, 10, false);
  // adelgaza las puntas
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / 11) / 24; const k = 0.35 + 0.65 * Math.sin(Math.PI * t);
    const c = curve.getPoint(t); v.fromBufferAttribute(p, i).sub(c).multiplyScalar(k).add(c); p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  mesh(geo, mat('#ffd843', { roughness: 0.45, emissive: '#5a4300', emissiveIntensity: 0.25 }), 0, 0, 0, g);
  mesh(cyl(0.016, 0.02, 0.05, 8), mat('#6b4a24'), -0.17, 0.15, 0, g).rotation.z = 0.6;
  g.userData = { kind: 'platano' };
  return g;
}
function letterTex(ch, bg, fg) {
  return canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = '#e8cd9b'; x.fillRect(0, 0, w, h);
    x.fillStyle = bg; x.fillRect(0, 0, w, 12); x.fillRect(0, h - 12, w, 12); x.fillRect(0, 0, 12, h); x.fillRect(w - 12, 0, 12, h);
    x.font = '900 92px Baloo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = fg; x.fillText(ch, w / 2, h / 2 + 6);
  });
}
export function buildCubos() {
  const g = new THREE.Group(); const s = 0.27;
  const defs = [['A', '#e5473d', -0.0, s * 1.5, 0], ['B', '#3d7ec4', -s * 0.52, s / 2, 0], ['C', '#f1c232', s * 0.52, s / 2, 0]];
  for (const [ch, col, x, y, z] of defs) {
    const side = mat(col, { roughness: 0.6 });
    const front = new THREE.MeshStandardMaterial({ map: letterTex(ch, col, col), roughness: 0.6 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), [side, side, side, side, front, side]);
    b.position.set(x, y, z); g.add(b);
  }
  g.userData = { kind: 'cubos' };
  return g;
}
export function buildOso() {
  const g = new THREE.Group(); const fur = mat('#7a4a2b', { roughness: 1 }), pad = mat('#eadcc3', { roughness: 1 });
  mesh(sph(0.2), fur, 0, 0.22, 0, g).scale.set(1, 1.05, 0.9);
  mesh(sph(0.16), fur, 0, 0.5, 0.02, g);
  for (const s of [-1, 1]) {
    mesh(sph(0.065), fur, s * 0.12, 0.64, 0, g); mesh(sph(0.04), pad, s * 0.12, 0.64, 0.03, g);
    const leg = mesh(cap(0.075, 0.1), fur, s * 0.12, 0.08, 0.14, g); leg.rotation.x = Math.PI / 2;
    mesh(cyl(0.065, 0.065, 0.02), pad, s * 0.12, 0.08, 0.235, g).rotation.x = Math.PI / 2;
    const arm = mesh(cap(0.055, 0.12), fur, s * 0.2, 0.28, 0.08, g); arm.rotation.z = s * 0.5; arm.rotation.x = -0.4;
    mesh(sph(0.025), mat('#14100c', { roughness: 0.2 }), s * 0.06, 0.53, 0.15, g);
  }
  mesh(sph(0.06), pad, 0, 0.47, 0.14, g).scale.set(1, 0.8, 0.8);
  mesh(sph(0.022), mat('#3b2418'), 0, 0.49, 0.19, g);
  const bow = mat('#e0b84a', { roughness: 0.35, metalness: 0.3 });
  mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 20), bow, 0, 0.37, 0.02, g).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) { const l = mesh(sph(0.05), bow, s * 0.05, 0.37, 0.15, g); l.scale.set(1.2, 0.7, 0.3); }
  g.userData = { kind: 'oso' };
  return g;
}
export function buildBota() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const b = new THREE.Group(); b.position.x = s * 0.1; g.add(b);
    mesh(rbox(0.12, 0.08, 0.28, 0.03), mat('#c9c9c5'), 0, 0.04, 0.02, b);
    mesh(new THREE.BoxGeometry(0.1, 0.07, 0.08), mat('#bdbdb8'), 0, 0.035, -0.09, b);
    mesh(rbox(0.11, 0.12, 0.25, 0.04), mat('#f4f3ef', { roughness: 0.45 }), 0, 0.13, 0.02, b);
    mesh(cyl(0.06, 0.065, 0.2), mat('#dcd9cf', { roughness: 1 }), 0, 0.28, -0.05, b).scale.set(1, 1, 1.15);
  }
  g.userData = { kind: 'botas' };
  return g;
}
export function buildTenis() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const b = new THREE.Group(); b.position.set(s * 0.1, 0, s * 0.03); b.rotation.y = s * 0.15; g.add(b);
    mesh(rbox(0.12, 0.05, 0.3, 0.025), mat('#6c6e70'), 0, 0.025, 0, b);
    const up = mesh(rbox(0.11, 0.09, 0.27, 0.045), mat('#4a4c50', { roughness: 0.9 }), 0, 0.09, -0.005, b);
    mesh(new THREE.BoxGeometry(0.06, 0.03, 0.12), mat('#3a3c3f'), 0, 0.14, 0.05, b);
  }
  g.userData = { kind: 'tenis' };
  return g;
}
export function buildControl() {
  const g = new THREE.Group(); const w = mat('#f4f4f6', { roughness: 0.4 }), k = mat('#26262c', { roughness: 0.5 });
  const body = mesh(rbox(0.36, 0.08, 0.16, 0.035), w, 0, 0.07, 0, g);
  for (const s of [-1, 1]) {
    const grip = mesh(cap(0.055, 0.1), w, s * 0.15, 0.06, 0.06, g); grip.rotation.x = Math.PI / 2 - 0.3; grip.rotation.z = s * 0.3;
    mesh(cyl(0.028, 0.028, 0.03), k, s * 0.06, 0.12, 0.03, g);
  }
  mesh(new THREE.BoxGeometry(0.16, 0.02, 0.08), k, 0, 0.1, 0.04, g);
  mesh(new THREE.BoxGeometry(0.12, 0.012, 0.06), mat('#e9e9ef'), 0, 0.115, -0.03, g);
  g.rotation.x = -0.15;
  g.userData = { kind: 'control' };
  return g;
}
export function buildTriciclo() {
  const g = new THREE.Group(); const k = mat('#222226', { roughness: 0.5 }), red = mat('#e2433b', { roughness: 0.5 });
  const wheel = (x, y, z, r) => {
    const w = mesh(cyl(r, r, 0.06, 24), k, x, y, z, g); w.rotation.z = Math.PI / 2;
    const rim = mesh(new THREE.TorusGeometry(r * 0.78, 0.012, 8, 24), red, x + Math.sign(x || 1) * 0.032, y, z, g); rim.rotation.y = Math.PI / 2;
  };
  wheel(0, 0.13, 0.28, 0.13); wheel(-0.16, 0.1, -0.22, 0.1); wheel(0.16, 0.1, -0.22, 0.1);
  const bar = (a, b) => { const v = new THREE.Vector3().subVectors(b, a); const m = mesh(cyl(0.025, 0.025, v.length(), 10), k, 0, 0, 0, g); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); };
  bar(new THREE.Vector3(0, 0.13, 0.28), new THREE.Vector3(0, 0.55, 0.22));
  bar(new THREE.Vector3(0, 0.42, 0.24), new THREE.Vector3(0, 0.24, -0.15));
  bar(new THREE.Vector3(-0.16, 0.1, -0.22), new THREE.Vector3(0.16, 0.1, -0.22));
  bar(new THREE.Vector3(0, 0.24, -0.15), new THREE.Vector3(0, 0.1, -0.22));
  const h = mesh(cyl(0.022, 0.022, 0.36, 10), k, 0, 0.56, 0.22, g); h.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) { const gr = mesh(cap(0.03, 0.07), red, s * 0.2, 0.56, 0.22, g); gr.rotation.z = Math.PI / 2; }
  const seat = mesh(rbox(0.13, 0.04, 0.2, 0.02), red, 0, 0.33, -0.05, g);
  g.userData = { kind: 'triciclo' };
  return g;
}
export function buildCarrito() {
  // carrito de juguete (provisional hasta tener el modelo de Meshy); el frente mira a +z
  const g = new THREE.Group(); const blue = mat('#3d8ee8', { roughness: 0.35 }), red = mat('#ef4d45', { roughness: 0.4 }), k = mat('#242428', { roughness: 0.6 }), wh = mat('#f4f1ea', { roughness: 0.4 }), gl = mat('#bfe6ff', { roughness: 0.1, metalness: 0.2 }), y = mat('#ffd35a', { roughness: 0.3, emissive: '#ffcc33', emissiveIntensity: 0.4 });
  mesh(rbox(0.36, 0.16, 0.66, 0.06), blue, 0, 0.17, 0, g);
  mesh(rbox(0.3, 0.14, 0.32, 0.06), red, 0, 0.31, -0.06, g);
  for (const s of [-1, 1]) { const w = mesh(rbox(0.005, 0.09, 0.22, 0.002), gl, s * 0.152, 0.31, -0.06, g); }
  mesh(rbox(0.26, 0.09, 0.01, 0.004), gl, 0, 0.31, 0.105, g);
  const wheels = [];
  for (const x of [-0.19, 0.19]) for (const z of [-0.2, 0.2]) { const w = mesh(cyl(0.085, 0.085, 0.07, 20), k, x, 0.085, z, g); w.rotation.z = Math.PI / 2; const c = mesh(cyl(0.04, 0.04, 0.075, 14), wh, x, 0.085, z, g); c.rotation.z = Math.PI / 2; w.userData.wheel = c.userData.wheel = true; }
  for (const x of [-0.11, 0.11]) mesh(sph(0.035, 12, 10), y, x, 0.19, 0.33, g);
  mesh(rbox(0.38, 0.05, 0.04, 0.015), wh, 0, 0.12, 0.34, g); mesh(rbox(0.38, 0.05, 0.04, 0.015), wh, 0, 0.12, -0.34, g);
  g.userData = { kind: 'carrito' };
  return g;
}
const basketTex = () => canvasTex(256, 128, (x, w, h) => {
  x.fillStyle = '#f7f7f4'; x.fillRect(0, 0, w, h);
  const cols = ['#5a7fa8', '#d66a5c', '#e3c05a', '#6bb39a', '#c9849f', '#4e6c9a'];
  for (let i = 0; i < 16; i++) for (let j = 0; j < 7; j++) { x.fillStyle = cols[(i * 7 + j * 3) % 6]; x.fillRect(i * 16 + 4, j * 16 + 14, 9, 10); }
});
export function buildCesto() {
  const g = new THREE.Group();
  const tex = basketTex(); tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(2, 1);
  mesh(cyl(0.27, 0.22, 0.7, 28), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }), 0, 0.35, 0, g);
  mesh(new THREE.TorusGeometry(0.28, 0.03, 8, 28), mat('#ffffff', { roughness: 0.4 }), 0, 0.7, 0, g).rotation.x = Math.PI / 2;
  const cols = ['#5a7fa8', '#d66a5c', '#e3c05a', '#6bb39a', '#c9849f', '#9db8d8'];
  for (let i = 0; i < 10; i++) { const a = i * 2.4, r = 0.13 * (i % 3) / 2; const c = mesh(sph(0.11, 10, 8), mat(cols[i % 6], { roughness: 1 }), Math.cos(a) * r, 0.72 + (i % 3) * 0.035, Math.sin(a) * r, g); c.scale.set(1.3, 0.5, 1); c.rotation.y = a; }
  g.userData = { kind: 'cesto' };
  return g;
}
export function buildMaleta() {
  const g = new THREE.Group(); const green = mat('#7c8a5a', { roughness: 0.45, metalness: 0.05 }), k = mat('#2a2a2c');
  mesh(rbox(0.44, 0.62, 0.26, 0.06), green, 0, 0.4, 0, g);
  for (let i = -2; i <= 2; i++) mesh(new THREE.BoxGeometry(0.035, 0.5, 0.02), mat('#6f7c4f', { roughness: 0.5 }), i * 0.075, 0.4, 0.13, g);
  for (const s of [-1, 1]) { mesh(cyl(0.012, 0.012, 0.3, 8), mat('#c9cbcf', { metalness: 0.6, roughness: 0.3 }), s * 0.08, 0.84, -0.08, g); for (const t of [-1, 1]) mesh(sph(0.035), k, s * 0.16, 0.05, t * 0.08, g); }
  mesh(rbox(0.22, 0.04, 0.05, 0.015), k, 0, 1.0, -0.08, g);
  g.userData = { kind: 'maleta' };
  return g;
}
export function buildPlantas() {
  const g = new THREE.Group(); const k = mat('#222225', { roughness: 0.4, metalness: 0.4 });
  const stand = (x, z, h, r) => {
    mesh(cyl(r, r, 0.025, 24), k, x, h, z, g);
    mesh(new THREE.TorusGeometry(r, 0.008, 6, 24), k, x, h + 0.06, z, g).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.5; mesh(cyl(0.008, 0.008, h, 6), k, x + Math.cos(a) * r * 0.95, h / 2, z + Math.sin(a) * r * 0.95, g); }
  };
  stand(0.05, -0.08, 0.85, 0.16); stand(-0.16, 0.05, 0.58, 0.15); stand(0.17, 0.1, 0.4, 0.14);
  const pot = (x, z, y, c, r = 0.09, h = 0.13) => mesh(cyl(r, r * 0.85, h, 20), mat(c, { roughness: 0.5 }), x, y + h / 2, z, g);
  pot(0.05, -0.08, 0.86, '#2b2626', 0.12, 0.1);
  const trunk = mesh(cyl(0.02, 0.035, 0.25, 8), mat('#5a3d2a'), 0.05, 1.08, -0.08, g); trunk.rotation.z = 0.2;
  for (const [x, y, z, r] of [[0.0, 1.26, -0.08, 0.11], [0.13, 1.2, -0.05, 0.09], [-0.1, 1.16, -0.1, 0.08], [0.06, 1.36, -0.1, 0.08]]) mesh(sph(r, 10, 8), mat('#3f6b3a', { roughness: 1 }), x, y, z, g).scale.set(1.3, 0.75, 1.1);
  pot(-0.16, 0.05, 0.59, '#9caf62');
  for (let i = 0; i < 6; i++) { const l = mesh(new THREE.ConeGeometry(0.03, 0.32, 6), mat('#5f8a55'), -0.16 + Math.cos(i) * 0.03, 0.86, 0.05 + Math.sin(i) * 0.03, g); l.rotation.z = Math.cos(i * 2) * 0.18; l.rotation.x = Math.sin(i * 2) * 0.18; l.scale.z = 0.35; }
  pot(0.17, 0.1, 0.41, '#e8a497');
  for (let i = 0; i < 7; i++) mesh(sph(0.055, 8, 6), mat('#4f8a46', { roughness: 1 }), 0.17 + Math.cos(i * 0.9) * 0.05, 0.6 + (i % 2) * 0.04, 0.1 + Math.sin(i * 0.9) * 0.05, g);
  g.userData = { kind: 'plantas' };
  return g;
}
export function buildMesa() {
  const g = new THREE.Group(); const top = mat('#e6c697', { roughness: 0.55 }), leg = mat('#ffffff', { roughness: 0.5 });
  mesh(rbox(1.05, 0.06, 0.6, 0.02), top, 0, 0.8, 0, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(cyl(0.025, 0.02, 0.78, 10), leg, sx * 0.46, 0.39, sz * 0.24, g);
  // florero y libros encima
  mesh(cyl(0.05, 0.07, 0.2, 16), mat('#a8d8ff', { roughness: 0.3 }), 0.3, 0.93, 0, g);
  for (let i = 0; i < 3; i++) mesh(sph(0.04, 8, 6), mat(['#ff9fb4', '#ffd84d', '#ffffff'][i]), 0.3 + (i - 1) * 0.04, 1.06 + (i % 2) * 0.03, 0, g);
  mesh(new THREE.BoxGeometry(0.25, 0.05, 0.18), mat('#8fdcc6'), -0.25, 0.855, 0, g);
  mesh(new THREE.BoxGeometry(0.22, 0.04, 0.16), mat('#ffb99a'), -0.25, 0.9, 0.0, g).rotation.y = 0.2;
  g.userData = { kind: 'mesa' };
  return g;
}

export const BUILDERS = { leo: buildLeo, papa: buildPapa, ardilla: buildArdilla, platano: buildPlatano, cubos: buildCubos, oso: buildOso, botas: buildBota, tenis: buildTenis, control: buildControl, triciclo: buildTriciclo, cesto: buildCesto, maleta: buildMaleta, plantas: buildPlantas, mesa: buildMesa, superTenis: buildTenis, racimo: buildPlatano, carrito: buildCarrito };

// Tamaño objetivo (alto, m) al normalizar modelos GLB
export const TARGET_H = { leo: 1.1, papa: 1.85, ardilla: 0.5, platano: 0.26, cubos: 0.55, oso: 0.62, botas: 0.4, tenis: 0.2, control: 0.16, triciclo: 0.62, cesto: 0.85, maleta: 1.0, plantas: 1.1, cami: 1.42 };

// ---------- GLB (Meshy) ----------
const glb = {};
export async function loadGLBs(onProgress) {
  let list = [];
  try { const r = await fetch('assets/models/manifest.json'); if (r.ok) list = await r.json(); } catch (e) { /* sin modelos */ }
  if (!list.length) return glb;
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  let done = 0;
  await Promise.all(list.map(async (it) => {
    try {
      let gltf;
      try { gltf = await loader.loadAsync('assets/models/' + it.file); }
      catch (e) {
        if (!it.js) throw e; // versión web: el modelo viene embebido en un .js
        const b64 = (await import('../assets/models/' + it.js)).default;
        const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
        gltf = await loader.parseAsync(bin.buffer, '');
      }
      const root = gltf.scene;
      root.traverse(o => { if (o.isMesh) { o.frustumCulled = !o.isSkinnedMesh; if (o.material) { o.material.side = THREE.FrontSide; if (o.material.metalness > 0.5) o.material.metalness = 0.2; o.material.envMapIntensity = 0.55; } } });
      // quita el desplazamiento hacia adelante (root motion) de saltos y caídas
      for (const clip of gltf.animations || []) {
        if (!/jump|catch|fall|slide|clap|tantrum|push|throw/i.test(clip.name)) continue;
        for (const tr of clip.tracks) {
          if (!/hips\.position$/i.test(tr.name)) continue;
          const v = tr.values; for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
        }
      }
      // recortes útiles: un solo brinco y la bajada de la barrida
      const anims = gltf.animations || [];
      const hj = anims.find(c => /happy_jump/i.test(c.name)); if (hj) anims.push(THREE.AnimationUtils.subclip(hj, 'jumpcut', 13, 45, 30));
      const sl = anims.find(c => /slide/i.test(c.name)); if (sl) anims.push(THREE.AnimationUtils.subclip(sl, 'slidedown', 0, 17, 30));
      glb[it.name] = { scene: root, anims, spec: it };
    } catch (e) { console.warn('No se pudo cargar', it.file, e); }
    onProgress && onProgress(++done / list.length);
  }));
  return glb;
}
export function hasGLB(name) { return !!glb[name]; }

// Crea una instancia lista para la escena, normalizada (base en y=0, centrada, alto objetivo, mirando a +z)
export function make(name) {
  const src = glb[name];
  if (!src) { const o = BUILDERS[name](); o.userData.procedural = true; o.traverse(m => { if (m.isMesh) m.castShadow = true; }); return o; }
  const inner = src.anims.length ? SkeletonUtils.clone(src.scene) : src.scene.clone(true);
  const wrap = new THREE.Group(); wrap.add(inner);
  if (src.spec.rotY) inner.rotation.y = src.spec.rotY;
  if (src.spec.rotX) inner.rotation.x = src.spec.rotX;
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner, true);
  const size = box.getSize(new THREE.Vector3());
  const s = (src.spec.height || TARGET_H[name] || 1) / (size.y || 1);
  inner.scale.multiplyScalar(s);
  inner.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(inner, true); const c = b2.getCenter(new THREE.Vector3());
  inner.position.x -= c.x; inner.position.z -= c.z; inner.position.y -= b2.min.y;
  wrap.userData = { kind: name, glb: true, h: src.spec.height || TARGET_H[name] };
  const isChar = (src.anims || []).length > 0; // solo los personajes proyectan sombra real (los objetos usan sombra suave fija)
  wrap.traverse(o => { if (o.isMesh) { o.castShadow = isChar; o.receiveShadow = false; } });
  if (src.anims.length) {
    const mixer = new THREE.AnimationMixer(inner); const actions = {};
    for (const clip of src.anims) actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
    wrap.userData.mixer = mixer; wrap.userData.actions = actions;
  }
  return wrap;
}

// Animación procedural para personajes construidos con primitivas
export function poseRun(o, t, speed = 1, mode = 'run') {
  const u = o.userData; if (!u.legs) return;
  if (mode === 'idle') {
    u.legs.forEach(l => l.rotation.x = 0); u.arms.forEach((a, i) => { a.rotation.x = 0; a.rotation.z = (i ? -1 : 1) * (0.15 + Math.sin(t * 2) * 0.04); });
    u.body.position.y = Math.sin(t * 2) * 0.01; u.head.rotation.z = Math.sin(t * 1.3) * 0.06; u.body.rotation.x = 0; return;
  }
  if (mode === 'wave') {
    u.legs.forEach(l => l.rotation.x = 0); u.arms[0].rotation.set(0, 0, 0.15); u.arms[1].rotation.set(0, 0, -2.6 + Math.sin(t * 9) * 0.35);
    u.body.position.y = Math.abs(Math.sin(t * 4)) * 0.02; u.head.rotation.z = Math.sin(t * 3) * 0.1; u.body.rotation.x = 0; return;
  }
  if (mode === 'jump') {
    u.legs[0].rotation.x = -0.9; u.legs[1].rotation.x = 0.4; u.arms[0].rotation.set(-2.4, 0, 0.3); u.arms[1].rotation.set(-2.4, 0, -0.3); u.body.rotation.x = 0.1; u.body.position.y = 0; return;
  }
  if (mode === 'crawl') {
    const s = Math.sin(t * 14);
    u.body.rotation.x = 1.25; u.body.position.y = 0.0; u.body.position.z = 0;
    u.legs[0].rotation.x = -1.3 + s * 0.35; u.legs[1].rotation.x = -1.3 - s * 0.35;
    u.arms[0].rotation.set(-1.3 - s * 0.4, 0, 0); u.arms[1].rotation.set(-1.3 + s * 0.4, 0, 0);
    u.head.rotation.x = -1.0; return;
  }
  const s = Math.sin(t * 13 * speed);
  u.body.rotation.x = 0.18; u.head.rotation.x = -0.1; u.head.rotation.z = 0; u.body.position.z = 0;
  u.legs[0].rotation.x = s * 0.95; u.legs[1].rotation.x = -s * 0.95;
  u.arms[0].rotation.set(-s * 0.9, 0, 0.2); u.arms[1].rotation.set(s * 0.9, 0, -0.2);
  u.body.position.y = Math.abs(Math.cos(t * 13 * speed)) * 0.06;
}
