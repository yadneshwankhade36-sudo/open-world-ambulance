/* ============================================================
   NEON AMBULANCE — open-world night-city rescue
   three.js r187 · 12 districts · river + 3 bridges · traffic
   · pedestrians · food stalls · 2-patient pickup missions
   ============================================================ */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* ---------------------------------------------------------------- helpers */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));

/* ----------------------------------------------------------------- world */
const BLOCK = 64;
const ROADW = 16;
const CITY = 224;
const RIVER = { z0: 64, z1: 128 };
const BRIDGES = [-128, 0, 128];
const ROADS = [-192, -128, -64, 0, 64, 128, 192];

const DISTRICTS = [
  { jp: '新宿', en: 'Shinjuku', tint: 0x1b2a4a, neon: 0x35e6ff },
  { jp: '渋谷', en: 'Shibuya', tint: 0x2a1b3a, neon: 0xff3ea5 },
  { jp: '秋葉原', en: 'Akihabara', tint: 0x2a2410, neon: 0x7a5cff },
  { jp: '銀座', en: 'Ginza', tint: 0x1a2c2c, neon: 0xffcf5c },
  { jp: '上野', en: 'Ueno', tint: 0x14261c, neon: 0x33ffb1 },
  { jp: '池袋', en: 'Ikebukuro', tint: 0x261a2c, neon: 0xff7a3e },
  { jp: '六本木', en: 'Roppongi', tint: 0x2c1a1a, neon: 0xff2d55 },
  { jp: '浅草', en: 'Asakusa', tint: 0x2a2010, neon: 0xffb03a },
  { jp: '品川', en: 'Shinagawa', tint: 0x122636, neon: 0x2f6bff },
  { jp: '吉祥寺', en: 'Kichijoji', tint: 0x1e2a18, neon: 0x9bff5c },
  { jp: '横浜', en: 'Yokohama', tint: 0x102a3a, neon: 0x4de1ff },
  { jp: '大阪', en: 'Osaka', tint: 0x301a24, neon: 0xff5fa8 },
];
const districtAt = (x, z) => {
  const col = clamp(Math.floor((x + CITY) / (CITY / 2)), 0, 3);
  const row = clamp(Math.floor((z + CITY) / (CITY / 1.5)), 0, 2);
  return row * 4 + col;
};

/* ------------------------------------------------------------- renderer */
const QP = new URLSearchParams(location.search);
const DEBUG = QP.get('debug') === '1';
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: true, powerPreference: 'high-performance',
  preserveDrawingBuffer: DEBUG,
});
const PR_MAX = Math.min(devicePixelRatio || 1, 1.5);
let pr = QP.has('px') ? Math.max(0.3, +QP.get('px')) : PR_MAX;
renderer.setPixelRatio(pr);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.78;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060e);
scene.fog = new THREE.FogExp2(0x060b18, 0.0085);

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.2, 620);
camera.position.set(0, 6, 14);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.05).texture;
scene.environmentIntensity = 0.24;

/* --------------------------------------------------------------- lights */
scene.add(new THREE.HemisphereLight(0x8dc4ff, 0x0d0a14, 0.26));

const moon = new THREE.DirectionalLight(0xd8e8ff, 0.85);
moon.position.set(-40, 60, 30);
moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
const shCam = moon.shadow.camera;
shCam.near = 1; shCam.far = 170;
shCam.left = -48; shCam.right = 48; shCam.top = 48; shCam.bottom = -48;
shCam.updateProjectionMatrix();
moon.shadow.bias = -0.0008;
moon.shadow.normalBias = 0.03;
scene.add(moon, moon.target);

const cityGlow = new THREE.DirectionalLight(0xff4d8d, 0.26);
cityGlow.position.set(30, 20, -50);
scene.add(cityGlow);

/* ------------------------------------------------------------- textures */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}

const asphaltTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#12141a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16000; i++) {
    const v = randi(16, 50);
    g.fillStyle = `rgba(${v},${v + 2},${v + 5},${Math.random() * 0.55})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * w, ww = rand(8, 44);
    const grd = g.createLinearGradient(x, 0, x + ww, 0);
    grd.addColorStop(0, 'rgba(110,150,190,0)');
    grd.addColorStop(0.5, `rgba(130,180,220,${rand(0.02, 0.06)})`);
    grd.addColorStop(1, 'rgba(110,150,190,0)');
    g.fillStyle = grd; g.fillRect(x, 0, ww, h);
  }
}, [44, 44]);
asphaltTex.colorSpace = THREE.SRGBColorSpace;

const asphaltRough = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#787878'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 3500; i++) {
    const v = randi(40, 160);
    g.fillStyle = `rgba(${v},${v},${v},.5)`;
    g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
  }
  for (let i = 0; i < 22; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = rand(8, 50);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(25,25,25,.9)');
    grd.addColorStop(1, 'rgba(25,25,25,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
}, [44, 44]);

const windowTex = canvasTex(256, 512, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const cols = 7, rows = 18, cw = w / cols, ch = h / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (Math.random() < 0.44) continue;
    const warm = Math.random() < 0.6;
    const a = rand(0.4, 1);
    g.fillStyle = warm ? `rgba(255,205,135,${a})` : `rgba(150,215,255,${a * 0.85})`;
    g.fillRect(x * cw + cw * 0.18, y * ch + ch * 0.2, cw * 0.62, ch * 0.48);
  }
}, [2, 3]);
windowTex.colorSpace = THREE.SRGBColorSpace;

/* ---------------------------------------------------------------- ground */
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(CITY * 2 + 40, CITY * 2 + 40),
  new THREE.MeshStandardMaterial({
    map: asphaltTex, roughnessMap: asphaltRough, roughness: 0.5, metalness: 0.28,
    envMapIntensity: 0.9, color: 0x9aa2ad,
  })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

/* lane dashes, batched into one instanced mesh */
{
  const marks = [];
  for (const r of ROADS) {
    for (let t = -CITY; t < CITY; t += 12.5) {
      if (t > RIVER.z0 - 4 && t < RIVER.z1 + 4) continue;
      marks.push({ x: t + 6, z: r, rot: false });
      marks.push({ x: r, z: t + 6, rot: true });
    }
  }
  const im = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(5, 0.26),
    new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.42 }),
    marks.length
  );
  const o = new THREE.Object3D();
  marks.forEach((m, i) => {
    o.position.set(m.x, 0.03, m.z);
    o.rotation.set(-Math.PI / 2, 0, m.rot ? Math.PI / 2 : 0);
    o.updateMatrix();
    im.setMatrixAt(i, o.matrix);
  });
  im.instanceMatrix.needsUpdate = true;
  scene.add(im);
}

/* ------------------------------------------------------- river + bridges */
const water = new THREE.Mesh(
  new THREE.PlaneGeometry(CITY * 2 + 40, RIVER.z1 - RIVER.z0),
  new THREE.MeshStandardMaterial({ color: 0x05131f, roughness: 0.08, metalness: 0.9, envMapIntensity: 1.7 })
);
water.rotation.x = -Math.PI / 2;
water.position.set(0, 0.06, (RIVER.z0 + RIVER.z1) / 2);
scene.add(water);

const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x2b303b, roughness: 0.7, metalness: 0.35 });
const railMat = new THREE.MeshStandardMaterial({ color: 0x8a97a8, roughness: 0.4, metalness: 0.8 });
const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xb99b74 });

const lampPositions = [];   // {x,z}
for (const bx of BRIDGES) {
  const deck = new THREE.Mesh(new THREE.BoxGeometry(ROADW + 4, 0.5, RIVER.z1 - RIVER.z0 + 8), bridgeMat);
  deck.position.set(bx, 0.12, (RIVER.z0 + RIVER.z1) / 2);
  deck.receiveShadow = true;
  scene.add(deck);

  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, RIVER.z1 - RIVER.z0 + 8), railMat);
    rail.position.set(bx + s * (ROADW / 2 + 2), 0.72, (RIVER.z0 + RIVER.z1) / 2);
    rail.castShadow = true;
    scene.add(rail);
  }
  for (let z = RIVER.z0 + 8; z < RIVER.z1; z += 26) {
    for (const s of [-1, 1]) lampPositions.push({ x: bx + s * (ROADW / 2 + 1.4), z });
  }
}

/* ------------------------------------------------------------ buildings */
const buildings = [];
const CELLS = [];
for (let i = -3; i <= 2; i++) {
  for (let j = -3; j <= 2; j++) {
    const cz = (j + 0.5) * BLOCK;
    if (cz > RIVER.z0 - 10 && cz < RIVER.z1 + 10) continue;
    CELLS.push({ i, j });
  }
}

const bInst = new THREE.InstancedMesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial({
    color: 0x0c1220, roughness: 0.78, metalness: 0.25,
    emissive: 0xffffff, emissiveMap: windowTex, emissiveIntensity: 0.5,
  }),
  CELLS.length * 4
);
bInst.castShadow = true; bInst.receiveShadow = true;
scene.add(bInst);
const d3 = new THREE.Object3D();
let bi = 0;
for (const cell of CELLS) {
  const cx = (cell.i + 0.5) * BLOCK;
  const cz = (cell.j + 0.5) * BLOCK;
  const dist = DISTRICTS[districtAt(cx, cz)];
  for (let k = 0; k < 4; k++) {
    const x = cx + (k % 2 ? 1 : -1) * 13;
    const z = cz + (k < 2 ? 1 : -1) * 13;
    const w = rand(15, 23), d = rand(15, 23);
    const h = rand(8, 46) * (Math.random() < 0.12 ? 1.6 : 1);
    d3.position.set(x, h / 2, z); d3.scale.set(w, h, d); d3.updateMatrix();
    bInst.setMatrixAt(bi, d3.matrix);
    const c = new THREE.Color(dist.tint);
    c.offsetHSL(0, 0, rand(-0.04, 0.05));
    bInst.setColorAt(bi, c);
    buildings.push({ x, z, hw: w / 2, hd: d / 2, h });
    bi++;
  }
}
bInst.count = bi;
bInst.instanceMatrix.needsUpdate = true;
bInst.instanceColor.needsUpdate = true;

/* hospital + drop-off pad */
const HOSPITAL = { x: -160, z: -160 };
const DROP = { x: HOSPITAL.x, z: HOSPITAL.z + 30 };
{
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(34, 24, 34),
    new THREE.MeshStandardMaterial({ color: 0xc2cfdd, roughness: 0.55, metalness: 0.15, emissive: 0x1b2a38, emissiveIntensity: 0.15 }));
  body.position.y = 12; body.castShadow = true; body.receiveShadow = true;
  const crossMat = new THREE.MeshBasicMaterial({ color: 0xff2d55 });
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(9, 3, 0.6), crossMat); c1.position.set(0, 17, 17.2);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(3, 9, 0.6), crossMat); c2.position.set(0, 17, 17.2);
  g.add(body, c1, c2);
  g.position.set(HOSPITAL.x, 0, HOSPITAL.z);
  scene.add(g);
  buildings.push({ x: HOSPITAL.x, z: HOSPITAL.z, hw: 17, hd: 17, h: 24 });

  const pad = new THREE.Mesh(new THREE.CircleGeometry(10, 32),
    new THREE.MeshBasicMaterial({ color: 0xff2d55, transparent: true, opacity: 0.28 }));
  pad.rotation.x = -Math.PI / 2; pad.position.set(DROP.x, 0.07, DROP.z);
  const ring = new THREE.Mesh(new THREE.RingGeometry(8.6, 10, 40),
    new THREE.MeshBasicMaterial({ color: 0xff5f8f }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(DROP.x, 0.09, DROP.z);
  scene.add(pad, ring);
}

/* ------------------------------------------------------- neon (instanced) */
{
  const N = 220;
  const im = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    N
  );
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  let n = 0;
  for (let i = 0; i < N; i++) {
    const rx = randi(-3, 2), rz = randi(-3, 2);
    const cx = (rx + 0.5) * BLOCK, cz = (rz + 0.5) * BLOCK;
    if (cz > RIVER.z0 - 8 && cz < RIVER.z1 + 8) continue;
    const vertical = Math.random() < 0.6;
    o.position.set(cx + rand(-25, 25), rand(3, 22), cz + rand(-25, 25));
    if (vertical) { o.rotation.set(0, Math.PI / 2, 0); o.scale.set(1, rand(1.4, 4), rand(0.4, 0.8)); }
    else { o.rotation.set(0, 0, 0); o.scale.set(rand(1.6, 4.5), rand(0.3, 0.7), 1); }
    o.updateMatrix();
    im.setMatrixAt(n, o.matrix);
    col.set(DISTRICTS[districtAt(cx, cz)].neon).multiplyScalar(rand(0.45, 0.95));
    im.setColorAt(n, col);
    n++;
  }
  im.count = n;
  im.instanceMatrix.needsUpdate = true;
  im.instanceColor.needsUpdate = true;
  scene.add(im);
}

/* ------------------------------------------- shopping street food stalls */
{
  const xs = [];
  for (let x = -198; x <= 198; x += 33) xs.push(x);
  const n = xs.length * 2;

  const bodyIM = new THREE.InstancedMesh(new THREE.BoxGeometry(4.4, 2.3, 2.6),
    new THREE.MeshStandardMaterial({ color: 0x2a1b14, roughness: 0.85 }), n);
  const roofIM = new THREE.InstancedMesh(new THREE.BoxGeometry(5.2, 0.24, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x8a1f2e, roughness: 0.7 }), n);
  const lanternIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.26, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xb0522a }), n * 2);

  const o = new THREE.Object3D();
  let k = 0, l = 0;
  for (const x of xs) {
    for (const s of [-1, 1]) {
      const z = s * (ROADW / 2 + 3.2);
      o.position.set(x, 1.15, z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
      o.updateMatrix(); bodyIM.setMatrixAt(k, o.matrix);
      o.position.set(x, 2.36, z); o.updateMatrix(); roofIM.setMatrixAt(k, o.matrix);
      k++;
      for (const dx of [-1.2, 1.2]) {
        o.position.set(x + dx, 2.9, z); o.updateMatrix(); lanternIM.setMatrixAt(l++, o.matrix);
      }
    }
  }
  bodyIM.count = k; roofIM.count = k; lanternIM.count = l;
  [bodyIM, roofIM, lanternIM].forEach((m) => { m.instanceMatrix.needsUpdate = true; scene.add(m); });
}

/* ---------------------------------------------------- streetlamps (inst) */
for (const r of ROADS) {
  for (let t = -190; t <= 190; t += 40) {
    if (r === RIVER.z0 || r === RIVER.z1) continue;
    for (const [x, z] of [[t, r + ROADW / 2 + 1.4], [r + ROADW / 2 + 1.4, t]]) {
      if (z > RIVER.z0 && z < RIVER.z1) continue;
      if (Math.abs(x) > CITY || Math.abs(z) > CITY) continue;
      lampPositions.push({ x, z });
    }
  }
}
{
  const poleIM = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.07, 0.1, 5.4, 6),
    new THREE.MeshStandardMaterial({ color: 0x1a2028, roughness: 0.5, metalness: 0.85 }),
    lampPositions.length
  );
  const headIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.14, 0.34), lampHeadMat, lampPositions.length);
  const o = new THREE.Object3D();
  lampPositions.forEach((p, i) => {
    o.position.set(p.x, 2.7, p.z); o.updateMatrix(); poleIM.setMatrixAt(i, o.matrix);
    o.position.set(p.x, 5.35, p.z); o.updateMatrix(); headIM.setMatrixAt(i, o.matrix);
  });
  poleIM.instanceMatrix.needsUpdate = true;
  headIM.instanceMatrix.needsUpdate = true;
  poleIM.castShadow = true;
  scene.add(poleIM, headIM);
}

/* ------------------------------------------------------------ ambulance */
function buildVehicle({ body = 0xf2f5fa, stripe = 0xff2d55, siren = false } = {}) {
  const g = new THREE.Group();
  const W = 2.08;

  const paint = new THREE.MeshStandardMaterial({ color: body, roughness: 0.24, metalness: 0.18 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a1420, roughness: 0.05, metalness: 0.65, envMapIntensity: 1.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0a0c11, roughness: 0.82, metalness: 0.2 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0x8f99a6, roughness: 0.3, metalness: 0.95 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.95 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xaeb7c4, roughness: 0.3, metalness: 0.9 });

  /* one-piece van shell: side profile, bevelled and extruded to width */
  const sh = new THREE.Shape();
  sh.moveTo(-2.48, 0.42);
  sh.lineTo(-2.52, 1.88);
  sh.quadraticCurveTo(-2.52, 2.02, -2.36, 2.03);
  sh.lineTo(0.56, 2.06);
  sh.quadraticCurveTo(0.92, 2.06, 1.06, 1.9);
  sh.lineTo(1.6, 1.36);
  sh.quadraticCurveTo(1.72, 1.22, 1.94, 1.22);
  sh.lineTo(2.4, 1.22);
  sh.quadraticCurveTo(2.56, 1.2, 2.56, 1.02);
  sh.lineTo(2.56, 0.62);
  sh.quadraticCurveTo(2.56, 0.42, 2.36, 0.42);
  sh.lineTo(-2.28, 0.42);
  sh.quadraticCurveTo(-2.48, 0.42, -2.48, 0.62);

  const shellGeo = new THREE.ExtrudeGeometry(sh, {
    depth: W - 0.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.09,
    bevelSegments: 4, curveSegments: 12,
  });
  shellGeo.translate(0, 0, -(W - 0.2) / 2);
  shellGeo.rotateY(-Math.PI / 2);
  const shell = new THREE.Mesh(shellGeo, paint);
  shell.castShadow = true; shell.receiveShadow = true;
  g.add(shell);

  /* windshield + cab windows */
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.76), glass);
  windshield.rotation.x = -Math.PI / 4;
  windshield.position.set(0, 1.655, 1.352);
  const sideWinGeo = new THREE.PlaneGeometry(0.78, 0.52);
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(sideWinGeo, glass);
    w.rotation.y = s * Math.PI / 2;
    w.position.set(s * 1.045, 1.6, 0.9);
    g.add(w);
  }
  g.add(windshield);

  /* rear door window */
  const rearWin = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.55), glass);
  rearWin.rotation.y = Math.PI;
  rearWin.position.set(0, 1.55, -2.535);
  g.add(rearWin);

  /* painted livery: red band, cross and lettering */
  const decalCanvas = document.createElement('canvas');
  decalCanvas.width = 1024; decalCanvas.height = 320;
  const dc = decalCanvas.getContext('2d');
  dc.clearRect(0, 0, 1024, 320);
  dc.fillStyle = '#d81e3a'; dc.fillRect(0, 214, 1024, 72);
  dc.fillStyle = '#ffffff';
  dc.font = '900 46px system-ui, Arial, sans-serif';
  dc.textBaseline = 'middle';
  dc.fillText('AMBULANCE', 42, 252);
  dc.font = '900 40px system-ui, Arial, sans-serif';
  dc.fillText('119', 792, 252);
  dc.fillStyle = '#d81e3a';
  dc.fillRect(906, 26, 30, 138);
  dc.fillRect(852, 80, 138, 30);
  const decalTex = new THREE.CanvasTexture(decalCanvas);
  decalTex.colorSpace = THREE.SRGBColorSpace;
  decalTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const decalMat = new THREE.MeshBasicMaterial({
    map: decalTex, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  for (const s of [-1, 1]) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(3.85, 1.45), decalMat);
    d.rotation.y = s * Math.PI / 2;
    d.position.set(s * 1.031, 1.12, -0.36);
    g.add(d);
  }

  /* wheels, rims and arches */
  const tireGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.34, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.355, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.375, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const archGeo = new THREE.TorusGeometry(0.53, 0.055, 6, 16, Math.PI);
  for (const wz of [1.52, -1.5]) {
    for (const s of [-1, 1]) {
      const tire = new THREE.Mesh(tireGeo, tyre);
      tire.position.set(s * 0.94, 0.46, wz);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.set(s * 0.955, 0.46, wz);
      const hub = new THREE.Mesh(hubGeo, chrome);
      hub.position.set(s * 0.96, 0.46, wz);
      const arch = new THREE.Mesh(archGeo, dark);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(s * 1.015, 0.46, wz);
      g.add(tire, rim, hub, arch);
    }
  }

  /* bumpers, grille, plates */
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.2, 0.16), dark);
  bumperF.position.set(0, 0.54, 2.54);
  const bumperR = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.2, 0.16), dark);
  bumperR.position.set(0, 0.54, -2.54);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.2, 0.05), dark);
  grille.position.set(0, 0.84, 2.575);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xe8eef6, roughness: 0.6 }));
  plate.position.set(0, 0.66, 2.63);
  g.add(bumperF, bumperR, grille, plate);

  /* head / tail lights */
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff6e2, emissive: 0xffe9bd, emissiveIntensity: 1.1 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x8c0f1e, emissive: 0xff2038, emissiveIntensity: 0.9 });
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.05), headMat);
    hl.position.set(s * 0.62, 0.94, 2.585);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.5, 0.05), tailMat);
    tl.position.set(s * 0.82, 1.12, -2.585);
    g.add(hl, tl);
  }

  /* mirrors */
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.05), dark);
    arm.position.set(s * 1.1, 1.62, 1.28);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.26), dark);
    head.position.set(s * 1.21, 1.62, 1.28);
    g.add(arm, head);
  }

  if (siren) {
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.09, 0.38), chrome);
    barBase.position.set(0, 2.15, 0.5);
    g.add(barBase);
    const bar = new THREE.Group();
    const red = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.32),
      new THREE.MeshBasicMaterial({ color: 0xff1a3c }));
    red.position.x = -0.36;
    const blue = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.32),
      new THREE.MeshBasicMaterial({ color: 0x1a6bff }));
    blue.position.x = 0.36;
    bar.add(red, blue);
    bar.position.set(0, 2.25, 0.5);
    g.add(bar);
    g.userData.bar = bar;
  }
  return g;
}

const ambulance = buildVehicle({ siren: true });
scene.add(ambulance);

const car = { x: 0, z: -20, heading: Math.PI, speed: 0, steer: 0, boost: 100, hp: 100, wrecked: 0, shake: 0 };
const MAXSPEED = 42, BOOSTSPEED = 60;

const beam = new THREE.SpotLight(0xfff0cf, 20, 48, 0.46, 0.5, 1.3);
beam.position.set(0, 1.4, 2.2);
beam.target.position.set(0, 0.4, 20);
ambulance.add(beam, beam.target);

/* live red/blue wash from the light bar onto the street and buildings */
const emRed = new THREE.PointLight(0xff1a3c, 0, 18, 2);
emRed.position.set(-0.42, 2.24, 0.5);
const emBlue = new THREE.PointLight(0x2f6bff, 0, 18, 2);
emBlue.position.set(0.42, 2.24, 0.5);
ambulance.add(emRed, emBlue);

/* --------------------------------------------------------------- traffic */
const TRAFFIC_N = 36;
const traffic = [];
const tBody = new THREE.InstancedMesh(
  new THREE.BoxGeometry(1.9, 0.6, 4.1),
  new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.45 }), TRAFFIC_N);
const tCabin = new THREE.InstancedMesh(
  new THREE.BoxGeometry(1.6, 0.5, 2.1),
  new THREE.MeshStandardMaterial({ color: 0x0a1220, roughness: 0.15, metalness: 0.9 }), TRAFFIC_N);
const tTail = new THREE.InstancedMesh(
  new THREE.BoxGeometry(1.6, 0.12, 0.06),
  new THREE.MeshBasicMaterial({ color: 0xb01f3a }), TRAFFIC_N);
const tHead = new THREE.InstancedMesh(
  new THREE.BoxGeometry(1.6, 0.12, 0.06),
  new THREE.MeshBasicMaterial({ color: 0xd6c7a6 }), TRAFFIC_N);
const tWheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.26, 10);
tWheelGeo.rotateZ(Math.PI / 2);
const tWheel = new THREE.InstancedMesh(
  tWheelGeo,
  new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.95 }), TRAFFIC_N * 4);
[tBody, tCabin, tTail, tHead, tWheel].forEach((m) => { m.frustumCulled = false; scene.add(m); });

const tColors = [0x2f6bff, 0x1f2430, 0x8a1f2e, 0xd9dee8, 0x2f8a5b, 0x5c3fa8, 0xcfd6e2];
for (let i = 0; i < TRAFFIC_N; i++) {
  const onX = Math.random() < 0.55;
  const road = onX
    ? [ -192, -128, -64, 0, 192 ][randi(0, 4)]
    : BRIDGES[randi(0, 2)];
  const dir = Math.random() < 0.5 ? 1 : -1;
  const lane = dir * 3.4;
  const startSpeed = rand(6, 13);
  traffic.push({
    onX, road, dir, lane, pos: rand(-CITY, CITY), speed: startSpeed, v: startSpeed,
    x: onX ? 0 : road + lane, z: onX ? road + lane : 0,
  });
  tBody.setColorAt(i, new THREE.Color(tColors[randi(0, tColors.length - 1)]));
}
tBody.instanceColor.needsUpdate = true;

/* -------------------------------------------- pedestrians / living NPCs */
const PED_N = 140;
const pedBodyMat = new THREE.MeshStandardMaterial({ roughness: 0.82 });
const pedSkinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
const peds = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.2, 0.78, 4, 8), pedBodyMat, PED_N);
const pedHeads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.19, 8, 6), pedSkinMat, PED_N);
const pedArms = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.5, 0.09), pedBodyMat, PED_N * 2);
[peds, pedHeads, pedArms].forEach((m) => { m.castShadow = true; m.frustumCulled = false; scene.add(m); });
const pedData = [];
const pc = new THREE.Color(), skin = new THREE.Color();
for (let i = 0; i < PED_N; i++) {
  let x = 0, z = 0, ax = true, road = 0, side = 1, off = 9;
  for (let tries = 0; tries < 14; tries++) {
    ax = Math.random() < 0.5;
    road = ROADS[randi(0, 6)];
    side = Math.random() < 0.5 ? -1 : 1;
    off = side * rand(ROADW / 2 + 1.4, ROADW / 2 + 2.8);
    const t = rand(-CITY, CITY);
    x = ax ? t : road + off;
    z = ax ? road + off : t;
    if (!(z > RIVER.z0 - 2 && z < RIVER.z1 + 2)) break;
  }
  pedData.push({
    x, z, ax, road, side, off, dir: Math.random() < 0.5 ? 1 : -1,
    sp: rand(0.8, 1.8), ph: rand(0, 6.28), st: 'walk',
    timer: rand(3, 14), run: 0, down: 0, crossT: 0, crossCool: rand(0, 6),
  });
  pc.setHSL(Math.random(), 0.22, rand(0.4, 0.78));
  peds.setColorAt(i, pc);
  pedArms.setColorAt(i * 2, pc);
  pedArms.setColorAt(i * 2 + 1, pc);
  skin.setHSL(rand(0.06, 0.1), rand(0.25, 0.5), rand(0.42, 0.78));
  pedHeads.setColorAt(i, skin);
}
peds.instanceColor.needsUpdate = true;
pedArms.instanceColor.needsUpdate = true;
pedHeads.instanceColor.needsUpdate = true;

/* -------------------------------------- traffic lights + zebra crossings */
const signalData = [];
for (const x of ROADS) for (const z of ROADS) {
  if (z > RIVER.z0 - 3 && z < RIVER.z1 + 3) continue;
  signalData.push({ x, z });
}
const signalMat = new THREE.MeshStandardMaterial({ color: 0x14191f, roughness: 0.7, metalness: 0.5 });
const sgPole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.08, 4.4, 6), signalMat, signalData.length * 2);
const sgHead = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.82, 0.28), signalMat, signalData.length * 2);
const sgLamp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.115, 8, 6),
  new THREE.MeshBasicMaterial({ color: 0xffffff }), signalData.length * 2);
[sgPole, sgHead, sgLamp].forEach((m) => { m.frustumCulled = false; scene.add(m); });
signalData.forEach((it, idx) => {
  for (let axis = 0; axis < 2; axis++) {
    const sg = axis ? -1 : 1;
    const px = it.x + sg * 10.5, pz = it.z + sg * 10.5, j = idx * 2 + axis;
    d3.position.set(px, 2.2, pz); d3.rotation.set(0, 0, 0); d3.scale.set(1, 1, 1);
    d3.updateMatrix(); sgPole.setMatrixAt(j, d3.matrix);
    d3.position.set(px, 4.15, pz); d3.updateMatrix(); sgHead.setMatrixAt(j, d3.matrix);
    d3.position.set(px, 4.15, pz - sg * 0.17); d3.updateMatrix(); sgLamp.setMatrixAt(j, d3.matrix);
  }
});
[sgPole, sgHead, sgLamp].forEach((m) => { m.instanceMatrix.needsUpdate = true; });
let lightPhase = -1;
function updateSignals() {
  const ph = Math.floor(elapsed / 9) % 2;
  if (ph === lightPhase) return;
  lightPhase = ph;
  for (let j = 0; j < signalData.length * 2; j++) {
    sgLamp.setColorAt(j, new THREE.Color(Math.floor(j / 2) * 0 + (j % 2 === ph ? 0x2bff86 : 0xff2d45)));
  }
  sgLamp.instanceColor.needsUpdate = true;
}
{
  const stripes = [];
  for (const x of ROADS) for (const z of ROADS) {
    if (z > RIVER.z0 - 3 && z < RIVER.z1 + 3) continue;
    // zebra over the x-running road, at both sides of the junction
    for (const gx of [x - 11, x + 11]) {
      for (let k = -7; k <= 7; k++) stripes.push({ x: gx, z: z + k * 1.05, sx: 3.2, sz: 0.55 });
    }
    // zebra over the z-running road, at both sides of the junction
    for (const gz of [z - 11, z + 11]) {
      for (let k = -7; k <= 7; k++) stripes.push({ x: x + k * 1.05, z: gz, sx: 0.55, sz: 3.2 });
    }
  }
  const cw = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.025, 1),
    new THREE.MeshStandardMaterial({ color: 0x9aa8b8, roughness: 0.9 }), stripes.length);
  stripes.forEach((st, i) => {
    d3.position.set(st.x, 0.06, st.z);
    d3.rotation.set(0, 0, 0);
    d3.scale.set(st.sx, 1, st.sz); d3.updateMatrix(); cw.setMatrixAt(i, d3.matrix);
  });
  cw.instanceMatrix.needsUpdate = true;
  cw.frustumCulled = false;
  scene.add(cw);
}

/* --------------------------------------------------------------- patients */
const patients = [];
const ringMat = new THREE.MeshBasicMaterial({ color: 0x33ffb1, transparent: true, opacity: 0.4, side: THREE.DoubleSide });
const beaconMat = new THREE.MeshBasicMaterial({ color: 0x33ffb1 });
for (let i = 0; i < 2; i++) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.2, 32), ringMat);
  ring.rotation.x = -Math.PI / 2;
  const beamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.9, 26, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x33ffb1, transparent: true, opacity: 0.1, side: THREE.DoubleSide }));
  beamMesh.position.y = 13;
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.2), beaconMat);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 0.2), beaconMat);
  c1.position.y = c2.position.y = 2.6;
  g.add(ring, beamMesh, c1, c2);
  g.visible = false;
  scene.add(g);
  patients.push({ g, x: 0, z: 0, active: false });
}

/* ------------------------------------------------------------------- HUD */
const $ = (id) => document.getElementById(id);
const ui = {
  spd: $('spd'), boost: $('boostBar').firstElementChild, hp: $('hpBar').firstElementChild,
  mLabel: $('mLabel'), mTitle: $('mTitle'), mDist: $('mDist'), mTime: $('mTime'),
  money: $('money'), best: $('best'), district: $('district'), dJp: $('dJp'), dEn: $('dEn'),
  toast: $('toast'), start: $('start'), over: $('over'),
  fPatients: $('fPatients'), fDist: $('fDist'), fMoney: $('fMoney'), fBest: $('fBest'),
};
const map = $('map').getContext('2d');

let toastTimer = 0;
function toast(msg) {
  ui.toast.textContent = msg;
  ui.toast.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('on'), 1700);
}

/* ----------------------------------------------------------------- audio */
let ac = null, engine = null;
let sirenOsc = null, sirenGain = null, sirenOn = false, sirenPhase = 0;
let sirenAuto = true;
let muted = false;

function audio() {
  if (!ac) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    ac = new Ctx();
    const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = 70;
    f.type = 'lowpass'; f.frequency.value = 480;
    g.gain.value = 0;
    o.connect(f).connect(g).connect(ac.destination);
    o.start();
    engine = { o, g };
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function setSiren(on) {
  if (on === sirenOn) return;
  sirenOn = on;
  if (!on) {
    if (sirenOsc) { try { sirenOsc.stop(); } catch (e) { /* noop */ } }
    sirenOsc = null; sirenGain = null;
    return;
  }
  const a = audio(); if (!a) return;
  sirenOsc = a.createOscillator();
  sirenGain = a.createGain();
  sirenOsc.type = 'sine';
  sirenGain.gain.value = 0;
  sirenOsc.connect(sirenGain).connect(a.destination);
  sirenOsc.start();
}
function tone(freq, dur, type = 'sine', gain = 0.1, slide = 0) {
  const a = audio(); if (!a || muted) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, a.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(60, freq + slide), a.currentTime + dur);
  g.gain.setValueAtTime(0, a.currentTime);
  g.gain.linearRampToValueAtTime(gain, a.currentTime + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g).connect(a.destination);
  o.start(); o.stop(a.currentTime + dur + 0.03);
}
const sfx = {
  pickup() { [660, 880, 1180].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.1), i * 90)); },
  deliver() { [520, 660, 880, 1180].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'triangle', 0.1), i * 110)); },
  hit() { tone(120, 0.22, 'square', 0.09, -60); },
};

/* ----------------------------------------------------------------- state */
const S = {
  mode: 'menu',
  money: 0, delivered: 0, aboard: 0,
  distance: 0, time: 180,
  mission: 'pickup', target: 0,
  best: +(localStorage.getItem('neonamb.best') || 0),
  district: -1,
};
ui.best.textContent = S.best.toLocaleString();
ui.fBest.textContent = S.best.toLocaleString();

/* ---------------------------------------------------------------- input */
const keys = Object.create(null);
const touch = { gas: false, brake: false, left: false, right: false, boost: false };
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  keys[k] = true;
  if ((k === 'enter' || k === ' ') && S.mode === 'menu') startShift();
  if (k === 'm') { muted = !muted; toast(muted ? 'Sound off' : 'Sound on'); }
  if (k === 'r' && S.mode === 'run') respawn();
  if (k === 'p') togglePause();
  if (k === 'q') setQuality(!usePost, !shadowsOn, usePost ? 'Cinematic off' : 'Cinematic on');
  if (k === 'f') { sirenAuto = false; setSiren(!sirenOn); toast(sirenOn ? 'Siren on' : 'Siren off'); }
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

function bindHold(el, set) {
  const on = (v) => (e) => { e.preventDefault(); set(v); el.classList.toggle('on', v); };
  el.addEventListener('touchstart', on(true), { passive: false });
  el.addEventListener('touchend', on(false), { passive: false });
  el.addEventListener('touchcancel', on(false), { passive: false });
  el.addEventListener('mousedown', on(true));
  el.addEventListener('mouseup', on(false));
  el.addEventListener('mouseleave', on(false));
}
bindHold($('bGas'), (v) => (touch.gas = v));
bindHold($('bBrake'), (v) => (touch.brake = v));
bindHold($('bLeft'), (v) => (touch.left = v));
bindHold($('bRight'), (v) => (touch.right = v));
bindHold($('bBoost'), (v) => (touch.boost = v));
$('bSiren').addEventListener('click', () => { sirenAuto = false; setSiren(!sirenOn); toast(sirenOn ? 'Siren on' : 'Siren off'); });

/* ------------------------------------------------------------------ game */
function pickPatientSpot() {
  for (let i = 0; i < 60; i++) {
    const onX = Math.random() < 0.5;
    const road = ROADS[randi(0, 6)];
    const x = onX ? rand(-180, 180) : road + rand(-4, 4);
    const z = onX ? road + rand(-4, 4) : rand(-180, 180);
    if (z > RIVER.z0 - 8 && z < RIVER.z1 + 8) continue;
    if (Math.hypot(x - HOSPITAL.x, z - HOSPITAL.z) < 55) continue;
    let ok = true;
    for (const b of buildings) {
      if (Math.abs(x - b.x) < b.hw + 6 && Math.abs(z - b.z) < b.hd + 6) { ok = false; break; }
    }
    if (ok) return { x, z };
  }
  return { x: 0, z: RIVER.z1 + 30 };
}

function placePatients() {
  patients.forEach((p) => {
    const spot = pickPatientSpot();
    p.x = spot.x; p.z = spot.z; p.active = true;
    p.g.visible = true;
    p.g.position.set(p.x, 0, p.z);
  });
}

function respawn() {
  let best = null, bd = 1e9;
  for (const r of ROADS) {
    for (const t of ROADS) {
      if (t > RIVER.z0 - 10 && t < RIVER.z1 + 10) continue;
      const d = Math.hypot(car.x - r, car.z - t);
      if (d < bd) { bd = d; best = { x: r, z: t }; }
    }
  }
  car.x = best.x; car.z = best.z;
  car.speed = 0; car.hp = Math.max(car.hp, 45); car.wrecked = 0; car.shake = 0.6;
  toast('Back on the road');
}

function resetShift() {
  car.x = 0; car.z = -20; car.heading = Math.PI; car.speed = 0;
  car.boost = 100; car.hp = 100; car.wrecked = 0; car.shake = 0;
  S.money = 0; S.delivered = 0; S.aboard = 0; S.distance = 0; S.time = 180;
  S.mission = 'pickup'; S.target = 0; S.district = -1;
  placePatients();
  sirenAuto = true;
  setSiren(false);
  const first = patients[0];
  toast(`New shift — patient down in ${DISTRICTS[districtAt(first.x, first.z)].en}`);
}

function startShift() {
  audio();
  resetShift();
  S.mode = 'run';
  ui.start.classList.add('hide');
  ui.over.classList.add('hide');
}

function endShift() {
  S.mode = 'over';
  S.best = Math.max(S.best, S.money);
  localStorage.setItem('neonamb.best', String(S.best));
  ui.best.textContent = S.best.toLocaleString();
  ui.fBest.textContent = S.best.toLocaleString();
  ui.fPatients.textContent = S.delivered;
  ui.fDist.textContent = (S.distance / 1000).toFixed(1) + ' km';
  ui.fMoney.textContent = '¥' + S.money.toLocaleString();
  ui.over.classList.remove('hide');
  setSiren(false);
}
$('play').addEventListener('click', startShift);
$('again').addEventListener('click', startShift);
// tap/click anywhere on the title screen also starts, in case the button is
// scrolled out of a short preview pane
$('start').addEventListener('click', () => { if (S.mode === 'menu') startShift(); });

function togglePause() {
  if (S.mode === 'run') { S.mode = 'paused'; toast('Paused'); }
  else if (S.mode === 'paused') { S.mode = 'run'; toast('Go'); }
}

/* --------------------------------------------------------------- physics */
function collide(x, z, r) {
  for (const b of buildings) {
    const dx = x - b.x, dz = z - b.z;
    const ox = b.hw + r - Math.abs(dx);
    const oz = b.hd + r - Math.abs(dz);
    if (ox > 0 && oz > 0) {
      if (ox < oz) return { nx: Math.sign(dx) || 1, nz: 0, depth: ox };
      return { nx: 0, nz: Math.sign(dz) || 1, depth: oz };
    }
  }
  return null;
}
function inRiver(x, z) {
  if (z < RIVER.z0 - 1 || z > RIVER.z1 + 1) return false;
  return !BRIDGES.some((bx) => Math.abs(x - bx) < ROADW / 2 + 1.5);
}

function damage(amount) {
  if (car.wrecked > 0) return;
  car.hp = Math.max(0, car.hp - amount);
  sfx.hit();
  if (car.hp <= 0) { car.wrecked = 2.0; toast('Ambulance wrecked — respawning'); }
}

function updateCar(dt) {
  if (car.wrecked > 0) {
    car.wrecked -= dt;
    car.speed *= 0.92;
    if (car.wrecked <= 0) respawn();
    return;
  }

  const gas = keys['w'] || keys['arrowup'] || touch.gas;
  const brake = keys['s'] || keys['arrowdown'] || touch.brake;
  const left = keys['a'] || keys['arrowleft'] || touch.left;
  const right = keys['d'] || keys['arrowright'] || touch.right;
  const hand = keys[' '];
  const boosting = (keys['shift'] || touch.boost) && car.boost > 1 && car.speed > 2;
  const maxSpd = boosting ? BOOSTSPEED : MAXSPEED;

  if (gas) car.speed += (boosting ? 34 : 19) * dt;
  if (brake) car.speed -= 26 * dt;
  if (hand) car.speed -= 30 * dt;
  car.speed -= car.speed * 0.55 * dt;
  if (!gas && !brake) car.speed -= Math.sign(car.speed) * 4.5 * dt;
  car.speed = clamp(car.speed, -14, maxSpd);

  car.boost = boosting ? Math.max(0, car.boost - 34 * dt) : Math.min(100, car.boost + 11 * dt);

  const steerIn = (left ? 1 : 0) - (right ? 1 : 0);
  const grip = hand ? 3.0 : 2.2;
  const speedFactor = clamp(Math.abs(car.speed) / 14, 0, 1) * clamp(1.35 - Math.abs(car.speed) / 130, 0.5, 1);
  car.steer = damp(car.steer, steerIn, 9, dt);
  car.heading += car.steer * grip * speedFactor * Math.sign(car.speed || 1) * dt;
  car.heading = ((car.heading + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

  const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
  let nx = car.x + fx * car.speed * dt;
  let nz = car.z + fz * car.speed * dt;

  const hit = collide(nx, nz, 1.15);
  if (hit) {
    nx += hit.nx * hit.depth; nz += hit.nz * hit.depth;
    if (Math.abs(car.speed) > 8) { car.shake = Math.min(1, car.shake + 0.5); damage(Math.abs(car.speed) * 0.22); }
    car.speed *= 0.32;
  }
  if (inRiver(nx, nz)) {
    nx = car.x; nz = car.z;
    car.speed *= 0.4;
    if (Math.abs(car.speed) > 6) { toast('Bridges only!'); car.shake = Math.min(1, car.shake + 0.25); }
  }
  if (Math.abs(nx) > CITY || Math.abs(nz) > CITY) {
    nx = clamp(nx, -CITY, CITY); nz = clamp(nz, -CITY, CITY); car.speed *= 0.5;
  }

  S.distance += Math.hypot(nx - car.x, nz - car.z);
  car.x = nx; car.z = nz;

  for (const t of traffic) {
    const d = Math.hypot(t.x - car.x, t.z - car.z);
    if (d < 2.7) {
      const push = 2.7 - d, ix = (car.x - t.x) / (d || 1), iz = (car.z - t.z) / (d || 1);
      car.x += ix * push; car.z += iz * push;
      if (car.speed > 6) { damage(car.speed * 0.3); car.shake = Math.min(1, car.shake + 0.4); }
      car.speed *= 0.45;
    }
  }

  // pedestrians are physical: a fast hit knocks them down and costs HP
  car.pedCool = Math.max(0, (car.pedCool || 0) - dt);
  if (Math.abs(car.speed) > 5) {
    const hf = Math.sin(car.heading), hr = Math.cos(car.heading);
    for (const p of pedData) {
      if (p.down > 0) continue;
      const dx = p.x - car.x, dz = p.z - car.z;
      const fwd = dx * hf + dz * hr, lat = dx * hr - dz * hf;
      if (Math.abs(fwd) > 2.8 || Math.abs(lat) > 1.5) continue;
      p.down = 9; p.st = 'down';
      damage(3.5);
      car.speed *= 0.62;
      car.shake = Math.min(1, car.shake + 0.35);
      if (car.pedCool <= 0) { toast('Pedestrian down — watch the sidewalks!'); car.pedCool = 2; }
    }
  }

  ambulance.position.set(car.x, 0, car.z);
  ambulance.rotation.y = car.heading;
  ambulance.rotation.z = damp(ambulance.rotation.z, -car.steer * 0.06 * (car.speed / MAXSPEED), 8, dt);

  const bar = ambulance.userData.bar;
  if (bar) {
    const on = Math.sin(performance.now() / 1000 * 9) > 0;
    bar.children[0].material.color.setHex(on ? 0xff1a3c : 0x2a0410);
    bar.children[1].material.color.setHex(on ? 0x0a1a4a : 0x1a6bff);
    emRed.intensity = sirenOn && on ? 16 : 0;
    emBlue.intensity = sirenOn && !on ? 16 : 0;
  }
  if (sirenOsc && ac) {
    sirenPhase += dt;
    sirenOsc.frequency.setTargetAtTime(760 + Math.sin(sirenPhase * 9) * 300, ac.currentTime, 0.02);
    sirenGain.gain.setTargetAtTime(0.05, ac.currentTime, 0.1);
  }
}

/* -------------------------------------------------------------- missions */
const missionTarget = () => (S.mission === 'deliver' ? DROP : patients[S.target] || DROP);

function updateMission(dt) {
  S.time -= dt;
  if (S.time <= 0) { endShift(); return; }

  const tgt = missionTarget();
  const d = Math.hypot(car.x - tgt.x, car.z - tgt.z);
  const stopped = Math.abs(car.speed) < 4;

  if (S.mission === 'pickup') {
    const p = patients[S.target];
    if (p) {
      p.g.rotation.y += dt * 1.4;
      if (d < 9 && stopped) {
        p.active = false; p.g.visible = false;
        S.aboard++; S.money += 100;
        sfx.pickup();
        if (S.aboard >= 2) { S.mission = 'deliver'; toast('Both aboard — get to the hospital'); }
        else { S.target = 1; toast('Patient 1 aboard — one more'); }
      }
    }
  } else if (d < 13 && stopped) {
    const bonus = Math.max(0, Math.floor(S.time)) * 2 + 500;
    S.money += bonus; S.delivered++; S.aboard = 0;
    sfx.deliver();
    let msg = 'Delivered! +¥' + bonus.toLocaleString();
    if (car.hp < 99) { car.hp = 100; msg += ' · ambulance serviced'; }
    toast(msg);
    S.time = Math.min(180, S.time + 70);
    S.mission = 'pickup'; S.target = 0;
    placePatients();
  }

  const remaining = Math.max(0, S.time);
  ui.mTime.textContent = `${Math.floor(remaining / 60)}:${String(Math.floor(remaining % 60)).padStart(2, '0')}`;
  ui.mDist.textContent = Math.round(d) + ' m';
  if (S.mission === 'pickup') {
    const p = patients[S.target];
    const where = p ? DISTRICTS[districtAt(p.x, p.z)].en : 'City';
    ui.mLabel.textContent = `Patient ${Math.min(2, S.aboard + 1)} of 2 · ${where}`;
    ui.mTitle.textContent = 'Reach the pickup point';
  } else {
    ui.mLabel.textContent = `Hospital · ${DISTRICTS[districtAt(HOSPITAL.x, HOSPITAL.z)].en}`;
    ui.mTitle.textContent = 'Race to the hospital';
  }
}

/* ------------------------------------------------------- traffic / peds */
function updateTraffic(dt) {
  updateSignals();
  const greenAxis = Math.floor(elapsed / 9) % 2;
  for (let i = 0; i < traffic.length; i++) {
    const t = traffic[i];
    // next crossroad ahead; stop when our axis has a red light
    const rel = ((t.pos + 192) % 64 + 64) % 64;
    const toNext = t.dir > 0 ? 64 - rel : rel;
    const red = (t.onX ? 0 : 1) !== greenAxis;
    const stop = red && toNext > 4.5 && toNext < 19;
    const yielding = sirenOn && Math.hypot(t.x - car.x, t.z - car.z) < 22;
    const target = stop ? 0 : yielding ? t.speed * 0.25 : t.speed;
    t.v = damp(t.v, target, stop || yielding ? 4 : 1.4, dt);
    t.pos += t.dir * t.v * dt;
    if (t.pos > CITY) t.pos = -CITY;
    if (t.pos < -CITY) t.pos = CITY;
    if (t.onX) { t.x = t.pos; t.z = t.road + t.lane; }
    else { t.x = t.road + t.lane; t.z = t.pos; }
    const yaw = t.onX ? (t.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (t.dir > 0 ? 0 : Math.PI);
    d3.position.set(t.x, 0.7, t.z); d3.rotation.set(0, yaw, 0); d3.scale.set(1, 1, 1);
    d3.updateMatrix(); tBody.setMatrixAt(i, d3.matrix);
    d3.position.y = 1.24; d3.updateMatrix(); tCabin.setMatrixAt(i, d3.matrix);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    for (let k = 0; k < 4; k++) {
      const sx = k < 2 ? -1 : 1;
      const fw = k % 2 ? 1 : -1;
      const wx = t.x + sx * 0.8 * cs + fw * 1.36 * sn;
      const wz = t.z - sx * 0.8 * sn + fw * 1.36 * cs;
      d3.position.set(wx, 0.33, wz); d3.updateMatrix();
      tWheel.setMatrixAt(i * 4 + k, d3.matrix);
    }
    d3.position.set(t.x - fx * 2.06, 0.8, t.z - fz * 2.06); d3.updateMatrix(); tTail.setMatrixAt(i, d3.matrix);
    d3.position.set(t.x + fx * 2.06, 0.8, t.z + fz * 2.06); d3.updateMatrix(); tHead.setMatrixAt(i, d3.matrix);
  }
  tBody.instanceMatrix.needsUpdate = true;
  tCabin.instanceMatrix.needsUpdate = true;
  tTail.instanceMatrix.needsUpdate = true;
  tHead.instanceMatrix.needsUpdate = true;
  tWheel.instanceMatrix.needsUpdate = true;
}

function updatePeds(dt, time) {
  const greenAxis = Math.floor(elapsed / 9) % 2;
  for (let i = 0; i < PED_N; i++) {
    const p = pedData[i];
    if (p.crossCool > 0) p.crossCool -= dt;
    const dist = Math.hypot(p.x - car.x, p.z - car.z);
    const danger = sirenOn ? 26 : (Math.abs(car.speed) > 7 ? 10 : 0);

    if (p.down > 0) {
      // knocked down: stays on the pavement for a while, then gets up
      p.down -= dt;
      if (p.down <= 0) { p.st = 'walk'; p.run = 1.5; }
    } else if (dist < danger) {
      p.st = 'flee'; p.run = 1.6;
    } else if (p.st === 'cross') {
      // on the zebra: keep moving even if the light changes underneath them
      const step = (sirenOn ? 3.0 : 2.15) * dt;
      if (p.ax) {
        p.z += Math.sign(p.crossT - p.z) * Math.min(Math.abs(p.crossT - p.z), step);
        if (Math.abs(p.z - p.crossT) < 0.06) p.z = p.crossT;
      } else {
        p.x += Math.sign(p.crossT - p.x) * Math.min(Math.abs(p.crossT - p.x), step);
        if (Math.abs(p.x - p.crossT) < 0.06) p.x = p.crossT;
      }
      const arrived = p.ax ? Math.abs(p.z - p.crossT) < 0.06 : Math.abs(p.x - p.crossT) < 0.06;
      if (arrived) {
        p.off = -p.off; p.side = -p.side;
        p.st = 'walk'; p.timer = rand(4, 10); p.crossCool = rand(9, 17);
      }
    } else if (p.run > 0) {
      p.run -= dt;
      if (p.run <= 0) p.st = 'walk';
    } else {
      p.timer -= dt;
      if (p.timer <= 0) {
        p.timer = rand(5, 16);
        p.st = Math.random() < 0.3 ? 'idle' : 'walk';
        if (Math.random() < 0.12) p.dir *= -1;
      }
    }

    const down = p.down > 0;
    const fleeing = p.st === 'flee';
    let crossing = p.st === 'cross';
    const moving = p.st === 'walk' || fleeing || crossing;
    const sp = fleeing ? p.sp * 2.7 : p.sp;

    if (!crossing && !down) {
      if (p.ax) p.x += p.dir * sp * dt; else p.z += p.dir * sp * dt;
    }

    // pedestrians use the zebra when the lights stop the cars
    if (!crossing && !down && !fleeing && p.run <= 0 && p.crossCool <= 0) {
      const along = p.ax ? p.x : p.z;
      let nearR = ROADS[0];
      for (const r of ROADS) if (Math.abs(along - r) < Math.abs(along - nearR)) nearR = r;
      // the zebra sits 11 m before the junction, in the walking direction
      const zebra = nearR - p.dir * 11;
      const near = Math.abs(along - zebra);
      const redForCars = p.ax ? greenAxis !== 0 : greenAxis !== 1;
      const crossT = p.road - p.off;
      const dryZebra = p.ax ? !(crossT > RIVER.z0 - 1 && crossT < RIVER.z1 + 1)
        : !(nearR > RIVER.z0 - 4 && nearR < RIVER.z1 + 4);
      if (near < 2.2 && redForCars && dryZebra && Math.random() < 0.6) {
        p.st = 'cross'; p.crossT = crossT; crossing = true;
        // step onto the painted zebra, not across the middle of the junction
        if (p.ax) p.x = zebra; else p.z = zebra;
      }
    }

    // step away from the kerb when a siren approaches, drift back afterwards
    const lane = p.road + p.off;
    const away = p.road + p.side * 12;
    if (!crossing && !down) {
      const aimX = p.ax ? p.x : (fleeing ? away : lane);
      const aimZ = p.ax ? (fleeing ? away : lane) : p.z;
      const rate = fleeing ? 2.5 * dt : 0.8 * dt;
      if (!p.ax) p.x += Math.sign(aimX - p.x) * Math.min(Math.abs(aimX - p.x), rate);
      if (p.ax) p.z += Math.sign(aimZ - p.z) * Math.min(Math.abs(aimZ - p.z), rate);
    }
    if (p.x > CITY) p.x = -CITY; if (p.x < -CITY) p.x = CITY;
    if (p.z > CITY) p.z = -CITY; if (p.z < -CITY) p.z = CITY;

    const stride = crossing ? 5.2 : sp;
    const bob = down ? 0 : Math.abs(Math.sin(time * stride * 4 + p.ph)) * (fleeing || crossing ? 0.12 : 0.06);
    let yaw;
    if (crossing) {
      if (p.ax) yaw = p.crossT > p.z ? 0 : Math.PI;
      else yaw = p.crossT > p.x ? Math.PI / 2 : -Math.PI / 2;
    } else {
      yaw = p.ax ? (p.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (p.dir > 0 ? 0 : Math.PI);
    }
    d3.rotation.set(0, yaw, down ? Math.PI / 2 : (fleeing ? 0.2 * Math.sin(time * 12 + p.ph) : 0));
    d3.scale.set(1, 1, 1);
    d3.position.set(p.x, down ? 0.25 : 0.55 + bob, p.z);
    d3.updateMatrix(); peds.setMatrixAt(i, d3.matrix);
    d3.rotation.set(0, yaw, 0);
    d3.position.set(p.x + (down ? (p.ax ? p.dir * 0.5 : 0) : 0), down ? 0.2 : 1.28 + bob,
      p.z + (down ? (p.ax ? 0 : p.dir * 0.5) : 0));
    d3.updateMatrix(); pedHeads.setMatrixAt(i, d3.matrix);
    for (let k = 0; k < 2; k++) {
      const sgn = k ? 1 : -1;
      d3.position.set(p.x + Math.cos(yaw) * sgn * 0.24,
        down ? 0.18 : 1.02 + bob,
        p.z - Math.sin(yaw) * sgn * 0.24);
      d3.rotation.set(0, yaw, down ? Math.PI / 2 :
        fleeing ? sgn * 2.3 : (moving ? 0.4 * Math.sin(time * stride * 4 + p.ph + k * Math.PI) : 0.12));
      d3.updateMatrix(); pedArms.setMatrixAt(i * 2 + k, d3.matrix);
    }
  }
  peds.instanceMatrix.needsUpdate = true;
  pedHeads.instanceMatrix.needsUpdate = true;
  pedArms.instanceMatrix.needsUpdate = true;
}

/* ------------------------------------------------------------------ camera */
const camPos = new THREE.Vector3(0, 6, 14);
const camLook = new THREE.Vector3();
function updateCamera(dt) {
  const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
  const spd = Math.abs(car.speed);
  const back = 9.5 + spd * 0.055;
  const height = 4.3 + spd * 0.022;
  camPos.lerp(new THREE.Vector3(car.x - fx * back, height, car.z - fz * back), 1 - Math.exp(-6.5 * dt));
  camera.position.copy(camPos);
  if (car.shake > 0.001) {
    camera.position.x += rand(-1, 1) * car.shake * 0.5;
    camera.position.y += rand(-1, 1) * car.shake * 0.4;
    car.shake *= Math.pow(0.02, dt);
  }
  camLook.lerp(new THREE.Vector3(car.x + fx * 9, 1.6, car.z + fz * 9), 1 - Math.exp(-8 * dt));
  camera.lookAt(camLook);

  const boosting = (keys['shift'] || touch.boost) && car.boost > 1;
  camera.fov = damp(camera.fov, 60 + (boosting ? 10 : 0) + spd * 0.06, 4, dt);
  camera.updateProjectionMatrix();

  moon.position.set(car.x - 40, 60, car.z + 30);
  moon.target.position.set(car.x, 0, car.z);
  moon.target.updateMatrixWorld();
}

/* ----------------------------------------------------------------- minimap */
function drawMap() {
  const W = 264, s = W / (CITY * 2 + 30), ox = W / 2;
  map.clearRect(0, 0, W, W);
  map.fillStyle = 'rgba(5,9,20,.9)'; map.fillRect(0, 0, W, W);
  map.fillStyle = 'rgba(20,70,120,.6)';
  map.fillRect(0, ox + RIVER.z0 * s, W, (RIVER.z1 - RIVER.z0) * s);
  map.fillStyle = 'rgba(150,200,255,.6)';
  for (const b of BRIDGES) map.fillRect(ox + b * s - 3, ox + RIVER.z0 * s, 6, (RIVER.z1 - RIVER.z0) * s);
  map.strokeStyle = 'rgba(120,180,230,.38)'; map.lineWidth = 2;
  for (const r of ROADS) {
    map.beginPath(); map.moveTo(0, ox + r * s); map.lineTo(W, ox + r * s); map.stroke();
    map.beginPath(); map.moveTo(ox + r * s, 0); map.lineTo(ox + r * s, W); map.stroke();
  }
  map.fillStyle = '#ff2d55';
  map.fillRect(ox + HOSPITAL.x * s - 4, ox + HOSPITAL.z * s - 4, 8, 8);
  const tgt = missionTarget();
  map.fillStyle = S.mission === 'deliver' ? '#ff5f8f' : '#33ffb1';
  map.beginPath(); map.arc(ox + tgt.x * s, ox + tgt.z * s, 4.5, 0, 7); map.fill();
  map.save();
  map.translate(ox + car.x * s, ox + car.z * s);
  map.rotate(-car.heading + Math.PI);
  map.fillStyle = '#35e6ff';
  map.beginPath(); map.moveTo(0, -7); map.lineTo(5, 6); map.lineTo(0, 3); map.lineTo(-5, 6); map.closePath(); map.fill();
  map.restore();
}

/* --------------------------------------------------- quality / robustness */
const params = QP;
let usePost = params.get('post') !== '0';
let shadowsOn = params.get('shadow') !== '0';
renderer.shadowMap.enabled = shadowsOn;

function setQuality(post, shadows, why) {
  usePost = post;
  if (renderer.shadowMap.enabled !== shadows) {
    renderer.shadowMap.enabled = shadows;
    scene.traverse((o) => { if (o.isMesh) o.material.needsUpdate = true; });
  }
  shadowsOn = shadows;
  if (why) toast(why);
}

/* If the GPU drops the context (weak drivers, backgrounding, driver reset),
   drop to the cheap path and keep the HUD alive instead of freezing on a
   dead canvas. Three.js rebuilds its GL state when the context comes back. */
let losses = 0;
let glLost = false;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  glLost = true;
  losses++;
  setQuality(false, false);
});
canvas.addEventListener('webglcontextrestored', () => {
  glLost = false;
  if (losses >= 2) setQuality(false, false, 'Compatibility mode');
  else setQuality(true, true, 'Graphics restored');
});

/* ------------------------------------------------------------------ loop */
const timer = new THREE.Timer();
timer.connect(document);
let elapsed = 0;

const composer = new EffectComposer(renderer);
composer.setPixelRatio(pr);
composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth * 0.5, innerHeight * 0.5), 0.26, 0.6, 0.9);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// bloom is a blur anyway: running it at half resolution is nearly free
// visually and saves a lot of fill rate on phones
const sizeBloom = () => bloom.setSize(innerWidth * pr * 0.5, innerHeight * pr * 0.5);
sizeBloom();

let hudTick = 0;
let emaMs = 16, prCooldown = 0;
function adaptResolution(rawDt) {
  emaMs = emaMs * 0.92 + Math.min(rawDt * 1000, 200) * 0.08;
  prCooldown -= rawDt;
  if (prCooldown > 0) return;
  let next = pr;
  if (emaMs > 27 && pr > 0.6) next = Math.max(0.6, pr - 0.2);
  else if (emaMs < 13 && pr < PR_MAX) next = Math.min(PR_MAX, pr + 0.1);
  if (Math.abs(next - pr) > 0.01) {
    pr = next;
    renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight);
    composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight);
    sizeBloom();
    prCooldown = 2.5;
  }
}

renderer.setAnimationLoop(() => {
  timer.update();
  const rawDt = Math.min(Math.max(timer.getDelta(), 0), 0.25);
  if (S.mode === 'run') adaptResolution(rawDt);
  const dt = Math.min(rawDt, 0.05);
  elapsed += dt;

  if (S.mode === 'run') {
    updateCar(dt);
    updateTraffic(dt);
    updatePeds(dt, elapsed);
    updateMission(dt);
    updateCamera(dt);

    if (engine && ac) {
      const sp = Math.abs(car.speed);
      engine.o.frequency.setTargetAtTime(55 + sp * 3.2, ac.currentTime, 0.06);
      engine.g.gain.setTargetAtTime(muted ? 0 : 0.012 + sp * 0.0009, ac.currentTime, 0.08);
    }
    if (sirenAuto) {
      if (S.aboard > 0 && !sirenOn) setSiren(true);
      if (S.aboard === 0 && S.mission !== 'deliver' && sirenOn) setSiren(false);
    }

    hudTick += dt;
    if (hudTick > 0.08) {
      hudTick = 0;
      ui.spd.textContent = Math.round(Math.abs(car.speed) * 3.6);
      ui.boost.style.width = car.boost + '%';
      ui.hp.style.width = car.hp + '%';
      ui.money.textContent = S.money.toLocaleString();
      const di = districtAt(car.x, car.z);
      if (di !== S.district) {
        S.district = di;
        const dd = DISTRICTS[di];
        ui.dJp.textContent = dd.jp; ui.dEn.textContent = dd.en;
        ui.district.classList.add('on');
        clearTimeout(drawMap._t);
        drawMap._t = setTimeout(() => ui.district.classList.remove('on'), 2400);
      }
      drawMap();
    }
  } else if (S.mode === 'menu') {
    // slow street-level orbit around the parked ambulance: neon storefronts,
    // traffic and the siren bar all stay in shot behind the title card
    const t = elapsed * 0.16;
    camera.position.set(Math.sin(t) * 6.4, 3.6 + Math.sin(t * 1.6) * 0.7, -20 + Math.cos(t) * 10.5);
    camera.lookAt(0, 1.9, -20);
    camera.fov = damp(camera.fov, 58, 3, dt);
    camera.updateProjectionMatrix();
    updatePeds(dt, elapsed);
    updateTraffic(dt);
    ambulance.position.set(0, 0, -20);
    ambulance.rotation.y = Math.PI;
  } else if (S.mode === 'paused') {
    if (engine && ac) engine.g.gain.setTargetAtTime(0, ac.currentTime, 0.1);
  }

  patients.forEach((p) => { if (p.g.visible) p.g.rotation.y += dt * 0.5; });
  // keep simulating even if the GPU dropped the context, so the run is not
  // lost; rendering resumes by itself when the context is restored
  if (glLost) return;
  if (usePost) composer.render();
  else {
    // keep the two extra render-target passes out of the way in compat mode
    renderer.render(scene, camera);
  }
});

/* ----------------------------------------------------------------- resize */
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  sizeBloom();
});
addEventListener('visibilitychange', () => {
  if (document.hidden && S.mode === 'run') { S.mode = 'paused'; toast('Paused'); }
});

/* ---- debug frame grabber: reads the real screen buffer ---- */
if (DEBUG) {
  window.__shot = () => {
    if (usePost) composer.render(); else renderer.render(scene, camera);
    return canvas.toDataURL('image/png');
  };
}

/* tests / tinkering */
Object.assign(window, { renderer, scene, camera, car, S, startShift, districts: DISTRICTS, HOSPITAL, DROP, patients,
  composer, bloom, ground, ambulance, moon, cityGlow, water, bInst, peds, beam, THREE });
if (DEBUG) Object.assign(window, { pedData, traffic, setSiren, sirenState: () => sirenOn,
  setSirenAuto: (v) => { sirenAuto = !!v; }, signalGreen: () => Math.floor(elapsed / 9) % 2 });
drawMap();
