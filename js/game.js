import * as THREE from 'three';
import { make, loadGLBs, poseRun, mat, hasGLB } from './models.js';
import { World, buildGoal, W, H } from './world.js';
import { Sound } from './audio.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

{
const $ = id => document.getElementById(id);
const LANES = [-1.02, 0, 1.02];
const camFx = { roll: 0, fov: 0, dip: 0, shake: 0 };
const KINDS = {
  cubos: { w: 0.62, d: 0.35, h: 0.55, type: 'low' }, oso: { w: 0.55, d: 0.45, h: 0.6, type: 'low' },
  botas: { w: 0.62, d: 0.7, h: 0.42, type: 'low' }, tenis: { w: 0.6, d: 0.7, h: 0.28, type: 'low' },
  control: { w: 0.48, d: 0.35, h: 0.2, type: 'low' }, triciclo: { w: 0.82, d: 0.45, h: 0.6, type: 'low' },
  cesto: { w: 0.6, d: 0.6, h: 0.85, type: 'tall' }, maleta: { w: 0.5, d: 0.35, h: 1.0, type: 'tall' },
  plantas: { w: 0.56, d: 0.4, h: 1.1, type: 'tall' }, carrito: { w: 0.64, d: 0.4, h: 0.45, type: 'low' }, periquera: { w: 0.62, d: 0.62, h: 1.0, type: 'tall' }, mesa: { w: 1.05, d: 0.6, h: 0.86, type: 'over', clear: 0.74 },
};
const LOW = ['cubos', 'oso', 'botas', 'tenis', 'control', 'triciclo'], TALL = ['cesto', 'maleta', 'plantas', 'periquera'];

// ---------- render ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const SHOT = /[?&]shot\b/.test(location.search); const PR_MAX = SHOT ? (window.devicePixelRatio || 1) : Math.min(window.devicePixelRatio || 1, 1.5); let PR = PR_MAX;
renderer.setPixelRatio(PR);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8;
const scene = new THREE.Scene();
const FOG = new THREE.Color('#ddd5cc');
scene.background = FOG; scene.fog = new THREE.Fog(FOG, 22, 70);
const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 120);
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(renderer), 0.04).texture; pm.dispose(); }
scene.add(new THREE.HemisphereLight('#fff1de', '#c58a57', 0.55));
const sun = new THREE.DirectionalLight('#ffe9cf', 1.35); sun.position.set(1.5, 5, 3); scene.add(sun); scene.add(sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 4, bottom: -4, near: 0.5, far: 16 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035; sun.shadow.radius = 4;
const rim = new THREE.DirectionalLight('#ffffff', 0.55); rim.position.set(-2, 3.5, -5); scene.add(rim); scene.add(rim.target);
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; baseFov = w / h < 0.75 ? 70 : 60; camera.fov = baseFov; camera.updateProjectionMatrix(); }
let baseFov = 60;
addEventListener('resize', resize); resize();

const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(70,45,25,.26)'); g.addColorStop(1, 'rgba(70,45,25,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const shadowM = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
const shadowG = new THREE.PlaneGeometry(1, 1); shadowG.rotateX(-Math.PI / 2);
function blob(w, d) { const m = new THREE.Mesh(shadowG, shadowM); m.scale.set(w, 1, d); m.position.y = 0.004; m.renderOrder = 1; return m; }

// ---------- estado ----------
const aura = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.05, 10, 40), new THREE.MeshBasicMaterial({ color: '#8fd8f2', transparent: true, opacity: 0.55, depthWrite: false })); aura.rotation.x = Math.PI / 2; aura.visible = false; scene.add(aura);
const SPK = 48, spkGeo = new THREE.BufferGeometry(), spkPos = new Float32Array(SPK * 3), spkLife = new Float32Array(SPK), spkVel = [];
spkGeo.setAttribute('position', new THREE.BufferAttribute(spkPos, 3));
const spkTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(235,250,255,1)'); g.addColorStop(0.3, 'rgba(110,210,255,.9)'); g.addColorStop(1, 'rgba(120,210,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const spk = new THREE.Points(spkGeo, new THREE.PointsMaterial({ size: 0.06, map: spkTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); spk.frustumCulled = false; scene.add(spk);
for (let i = 0; i < SPK; i++) { spkVel.push(new THREE.Vector3()); spkPos[i * 3 + 1] = -10; }
let spkNext = 0, spkAcc = 0;
function sparkles(dt, emit) {
  if (emit) { spkAcc += dt * 34; while (spkAcc > 1) { spkAcc--; const i = spkNext++ % SPK; spkPos[i * 3] = P.x + (Math.random() - 0.5) * 0.35; spkPos[i * 3 + 1] = P.y + 0.05 + Math.random() * 0.2; spkPos[i * 3 + 2] = P.z + 0.1 + Math.random() * 0.2; spkVel[i].set((Math.random() - 0.5) * 0.6, -0.4 - Math.random() * 0.6, 1.5 + Math.random()); spkLife[i] = 0.6; } }
  for (let i = 0; i < SPK; i++) { if (spkLife[i] <= 0) { spkPos[i * 3 + 1] = -10; continue; } spkLife[i] -= dt; spkPos[i * 3] += spkVel[i].x * dt; spkPos[i * 3 + 1] += spkVel[i].y * dt; spkPos[i * 3 + 2] += spkVel[i].z * dt; }
  spkGeo.attributes.position.needsUpdate = true;
}
// reflejo brillante del piso (como el barniz de la foto), sigue a la cámara
const reflTex = new THREE.TextureLoader().load('assets/tex/reflejo.png'); reflTex.colorSpace = THREE.SRGBColorSpace;
const refl = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 46), new THREE.MeshBasicMaterial({ map: reflTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.3, toneMapped: false }));
refl.rotation.x = -Math.PI / 2; refl.renderOrder = 1; scene.add(refl);
// polvito al correr y caer
const dustTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(236,220,198,.9)'); g.addColorStop(0.5, 'rgba(230,212,188,.35)'); g.addColorStop(1, 'rgba(230,212,188,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const dust = Array.from({ length: 28 }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, depthWrite: false, opacity: 0 })); sp.visible = false; scene.add(sp); return { sp, life: 0, vx: 0, vz: 0, s0: 0.15 }; });
let dustI = 0, stepAcc = 0, stepSide = 1;
function puff(x, y, z, vx = 0, vz = 0.6, s0 = 0.14) { const d = dust[dustI++ % dust.length]; d.sp.position.set(x, y, z); d.life = 0.6; d.vx = vx; d.vz = vz; d.s0 = s0; d.sp.visible = true; }
function dustRing(x, z, n = 8) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; puff(x + Math.cos(a) * 0.1, 0.05, z + Math.sin(a) * 0.1, Math.cos(a) * 0.9, Math.sin(a) * 0.9 + 0.5, 0.18); } }
function updDust(dt) { for (const d of dust) { if (d.life <= 0) continue; d.life -= dt; const k = 1 - d.life / 0.6; d.sp.position.x += d.vx * dt; d.sp.position.z += d.vz * dt; d.sp.position.y += dt * 0.12; const sc = d.s0 + k * 0.42; d.sp.scale.set(sc, sc, 1); d.sp.material.opacity = 0.32 * (1 - k); if (d.life <= 0) d.sp.visible = false; } }
// destello dorado al agarrar un plátano
const GB = 60, gbGeo = new THREE.BufferGeometry(), gbPos = new Float32Array(GB * 3), gbVel = [], gbLife = new Float32Array(GB);
gbGeo.setAttribute('position', new THREE.BufferAttribute(gbPos, 3)); for (let i = 0; i < GB; i++) { gbVel.push(new THREE.Vector3()); gbPos[i * 3 + 1] = -10; }
const gbTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,235,1)'); g.addColorStop(0.3, 'rgba(255,220,110,.9)'); g.addColorStop(1, 'rgba(255,200,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const gb = new THREE.Points(gbGeo, new THREE.PointsMaterial({ size: 0.09, map: gbTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); gb.frustumCulled = false; scene.add(gb);
let gbI = 0;
function goldBurst(x, y, z) { for (let k = 0; k < 9; k++) { const i = gbI++ % GB; gbPos[i * 3] = x; gbPos[i * 3 + 1] = y; gbPos[i * 3 + 2] = z; const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2; gbVel[i].set(Math.cos(a) * 1.4, 0.6 + e * 1.2, Math.sin(a) * 1.4 + 1.5); gbLife[i] = 0.45; } }
function updGold(dt) { for (let i = 0; i < GB; i++) { if (gbLife[i] <= 0) { gbPos[i * 3 + 1] = -10; continue; } gbLife[i] -= dt; gbVel[i].y -= 4 * dt; gbPos[i * 3] += gbVel[i].x * dt; gbPos[i * 3 + 1] += gbVel[i].y * dt; gbPos[i * 3 + 2] += gbVel[i].z * dt; } gbGeo.attributes.position.needsUpdate = true; }
// chispas de colores (potenciadores)
const FXN = 220, fxGeo = new THREE.BufferGeometry(), fxPos = new Float32Array(FXN * 3), fxCol = new Float32Array(FXN * 3), fxVel = [], fxLife = new Float32Array(FXN), fxL0 = new Float32Array(FXN), fxGrav = new Float32Array(FXN);
fxGeo.setAttribute('position', new THREE.BufferAttribute(fxPos, 3)); fxGeo.setAttribute('color', new THREE.BufferAttribute(fxCol, 3)); for (let i = 0; i < FXN; i++) { fxVel.push(new THREE.Vector3()); fxPos[i * 3 + 1] = -10; }
const fxTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const fxPts = new THREE.Points(fxGeo, new THREE.PointsMaterial({ size: 0.085, map: fxTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); fxPts.frustumCulled = false; scene.add(fxPts);
let fxI = 0; const fxC = new THREE.Color();
function fxEmit(x, y, z, col, vx, vy, vz, life = 0.6, grav = 3) { const i = fxI++ % FXN; fxPos[i * 3] = x; fxPos[i * 3 + 1] = y; fxPos[i * 3 + 2] = z; fxC.set(col); fxCol[i * 3] = fxC.r; fxCol[i * 3 + 1] = fxC.g; fxCol[i * 3 + 2] = fxC.b; fxVel[i].set(vx, vy, vz); fxLife[i] = fxL0[i] = life; fxGrav[i] = grav; }
function fxBurst(x, y, z, col, n = 34, sp = 2.6) { for (let k = 0; k < n; k++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 2 - 0.6; fxEmit(x, y, z, col, Math.cos(a) * sp * (0.5 + Math.random() * 0.6), (1 + e) * sp * 0.55, Math.sin(a) * sp * (0.4 + Math.random() * 0.4) - 0.6, 0.5 + Math.random() * 0.3, 4); } }
function updFx(dt) { for (let i = 0; i < FXN; i++) { if (fxLife[i] <= 0) { fxPos[i * 3 + 1] = -10; continue; } fxLife[i] -= dt; const k = Math.max(0, fxLife[i] / fxL0[i]); fxVel[i].y -= fxGrav[i] * dt; fxPos[i * 3] += fxVel[i].x * dt; fxPos[i * 3 + 1] += fxVel[i].y * dt; fxPos[i * 3 + 2] += fxVel[i].z * dt; const c = fxCol; c[i * 3] *= 0.985 + 0.015 * k; c[i * 3 + 1] *= 0.985 + 0.015 * k; c[i * 3 + 2] *= 0.985 + 0.015 * k; } fxGeo.attributes.position.needsUpdate = true; fxGeo.attributes.color.needsUpdate = true; }
// onda expansiva al tomar un potenciador
const waveM = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
const shock = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 48), waveM); shock.rotation.x = -Math.PI / 2; shock.visible = false; scene.add(shock); let shockT = 0;
function powerFx(col) { vib(45); shockT = 0.55; waveM.color.set(col); shock.visible = true; fxBurst(P.x, 0.7 + P.y, P.z - 0.4, col, 40, 2.4); const f = $('pwFlash'); f.style.setProperty('--c', col); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
// letrero "x2" sobre Leo y números flotantes
const mkLabel = (txt, col, w = 128) => { const c = document.createElement('canvas'); c.width = w; c.height = 64; const x = c.getContext('2d'); x.font = '800 46px Baloo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 9; x.strokeStyle = '#2e2a44'; x.lineJoin = 'round'; x.strokeText(txt, w / 2, 34); x.fillStyle = col; x.fillText(txt, w / 2, 34); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const x2Spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: mkLabel('x2', '#ffc93d'), transparent: true, depthTest: false, toneMapped: false })); x2Spr.scale.set(0.5, 0.25, 1); x2Spr.visible = false; x2Spr.renderOrder = 5; scene.add(x2Spr);
const plusTex = { 5: mkLabel('+5', '#fff4b8'), 10: mkLabel('+10', '#ffc93d') };
const floats = Array.from({ length: 8 }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: plusTex[5], transparent: true, depthTest: false, toneMapped: false })); sp.visible = false; sp.renderOrder = 5; scene.add(sp); return { sp, t: 0 }; }); let flI = 0;
function floatNum(n, x, y, z) { const f = floats[flI++ % floats.length]; f.sp.material.map = plusTex[n]; f.sp.position.set(x, y, z); f.t = 0.75; f.sp.visible = true; }
function updPowerFx(dt) {
  if (shockT > 0) { shockT -= dt; const k = 1 - shockT / 0.55; shock.position.set(P.x, 0.04, P.z); shock.scale.setScalar(1 + k * 3.2); waveM.opacity = 0.75 * (1 - k); if (shockT <= 0) shock.visible = false; }
  for (const f of floats) if (f.t > 0) { f.t -= dt; f.sp.position.y += dt * 1.1; f.sp.position.z = Math.min(f.sp.position.z, P.z - 0.2); f.sp.material.opacity = Math.min(1, f.t * 3); const s = 0.36 + (0.75 - f.t) * 0.2; f.sp.scale.set(s, s / 2, 1); if (f.t <= 0) f.sp.visible = false; }
  const play = S.mode === 'play';
  // ardilla: chispas doradas girando alrededor de Leo
  if (play && magnetT > 0) for (let k = 0; k < 2; k++) { const a = S.t * 9 + k * Math.PI; fxEmit(P.x + Math.cos(a) * 0.55, 0.35 + P.y + Math.random() * 0.7, P.z + Math.sin(a) * 0.35, Math.random() < 0.5 ? 0xffc24a : 0xffe9a0, 0, 0.5, 1.2, 0.45, 0); }
  // tenis: estela azul en los pies y destellos al ir en el aire
  if (play && jumpT > 0) { fxEmit(P.x + (Math.random() - 0.5) * 0.3, 0.06 + P.y, P.z + 0.15, 0x7fdcff, (Math.random() - 0.5) * 0.6, 0.3 + Math.random() * 0.6, 2.4, 0.4, 0); if (!P.ground) fxEmit(P.x + (Math.random() - 0.5) * 0.7, P.y + Math.random() * 0.9, P.z + 0.3, 0xffffff, 0, 0, 5, 0.3, 0); }
  // x2: letrero dorado que late sobre la cabeza y chispas de monedas
  x2Spr.visible = play && dblT > 0 && (dblT > 2 || Math.sin(S.t * 16) > 0);
  if (x2Spr.visible) { const b = 1 + Math.sin(S.t * 7) * 0.08; x2Spr.position.set(P.x, 1.32 + P.y + Math.sin(S.t * 4) * 0.04, P.z); x2Spr.scale.set(0.5 * b, 0.25 * b, 1); if (Math.random() < 0.5) fxEmit(P.x + (Math.random() - 0.5) * 0.6, 1.2 + P.y, P.z, 0xffc93d, (Math.random() - 0.5) * 0.5, -0.4, 1.4, 0.6, 1.5); }
  // brillo de color en las orillas de la pantalla mientras dura el potenciador
  const col = dblT > 0 ? '#ffb02e' : jumpT > 0 ? '#4fc8f2' : magnetT > 0 ? '#ffc24a' : null, g = $('pwGlow');
  g.classList.toggle('on', play && !!col); if (col) g.style.setProperty('--c', col);
}
const landMark = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 40), new THREE.MeshBasicMaterial({ color: '#8fd8f2', transparent: true, opacity: 0.85, depthWrite: false }));
landMark.rotation.x = -Math.PI / 2; landMark.visible = false; landMark.renderOrder = 2; scene.add(landMark);
function updLandMark() {
  if (!(jumpT > 0 && !P.ground) || S.mode !== 'play') { landMark.visible = false; return; }
  const g = P.grav || 15.5, tl = (P.vy + Math.sqrt(Math.max(0, P.vy * P.vy + 2 * g * P.y))) / g, lz = P.z - speed * tl, lx = LANES[P.lane];
  const danger = obstacles.some(o => !o.hit && o.lane === P.lane && Math.abs(o.z - lz) < o.d / 2 + 0.6);
  landMark.visible = true; landMark.position.set(lx, 0.02, lz); landMark.material.color.set(danger ? '#ff5a6e' : '#8fd8f2'); landMark.scale.setScalar(danger ? 1.15 + Math.sin(S.t * 18) * 0.08 : 1);
}
const snd = new Sound();
const world = new World(scene);
const store = { get(k, d) { try { const v = localStorage.getItem('leo_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('leo_' + k, JSON.stringify(v)); } catch (e) {} } };
snd.sfx = store.get('sfx', true); snd.music = store.get('music', true);
let best = store.get('best', 0), level = store.get('lvl', 1);
let leo, papa, ardilla, goal, mama, cami, leoShadow, papaShadow;
const protos = {};
// objetos reciclados: se guardan al salir de pantalla y se reusan, sin crear ni tirar memoria al correr
const reuse = {};
function takeObj(key, mk) { const a = reuse[key]; const o = a && a.length ? a.pop() : mk(); o.visible = true; return o; }
function giveObj(key, o) { scene.remove(o); (reuse[key] || (reuse[key] = [])).push(o); }
function inst(kind) { if (hasGLB(kind) && GLB_ANIM(kind)) return make(kind); if (!protos[kind]) protos[kind] = make(kind); return protos[kind].clone(true); }
const GLB_ANIM = kind => { if (!protos['_a' + kind]) protos['_a' + kind] = { v: !!make(kind).userData.mixer }; return protos['_a' + kind].v; };

const S = { mode: 'loading', t: 0 };
let P; // jugador
let obstacles = [], bananas = [], powers = [], flying = [];
let INF = false, ptsAcc = 0, dblT = 0;
const baseSpeed = () => INF ? 7.4 : level === 1 ? 6.0 : 6.6;
// niveles 1 y 2: arrancan lento y suben poquito; nivel 3 (infinito): sube sin parar hasta 15 m/s
const levelSpeed = () => INF ? Math.min(15, 7.4 + dist / 85) : Math.min(level === 1 ? 7.8 : 8.8, baseSpeed() + dist / 230);
let nextRowZ, goalZ, levelLen, speed, dist, bananaCount, score, hearts, papaGap, papaTarget, papaHot, magnetT, jumpT, endT, camMode;

function resetRun() {
  for (const o of obstacles) giveObj('o:' + o.kind, o.obj); for (const b of bananas) giveObj('b', b.obj); for (const p of powers) giveObj('p:' + p.kind, p.obj); for (const f of flying) scene.remove(f.obj);
  obstacles = []; bananas = []; powers = []; flying = [];
  world.reset(); world.goalZ = undefined;
  if (goal) scene.remove(goal);
  level = Math.min(level, 3); INF = level >= 3;
  levelLen = INF ? Infinity : level === 1 ? 650 : 820;
  goalZ = -levelLen; goal = null;
  if (!INF) { world.goalZ = goalZ; goal = buildGoal(world); goal.position.z = goalZ - 0.5; scene.add(goal); }
  if (mama) { mama.visible = !INF; mama.position.set(0, 0, INF ? 50 : goalZ - 1.6); mama.rotation.set(0, 0, 0); mama.userData.cur = null; }
  $('progMama').classList.toggle('hide', INF); $('progStar').classList.toggle('hide', !INF);
  S.mamaOut = 0;
  P = { lane: 1, x: 0, y: 0, vy: 0, z: 0, ground: true, crawl: 0, invul: 0, prevLane: 1, run: 0, tilt: 0 };
  for (const w of walkers) { w.on = false; w.obj.visible = false; } S.walkT = 6;
  S.tutQ = []; S.tutCur = null; S.tScale = 1; $('tut').classList.add('hide');
  if (level === 1 && !store.get('tutDone', false)) S.tutQ = [{ z: -24, need: 'U', tx: '¡Desliza hacia arriba para saltar!' }, { z: -42, need: 'D', tx: '¡Desliza hacia abajo para agacharte!' }, { z: -60, need: 'S', tx: '¡Desliza a un lado para esquivar!' }];
  nextRowZ = S.tutQ.length ? -80 : -26; speed = baseSpeed(); dist = 0; bananaCount = 0; score = 0; hearts = 3; ptsAcc = 0; dblT = 0;
  papaGap = 9; papaTarget = 9; papaHot = 0; magnetT = 0; jumpT = 0; endT = 0; aura.visible = false;
  camiReset();
  leo.position.set(0, 0, 0); leo.rotation.set(0, Math.PI, 0); leo.scale.setScalar(1);
  papa.position.set(0.8, 0, 9); papa.visible = false; papa.rotation.set(0, Math.PI, 0);
  ardilla.visible = false;
  world.update(0);
  if (S.tutQ.length) { addObstacle('cubos', 1, -24); bananaArc(1, -24); addObstacle('mesa', 1, -42); bananaLine(1, -40.5, 3, 1.4); addObstacle('maleta', 1, -60); bananaLine(0, -57, 4); bananaLine(2, -57, 4); }
  updateHUD(true);
}
// ardillas que cruzan el pasillo caminando (solo adorno, no estorban)
const walkers = [];
function initWalkers() { for (let i = 0; i < 2; i++) { const a = make('ardilla'); a.visible = false; a.add(blob(0.42, 0.3)); scene.add(a); walkers.push({ obj: a, on: false }); } }
function stepWalkers(dt) {
  S.walkT = (S.walkT ?? 6) - dt;
  if (S.walkT <= 0 && dist > 25) {
    S.walkT = 7 + Math.random() * 9; const w = walkers.find(w => !w.on);
    if (w) { w.on = true; w.dir = Math.random() < 0.5 ? 1 : -1; w.x = -w.dir * 1.75; w.z = P.z - 18 - Math.random() * 10; w.sp = 0.7 + Math.random() * 0.5; w.pause = 0; w.px = (Math.random() - 0.5) * 1.4; w.obj.visible = true; }
  }
  for (const w of walkers) {
    if (!w.on) continue;
    const stop = w.pause > 0 && Math.abs(w.x - w.px) < 0.06;
    if (stop) { w.pause -= dt; w.obj.rotation.y = Math.PI * 0 + Math.sin(S.t * 2) * 0.4; animChar(w.obj, S.t, 'hello', dt, 'w'); }
    else { w.x += w.dir * w.sp * dt; w.obj.rotation.y = w.dir * Math.PI / 2; animChar(w.obj, S.t, 'walk', dt, 'w'); }
    w.obj.position.set(w.x, 0, w.z);
    if (Math.abs(w.x) > 1.95 || w.z > P.z + 5) { w.on = false; w.obj.visible = false; }
  }
}
function tutStep() {
  const q = S.tutQ[0]; if (!q || S.tutCur) return;
  const trig = q.need === 'U' ? 2.4 : q.need === 'D' ? 2.2 : 3.3;
  if (P.z - q.z < trig) { S.tutCur = q; const el = $('tut'); el.className = 'tut-' + q.need; $('tutTx').textContent = q.tx; }
}
function tutAct(dir) {
  const q = S.tutCur; if (!q) return;
  const ok = q.need === 'S' ? dir === 'L' || dir === 'R' : dir === q.need;
  if (!ok) return;
  S.tutQ.shift(); S.tutCur = null; $('tut').className = 'hide'; snd.good(); toast(S.tutQ.length ? '¡Muy bien!' : '¡Ya sabes jugar!');
  if (!S.tutQ.length) store.set('tutDone', true);
}

// ---------- generación ----------
function makeObstacle(kind) {
  const k = KINDS[kind]; const o = inst(kind);
  if (kind === 'plantas' && !hasGLB('plantas')) o.scale.setScalar(0.78);
  if (kind === 'botas' && hasGLB('botas')) { const o2 = inst('botas'); o2.rotation.set(0, 0.7, Math.PI / 2); o2.position.set(0.12, 0.11, 0.32); o.add(o2); }
  if (kind === 'tenis' && hasGLB('tenis')) { const o2 = inst('tenis'); o2.position.set(0.08, 0, 0.3); o2.rotation.y = 0.55; o.add(o2); }
  o.add(blob(k.w * 1.5, k.d * 1.8)); return o;
}
function addObstacle(kind, lane, z) {
  const k = KINDS[kind]; const o = takeObj('o:' + kind, () => makeObstacle(kind));
  const x = LANES[lane]; o.position.set(x, 0, z);
  if (kind === 'mesa') o.position.x = x;
  else if (kind === 'carrito') o.rotation.y = 0;
  else o.rotation.y = (Math.random() - 0.5) * 0.5;
  o.rotation.x = o.rotation.z = 0;
  scene.add(o); const ob = { obj: o, kind, lane, x, z, ...k }; obstacles.push(ob); return ob;
}
// carrito que cruza el pasillo de un lado a otro
function addCar(z) { const from = Math.random() < 0.5 ? 0 : 2, o = addObstacle('carrito', from, z); o.mv = { dir: from === 0 ? 1 : -1, sp: 1.5 + Math.min(1.2, dist / 900), on: false, wheels: [] }; o.obj.traverse(c => { if (c.userData.wheel) o.mv.wheels.push(c); }); o.obj.rotation.y = o.mv.dir * Math.PI / 2; bananaLine(1, z + 4, 4); return o; }
const POWER = { ardilla: { ring: '#ffd84d', scale: 1.3 }, superTenis: { ring: '#7fdcff', scale: 1.7 }, racimo: { ring: '#ffb02e', scale: 1.25 } };
const ringG = new THREE.TorusGeometry(0.45, 0.04, 8, 30), ringMs = {};
function makePower(kind) {
  const o = inst(kind); o.add(blob(0.5, 0.5));
  const ring = new THREE.Mesh(ringG, ringMs[kind] || (ringMs[kind] = new THREE.MeshBasicMaterial({ color: POWER[kind].ring }))); ring.rotation.x = Math.PI / 2; ring.position.y = 0.03; o.add(ring);
  return o;
}
function addPower(kind, lane, z) {
  const o = takeObj('p:' + kind, () => makePower(kind)), x = LANES[lane]; o.position.set(x, 0.15, z); o.rotation.set(0, 0, 0); o.scale.setScalar(POWER[kind].scale);
  scene.add(o); powers.push({ obj: o, x, z, kind });
}
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,250,200,.95)'); g.addColorStop(0.3, 'rgba(255,226,110,.6)'); g.addColorStop(0.65, 'rgba(255,205,60,.18)'); g.addColorStop(1, 'rgba(255,200,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const glowM = new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0.7, fog: false });
function makeBanana() {
  const o = inst('platano'); if (hasGLB('platano') && o.children[0]) o.children[0].position.y -= 0.17; const gl = new THREE.Sprite(glowM); gl.scale.set(0.78, 0.78, 1); gl.position.y = 0; gl.renderOrder = 2; gl.userData.glow = true; o.add(gl); o.userData.gl = gl; return o;
}
function addBanana(x, y, z) {
  const o = takeObj('b', makeBanana); o.position.set(x, y + 0.45, z); o.rotation.set(0, Math.random() * 6, 0); scene.add(o);
  bananas.push({ obj: o, x, y: y + 0.45, z, phase: Math.random() * 6, gl: o.userData.gl });
}
function bananaLine(lane, z, n, gap = 1.5) { for (let i = 0; i < n; i++) addBanana(LANES[lane], 0, z - i * gap); }
function bananaArc(lane, z) { for (let i = 0; i < 6; i++) { const t = i / 5; addBanana(LANES[lane], Math.sin(t * Math.PI) * 0.75, z + 2.4 - t * 4.8); } }
const pick = a => a[Math.floor(Math.random() * a.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// combinaciones: obligan a decidir; en el infinito se ponen más difíciles cada 200 m
function spawnPattern(z) {
  const tier = INF ? Math.min(4, Math.floor(dist / 200)) : level - 1;
  const opts = ['vallas', 'decide', 'tunel'];
  if (tier >= 1) opts.push('zigzag', 'carrito');
  if (tier >= 2) opts.push('zigzag', 'doble');
  if (tier >= 3) opts.push('carrito', 'escalera');
  const pt = pick(opts);
  if (pt === 'vallas') { for (const l of [0, 1, 2]) addObstacle(pick(LOW), l, z); bananaArc(pick([0, 1, 2]), z); return 0; }
  if (pt === 'tunel') { const t = pick([0, 1, 2]); for (const l of [0, 1, 2]) addObstacle(l === t ? pick(TALL) : 'mesa', l, z); bananaLine(pick([0, 1, 2].filter(l => l !== t)), z + 1.5, 3, 1.4); return 0; }
  if (pt === 'decide') { const [a, b, c] = shuffle([0, 1, 2]); addObstacle(pick(LOW), a, z); addObstacle('mesa', b, z); addObstacle(pick(TALL), c, z); bananaArc(a, z); return 0; }
  if (pt === 'zigzag') { const o1 = pick([0, 2]), o2 = 2 - o1; for (const l of [0, 1, 2]) if (l !== o1) addObstacle(pick(TALL), l, z); for (const l of [0, 1, 2]) if (l !== o2) addObstacle(pick(TALL), l, z - 6.5); bananaLine(o1, z + 3, 3); bananaLine(1, z - 2, 2); bananaLine(o2, z - 4.5, 3); return 6.5; }
  if (pt === 'doble') { const a = pick([0, 1, 2]); for (const l of [0, 1, 2]) addObstacle(l === a ? pick(LOW) : pick(TALL), l, z); const b = pick([0, 1, 2]); for (const l of [0, 1, 2]) if (l !== b) addObstacle('mesa', l, z - 7); bananaArc(a, z); return 7; }
  if (pt === 'escalera') { const s = pick([0, 2]); for (let i = 0; i < 3; i++) addObstacle(pick(TALL), Math.abs(s - i), z - i * 4.5); bananaLine(2 - s, z + 2, 6); return 9; }
  addCar(z); return 0;
}
function spawnRow(z) {
  const r = Math.random(); const lvl = Math.min(level, 6);
  const free = [0, 1, 2];
  const pChance = INF ? 0.2 + Math.min(4, Math.floor(dist / 200)) * 0.07 : level === 1 ? 0.08 : 0.16;
  if (dist > 70 && Math.random() < pChance) return spawnPattern(z);
  if (dist > (level === 1 ? 180 : 60) && Math.random() < (INF ? 0.1 : level === 1 ? 0.04 : 0.08)) { addCar(z); return 0; }
  if (r < 0.12 && dist > 40) { // mesa: gatear
    const lane = pick(free); addObstacle('mesa', lane, z);
    if (Math.random() < 0.5) { const o = pick(free.filter(l => l !== lane)); addObstacle(pick(TALL), o, z); }
    bananaLine(lane, z + 1.5, 3, 1.4);
  } else if (r < 0.5 - lvl * 0.03) { // uno
    const lane = pick(free); const kind = Math.random() < 0.55 ? pick(LOW) : pick(TALL); addObstacle(kind, lane, z);
    if (KINDS[kind].type === 'low' && Math.random() < 0.6) bananaArc(lane, z);
    else bananaLine(pick(free.filter(l => l !== lane)), z + 3, 5);
  } else if (r < 0.86) { // dos
    const open = pick(free); const used = free.filter(l => l !== open);
    for (const l of used) addObstacle(Math.random() < 0.5 ? pick(LOW) : pick(TALL), l, z);
    bananaLine(open, z + 4, 6);
  } else { // tres: al menos uno saltable
    const jl = pick(free);
    for (const l of free) addObstacle(l === jl ? pick(LOW) : (Math.random() < 0.5 ? pick(LOW) : pick(TALL)), l, z);
    bananaArc(jl, z);
  }
  if (Math.random() < 0.11 && magnetT <= 0 && jumpT <= 0 && dblT <= 0 && !powers.length && dist > 50) addPower(pick(['ardilla', 'superTenis', 'racimo']), pick(free), z - 5);
  return 0;
}

// ---------- entrada ----------
function act(dir) {
  if (S.mode !== 'play') return;
  tutAct(dir);
  if (dir === 'L' && P.lane > 0) { P.prevLane = P.lane; P.lane--; snd.lane(-1); }
  else if (dir === 'R' && P.lane < 2) { P.prevLane = P.lane; P.lane++; snd.lane(1); }
  else if (dir === 'U' && P.ground && P.crawl <= 0) { P.grav = jumpT > 0 ? 8.4 : 15.5; P.vy = jumpT > 0 ? 4.3 : 5.4; S.jumpAir = 2 * P.vy / P.grav; P.ground = false; S.onceKey = (S.onceKey || 0) + 1; snd.jump(jumpT > 0); camFx.fov += jumpT > 0 ? 4.5 : 2.5; }
  else if (dir === 'U' && P.crawl > 0) { P.crawl = 0; P.grav = jumpT > 0 ? 8.4 : 15.5; P.vy = jumpT > 0 ? 4.3 : 5.4; S.jumpAir = 2 * P.vy / P.grav; P.ground = false; S.onceKey = (S.onceKey || 0) + 1; snd.jump(jumpT > 0); camFx.fov += jumpT > 0 ? 4.5 : 2.5; }
  else if (dir === 'D') { if (!P.ground) P.vy = -10; if (P.crawl <= 0.25) S.onceKey = (S.onceKey || 0) + 1; P.crawl = 1.0; snd.crawl(); camFx.dip += 0.05; }
}
addEventListener('keydown', e => {
  const m = { ArrowLeft: 'L', a: 'L', ArrowRight: 'R', d: 'R', ArrowUp: 'U', w: 'U', ' ': 'U', ArrowDown: 'D', s: 'D' }[e.key];
  if (m) { act(m); e.preventDefault(); }
  if (e.key === 'Escape' || e.key === 'p') togglePause();
});
let sw = null;
addEventListener('pointerdown', () => { if (S.mode === 'story' && S.storyT > 0.4) endStory(); });
canvas.addEventListener('pointerdown', e => { sw = { x: e.clientX, y: e.clientY, used: false }; });
addEventListener('pointermove', e => {
  if (!sw || sw.used) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (Math.hypot(dx, dy) < 26) return;
  sw.used = true; act(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'L' : 'R') : (dy < 0 ? 'U' : 'D'));
});
addEventListener('pointerup', () => { sw = null; });
addEventListener('pointercancel', () => { sw = null; });

// ---------- UI ----------
const heartSVG = (on, ex) => ex ? `<svg viewBox="0 0 32 32" class="ex ${on ? '' : 'off'}"><path d="M16 28S3 20 3 11a6.5 6.5 0 0 1 13-2 6.5 6.5 0 0 1 13 2c0 9-13 17-13 17z" fill="${on ? '#ffb347' : 'rgba(255,255,255,.55)'}" stroke="${on ? '#fff' : '#e0b27a'}" stroke-width="2.5" ${on ? '' : 'stroke-dasharray="3 3"'}/>${on ? '<path d="M16 9.5l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#fff"/>' : ''}</svg>` : (on => `<svg viewBox="0 0 32 32" class="${on ? '' : 'off'}"><path d="M16 28S3 20 3 11a6.5 6.5 0 0 1 13-2 6.5 6.5 0 0 1 13 2c0 9-13 17-13 17z" fill="${on ? '#ff6f91' : '#d9d1c7'}" stroke="#fff" stroke-width="2.5"/></svg>`)(on);
const PW_ICON = { x2: '<span class="ic" style="background:#fff3cf;font:800 15px Baloo;color:#b5720a">x2</span>', ardilla: '<img src="assets/ui/ardilla.png" alt="">', tenis: '<span class="ic"><svg viewBox="0 0 32 32"><path d="M4 20c0-3 2-5 5-5h5l4-6h3c1 4 4 6 7 7v4z" fill="#fff" stroke="#2e2a44" stroke-width="2" stroke-linejoin="round"/><path d="M4 20h24v3H4z" fill="#7fdcff" stroke="#2e2a44" stroke-width="2"/></svg></span>' };
const STAR_URI = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#fff7dc"/><path d="M16 5l3.2 6.6 7.2.9-5.3 5 1.4 7.1L16 21.2l-6.5 3.4 1.4-7.1-5.3-5 7.2-.9z" fill="#ffc93d" stroke="#d89a0f" stroke-width="1.5"/></svg>');
const fmt = n => Math.floor(n).toLocaleString('es-MX');
let shownHearts = -1, shownBn = -1, pwKey = '';
function liveScore() { return Math.floor(ptsAcc) * level; }
function updateHUD(force) {
  if (bananaCount !== shownBn) { $('bn').textContent = bananaCount; if (shownBn >= 0) { const pl = $('bnPill'); pl.classList.add('bump'); setTimeout(() => pl.classList.remove('bump'), 140); } shownBn = bananaCount; }
  const left = Math.max(0, Math.ceil(levelLen - dist));
  const nar = innerWidth < 400; $('subL').innerHTML = INF ? `<b>${Math.floor(dist)}</b> m${nar ? '' : ' recorridos'}` : left > 0 && S.mode === 'play' ? `Faltan <b>${left}</b> m${nar ? '' : ' para mamá'}` : S.mode === 'play' ? 'Faltan <b>0</b> m para mamá' : '¡Llegaste con mamá!';
  $('pts').textContent = fmt(liveScore()); $('x2tag').classList.toggle('hide', !(dblT > 0));
  $('lvl').textContent = INF ? (nar ? 'Nivel ∞' : 'Nivel 3 · Infinito') : 'Nivel ' + level + (nar ? '' : ' de 3');
  $('bar').classList.toggle('inf', INF); if (INF) $('bigPts').textContent = fmt(liveScore());
  const p = INF ? Math.min(1, dist / Math.max(250, store.get('bestDist', 0))) : Math.min(1, dist / levelLen);
  $('progFill').style.width = (p * 100) + '%'; $('progLeo').style.left = `calc(${p * 100}% * 0.86)`;
  if (hearts !== shownHearts || force) { $('hearts').innerHTML = Array.from({ length: 5 }, (_, i) => heartSVG(i < hearts, i >= 3)).join(''); shownHearts = hearts; }
  const pw = [];
  if (magnetT > 0) pw.push(['ardilla', 'Ardilla imán', magnetT, '#e39a55']);
  if (jumpT > 0) pw.push(['tenis', 'Súper salto', jumpT, '#3fb6e8']);
  if (dblT > 0) pw.push(['x2', 'Puntos x2', dblT, '#f0a020']);
  $('power').classList.toggle('hide', !pw.length || S.mode !== 'play');
  const key = pw.map(x => x[0]).join();
  if (key !== pwKey) { $('power').innerHTML = pw.map(([k, n]) => `<div class="pw glass" data-k="${k}">${PW_ICON[k]}<span>${n}<i><u></u></i></span></div>`).join(''); pwKey = key; }
  for (const [k, , t, c] of pw) { const u = $('power').querySelector(`[data-k="${k}"] u`); if (u) { u.style.width = Math.max(0, t / 10 * 100) + '%'; u.style.background = c; } }
}
let toastT = 0;
function toast(txt) { const t = $('toast'); t.textContent = txt; t.classList.add('on'); toastT = 1.2; }
function show(id) {
  for (const s of ['title', 'pause', 'over', 'win', 'help', 'recs']) $(s).classList.toggle('hide', s !== id);
  const inGame = ['play', 'pause', 'dying', 'winning', 'count'].includes(S.mode); $('hud').classList.toggle('hide', !inGame);
  if (id !== 'win') $('confetti').classList.add('hide');
}
function topHTML(top, mark) {
  if (!top.length) return '<div class="muted" style="padding:10px 0">Todavía no hay carreras en el modo infinito. ¡Completa los niveles 1 y 2!</div>';
  const md = ['#ffc93d', '#c9d3dc', '#e3a272'];
  return '<div class="top">' + top.map((r, i) => `<div class="${r.t === mark ? 'me' : ''}"><i style="background:${md[i] || '#eee7dd'}">${i + 1}</i><b>${fmt(r.p)}</b><span>${r.d} m · ${r.b} 🍌</span></div>`).join('') + '</div>';
}
function setBest() { $('cBest').textContent = fmt(best); $('cLvl').textContent = level >= 3 ? '∞' : level; $('cBan').textContent = fmt(store.get('bananas', 0)); }
function toTitle() { S.mode = 'title'; resetRun(); leo.rotation.y = 0; camMode = 'title'; show('title'); setBest(); snd.stopMusic(); $('count').classList.add('hide'); }
function startGame() {
  snd.init(); if (snd.music) snd.startMusic();
  resetRun();
  if (INF) { S.mode = 'story'; S.storyT = 0; S.storyStep = 0; camMode = 'story'; show(null); $('skip').classList.remove('hide'); return; }
  S.mode = 'count'; S.countT = 3; S.countN = 4; camMode = 'intro'; S.introT = 0; show(null); updateHUD(true);
}
function stepCount(dt, real) {
  S.countT -= real; const n = Math.ceil(S.countT);
  if (n !== S.countN) {
    S.countN = n; const c = $('count'); c.classList.remove('hide', 'pop'); void c.offsetWidth; c.classList.add('pop');
    c.textContent = n > 0 ? n : '¡Ya!'; snd.count(n); if (n <= 0) snd.voice('voz1');
  }
  animChar(leo, S.t, 'wave', dt); leo.rotation.set(0, Math.PI, 0);
  if (S.countT <= 0) { S.mode = 'play'; setTimeout(() => { if (S.mode !== 'count') $('count').classList.add('hide'); }, 600); }
}
// ---------- nivel 3: mamá pregunta, Leo dice que no y sale corriendo de papá ----------
const STORY_END = 5.9, MX = -0.95, MZ = 1.05, LEO_YAW = Math.atan2(MX, MZ);
function bubbleAt(el, obj, h, on) {
  el.classList.toggle('on', on); if (!on) return;
  const v = tmpV.set(obj.position.x, h, obj.position.z).project(camera);
  const hw = el.offsetWidth / 2 + 8; el.style.left = Math.min(innerWidth - hw, Math.max(hw, (v.x + 1) / 2 * innerWidth)) + 'px'; el.style.top = ((1 - v.y) / 2 * innerHeight) + 'px';
}
function endStory() {
  $('bubM').classList.remove('on'); $('bubL').classList.remove('on'); $('skip').classList.add('hide');
  if (S.storyStep < 3) { S.storyStep = 3; snd.voice('corre'); toast('¡Corre, ahí viene papá!'); }
  leo.rotation.set(0, Math.PI, 0); leo.position.x = 0; papa.visible = false;
  // sin cuenta regresiva: Leo sale corriendo en cuanto papá grita
  S.mode = 'play'; camMode = 'intro'; S.introT = 0; show(null); updateHUD(true);
}
function stepStory(dt) {
  const t = (S.storyT += dt), st = S.storyStep;
  mama.visible = true; mama.position.set(MX, 0, MZ); mama.rotation.set(0, Math.atan2(-MX, -MZ), 0);
  papa.visible = false;
  if (st < 1 && t > 0.7) { S.storyStep = 1; snd.voice('teta'); }
  if (st < 2 && t > 2.8) { S.storyStep = 2; snd.voice('no'); }
  if (st < 3 && t > 5.05) { S.storyStep = 3; snd.voice('corre'); toast('¡Corre, ahí viene papá!'); camFx.shake = 0.06; }
  // Leo escucha, dice que no con la cabeza y, al oír a papá, voltea y arranca
  if (t < 2.8) { leo.rotation.set(0, LEO_YAW, 0); animChar(leo, S.t, 'idle', dt); }
  else if (t < 5.05) { leo.rotation.set(0, LEO_YAW + Math.sin((t - 2.8) * 11) * 0.42 * Math.max(0, 1 - (t - 2.8) / 2.2), 0); animChar(leo, S.t, 'idle', dt); }
  else { const k = Math.min(1, (t - 5.2) / 0.4), e = Math.max(0, k) ** 2 * (3 - 2 * Math.max(0, k)); leo.rotation.set(0, LEO_YAW + (Math.PI - LEO_YAW) * e, 0); animChar(leo, S.t, 'wait', dt); }
  animChar(mama, S.t, t < 5.05 ? 'wait' : 'idle', dt);
  bubbleAt($('bubM'), mama, 1.5, t > 0.7 && t < 2.75);
  bubbleAt($('bubL'), leo, 1.18, t > 2.8 && t < 5.0);
  if (t >= STORY_END) endStory();
}
function togglePause() {
  if (S.mode === 'play') { S.mode = 'pause'; $('pauseInfo').textContent = INF ? `Modo infinito · ${Math.floor(dist)} m` : `Nivel ${level} · ${Math.floor(dist)} de ${levelLen} m`; show('pause'); }
  else if (S.mode === 'pause') { S.mode = 'play'; show(null); }
}
function syncBtns() {
  document.querySelectorAll('[data-tog]').forEach(el => { const on = el.dataset.tog === 'sfx' ? snd.sfx : snd.music; el.classList.toggle('on', on); el.classList.toggle('off', !on); });
}
document.querySelectorAll('[data-tog]').forEach(el => el.onclick = () => {
  if (el.dataset.tog === 'sfx') { snd.sfx = !snd.sfx; store.set('sfx', snd.sfx); }
  else { snd.music = !snd.music; store.set('music', snd.music); if (snd.music) { snd.init(); if (S.mode !== 'title') snd.startMusic(); } else snd.stopMusic(); }
  syncBtns();
});
$('playBtn').onclick = startGame; $('againBtn').onclick = startGame; $('nextBtn').onclick = startGame; $('restartBtn').onclick = startGame;
$('pauseBtn').onclick = togglePause; $('resumeBtn').onclick = togglePause;
$('homeBtn').onclick = toTitle; $('home2Btn').onclick = toTitle; $('home3Btn').onclick = toTitle;
$('helpBtn').onclick = () => show('help'); $('recBtn').onclick = () => { $('recList').innerHTML = topHTML(store.get('top5', []), -1); show('recs'); }; $('recOk').onclick = () => show('title'); $('helpOk').onclick = () => show('title');
syncBtns();
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.mode === 'play') togglePause(); snd.ctx && snd.ctx.suspend().catch(() => {}); } else if (snd.ctx) snd.ctx.resume().catch(() => {}); });
// botón "atrás" de Android
window.__back = () => {
  if (S.mode === 'play') { togglePause(); return 'ok'; }
  if (!$('help').classList.contains('hide')) { show('title'); return 'ok'; }
  if (S.mode === 'pause') { togglePause(); return 'ok'; }
  if (S.mode === 'over' || S.mode === 'win') { toTitle(); return 'ok'; }
  return 'exit';
};

function finishScore() { score = liveScore(); S.newBest = score > best; if (S.newBest) { best = score; store.set('best', best); } store.set('bananas', store.get('bananas', 0) + bananaCount); }
function gameOver() {
  S.mode = 'dying'; S.dieT = 0; S.onceKey = (S.onceKey || 0) + 1; snd.hit(); snd.lose(); finishScore();
  papa.visible = true;
}
function win() {
  S.mode = 'winning'; S.winT = 0; S.burst = false; S.burst2 = S.burst3 = S.spin = false; S.spinA = 0; S.mamaOut = 1; snd.win(); setTimeout(() => snd.voice('voz2'), 350); finishScore();
}

// ---------- personajes animados ----------
const CLIP = { cwave: ['big_wave', 'wave', 'hello'], cthrow: ['throw'], cpush: ['push'], chappy: ['happy', 'groove', 'walking'], walk: ['walking', 'walk'], win: ['clapping', 'groove', 'happy', 'dance', 'walking'], fast: ['runfast', 'running', 'run'], wait: ['crouch', 'walking', 'idle'], cheer: ['hop', 'dance', 'walking'], party: ['shuffle', 'dance', 'walking', 'idle'], dash: ['runfast', 'running', 'run'], hello: ['hello', 'walking', 'idle'], run: ['running', 'run'], jump: ['jump_over', 'jumpcut', 'jump'], crawl: ['slide', 'charge', 'running'], wave: ['groove', 'happy', 'dance', 'walking', 'idle'], idle: ['idle', 'walking'], fall: ['tantrum', 'catch', 'slidedown', 'fall', 'walking'] };
const ONCE = { jump: true, fall: true, crawl: true, cthrow: true };
function animChar(o, t, mode, dt, key) {
  const u = o.userData;
  if (u.mixer) {
    const a = u.actions, keys = Object.keys(a);
    if (mode === 'run' && o === leo && speed > 10.5 && keys.some(k => k.includes('runfast'))) mode = 'fast';
    const want = (CLIP[mode] || CLIP.run).map(w => keys.find(k => k.includes(w))).find(Boolean) || keys[0];
    const okey = key !== undefined ? key : S.onceKey;
    const restart = ONCE[mode] && u.onceKey !== okey;
    if (u.cur !== want || restart) {
      const act = a[want];
      if (u.cur && a[u.cur] && u.cur !== want) a[u.cur].fadeOut(0.15);
      act.reset(); act.setLoop(ONCE[mode] ? THREE.LoopOnce : THREE.LoopRepeat); act.clampWhenFinished = !!ONCE[mode];
      act.fadeIn(u.cur ? 0.15 : 0).play(); u.cur = want; u.onceKey = okey;
    }
    const clipDur = a[want].getClip().duration;
    a[want].timeScale = mode === 'cthrow' ? (u.throwTS || 1.6) : mode === 'cpush' ? 1.3 : mode === 'jump' ? clipDur / (S.jumpAir || 0.7) : mode === 'run' ? Math.min(1.45, 0.9 + speed / 25) : mode === 'fast' ? Math.min(1.3, 0.85 + speed / 40) : mode === 'crawl' ? (want.includes('slide') ? clipDur / 1.05 : 1.3) : 1;
    u.mixer.update(dt);
    const inner = o.children[0];
    const crawl = mode === 'crawl' && !want.includes('slide');
    o.scale.setScalar(crawl ? 0.72 : 1); inner.rotation.x = crawl ? 0.25 : 0;
  } else poseRun(o, t, speed / 9, mode === 'fall' ? 'idle' : mode);
}

// ---------- Cami: la prima que ayuda ----------
const C = { mode: 'off', t: 0, x: 0, z: 0, next: 150, key: 0, done: false, obs: null, dir: 1, proj: null, throwPending: -1 };
let camiRing, camiHeart;
function camiFx() {
  camiRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 32), new THREE.MeshBasicMaterial({ color: '#ff8fb0', transparent: true, opacity: 0.8 })); camiRing.rotation.x = Math.PI / 2; camiRing.visible = false; scene.add(camiRing);
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#ff6f91'; x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.moveTo(32, 54); x.bezierCurveTo(4, 36, 6, 10, 24, 10); x.bezierCurveTo(30, 10, 32, 16, 32, 18); x.bezierCurveTo(32, 16, 34, 10, 40, 10); x.bezierCurveTo(58, 10, 60, 36, 32, 54); x.closePath(); x.fill(); x.stroke();
  x.fillStyle = '#fff'; x.font = '800 20px Nunito, sans-serif'; x.textAlign = 'center'; x.fillText('+1', 32, 38);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  camiHeart = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); camiHeart.scale.set(0.42, 0.42, 1); camiHeart.visible = false; scene.add(camiHeart);
}
function camiReset() { C.mode = 'off'; C.next = 150 + Math.random() * 60; C.throwPending = -1; if (cami) cami.visible = false; if (camiRing) camiRing.visible = camiHeart.visible = false; if (C.proj) { scene.remove(C.proj); C.proj = null; } }
function camiShow(x, z, ry) { C.x = x; C.z = z; cami.position.set(x, 0, z); cami.rotation.set(0, ry, 0); cami.visible = true; C.t = 0; C.key++; C.done = false; dustRing(x, z, 7); }
function camiThrowSoon() { if (cami && C.mode !== 'throw') C.throwPending = S.t + 0.5; }
function camiStep(dt) {
  if (!cami) return;
  C.t += dt;
  // ¿empieza algo nuevo?
  if (C.throwPending > 0 && S.t >= C.throwPending && papa.visible) {
    C.throwPending = -1; if (camiRing) camiRing.visible = camiHeart.visible = false;
    if (C.mode === 'push' && C.obs) { C.obs.x = C.dir * (W / 2 - 0.36); C.obs.obj.position.x = C.obs.x; }
    const side = papa.position.x >= P.x ? 1 : -1;
    C.mode = 'throw'; C.released = false; camiShow(side * (W / 2 - 0.32), P.z - 9, side > 0 ? -0.45 : 0.45);
    const dadZ = P.z + papaGap, rel = Math.max(0.6, (dadZ - C.z - 1.2) / Math.max(4, speed));
    cami.userData.throwTS = THREE.MathUtils.clamp(2.4 / rel, 1.2, 3.2);
  } else if (C.mode === 'off' && dist > C.next && dist < levelLen - 40) {
    C.next = dist + 170 + Math.random() * 130; const want = C.force; C.force = null;
    const big = obstacles.find(o => o.type === 'tall' && !o.hit && o.lane === P.lane && P.z - o.z > 20 && P.z - o.z < 34);
    if (big && (want === 'push' || (!want && Math.random() < 0.6))) {
      C.mode = 'push'; C.obs = big; big.hit = true; // ya no estorba
      C.dir = big.lane === 0 ? -1 : big.lane === 2 ? 1 : (Math.random() < 0.5 ? -1 : 1);
      C.ox = big.x; camiShow(big.x - C.dir * 0.62, big.z, C.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    } else if (hearts < 5) {
      const lanes = [0, 1, 2].filter(l => !obstacles.some(o => o.lane === l && Math.abs(o.z - (P.z - 32)) < 5));
      if (lanes.length) { const l = lanes[Math.floor(Math.random() * lanes.length)]; C.mode = 'wave'; camiShow(LANES[l], P.z - 32, 0); camiRing.visible = camiHeart.visible = true; }
    }
  }
  if (C.mode === 'off') return;
  if (C.mode === 'wave') {
    if (!C.done) {
      camiRing.position.set(C.x, 0.03, C.z); camiHeart.position.set(C.x, 1.75 + Math.sin(S.t * 4) * 0.06, C.z);
      animChar(cami, S.t, 'cwave', dt, C.key);
      if (Math.abs(C.z - P.z) < 0.7 && Math.abs(C.x - P.x) < 0.55) {
        C.done = true; if (hearts >= 5) { toast('¡Ya tienes las 5 vidas!'); snd.banana(1); } else { hearts++; snd.life(); toast(hearts > 3 ? '¡Vida extra de Cami!' : '¡Cami te dio una vida!'); fxBurst(P.x, 0.9, P.z, 0xff7fa8, 26, 2.2); } camiRing.visible = camiHeart.visible = false; updateHUD(true);
        C.dodge = C.x + (C.x >= 0 ? 0.55 : -0.55); C.key++;
      }
    } else { C.x += (C.dodge - C.x) * Math.min(1, dt * 6); cami.position.x = C.x; animChar(cami, S.t, 'chappy', dt, C.key); }
  } else if (C.mode === 'push') {
    const o = C.obs, k = Math.min(1, C.t / 1.7), wallX = C.dir * (W / 2 - 0.36);
    if (o && o.obj.parent) { o.x = C.ox + (wallX - C.ox) * (k * k * (3 - 2 * k)); o.obj.position.x = o.x; }
    if (k < 1) { cami.position.x = (o ? o.x : C.x) - C.dir * 0.62; animChar(cami, S.t, 'cpush', dt, C.key); }
    else { if (!C.done) { C.done = true; C.key++; toast('¡Cami quitó el obstáculo!'); } cami.rotation.y += (0 - cami.rotation.y) * Math.min(1, dt * 4); animChar(cami, S.t, 'chappy', dt, C.key); }
  } else if (C.mode === 'throw') {
    animChar(cami, S.t, 'cthrow', dt, C.key);
    const ts = cami.userData.throwTS || 1.6;
    if (!C.released && C.t * ts >= 2.4) {
      C.released = true; snd.throwIt();
      C.proj = inst('tenis'); C.proj.scale.setScalar(0.75); scene.add(C.proj);
      C.pt = 0; C.p0 = new THREE.Vector3(C.x, 1.25, C.z + 0.3);
    }
    if (C.proj) {
      C.pt += dt / 0.38; const target = new THREE.Vector3(papa.position.x, 1.55, papa.position.z);
      const k = Math.min(1, C.pt); C.proj.position.lerpVectors(C.p0, target, k); C.proj.position.y += Math.sin(k * Math.PI) * 0.5; C.proj.rotation.x += dt * 18; C.proj.rotation.z += dt * 9;
      if (k >= 1) { scene.remove(C.proj); C.proj = null; snd.bonk(); papaHot = 0; papaGap += 1.2; S.papaWobble = 0.8; toast('¡Cami le aventó un tenis a papá!'); C.key++; C.mode = 'cheer'; }
    }
  } else if (C.mode === 'cheer') animChar(cami, S.t, 'chappy', dt, C.key);
  if (C.z > P.z + 6 && !C.proj) { cami.visible = false; C.mode = 'off'; camiRing.visible = camiHeart.visible = false; }
}

// ---------- confeti ----------
function confetti() {
  const cv = $('confetti'); cv.classList.remove('hide'); const x = cv.getContext('2d');
  const W = cv.width = innerWidth * devicePixelRatio, H = cv.height = innerHeight * devicePixelRatio;
  const cols = ['#ffd35a', '#7ed9c1', '#ff7e9d', '#8ccbff', '#ffb48f', '#c9b8ff'];
  const ps = Array.from({ length: 140 }, () => ({ x: Math.random() * W, y: -Math.random() * H * 0.6, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, s: (6 + Math.random() * 8) * devicePixelRatio, c: cols[Math.floor(Math.random() * 6)] }));
  let f = 0;
  (function tick() {
    if (cv.classList.contains('hide') || f++ > 420) { x.clearRect(0, 0, W, H); return; }
    x.clearRect(0, 0, W, H);
    for (const p of ps) { p.x += p.vx; p.y += p.vy * devicePixelRatio; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }
    requestAnimationFrame(tick);
  })();
}

// ---------- bucle ----------
const clock = new THREE.Clock(); const perf = { ema: 1 / 60, t: 0 };
const tmpV = new THREE.Vector3(), tmpL = new THREE.Vector3(), camLook = new THREE.Vector3(0, 0.7, -5);
const fps = { last: 0, n: 0, sum: 0, half: false, skip: false };
function loop(now = 0) {
  requestAnimationFrame(loop);
  // pantallas de 120 Hz: se dibuja uno de cada dos cuadros (60 por segundo), misma imagen y la mitad de trabajo
  if (fps.n < 90) { if (fps.last) { const d = now - fps.last; if (d > 4 && d < 40) { fps.sum += d; fps.n++; } } fps.last = now; if (fps.n === 90) fps.half = fps.sum / 90 < 10.2; }
  if (fps.half && (fps.skip = !fps.skip)) return;
  const raw = clock.getDelta(), dt = Math.min(raw, 1 / 30); S.t += dt;
  // resolución adaptativa: baja si el teléfono se traba, sube si va sobrado
  perf.ema += (Math.min(raw, 0.1) - perf.ema) * 0.05; perf.t += raw;
  if (perf.t > 1.5 && !document.hidden && !SHOT) {
    perf.t = 0;
    if (perf.ema > 1 / 42 && PR > 0.75) { PR = Math.max(0.75, PR - 0.25); renderer.setPixelRatio(PR); resize(); }
    else if (perf.ema < 1 / 57 && PR < PR_MAX && (perf.up = (perf.up || 0) + 1) > 3) { perf.up = 0; PR = Math.min(PR_MAX, PR + 0.25); renderer.setPixelRatio(PR); resize(); }
  }
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  if (S.mode === 'play') { S.tScale += ((S.tutCur ? 0.03 : 1) - S.tScale) * Math.min(1, raw * (S.tutCur ? 9 : 5)); step(dt * S.tScale); tutStep(); }
  else if (S.mode === 'count') { stepCount(dt, Math.min(raw, 0.25)); world.update(P.z); }
  else if (S.mode === 'dying') stepDie(dt);
  else if (S.mode === 'winning') stepWin(dt);
  else if (S.mode === 'title') { animChar(leo, S.t, 'wave', dt); ardilla.visible = false; }
  else if (S.mode === 'story') { stepStory(dt); world.update(0); }
  if (INF && mama && S.mode !== 'story') { mama.visible = leo.position.z > -16 && S.mode !== 'title'; if (mama.visible) { mama.position.set(MX, 0, MZ); mama.rotation.set(0, Math.PI - 0.3, 0); animChar(mama, S.t, 'idle', dt); } }
  if (goal) {
    const dGoal = leo.position.z - goalZ, ending = S.mode === 'winning' || S.mode === 'win';
    const open = (S.mode === 'play' || ending) && dGoal < 17;
    goal.userData.update(dt, open);
    if (mama) {
      // mamá sale del cuarto cuando se abre la puerta, y se agacha a esperar a Leo
      if (S.spin && ending) { /* mamá la mueve stepWin */ } else {
      if (open) S.mamaOut = Math.min(1, (S.mamaOut || 0) + dt / 1.8);
      const k = S.mamaOut || 0, ez = goalZ - 1.6 + k * 1.85;
      mama.position.set(0, 0, ez); mama.rotation.set(0, 0, 0);
      if (ending) animChar(mama, S.t, 'cheer', dt);
      else if (k > 0 && k < 1) animChar(mama, S.t, 'walk', dt);
      else if (dGoal < 85) animChar(mama, S.t, 'wait', dt);
      }
    }
  }
  for (const b of bananas) b.obj.rotation.y += dt * 2.5;
  glowM.opacity = 0.62 + Math.sin(S.t * 5) * 0.18; const gs = 1 + Math.sin(S.t * 5) * 0.06; for (const b of bananas) if (b.gl) b.gl.scale.set(0.78 * gs, 0.78 * gs, 1);
  for (const p of powers) { if (p.obj.userData.mixer) animChar(p.obj, S.t, 'hello', dt); else p.obj.rotation.y += dt * 1.5; }
  updDust(dt); updGold(dt); updFx(dt); updPowerFx(dt);
  updateCam(dt);
  leoShadow.position.set(leo.position.x, 0.005, leo.position.z); const sc = 0.55 / (1 + leo.position.y * 1.2); leoShadow.scale.set(sc, 1, sc * 0.9);
  papaShadow.visible = papa.visible; papaShadow.position.set(papa.position.x, 0.005, papa.position.z);
  { const q = 6 / 1024 * 2, sx = Math.round(leo.position.x / q) * q, sz = Math.round(leo.position.z / q) * q; sun.position.set(sx + 1.8, 6, sz + 1.5); sun.target.position.set(sx, 0, sz - 2.5); } rim.position.set(leo.position.x - 2, 3.5, leo.position.z - 5); rim.target.position.copy(leo.position);
  renderer.render(scene, camera);
}

function step(dt) {
  if (camMode === 'intro') { S.introT += dt; if (S.introT > 0.9) camMode = 'follow'; }
  speed = levelSpeed();
  const dz = speed * dt; P.z -= dz; dist += dz; ptsAcc += dz * (dblT > 0 ? 2 : 1);
  // carril
  const tx = LANES[P.lane]; P.tilt = THREE.MathUtils.clamp((tx - P.x) * 0.6, -0.35, 0.35); P.x += (tx - P.x) * Math.min(1, dt * 13);
  // salto / gateo
  if (!P.ground) { P.vy -= (P.vy < -9 ? 15.5 : (P.grav || 15.5)) * dt; P.y += P.vy * dt; if (P.y > 1.2) { P.y = 1.2; P.vy = Math.min(P.vy, 0); } if (P.y <= 0) { const imp = Math.min(1, -P.vy / 6); P.y = 0; P.vy = 0; P.ground = true; snd.land(); dustRing(P.x, P.z + 0.05, imp > 0.5 ? 9 : 6); camFx.dip += 0.07 * imp; camFx.shake = Math.max(camFx.shake, 0.018 * imp); } }
  sparkles(dt, !P.ground && jumpT > 0);
  if (P.ground && P.crawl <= 0) { stepAcc += dt * speed; if (stepAcc > 1.9) { stepAcc = 0; stepSide = -stepSide; snd.footstep(0.9 + Math.random() * 0.2); puff(P.x + stepSide * 0.09, 0.04, P.z + 0.12, stepSide * 0.15, 0.8); } }
  else if (P.crawl > 0.6 && P.ground) { stepAcc += dt * speed; if (stepAcc > 1.2) { stepAcc = 0; puff(P.x + (Math.random() - 0.5) * 0.3, 0.04, P.z + 0.2, 0, 1, 0.2); } }
  if (P.crawl > 0) P.crawl -= dt;
  P.invul = Math.max(0, P.invul - dt);
  const mode = !P.ground ? 'jump' : P.crawl > 0 ? 'crawl' : 'run';
  leo.position.set(P.x, P.y, P.z); leo.rotation.set(0, Math.PI, -P.tilt * 0.4);
  animChar(leo, S.t, mode, dt);
  leo.visible = P.invul > 0 ? Math.floor(S.t * 14) % 2 === 0 : true;

  // generar
  world.update(P.z);
  while (nextRowZ > P.z - 75 && nextRowZ > goalZ + 45) { const extra = spawnRow(nextRowZ) || 0; nextRowZ -= extra + (INF ? Math.max(8.5, 14 - dist / 160) : Math.max(11, 16.5 - level - dist / 220)) + Math.random() * 6; }

  // carritos en movimiento
  for (const o of obstacles) if (o.mv) {
    if (!o.mv.on && P.z - o.z < 19) { o.mv.on = true; snd.toyCar(); }
    if (o.mv.on && !o.hit) {
      o.x += o.mv.dir * o.mv.sp * dt;
      if (o.x > LANES[2] + 0.25 || o.x < LANES[0] - 0.25) { o.mv.dir *= -1; o.obj.rotation.y = o.mv.dir * Math.PI / 2; }
      o.obj.position.x = o.x; o.lane = o.x < -0.5 ? 0 : o.x > 0.5 ? 2 : 1;
      for (const w of o.mv.wheels) w.rotation.x += o.mv.sp * dt * 9;
      o.obj.position.y = Math.abs(Math.sin(S.t * 18)) * 0.012;
    }
  }
  // colisiones
  const top = P.y + (P.crawl > 0 ? 0.42 : 0.95);
  for (const o of obstacles) {
    if (o.hit || Math.abs(o.z - P.z) > o.d / 2 + 0.2 || Math.abs(o.x - P.x) > o.w / 2 + 0.22) continue;
    let hit = false;
    if (o.type === 'low') hit = P.y < o.h - 0.06;
    else if (o.type === 'tall') hit = jumpT > 0 ? P.y < o.h - 0.3 : true;
    else if (o.type === 'over') hit = top > o.clear && P.y < o.h;
    if (hit) hurt(o);
  }
  // plátanos
  for (let i = bananas.length - 1; i >= 0; i--) {
    const b = bananas[i];
    if (magnetT > 0 && Math.abs(b.z - P.z) < 9 && b.z < P.z + 1) { b.x += (P.x - b.x) * Math.min(1, dt * 9); b.y += (P.y + 0.5 - b.y) * Math.min(1, dt * 9); b.z += (P.z - b.z) * Math.min(1, dt * 6); b.obj.position.set(b.x, b.y, b.z); if (Math.random() < 0.6) fxEmit(b.x, b.y, b.z, 0xffd86a, 0, 0.2, 0, 0.3, 0); }
    if (Math.abs(b.z - P.z) < 0.55 && Math.abs(b.x - P.x) < 0.5 && Math.abs(b.y - (P.y + 0.45)) < 0.6) { bananaCount++; ptsAcc += dblT > 0 ? 10 : 5; snd.banana(bananaCount); goldBurst(b.x, b.y, b.z); if (dblT > 0) floatNum(10, b.x, b.y + 0.35, b.z); giveObj('b', b.obj); bananas.splice(i, 1); continue; }
    if (b.z > P.z + 6) { giveObj('b', b.obj); bananas.splice(i, 1); }
  }
  // ardilla imán
  for (let i = powers.length - 1; i >= 0; i--) {
    const p = powers[i]; p.obj.position.y = p.obj.userData.mixer ? 0 : 0.12 + Math.abs(Math.sin(S.t * 4)) * 0.12; if (p.kind === 'superTenis' || p.kind === 'racimo') { p.obj.children.forEach(c => { if (c.geometry && c.geometry.type === 'TorusGeometry') c.position.y = 0.03 - p.obj.position.y; }); }
    if (Math.abs(p.z - P.z) < 0.7 && Math.abs(p.x - P.x) < 0.6) { if (p.kind === 'superTenis') { jumpT = 10; toast('¡Súper salto!'); snd.powerTenis(); powerFx('#4fc8f2'); } else if (p.kind === 'racimo') { dblT = 10; toast('¡Puntos x2!'); snd.powerX2(); powerFx('#ffb02e'); } else { magnetT = 10; toast('¡Ardilla imán!'); snd.powerArdilla(); powerFx('#ffc24a'); } camFx.fov += 5; camFx.shake = Math.max(camFx.shake, 0.02); giveObj('p:' + p.kind, p.obj); powers.splice(i, 1); continue; }
    if (p.z > P.z + 6) { giveObj('p:' + p.kind, p.obj); powers.splice(i, 1); }
  }
  if (jumpT > 0 && jumpT - dt <= 0) snd.powerEnd();
  if (dblT > 0) { dblT -= dt; if (dblT <= 0) snd.powerEnd(); }
  if (magnetT > 0 && magnetT - dt <= 0) snd.powerEnd();
  if (jumpT > 0) { jumpT -= dt; aura.visible = P.ground; aura.position.set(P.x, 0.02 + P.y, P.z); const k = 1 + Math.sin(S.t * 10) * 0.08; aura.scale.set(k, k, k); aura.material.opacity = jumpT < 2 ? (Math.sin(S.t * 14) > 0 ? 0.55 : 0.2) : 0.55; } else aura.visible = false;
  if (magnetT > 0) {
    magnetT -= dt; ardilla.visible = true;
    const side = P.lane === 2 ? -1 : 1;
    ardilla.position.lerp(tmpV.set(P.x + side * 0.6, ardilla.userData.mixer ? 0 : Math.abs(Math.sin(S.t * 12)) * 0.12, P.z - 0.4), Math.min(1, dt * 8)); ardilla.rotation.set(0, Math.PI, 0); if (ardilla.userData.mixer) animChar(ardilla, S.t, 'dash', dt);
  } else ardilla.visible = false;
  // limpiar
  for (let i = obstacles.length - 1; i >= 0; i--) if (obstacles[i].z > P.z + 6) { giveObj('o:' + obstacles[i].kind, obstacles[i].obj); obstacles.splice(i, 1); }
  for (let i = flying.length - 1; i >= 0; i--) { const f = flying[i]; f.t += dt; f.vy -= 14 * dt; f.obj.position.x += f.vx * dt; f.obj.position.y = Math.max(0, f.obj.position.y + f.vy * dt); f.obj.rotation.z += f.spin * dt; f.obj.rotation.x += f.spin * 0.5 * dt; if (f.t > 1.5) { scene.remove(f.obj); flying.splice(i, 1); } }

  // papá
  papaHot = Math.max(0, papaHot - dt); papaTarget = papaHot > 0 ? 2.1 : 9;
  papaGap += (papaTarget - papaGap) * Math.min(1, dt * (papaHot > 0 ? 3 : 0.8));
  papa.visible = papaGap < 7.5; papa.position.set(P.x * 0.5 + (P.lane === 0 ? 0.72 : -0.72), 0, P.z + papaGap); papa.rotation.set(0, Math.PI, 0);
  if (papa.visible && (S.papaStepT = (S.papaStepT || 0) + dt) > 0.3) { S.papaStepT = 0; snd.papaStep(Math.max(0, 1 - (papaGap - 2) / 5.5)); if (papaGap < 3) vib(18); }
  if (papa.visible) { const pj = !P.ground && papa.userData.mixer; papa.position.y = pj ? P.y * 0.6 : 0; animChar(papa, S.t * 0.8, pj ? 'jump' : 'run', dt); if (S.papaWobble > 0) { S.papaWobble -= dt; papa.rotation.z = Math.sin(S.papaWobble * 22) * 0.18 * S.papaWobble; papa.rotation.y = Math.PI + Math.sin(S.papaWobble * 9) * 0.4; } }

  camiStep(dt); stepWalkers(dt); updLandMark();
  // meta
  if (P.z <= goalZ + 1.6) win();
  if (Math.floor(S.t * 10) % 2 === 0) updateHUD();
}
function vib(ms) { try { if (window.LeoNative) LeoNative.vibrate(ms); else if (window.webkit && webkit.messageHandlers && webkit.messageHandlers.leo) webkit.messageHandlers.leo.postMessage(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }
function hurt(o) {
  if (P.invul > 0) { return; }
  o.hit = true; hearts--; P.invul = 1.6; papaHot = 4; snd.hit(); camFx.shake = 0.1;
  vib(140);
  // el objeto sale volando
  const i = obstacles.indexOf(o); if (i >= 0) obstacles.splice(i, 1);
  flying.push({ obj: o.obj, t: 0, vx: (o.x <= P.x ? -1 : 1) * (2 + Math.random() * 2), vy: 4, spin: (Math.random() - 0.5) * 12 });
  if (P.lane !== P.prevLane && Math.abs(P.x - o.x) > 0.35) P.lane = P.prevLane; // choque de lado: regresa al carril
  updateHUD(true);
  if (hearts <= 0) gameOver(); else { toast(hearts === 1 ? '¡Cuidado, papá te alcanza!' : '¡Ups!'); camiThrowSoon(); }
}
function stepDie(dt) {
  S.dieT += dt; const t = S.dieT;
  // papá alcanza a Leo y lo carga
  papa.visible = true;
  const glbPapa = !!papa.userData.mixer, side = P.x > 0 ? 1 : -1;
  const target = glbPapa ? tmpV.set(P.x + side * 0.75, 0, P.z + 0.1) : tmpV.set(P.x + 0.05, 0, P.z + 0.45);
  papa.position.lerp(target, Math.min(1, dt * 4)); papa.position.y = 0;
  if (glbPapa && t >= 0.7) { papa.rotation.set(0, -side * Math.PI / 2, 0); animChar(papa, S.t, 'party', dt); }
  else { papa.rotation.set(0, Math.PI, 0); animChar(papa, S.t, t < 0.6 ? 'run' : 'idle', dt); }
  if (leo.userData.mixer) { leo.position.y = 0; leo.rotation.set(0, Math.PI, 0); animChar(leo, S.t, 'fall', dt); }
  else if (t > 0.6) { const k = Math.min(1, (t - 0.6) / 0.5); leo.position.y = k * 0.75; leo.rotation.set(0, Math.PI + k * Math.PI, 0); animChar(leo, S.t, 'idle', dt); }
  else animChar(leo, S.t, 'idle', dt);
  leo.visible = true; ardilla.visible = false;
  if (t > (leo.userData.mixer ? 4.6 : 2.0) && S.mode === 'dying') {
    S.mode = 'over'; show('over');
    $('oScore').textContent = fmt(score); $('oBan').textContent = bananaCount; $('oDist').textContent = Math.floor(dist);
    const bd = store.get('bestDist', 0); if (INF && dist > bd) store.set('bestDist', Math.floor(dist));
    const left = INF ? 0 : Math.max(0, Math.ceil(levelLen - dist)), p = INF ? Math.min(1, dist / Math.max(250, bd, dist)) : Math.min(1, dist / levelLen);
    $('overS').textContent = INF ? (dist > bd ? `¡Tu mejor carrera: ${Math.floor(dist)} m!` : `Recorriste ${Math.floor(dist)} m · tu mejor: ${bd} m`) : left > 0 ? `Te faltaron ${left} m para llegar con mamá` : '¡Casi llegas!';
    $('oEnd').src = INF ? STAR_URI : 'assets/ui/mama.png';
    $('oFill').style.width = (p * 100) + '%'; $('oLeo').style.left = (p * 100) + '%';
    $('oRec').innerHTML = S.newBest ? '<span class="badge">¡Nuevo récord!</span>' : ''; snd.stopMusic();
    $('oTop').innerHTML = '';
    if (INF) { const me = { d: Math.floor(dist), b: bananaCount, p: score, t: Date.now() }; const top = store.get('top5', []); top.push(me); top.sort((a, b) => b.p - a.p); top.length = Math.min(5, top.length); store.set('top5', top); $('oTop').innerHTML = topHTML(top, me.t); }
  }
}
function stepWin(dt) {
  S.winT += dt; const t = S.winT;
  if (t < 1.0) { P.z += (goalZ + 1.05 - P.z) * Math.min(1, dt * 3.5); leo.position.z = P.z; leo.position.x += (0 - leo.position.x) * dt * 3; leo.rotation.set(0, Math.PI, 0); animChar(leo, S.t, 'run', dt); }
  else if (level === 2 && t > 1.3) {
    // nivel 2: mamá carga a Leo y le da vueltas
    S.spin = true; const cz = goalZ + 0.75, u = t - 1.3, k = Math.min(1, u / 0.6), ang = Math.sin(u * 1.1) * 0.55;
    mama.position.set(-Math.sin(ang) * 0.48, 0, cz - Math.cos(ang) * 0.48 * k - 0.3 * (1 - k)); mama.rotation.set(0, ang + Math.sin(u * 3) * 0.15, 0); animChar(mama, S.t, 'cheer', dt);
    leo.position.set(Math.sin(ang) * 0.42, 0, cz + Math.cos(ang) * 0.42); leo.rotation.set(0, ang + Math.PI + Math.sin(u * 3.4) * 0.2, 0); P.z = leo.position.z; animChar(leo, S.t, 'wave', dt);
    if (!S.burst) { S.burst = true; goal.userData.burst(); vib(60); }
    if (u > 1.6 && !S.burst2) { S.burst2 = true; goal.userData.burst(); fxBurst(0, 1.2, cz, 0xff7fa8, 40, 2.4); fxBurst(0, 1.2, cz, 0xffd35a, 30, 2.6); }
    if (u > 3.0 && !S.burst3) { S.burst3 = true; goal.userData.burst(); fxBurst(0, 1.3, cz, 0x8fd8f2, 40, 2.6); }
  }
  else { leo.rotation.set(0, Math.PI, 0); animChar(leo, S.t, leo.userData.mixer ? 'win' : 'wave', dt); if (!S.burst) { S.burst = true; goal.userData.burst(); vib(60); } }
  papa.visible = false; ardilla.visible = false;
  if (t > (level === 2 ? 6.2 : 4.6) && S.mode === 'winning') {
    S.mode = 'win'; show('win');
    $('wScore').textContent = fmt(score); $('wBan').textContent = bananaCount; $('wDist').textContent = Math.floor(levelLen); $('winS').textContent = `Nivel ${level} completado`;
    const star = on => `<svg viewBox="0 0 32 32"><path d="M16 2.5l4.1 8.6 9.4 1.2-6.9 6.5 1.8 9.3L16 23.6l-8.4 4.5 1.8-9.3-6.9-6.5 9.4-1.2z" fill="${on ? '#ffc93d' : '#e3dbd0'}" stroke="${on ? '#d89a0f' : '#cfc6ba'}" stroke-width="2" stroke-linejoin="round"/></svg>`;
    $('stars').innerHTML = [1, 2, 3].map(i => star(hearts >= i)).join('');
    $('wRec').innerHTML = S.newBest ? '<span class="badge">¡Nuevo récord!</span>' : ''; confetti();
    level = Math.min(3, level + 1); store.set('lvl', level); snd.stopMusic();
    $('nextBtn').firstChild.textContent = level >= 3 ? '¡Modo infinito!' : 'Siguiente nivel';
    $('winS').textContent = level >= 3 ? 'Nivel 2 completado · ahora la carrera infinita' : `Nivel ${level - 1} completado`;
    if (level === 2) store.set('tutDone', true);
  }
}
const camBase = new THREE.Vector3(0.9, 1, 2.6);
function updateCam(dt) {
  const L = leo.position;
  if (camMode === 'peek') { const k = S.peek; camera.position.set(k[0], k[1], k[2]); camera.lookAt(k[3], k[4], k[5]); return; }
  let pos, look;
  if (camMode === 'title' || S.mode === 'title') { const nar = camera.aspect < 0.8; pos = tmpV.set(L.x + 0.55 + Math.sin(S.t * 0.3) * 0.12, nar ? 0.85 : 0.9, L.z + (nar ? 3.3 : 2.6)); look = tmpL.set(L.x + (nar ? 0.2 : -0.5), nar ? 0.05 : 0.55, L.z); camBase.lerp(pos, Math.min(1, dt * 4)); camLook.lerp(look, Math.min(1, dt * 4)); }
  else if (S.mode === 'story') {
    const t = S.storyT, nar = camera.aspect < 0.8, sh = t < 2.8 ? 0 : t < 5.05 ? 1 : 2, d = t - [0, 2.8, 5.05][sh];
    if (sh === 0) { pos = tmpV.set(nar ? 1.2 : 1.0, 1.05, (nar ? 2.75 : 2.3) - d * 0.08); look = tmpL.set(MX * 0.42, 0.72, MZ * 0.5); }
    else if (sh === 1) { pos = tmpV.set(-0.45, 0.82, nar ? 1.75 : 1.5); look = tmpL.set(0.05, 0.62, 0); }
    else { pos = tmpV.set(0.35, 1.3 + d * 0.06, (nar ? -2.6 : -2.2) - d * 0.12); look = tmpL.set(0.15, 0.85, 2.2); }
    const cut = d < 0.06 || t < 0.06; camBase.lerp(pos, cut ? 1 : Math.min(1, dt * 1.5)); camLook.lerp(look, cut ? 1 : Math.min(1, dt * 1.5));
  }
  else if (S.mode === 'winning' || S.mode === 'win') { const a = 0.55 + Math.min(S.winT || 0, 8) * 0.07, mz = goalZ + 0.6; pos = tmpV.set(Math.sin(a) * 1.55, 1.2, mz + Math.cos(a) * 2.6); look = tmpL.set(0, 0.85, mz - 0.1); camBase.lerp(pos, Math.min(1, dt * 1.8)); camLook.lerp(look, Math.min(1, dt * 2.5)); }
  else if (S.mode === 'dying' || S.mode === 'over') { pos = tmpV.set(L.x + (L.x > 0 ? -2.3 : 2.3), 1.5, L.z + 1.6); look = tmpL.set(L.x, 0.9, L.z + 0.2); camBase.lerp(pos, Math.min(1, dt * 2.5)); camLook.lerp(look, Math.min(1, dt * 3)); }
  else {
    const near = papa.visible ? Math.max(0, 1 - (papaGap - 2.1) / 5) : 0;
    const sj = jumpT > 0 && !P.ground;
    pos = tmpV.set(L.x * 0.75, 1.55 + near * 0.85 + P.y * (sj ? 0.62 : 0.25), L.z + 3.1 + near * 1.9 + (sj ? P.y * 0.7 : 0));
    look = tmpL.set(L.x * 0.85, sj ? 0.55 + P.y * 0.12 : 0.75 + P.y * 0.35, L.z - (sj ? 7.5 : 5));
    const k = camMode === 'intro' ? dt * 3.5 : dt * 9;
    camBase.lerp(pos, Math.min(1, k)); camLook.lerp(look, Math.min(1, k));
  }
  // efectos leves de cámara: inclinación al cambiar de carril, apertura al saltar, rebote al caer, sacudida al chocar
  const live = S.mode === 'play' || S.mode === 'count';
  const rollT = live ? THREE.MathUtils.clamp((LANES[P.lane] - P.x) * -0.04, -0.045, 0.045) : 0;
  camFx.roll += (rollT - camFx.roll) * Math.min(1, dt * 10);
  camFx.fov *= Math.exp(-dt * 3.2); camFx.dip *= Math.exp(-dt * 7); camFx.shake *= Math.exp(-dt * 9);
  const sh = camFx.shake, ox = (Math.random() - 0.5) * sh, oy = (Math.random() - 0.5) * sh - camFx.dip;
  camera.position.set(camBase.x + ox, camBase.y + oy, camBase.z);
  camera.lookAt(camLook.x + ox * 0.5, camLook.y + oy * 0.5, camLook.z);
  camera.rotateZ(camFx.roll);
  refl.position.set(camera.position.x * 0.55, 0.006, camera.position.z - 24);
  const f = baseFov + camFx.fov; if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
}

// ---------- arranque ----------
(async function boot() {
  await document.fonts.load('800 40px Baloo').catch(() => {});
  const ring = p => { $('lring').style.strokeDashoffset = 427 * (1 - p); };
  $('ltxt').textContent = 'Cargando a la familia…';
  await loadGLBs(p => { ring(p * 0.92); $('ltxt').textContent = p < 1 ? `Cargando a la familia… ${Math.round(p * 100)}%` : 'Casi listo…'; });
  ring(1);
  leo = make('leo'); scene.add(leo);
  papa = make('papa'); scene.add(papa);
  ardilla = make('ardilla'); scene.add(ardilla); ardilla.visible = false; initWalkers();
  if (hasGLB('mama')) { mama = make('mama'); mama.add(blob(0.9, 0.7)); scene.add(mama); }
  if (hasGLB('cami')) { cami = make('cami'); cami.add(blob(0.8, 0.6)); cami.visible = false; scene.add(cami); camiFx(); }
  leoShadow = blob(1, 1); papaShadow = blob(0.8, 0.6); scene.add(leoShadow, papaShadow);
  // precalienta: tramos del pasillo, objetos de reserva y gráficos compilados antes de jugar
  $('ltxt').textContent = 'Preparando el pasillo…';
  await new Promise(r => setTimeout(r, 30));
  world.prepare();
  const warm = new THREE.Group(); scene.add(warm); const stash = [];
  const put = (key, o, i) => { o.position.set((i % 6) * 0.6 - 1.5, 0.2, -2 - Math.floor(i / 6) * 0.6); warm.add(o); stash.push([key, o]); };
  let wi = 0;
  for (const k of Object.keys(KINDS)) for (let j = 0; j < (k === 'mesa' ? 3 : 2); j++) put('o:' + k, makeObstacle(k), wi++);
  for (let j = 0; j < 24; j++) put('b', makeBanana(), wi++);
  for (const k of Object.keys(POWER)) put('p:' + k, makePower(k), wi++);
  for (const g of [...world.pool, ...world.plain]) g.visible = true;
  const hid = [aura, shock, x2Spr, landMark, ...floats.map(f => f.sp)].filter(o => o && !o.visible); hid.forEach(o => o.visible = true);
  if (cami) cami.visible = true;
  camera.position.set(0, 1.2, 1.5); camera.lookAt(0, 0.4, -3); camera.updateMatrixWorld();
  try { renderer.compile(scene, camera); } catch (e) {}
  renderer.render(scene, camera);
  hid.forEach(o => o.visible = false); if (cami) cami.visible = false;
  for (const g of [...world.pool, ...world.plain]) g.visible = !g.userData.free;
  for (const [key, o] of stash) { warm.remove(o); giveObj(key, o); }
  scene.remove(warm);
  toTitle();
  camBase.set(0.9, 1, 2.6);
  $('loading').classList.add('hide');
  loop();
  window.__ready = true;
  window.__leo = { S, get info() { return { geo: renderer.info.memory.geometries, tex: renderer.info.memory.textures, calls: renderer.info.render.calls, kids: scene.children.length, dist: Math.round(dist), speed: +speed.toFixed(1) }; }, setDist(v) { dist = v; }, get dbg() { return { jumpT, magnetT, dblT, x2: x2Spr.visible, powers: powers.map(p => [p.kind, +(p.z - P.z).toFixed(1), +(p.x - P.x).toFixed(1)]), pw: $('power').className, html: $('power').innerHTML.slice(0, 80) }; }, get hearts() { return hearts; }, get py() { return P.y; }, get obs() { return obstacles.map(o => +(P.z - o.z).toFixed(2)); }, cami(m) { C.next = dist; C.force = m; if (m === 'throw') { papaHot = 4; papaGap = 2.5; camiThrowSoon(); } }, get C() { return { mode: C.mode, z: C.z - P.z }; }, story() { return { t: S.storyT, mode: S.mode }; }, car() { addCar(P.z - 15); }, walker() { S.walkT = 0; }, get cars() { return { cars: obstacles.filter(o => o.mv).map(o => [+o.x.toFixed(2), +(o.z - P.z).toFixed(1), o.mv.on]), walk: walkers.map(w => [w.on, w.on && +w.x.toFixed(2), w.on && +(w.z - P.z).toFixed(1)]), pz: P.z }; }, get tut() { return { cur: S.tutCur && S.tutCur.need, left: S.tutQ.length, sc: S.tScale }; }, get winT() { return S.winT; }, setHearts(n) { hearts = n; updateHUD(true); }, setLevel(n) { level = n; store.set('lvl', n); }, nearGoal(d = 22) { P.z = goalZ + d; dist = levelLen - d; leo.position.z = P.z; world.update(P.z); }, spawn(kind, lane, dz) { addObstacle(kind, lane, P.z - dz); }, peek(x, y, z, lx, ly, lz) { camMode = 'peek'; S.peek = [x, y, z, lx, ly, lz]; }, bump() { hurt({ x: P.x, z: P.z, obj: new THREE.Group() }); P.invul = 30; }, power(kind = 'ardilla', lane = P.lane) { addPower(kind, lane, P.z - 9); }, powerOld() { const o = inst('ardilla'); o.position.set(P.x, 0, P.z - 9); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 8, 30), new THREE.MeshBasicMaterial({ color: '#ffd84d' })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.03; o.add(ring); scene.add(o); powers.push({ obj: o, x: P.x, z: P.z - 9 }); }, hurt() { hearts = 1; P.invul = 0; hurt({ x: P.x, z: P.z, obj: new THREE.Group() }); } };
})();
}
