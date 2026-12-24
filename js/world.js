// Pasillo infinito en colores claros, inspirado en el pasillo de referencia.
import * as THREE from 'three';
import { mat } from './models.js';

export const W = 3.6, H = 2.75, SEG = 12;
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const HW = W / 2;

let rs = 11; const rnd = () => (rs = (rs * 9301 + 49297) % 233280) / 233280;

const loader = new THREE.TextureLoader();
function tex(file, rep, srgb = true) {
  const t = loader.load('assets/tex/' + file);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}

// caja con bordes redondeados (molduras)
function rbox(w, h, d, r) {
  r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3);
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const bev = Math.min(d * 0.45, r);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-3, d - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, -(d - 2 * bev) / 2);
  return g;
}
// pieza orientada hacia +x (pared izquierda); w = a lo largo del pasillo (z), h = alto, d = grosor (x)
function slab(w, h, d, r) { const g = rbox(w, h, d, r); g.rotateY(Math.PI / 2); return g; }

function radialTex(stops, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g; x.fillRect(0, 0, size, size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function linTex(stops, horiz) {
  const c = document.createElement('canvas'); c.width = horiz ? 128 : 4; c.height = horiz ? 4 : 128; const x = c.getContext('2d');
  const g = horiz ? x.createLinearGradient(0, 0, 128, 0) : x.createLinearGradient(0, 0, 0, 128); stops.forEach(([o, col]) => g.addColorStop(o, col)); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  return new THREE.CanvasTexture(c);
}
const ARTS = ['cuadro_tulipan.jpg', 'cuadro_tulipan2.jpg', 'cuadro_flores.jpg', 'cuadro_ninos.jpg', 'cuadro_ninos2.jpg', 'foto0.jpg', 'foto1.jpg', 'foto2.jpg', 'foto3.jpg', 'foto4.jpg'];

export class World {
  constructor(scene) {
    this.scene = scene; this.segs = []; this.next = 24;
    // materiales sacados de la foto del pasillo
    this.floorM = new THREE.MeshStandardMaterial({ color: '#e0e8ea', map: tex('piso_foto.jpg', [2.2, 7]), normalMap: tex('piso_foto_n.jpg', [2.2, 7], false), normalScale: new THREE.Vector2(0.28, 0.28), roughness: 0.3, metalness: 0, envMapIntensity: 0.5 });
    this.wallM = new THREE.MeshStandardMaterial({ color: '#e6edf3', map: tex('pared_foto.jpg', [20, 1]), normalMap: tex('pared_foto_n.jpg', [20, 1], false), normalScale: new THREE.Vector2(0.18, 0.18), roughness: 0.82, envMapIntensity: 0.35, emissive: '#b4c3d0', emissiveIntensity: 0.32 });
    this.wallM.emissiveMap = this.wallM.map;
    this.ceilTex = tex('techo.jpg', [1, 2]); this.ceilTex.wrapS = THREE.ClampToEdgeWrapping;
    this.ceilM = new THREE.MeshBasicMaterial({ map: this.ceilTex, toneMapped: false, fog: true });
    this.paintM = new THREE.MeshStandardMaterial({ color: '#f6f1ea', roughness: 0.4, envMapIntensity: 0.6 });
    this.glowM = new THREE.MeshBasicMaterial({ color: '#f6e6cc', toneMapped: false });
    this.spotM = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    this.chromeM = new THREE.MeshStandardMaterial({ color: '#dfe2e6', metalness: 1, roughness: 0.22 });
    this.woodM = new THREE.MeshStandardMaterial({ map: tex('marco.jpg'), roughness: 0.5, envMapIntensity: 0.7 });
    this.walnutM = new THREE.MeshStandardMaterial({ color: '#5a4334', roughness: 0.45, envMapIntensity: 0.7 });
    this.matM = new THREE.MeshStandardMaterial({ color: '#f8f5ef', roughness: 0.95 });
    this.shelfM = new THREE.MeshBasicMaterial({ map: tex('librero_foto.jpg'), color: '#eee9e3', toneMapped: false });
    this.doorTexM = new THREE.MeshBasicMaterial({ map: tex('puerta_foto.jpg'), color: '#f4efe9', toneMapped: false });
    this.artMs = ARTS.map(f => new THREE.MeshStandardMaterial({ map: tex(f), roughness: 0.35, envMapIntensity: 0.4 }));
    this.haloM = new THREE.SpriteMaterial({ map: radialTex([[0, 'rgba(255,252,244,1)'], [0.12, 'rgba(255,246,228,.9)'], [0.3, 'rgba(255,232,200,.28)'], [1, 'rgba(255,225,190,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.75 });
    this.poolM = new THREE.MeshBasicMaterial({ map: radialTex([[0, 'rgba(255,226,180,.55)'], [0.45, 'rgba(255,214,160,.18)'], [1, 'rgba(255,210,150,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.22 });
    this.aoM = new THREE.MeshBasicMaterial({ color: '#2a1a10', alphaMap: linTex([[0, '#fff'], [0.35, '#555'], [1, '#000']], true), transparent: true, depthWrite: false, opacity: 0.4 });
    this.aoWallM = new THREE.MeshBasicMaterial({ color: '#1e2630', alphaMap: linTex([[0, '#000'], [0.6, '#444'], [1, '#fff']]), transparent: true, depthWrite: false, opacity: 0.22 });
    this.plateM = new THREE.MeshStandardMaterial({ color: '#f4f1ec', roughness: 0.35 });
    this.slotM = new THREE.MeshStandardMaterial({ color: '#cfc9c0', roughness: 0.6 });
    const G = this.geo = {
      floor: new THREE.PlaneGeometry(W, SEG), wall: new THREE.PlaneGeometry(SEG, H), ceil: new THREE.PlaneGeometry(W - 0.3, SEG),
      base: slab(SEG, 0.13, 0.022, 0.008), crown1: slab(SEG, 0.09, 0.05, 0.02), crown2: slab(SEG, 0.05, 0.1, 0.02),
      beam: new THREE.BoxGeometry(W - 0.1, 0.13, 0.2), spot: new THREE.CircleGeometry(0.07, 24), spotRing: new THREE.RingGeometry(0.07, 0.095, 28),
      // puerta (como la de la foto: marco ancho moldurado y dos tableros)
      jamb: slab(0.1, 2.24, 0.03, 0.012), jamb2: slab(0.04, 2.2, 0.045, 0.01), head: slab(1.12, 0.11, 0.035, 0.012),
      door: slab(0.86, 2.08, 0.035, 0.006), doorFace: new THREE.PlaneGeometry(0.86, 2.08),
      panUp: slab(0.6, 0.98, 0.016, 0.03), panLo: slab(0.6, 0.62, 0.016, 0.03), groove: slab(0.68, 1.06, 0.006, 0.035), grooveLo: slab(0.68, 0.7, 0.006, 0.035),
      rose: new THREE.CylinderGeometry(0.03, 0.03, 0.014, 20).rotateZ(Math.PI / 2), lever: new THREE.CapsuleGeometry(0.011, 0.11, 4, 10).rotateX(Math.PI / 2), neck: new THREE.CylinderGeometry(0.009, 0.009, 0.05, 10).rotateZ(Math.PI / 2),
      hinge: new THREE.BoxGeometry(0.006, 0.1, 0.03),
      aoFloor: new THREE.PlaneGeometry(0.42, SEG), aoWall: new THREE.PlaneGeometry(SEG, 0.5), pool: new THREE.PlaneGeometry(2.4, 2.4),
      plate: new THREE.BoxGeometry(0.012, 0.12, 0.075), toggle: new THREE.BoxGeometry(0.012, 0.035, 0.016), outlet: new THREE.BoxGeometry(0.012, 0.11, 0.07), outletHole: new THREE.BoxGeometry(0.004, 0.022, 0.008),
      // librero empotrado con la imagen real de la foto
      niche: new THREE.PlaneGeometry(1.0, 2.34), nicheJamb: slab(0.08, 2.44, 0.03, 0.012), nicheHead: slab(1.16, 0.08, 0.03, 0.012), nicheSide: new THREE.PlaneGeometry(0.3, 2.34),
    };
  }
  // Los tramos se arman una sola vez al cargar y luego se reciclan: correr ya no construye nada nuevo
  prepare() {
    if (this.pool) return;
    this.pool = []; this.plain = [];
    for (let i = 0; i < 12; i++) this.pool.push(this.build(0, false));
    for (let i = 0; i < 3; i++) this.plain.push(this.build(0, true));
    for (const g of [...this.pool, ...this.plain]) { g.visible = false; g.userData.free = true; this.scene.add(g); }
  }
  reset() { this.prepare(); for (const g of this.segs) { g.visible = false; g.userData.free = true; } this.segs = []; this.next = 24; }
  take(z0) {
    // cerca de la meta van tramos sin puertas ni cuadros (la meta trae los suyos)
    const plain = this.goalZ !== undefined && z0 - 10.4 < this.goalZ + 7;
    const list = (plain ? this.plain : this.pool).filter(g => g.userData.free);
    let g = list.length ? list[Math.floor(Math.random() * list.length)] : null;
    if (!g) { g = this.build(0, plain); (plain ? this.plain : this.pool).push(g); }
    if (!g.parent) this.scene.add(g);
    g.userData.free = false; g.visible = true; g.position.z = z0; g.updateMatrixWorld(true);
    return g;
  }
  // une todas las piezas fijas del tramo en una malla por material: muchísimos menos dibujos por cuadro
  merge(g) {
    const byMat = new Map();
    for (const o of [...g.children]) {
      if (!o.isMesh || Array.isArray(o.material)) continue;
      o.updateMatrix();
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      geo.applyMatrix4(o.matrix);
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      geo.clearGroups();
      if (!byMat.has(o.material)) byMat.set(o.material, []);
      byMat.get(o.material).push(geo); g.remove(o);
    }
    for (const [m, list] of byMat) {
      const merged = mergeGeometries(list, false); list.forEach(x => x.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, m); mesh.matrixAutoUpdate = false; if (m === this.floorM) mesh.receiveShadow = true; if (m.transparent) mesh.renderOrder = 1; g.add(mesh);
    }
  }

  door(g, side, z) {
    const G = this.geo, x = side * HW, s = -side;
    const add = (geo, m, dx, y, dz) => { const o = new THREE.Mesh(geo, m); o.position.set(x + s * dx, y, z + dz); if (side > 0) o.rotation.y = Math.PI; o.castShadow = false; g.add(o); return o; };
    add(G.jamb, this.paintM, 0.015, 1.12, -0.54); add(G.jamb, this.paintM, 0.015, 1.12, 0.54); add(G.head, this.paintM, 0.017, 2.29, 0);
    add(G.jamb2, this.paintM, 0.03, 1.1, -0.47); add(G.jamb2, this.paintM, 0.03, 1.1, 0.47);
    add(G.door, this.paintM, 0.006, 1.04, 0);
    const face = new THREE.Mesh(G.doorFace, this.doorTexM); face.position.set(x + s * 0.025, 1.04, z); face.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; g.add(face);
    const hz = 0.34 * side; // la manija coincide con la de la foto
    add(G.rose, this.chromeM, 0.03, 1.0, hz); add(G.neck, this.chromeM, 0.055, 1.0, hz); add(G.lever, this.chromeM, 0.08, 1.0, hz - Math.sign(hz) * 0.055);
    for (const y of [0.3, 1.0, 1.8]) add(G.hinge, this.chromeM, 0.025, y, -hz * 1.24);
    if (rnd() < 0.55) { add(G.plate, this.plateM, 0.006, 1.15, hz * 2.15); add(G.toggle, this.slotM, 0.014, 1.15, hz * 2.15); }
  }
  shelf(g, side, z) {
    const G = this.geo, x = side * HW, s = -side;
    const pl = new THREE.Mesh(G.niche, this.shelfM); pl.position.set(x + s * 0.004, 1.19, z); pl.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    if (side > 0) pl.scale.x = -1; // espejo en la pared derecha
    g.add(pl);
    const add = (geo, m, dx, y, dz) => { const o = new THREE.Mesh(geo, m); o.position.set(x + s * dx, y, z + dz); if (side > 0) o.rotation.y = Math.PI; g.add(o); return o; };
    add(G.nicheJamb, this.paintM, 0.015, 1.2, -0.54); add(G.nicheJamb, this.paintM, 0.015, 1.2, 0.54); add(G.nicheHead, this.paintM, 0.016, 2.4, 0);
  }
  frame(g, side, y, z, w, h, mi, dark) {
    const x = side * HW, s = -side, ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    const bar = dark ? 0.045 : 0.035, d = 0.032, fm = dark ? this.walnutM : this.woodM;
    const put = (geo, m, dx, yy, dz, rot = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x + s * dx, yy, z + dz); if (rot) o.rotation.y = ry; else o.rotation.y = side > 0 ? Math.PI : 0; g.add(o); return o; };
    put(slab(w, bar, d, 0.006), fm, d / 2, y + h / 2 - bar / 2, 0, false); put(slab(w, bar, d, 0.006), fm, d / 2, y - h / 2 + bar / 2, 0, false);
    put(slab(bar, h, d, 0.006), fm, d / 2, y, -w / 2 + bar / 2, false); put(slab(bar, h, d, 0.006), fm, d / 2, y, w / 2 - bar / 2, false);
    put(new THREE.PlaneGeometry(w - bar * 1.6, h - bar * 1.6), this.matM, 0.008, y, 0);
    put(new THREE.PlaneGeometry((w - bar * 2) * 0.8, (h - bar * 2) * 0.82), this.artMs[mi], 0.01, y, 0);
  }
  gallery(g, side, z) { // composición como la de la foto: cuadro grande oscuro al centro y pequeños alrededor
    const pick = () => Math.floor(rnd() * this.artMs.length), sz = side < 0 ? 1 : -1;
    this.frame(g, side, 1.5, z, 0.62, 0.86, pick(), true);
    this.frame(g, side, 1.78, z - sz * 0.6, 0.36, 0.46, pick()); this.frame(g, side, 1.2, z - sz * 0.6, 0.36, 0.46, pick());
    this.frame(g, side, 1.86, z + sz * 0.62, 0.4, 0.52, pick()); this.frame(g, side, 1.2, z + sz * 0.64, 0.44, 0.44, pick());
    if (rnd() < 0.6) this.frame(g, side, 1.45, z - sz * 1.06, 0.3, 0.4, pick());
  }
  build(z0, plain) {
    const g = new THREE.Group(); g.position.z = z0; const G = this.geo, add = (geo, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; g.add(o); return o; };
    const zc = -SEG / 2;
    const f = add(G.floor, this.floorM, 0, 0, zc); f.rotation.x = -Math.PI / 2; f.receiveShadow = true;
    add(G.wall, this.wallM, -HW, H / 2, zc, Math.PI / 2); add(G.wall, this.wallM, HW, H / 2, zc, -Math.PI / 2);
    const c = add(G.ceil, this.ceilM, 0, H + 0.06, zc); c.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      add(G.base, this.paintM, s * (HW - 0.011), 0.065, zc, s > 0 ? Math.PI : 0);
      add(G.crown1, this.paintM, s * (HW - 0.025), H - 0.02, zc, s > 0 ? Math.PI : 0);
      add(G.crown2, this.paintM, s * (HW - 0.05), H + 0.035, zc, s > 0 ? Math.PI : 0);
    }
    for (const bz of [0, -6]) { add(G.beam, this.paintM, 0, H - 0.01, bz); }
    for (const sz of [-2, -4, -8, -10]) {
      const sp = add(G.spot, this.spotM, 0, H + 0.055, sz); sp.rotation.x = Math.PI / 2; const ring = add(G.spotRing, this.paintM, 0, H + 0.054, sz); ring.rotation.x = Math.PI / 2;
      const halo = new THREE.Sprite(this.haloM); halo.position.set(0, H + 0.02, sz); halo.scale.set(0.6, 0.6, 1); g.add(halo);
      const pool = add(G.pool, this.poolM, 0, 0.004, sz); pool.rotation.x = -Math.PI / 2;
    }
    for (const s of [-1, 1]) {
      const ao = add(G.aoFloor, this.aoM, s * (HW - 0.21), 0.003, zc); ao.rotation.set(-Math.PI / 2, 0, s > 0 ? Math.PI : 0);
      const aw = add(G.aoWall, this.aoWallM, s * (HW - 0.003), 0.25, zc, s < 0 ? Math.PI / 2 : -Math.PI / 2);
      if (rnd() < 0.5) { const oz = -1 - rnd() * 10; add(G.outlet, this.plateM, s * (HW - 0.006), 0.32, oz); for (const dy of [-0.025, 0.025]) add(G.outletHole, this.slotM, s * (HW - 0.012), 0.32 + dy, oz); }
    }
    // tres elementos por lado, como en la foto: puertas, librero, cuadros
    const slots = [-2.1, -6.1, -10.1];
    for (const side of (plain ? [] : [-1, 1])) {
      let last = '';
      for (const z of slots) {
        const r = rnd(); let k;
        if (side < 0) k = r < 0.4 ? 'door' : r < 0.68 ? 'shelf' : r < 0.9 ? 'gallery' : 'pair';
        else k = r < 0.42 ? 'door' : r < 0.84 ? 'gallery' : r < 0.94 ? 'pair' : 'shelf';
        if (k === last) k = k === 'door' ? 'gallery' : 'door';
        last = k; const zz = z + (rnd() - 0.5) * 0.4;
        if (k === 'door') this.door(g, side, zz);
        else if (k === 'shelf') this.shelf(g, side, zz);
        else if (k === 'gallery') this.gallery(g, side, zz);
        else { this.frame(g, side, 1.5, zz - 0.3, 0.46, 0.6, Math.floor(rnd() * 10)); this.frame(g, side, 1.62, zz + 0.3, 0.36, 0.46, Math.floor(rnd() * 10)); }
      }
    }
    this.merge(g);
    return g;
  }
  update(playerZ) {
    while (this.next > playerZ - 74 && (this.goalZ === undefined || this.next > this.goalZ - SEG)) { this.segs.push(this.take(this.next)); this.next -= SEG; }
    while (this.segs.length && this.segs[0].position.z - SEG > playerZ + 14) { const old = this.segs.shift(); old.visible = false; old.userData.free = true; }
  }
}

// Final del pasillo, como en las fotos: pared azul con puerta blanca al centro, apagador,
// puertas a los lados y un cuarto con luz cálida detrás. La puerta se abre cuando Leo se acerca.
export function buildGoal(world) {
  const g = new THREE.Group(), w = world, HWg = W / 2;
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  const OW = 0.92, OH = 2.1, side = HWg - OW / 2;
  // pared del fondo con el hueco de la puerta
  add(new THREE.BoxGeometry(side, H, 0.2), w.wallM, -(OW / 2 + side / 2), H / 2, -0.1);
  add(new THREE.BoxGeometry(side, H, 0.2), w.wallM, OW / 2 + side / 2, H / 2, -0.1);
  add(new THREE.BoxGeometry(OW, H - OH, 0.2), w.wallM, 0, OH + (H - OH) / 2, -0.1);
  // zoclo, moldura de techo y marco de la puerta
  for (const sx of [-1, 1]) add(rbox(side - 0.05, 0.13, 0.022, 0.008), w.paintM, sx * (OW / 2 + 0.08 + (side - 0.05) / 2), 0.065, 0.011);
  add(rbox(W, 0.09, 0.05, 0.02), w.paintM, 0, H - 0.02, 0.025); add(rbox(W, 0.05, 0.1, 0.02), w.paintM, 0, H + 0.035, 0.05);
  add(new THREE.BoxGeometry(W - 0.4, 0.015, 0.04), w.glowM, 0, H + 0.062, 0.12);
  for (const sx of [-1, 1]) add(rbox(0.1, 2.22, 0.032, 0.012), w.paintM, sx * (OW / 2 + 0.05), 1.11, 0.016);
  add(rbox(OW + 0.22, 0.11, 0.036, 0.012), w.paintM, 0, OH + 0.055, 0.018);
  add(new THREE.BoxGeometry(0.075, 0.12, 0.012), w.paintM, OW / 2 + 0.3, 1.15, 0.006); // apagador
  // hoja de la puerta (textura de la foto) con bisagra a la izquierda
  const pivot = new THREE.Group(); pivot.position.set(-OW / 2 + 0.01, 0, -0.03); g.add(pivot);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(OW - 0.02, OH - 0.02, 0.04), [w.paintM, w.paintM, w.paintM, w.paintM, w.doorTexM, w.doorTexM]);
  leaf.position.set((OW - 0.02) / 2, (OH - 0.02) / 2, 0); pivot.add(leaf);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), w.chromeM); knob.position.set(OW - 0.1, 1.0, 0.045); pivot.add(knob);
  // cuarto de mamá con luz cálida
  const warm = new THREE.MeshBasicMaterial({ color: '#f7dfba', toneMapped: false }), warm2 = new THREE.MeshBasicMaterial({ color: '#eccb9c', toneMapped: false });
  add(new THREE.PlaneGeometry(3.2, H), warm, 0, H / 2, -3.2);
  const lw = add(new THREE.PlaneGeometry(3.2, H), warm2, -1.6, H / 2, -1.6); lw.rotation.y = Math.PI / 2;
  const rw = add(new THREE.PlaneGeometry(3.2, H), warm2, 1.6, H / 2, -1.6); rw.rotation.y = -Math.PI / 2;
  const rc = add(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ color: '#fbe9cd', toneMapped: false }), 0, H, -1.6); rc.rotation.x = Math.PI / 2;
  const rf = add(new THREE.PlaneGeometry(3.2, 3.2), w.floorM, 0, 0.001, -1.6); rf.rotation.x = -Math.PI / 2;
  const light = new THREE.PointLight('#ffd3a0', 0, 7, 1.6); light.position.set(0, 1.5, 0.5); light.visible = false; g.add(light);
  // puertas a los lados y cuadros antes del final (como en la foto)
  w.door(g, -1, 1.7); w.door(g, 1, 1.7);
  w.gallery(g, -1, 5.0); w.gallery(g, 1, 5.4);
  // corazones para la celebración (ocultos hasta que Leo llega)
  const hs = new THREE.Shape(); hs.moveTo(0, -0.3); hs.bezierCurveTo(-0.5, 0.05, -0.3, 0.45, 0, 0.2); hs.bezierCurveTo(0.3, 0.45, 0.5, 0.05, 0, -0.3);
  const hg = new THREE.ExtrudeGeometry(hs, { depth: 0.06, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3 });
  const hm = ['#ff8fa8', '#ffb3c4', '#ff6f91'].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, emissive: c, emissiveIntensity: 0.35, transparent: true }));
  const hearts = [];
  for (let i = 0; i < 12; i++) { const h = new THREE.Mesh(hg, hm[i % 3]); h.scale.setScalar(0.12 + (i % 4) * 0.035); h.visible = false; g.add(h); hearts.push(h); }
  let openK = 0, burstT = -1;
  g.userData = {
    hearts, light,
    update(dt, open) {
      openK += ((open ? 1 : 0) - openK) * Math.min(1, dt * 2.2);
      pivot.rotation.y = openK * 1.45; light.intensity = openK * 3.2; light.visible = openK > 0.01;
      if (burstT >= 0) {
        burstT += dt;
        hearts.forEach((h, i) => {
          const t = burstT - i * 0.12; h.visible = t > 0 && t < 3.2; if (!h.visible) return;
          h.position.set(Math.sin(i * 2.4 + t * 2) * (0.25 + i * 0.03), 0.9 + t * 0.55, 0.85 + Math.cos(i * 1.7) * 0.15);
          h.rotation.y = Math.sin(t * 3 + i) * 0.6;
        });
        hm.forEach(m => m.opacity = Math.max(0, 1 - Math.max(0, burstT - 2.2) / 1.5));
        if (burstT > 5) burstT = 0; // repite suave mientras dure la celebración
      }
    },
    burst() { if (burstT < 0) burstT = 0; },
    reset() { burstT = -1; hearts.forEach(h => h.visible = false); openK = 0; },
  };
  return g;
}
