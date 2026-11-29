// story.js — RicksClips-style 3D Story Short: "Why Soldiers Never March Across Bridges"
// Uses stickrig.js (white flat-shaded rround heads, 4.5px #2a1612 ink outline, pear bodies, noodle limbs, mittens)
// + post.js (ACES, mipmap bloom, bokeh DOF, SMAA, n8ao ambient occlusion, warm cinematic grade).
// Serve via render.cjs: PAGE=story.html XQ="&short=shorts/01-marching-bridge" node render.cjs ...
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeStickRig } from './stickrig.js';
import { makePost } from './post.js';

const Q = new URLSearchParams(location.search);
const WW = +(Q.get('w') || 540), HH = +(Q.get('h') || 960);
const SHORT = (Q.get('short') || 'shorts/01-marching-bridge').replace(/^\/+|\/+$/g, '');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const eio = x => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const lerp = (a, b, k) => a + (b - a) * k;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const vl = (a, b, k) => a.clone().lerp(b, k);

for (const [fam, url] of [['Anton', './film/Anton.ttf'], ['InterB', './film/Inter-Black.otf']]) {
  try {
    const f = new FontFace(fam, `url(${url})`);
    await f.load();
    document.fonts.add(f);
  } catch (e) { console.warn('Font load failed:', fam, e); }
}

const getJ = async u => { try { const r = await fetch(u); return r.ok ? await r.json() : null; } catch { return null; } };
let TIMING = await getJ(`/${SHORT}/timing.json`) || await getJ(`/${SHORT}/timing_raw.json`);
const CARDS = (await getJ(`/${SHORT}/cards.json`)) || [];

// Fallback timing if previewed before TTS runs
if (!TIMING) {
  const S = (await getJ(`/${SHORT}/script.json`))?.lines || [
    { id: 'hook', vo: 'He ordered sixty soldiers to break step and shuffle like tourists across a bridge.' },
    { id: 'context', vo: 'Two rival captains are racing across a deep canyon for the general gold.' },
    { id: 'mock', vo: 'The other captain laughs. Look at them stumbling! This is how real men march!' },
    { id: 'stubborn', vo: 'Dont match the beat. Break step.' },
    { id: 'early', vo: 'The rival column marches in perfect lockstep across the span.' },
    { id: 'disaster', vo: 'Then the chains sing, red cracks glow, a bolt snaps, and the bridge twists into the river.' },
    { id: 'science', vo: 'At two steps per second, tiny forces stack into forty times the punch.' },
    { id: 'loop', vo: 'And at the next canyon, when the whistle blew...' },
  ];
  let cur = 0.25;
  TIMING = {
    duration: 38.0,
    lines: S.map((l, idx) => {
      const ws = l.vo.split(/\s+/);
      const d = Math.max(2.2, ws.length * 0.25);
      let wc = cur;
      const words = ws.map(w => {
        const wd = d / ws.length;
        const o = { w, t: +wc.toFixed(3), e: +(wc + wd * 0.85).toFixed(3) };
        wc += wd;
        return o;
      });
      const out = { id: l.id, text: l.vo, start: +cur.toFixed(3), end: +(cur + d).toFixed(3), words };
      cur += d + (idx === S.length - 2 ? 1.2 : 0.15);
      return out;
    }),
  };
  TIMING.duration = +(cur + 0.5).toFixed(2);
}

const FL = TIMING.lines.map(l => ({
  id: l.id,
  start: l.start,
  end: l.end,
  text: l.text,
  words: l.words.map((w, i, arr) => ({
    w: w.w,
    t: w.t,
    e: w.e ?? (arr[i + 1] ? Math.min(arr[i + 1].t - 0.02, w.t + 0.32) : l.end),
  })),
}));
const BY_ID = Object.fromEntries(FL.map(l => [l.id, l]));
const L = (id, fb = 0) => (BY_ID[id] ? BY_ID[id].start : (FL[fb]?.start ?? 0));
const E = (id, fb = 0) => (BY_ID[id] ? BY_ID[id].end : (FL[fb]?.end ?? 5));
const DUR = Math.min(+(Q.get('dur') || 1e9), TIMING.duration || FL[FL.length - 1].end + 0.4);
const talking = (id, t) => {
  const ln = BY_ID[id];
  if (!ln) return false;
  return ln.words.some(w => t >= w.t && t < w.t + Math.max(0.09, (w.e - w.t) * 0.65));
};

// ---------- renderer, lights, RicksClips grade + bloom + AO + DOF ----------
const canvas = document.createElement('canvas');
canvas.width = WW;
canvas.height = HH;
document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setSize(WW, HH, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#f0c294');
scene.fog = new THREE.Fog('#e6a97c', 75, 420);

const camera = new THREE.PerspectiveCamera(44, WW / HH, 0.05, 1800);
const hemi = new THREE.HemisphereLight('#a8c9ff', '#8f4c2c', 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffd29a', 2.85);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const SUNDIR = V(-0.55, 0.72, 0.42).normalize();

const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const SR = await makeStickRig(scene, './assets/rigs/Xbot.glb');
SR.setInkRes(WW, HH);
SR.RIM.col.value.set('#ffd29a');
SR.RIM.kcol.value.set('#7fd6ff');

const post = makePost({ renderer, scene, camera, W: WW, H: HH });
await post.addAO({ aoRadius: 1.0, distanceFalloff: 0.85, intensity: 2.2 });
const U = post.grade.uniforms;
renderer.toneMappingExposure = 0.56;
U.uSat.value = 1.2;
U.uCon.value = 1.18;
U.uWarm.value = 0.08;
U.uTeal.value = 0.08;
U.uVig.value = 0.62;
U.uRays.value = 0.35;
U.uSun.value.set(0.28, 0.86);
post.bloomPass.threshold = 0.88;
post.bloomPass.strength = 0.48;
post.bloomPass.radius = 0.55;

// ---------- faces (exact RicksClips deadpan decals on white heads) ----------
const IK = '#17141a', WH = '#fbf7ef', PU = '#17141a';
const EX = 82, LW = 26;
const dots = (g, px = 0, py = 0, r = 1) => {
  g.fillStyle = IK;
  for (const sd of [-1, 1]) {
    g.beginPath(); g.ellipse(sd * EX + px * 20, py * 20, 24 * r, 30 * r, 0, 0, 7); g.fill();
  }
};
const ringEyes = (g, pr = 20) => {
  for (const sd of [-1, 1]) {
    g.fillStyle = WH; g.strokeStyle = IK; g.lineWidth = 20;
    g.beginPath(); g.ellipse(sd * EX, -6, 68, 82, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = PU; g.beginPath(); g.arc(sd * EX, 0, pr, 0, 7); g.fill();
  }
};
const brows = (g, tilt = 0, y = -112, lw = 34) => {
  g.strokeStyle = IK; g.lineWidth = lw; g.lineCap = 'round';
  for (const sd of [-1, 1]) {
    g.beginPath(); g.moveTo(sd * 125, y + tilt * 34);
    g.quadraticCurveTo(sd * 200, y - 16 - tilt * 2, sd * 275, y - tilt * 34); g.stroke();
  }
};
const mFlat = (g, w = 50, y = 215) => {
  g.strokeStyle = IK; g.lineWidth = LW;
  g.beginPath(); g.moveTo(-w, y); g.quadraticCurveTo(0, y - 8, w, y); g.stroke();
};
const mFrownS = g => {
  g.strokeStyle = IK; g.lineWidth = 15;
  g.beginPath(); g.moveTo(-22, 100); g.quadraticCurveTo(2, 84, 26, 102); g.stroke();
};
const mOpen = (g, w = 78, h = 92, y = 185, tongue = true) => {
  w *= 0.75; h *= 0.8;
  g.fillStyle = '#5c1212'; g.strokeStyle = IK; g.lineWidth = 14;
  g.beginPath(); g.moveTo(-w, y - 10); g.quadraticCurveTo(0, y - 24, w, y - 10);
  g.quadraticCurveTo(w * 0.8, y + h, 0, y + h); g.quadraticCurveTo(-w * 0.8, y + h, -w, y - 10);
  g.fill(); g.stroke();
  if (tongue) {
    g.save(); g.clip(); g.fillStyle = '#ef3b3b';
    g.beginPath(); g.ellipse(0, y + h, w * 0.55, h * 0.45, 0, 0, 7); g.fill(); g.restore();
  }
};
const mO = (g, r = 28, y = 230) => {
  g.strokeStyle = IK; g.lineWidth = 24;
  g.beginPath(); g.ellipse(0, y, r, r * 1.2, 0, 0, 7); g.stroke();
};
const mWavy = (g, y = 225) => {
  g.strokeStyle = IK; g.lineWidth = 24; g.beginPath();
  for (let i = 0; i <= 6; i++) g.lineTo(-72 + i * 24, y + (i % 2 ? -13 : 13));
  g.stroke();
};
const happyEyes = g => {
  g.strokeStyle = IK; g.lineWidth = 30;
  for (const sd of [-1, 1]) {
    g.beginPath(); g.moveTo(sd * EX - 55, 12); g.quadraticCurveTo(sd * EX, -58, sd * EX + 55, 12); g.stroke();
  }
};
const lidEyes = g => {
  for (const sd of [-1, 1]) {
    g.save(); g.beginPath(); g.rect(sd * EX - 60, -78, 120, 120); g.clip();
    g.fillStyle = IK; g.beginPath(); g.ellipse(sd * EX + 3, -70, 27, 32, 0, 0, 7); g.fill(); g.restore();
    g.strokeStyle = IK; g.lineWidth = 14;
    g.beginPath(); g.moveTo(sd * EX - 36, -78); g.quadraticCurveTo(sd * EX, -84, sd * EX + 38, -76); g.stroke();
  }
};
const sweat = g => {
  g.fillStyle = '#6cc3ff'; g.strokeStyle = IK; g.lineWidth = 8;
  g.beginPath(); g.moveTo(330, -200); g.quadraticCurveTo(372, -110, 330, -95);
  g.quadraticCurveTo(288, -110, 330, -200); g.fill(); g.stroke();
};
const FACES = {
  calm: g => { lidEyes(g); mFrownS(g); },
  talk: g => { dots(g); brows(g, 0.05); mOpen(g, 52, 62, 195, false); },
  wide: g => { ringEyes(g, 20); brows(g, -0.5, -150, 34); mO(g, 26, 235); },
  shout: g => { dots(g, 0, 0, 0.85); brows(g, 0.7, -108); mOpen(g, 92, 110, 175); },
  serious: g => { lidEyes(g); brows(g, 0.45, -88); mFlat(g, 48); },
  serioust: g => { lidEyes(g); brows(g, 0.45, -88); mOpen(g, 44, 46, 200, false); },
  laugh: g => { happyEyes(g); brows(g, -0.25, -120, 34); mOpen(g, 90, 105, 165); },
  smug: g => {
    lidEyes(g); brows(g, 0.2, -86); g.strokeStyle = IK; g.lineWidth = LW;
    g.beginPath(); g.moveTo(-55, 205); g.quadraticCurveTo(10, 240, 75, 180); g.stroke();
  },
  smugt: g => { lidEyes(g); brows(g, 0.2, -86); mOpen(g, 60, 70, 190, true); },
  pale: g => { ringEyes(g, 18); brows(g, -0.55, -152, 32); mWavy(g); sweat(g); },
  palet: g => { ringEyes(g, 18); brows(g, -0.55, -152, 32); mOpen(g, 55, 80, 190, false); sweat(g); },
  grin: g => {
    dots(g); brows(g, -0.2, -125); g.strokeStyle = IK; g.lineWidth = LW;
    g.beginPath(); g.moveTo(-80, 190); g.quadraticCurveTo(0, 270, 80, 190); g.stroke();
  },
};
const moust = g => {
  g.fillStyle = IK;
  g.beginPath(); g.moveTo(-10, 150); g.quadraticCurveTo(-90, 140, -130, 215); g.quadraticCurveTo(-80, 175, -10, 182); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(10, 150); g.quadraticCurveTo(90, 140, 130, 215); g.quadraticCurveTo(80, 175, 10, 182); g.closePath(); g.fill();
};
const big = f => g => { g.translate(0, -24); g.scale(1.42, 1.22); f(g); };
const FT = {}, FTC = {};
for (const k in FACES) {
  FT[k] = SR.faceTex(big(FACES[k]), false, true);
  FTC[k] = SR.faceTex(big(g => { FACES[k](g); moust(g); }), false, true);
}
function face(c, mood) {
  const T = c.opts.moust ? FTC : FT;
  c.faceMesh.material.map = T[mood] || T.calm;
}

// ---------- cast (RicksClips exact proportions & dark plum outlines) ----------
const base = {
  headCol: '#ffffff', headR: 0.3, bodyW: 0.82, headInk: 0.004, headInkClean: true,
  capBack: false, inkPx: 4.5, headLift: 0.78, headFwd: 0.55, flatHead: true,
  bodyInk: 0.02, headShape: 'rround', roundBottom: true, limbK: 0.6, head: 'ball',
  face: () => {}, rick: true, shoe: '#111', sole: '#111',
  armCol: '#3a2418', legCol: '#2b2230', shoeCol: '#2a1f1d', flatCloth: true,
  noodle: true, mitten: true,
};
const hero = SR.build({
  ...base, jacket: '#1b8a82', jacket2: '#136660', style: 'tunic',
  details: ['buttons', 'collar'], btn: '#f3d058', collarCol: '#d94538',
  pattern: ['plaid', '#146a64'], hat: 'cap', hatCol: '#203b6b',
});
const rival = SR.build({
  ...base, jacket: '#e09b1a', jacket2: '#b8760b', style: 'tunic',
  details: ['buttons', 'belt', 'tie'], btn: '#fff3d1', beltCol: '#2e1d14', tieCol: '#b82a24',
  pattern: ['vest', '#252836'], moust: true,
});
// Custom bowler hat on rival (like the railroad boss)
{
  const r = 0.3;
  const hm = SR.toon('#252024', { rim: 0.4, flat2: true });
  const inkH = new THREE.MeshBasicMaterial({ color: '#2a1612', side: THREE.BackSide });
  const addHat = (g) => {
    const k = new THREE.Mesh(g.geometry, inkH);
    k.scale.setScalar(1.06);
    g.add(k);
  };
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.25, r * 1.25, r * 0.08, 24), hm);
  brim.position.y = r * 0.72; addHat(brim); rival.head.add(brim);
  const crown = new THREE.Mesh(new THREE.SphereGeometry(r * 0.85, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hm);
  crown.position.y = r * 0.72; addHat(crown); rival.head.add(crown);
}

const heroSquad = [0, 1, 2, 3].map(i => SR.build({
  ...base, jacket: i % 2 ? '#2e639e' : '#3a78b5', jacket2: '#234a78',
  style: 'tunic', details: ['buttons', 'belt'], btn: '#e8c452', beltCol: '#2c1e16',
  pattern: ['pinstripe', '#265485'], hat: 'cap', hatCol: '#24466e',
}));
const rivalSquad = [0, 1, 2, 3, 4].map(i => SR.build({
  ...base, jacket: i % 2 ? '#c73a2e' : '#d94d38', jacket2: '#96271e',
  style: 'tunic', details: ['buttons', 'belt'], btn: '#f5d464', beltCol: '#2c1e16',
  pattern: ['stripes', '#a82d22'], hat: 'cap', hatCol: '#382c2c',
}));

const ALL = [hero, rival, ...heroSquad, ...rivalSquad];
ALL.forEach((c, i) => {
  c.root.scale.setScalar(0.8);
  c.phase = i * 0.43;
  c.root.rotation.order = 'YXZ';
  face(c, 'calm');
  c.tint = c.hm.material.uniforms.base.value.clone();
});

// ---------- pose helpers ----------
const UP = V(0, 1, 0);
const Lw = (c, x, y, z) => { c.root.updateMatrixWorld(true); return c.root.localToWorld(V(x, y, z)); };
const dirW = (c, x, y, z) => V(x, y, z).applyQuaternion(c.root.quaternion).normalize();
const arm = (c, s, target, hint) => SR.limb(c, s + 'Arm', s + 'ForeArm', s + 'Hand', target, hint || dirW(c, (s === 'Left' ? 1 : -1) * 0.7, -0.6, -0.3));
const headC = c => c.head.getWorldPosition(new THREE.Vector3());
const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
const LEFT = c => dirW(c, 1, 0, 0);

function place(c, x, y, z, ry = 0, rx = 0, rz = 0) {
  c.root.visible = true;
  c.root.rotation.set(rx, ry, rz);
  c.root.position.set(x, y, z);
  c.root.updateMatrixWorld(true);
}
function idle(c, t, clip = 'idle') {
  SR.clipAt(c, clip, t + c.phase * 2.5);
  if (clip === 'idle') {
    const f = dirW(c, 0, 0, 1);
    SR.rotWorld(c.bone('LeftArm'), f, 0.45);
    SR.rotWorld(c.bone('RightArm'), f, -0.45);
  }
}
function march(c, phaseT, speed = 1.0) {
  SR.clipAt(c, 'walk', phaseT * speed);
}
function laughPose(c, t) {
  const s = Math.abs(Math.sin((t + c.phase) * 11));
  SR.rotWorld(c.bone('Spine1'), LEFT(c), -0.14 - 0.1 * s);
  SR.rotWorld(c.bone('Head'), LEFT(c), -0.2 - 0.1 * s);
  arm(c, 'Left', Lw(c, 0.1, 1.02, 0.2), dirW(c, 1, 0, -0.2));
  arm(c, 'Right', Lw(c, -0.08, 1.0 + 0.03 * s, 0.22), dirW(c, -1, 0, -0.2));
}
function stopHand(c) {
  arm(c, 'Right', Lw(c, -0.35, 1.48, 0.52), dirW(c, -0.8, -0.3, 0));
  arm(c, 'Left', Lw(c, 0.42, 1.15, 0.12), dirW(c, 1, -0.4, 0));
}
function pointAt(c, P, s = 'Right') {
  const sh = SR.wp(c.bone(s + 'Arm'));
  arm(c, s, sh.clone().add(P.clone().sub(sh).normalize().multiplyScalar(0.62)), dirW(c, s === 'Left' ? 1 : -1, -0.3, 0));
}
function waveArms(c, t) {
  const s = Math.sin(t * 14);
  arm(c, 'Left', Lw(c, 0.72 + 0.12 * s, 2.05 + 0.08 * s, 0.15), dirW(c, 1, 0.2, -0.5));
  arm(c, 'Right', Lw(c, -0.72 + 0.12 * s, 2.05 - 0.08 * s, 0.15), dirW(c, -1, 0.2, -0.5));
}

// ---------- 3D World: Deep Stratified Canyon + River + Suspension Bridge + Fort ----------
const pbr = (col, r = 0.75, m = 0.05, em = null) => {
  const o = { color: col, roughness: r, metalness: m };
  if (em) { o.emissive = em; o.emissiveIntensity = 1.0; }
  return new THREE.MeshStandardMaterial(o);
};
const box = (w, h, d, mat, parent = scene) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
};

// Sky dome (deep azure top → warm golden-peach desert horizon)
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(900, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vp; void main(){
      float h = vp.y;
      vec3 c = mix(vec3(0.96, 0.78, 0.62), vec3(0.46, 0.72, 0.96), smoothstep(-0.02, 0.22, h));
      c = mix(c, vec3(0.16, 0.42, 0.86), smoothstep(0.22, 0.85, h));
      vec3 sd = normalize(vec3(-0.55, 0.4, 0.42));
      float glow = pow(max(0.0, dot(vp, sd)), 10.0);
      c += vec3(0.9, 0.55, 0.25) * glow * 0.45;
      gl_FragColor = vec4(c, 1.0);
    }`,
  })
);
scene.add(sky);

// Stylized cartoon clouds
for (let i = 0; i < 16; i++) {
  const cg = new THREE.Group();
  const a = (i / 16) * Math.PI * 2;
  const dist = 160 + (i % 3) * 90;
  cg.position.set(Math.sin(a) * dist, 55 + (i % 4) * 18, Math.cos(a) * dist);
  const cm = new THREE.MeshBasicMaterial({ color: '#fff4e6', fog: false });
  for (let k = 0; k < 5; k++) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(7 + (k % 3) * 3, 2), cm);
    s.position.set((k - 2) * 7, Math.sin(k) * 2.5, 0);
    s.scale.set(1.2, 0.7, 0.7);
    cg.add(s);
  }
  cg.lookAt(0, cg.position.y, 0);
  scene.add(cg);
}

// Stratified Canyon Cliffs (North rim z <= -12, South rim z >= +12)
const STRATA = ['#d4572c', '#e67e3b', '#b54024', '#c95e2f', '#8e2f24', '#5c2433'];
const cliffTex = (() => {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 512;
  const g = cv.getContext('2d');
  for (let y = 0; y < 512; y += 16) {
    g.fillStyle = STRATA[(y / 16 | 0) % STRATA.length];
    g.fillRect(0, y, 64, 16);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(0, y + 14, 64, 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const cliffMat = new THREE.MeshStandardMaterial({ map: cliffTex, roughness: 0.88, metalness: 0.0 });
const sandTopMat = pbr('#d97a41', 0.9, 0);
const roadMat = pbr('#9c7b58', 0.88, 0);

// Near Rim (z from -80 to -12) & Far Rim (z from +12 to +85)
for (const [zCenter, len] of [[-46, 68], [48.5, 73]]) {
  const cliff = box(160, 26, len, cliffMat);
  cliff.position.set(0, -13.0, zCenter);
  const topCap = box(160, 0.3, len, sandTopMat);
  topCap.position.set(0, -0.15, zCenter);
  const path = box(3.6, 0.08, len, roadMat);
  path.position.set(0, 0.04, zCenter);
}
// Flanking canyon walls along +/-X to frame the deep gorge
for (const sx of [-1, 1]) {
  const wall = box(40, 32, 180, cliffMat);
  wall.position.set(sx * 48, -10, 0);
  const mesa = box(22, 16, 26, cliffMat);
  mesa.position.set(sx * 24, 6, 38);
}

// Deep Cobalt River at bottom of gorge (y = -19)
const river = new THREE.Mesh(
  new THREE.PlaneGeometry(180, 32),
  new THREE.MeshStandardMaterial({ color: '#1b5fa8', roughness: 0.18, metalness: 0.25 })
);
river.rotation.x = -Math.PI / 2;
river.position.set(0, -19, 0);
river.receiveShadow = true;
scene.add(river);

// Stone Fort on the far rim (z = +26)
const fortG = new THREE.Group();
fortG.position.set(0, 0, 29);
scene.add(fortG);
const stoneM = pbr('#b8a58d', 0.85, 0.05);
const darkStoneM = pbr('#87745e', 0.85, 0.05);
const goldM = pbr('#eab83e', 0.3, 0.7);
const flagM = pbr('#d9382c', 0.7, 0);
for (const sx of [-4.5, 4.5]) {
  const tw = box(3.2, 7.5, 3.2, stoneM, fortG); tw.position.set(sx, 3.75, 0);
  const cap = box(3.6, 0.6, 3.6, darkStoneM, fortG); cap.position.set(sx, 7.7, 0);
  const pole = box(0.12, 2.8, 0.12, darkStoneM, fortG); pole.position.set(sx, 9.2, 0);
  const fl = box(1.6, 0.9, 0.06, flagM, fortG); fl.position.set(sx + 0.8, 10.0, 0);
}
const wallL = box(6, 4.8, 2.2, stoneM, fortG); wallL.position.set(0, 5.2, 0);
for (const sx of [-2.2, 2.2]) { const p = box(2.2, 3.2, 2.2, stoneM, fortG); p.position.set(sx, 1.6, 0); }
const banner = box(4.4, 1.0, 0.15, goldM, fortG); banner.position.set(0, 6.2, -1.15);

// ---------- 3D Segmented Suspension Bridge (z = -12 to +12) ----------
const BRIDGE_G = new THREE.Group();
scene.add(BRIDGE_G);
const Z_A = -12, Z_B = 12, SPAN = Z_B - Z_A, NSEG = 24, SEGL = SPAN / NSEG;
const timberM = pbr('#7d4e2d', 0.82, 0.05);
const ironM = pbr('#353942', 0.45, 0.75);
const cableM = pbr('#4e5460', 0.35, 0.8);

// Stone/timber bridge towers at both ends
for (const zT of [Z_A, Z_B]) {
  for (const sx of [-1.6, 1.6]) {
    const post = box(0.45, 5.2, 0.45, stoneM, BRIDGE_G);
    post.position.set(sx, 2.6, zT);
    const fin = box(0.62, 0.35, 0.62, ironM, BRIDGE_G);
    fin.position.set(sx, 5.3, zT);
  }
  const cross = box(3.6, 0.35, 0.45, timberM, BRIDGE_G);
  cross.position.set(0, 4.6, zT);
}

// Articulated deck segments + glowing stress rails + vertical hangers
const segs = [];
const glowMats = [];
for (let i = 0; i < NSEG; i++) {
  const zc = Z_A + (i + 0.5) * SEGL;
  const g = new THREE.Group();
  g.position.set(0, 0, zc);
  BRIDGE_G.add(g);

  const plank = box(2.7, 0.18, SEGL * 0.92, timberM, g);
  plank.position.y = -0.09;

  // Glowing iron stress trim along both edges (HDR color boosts when resonance hits!)
  const gMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#353942') });
  glowMats.push(gMat);
  for (const sx of [-1.32, 1.32]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, SEGL * 0.98), gMat);
    beam.position.set(sx, 0.02, 0);
    g.add(beam);
    const railP = box(0.08, 0.95, 0.08, ironM, g);
    railP.position.set(sx, 0.48, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, SEGL * 1.02), gMat);
    topBar.position.set(sx, 0.96, 0);
    g.add(topBar);
    // Hanger rod going up toward cable height
    const u = (i + 0.5) / NSEG;
    const cableY = 4.6 - Math.sin(u * Math.PI) * 3.1;
    const rodLen = Math.max(0.4, cableY - 0.96);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, rodLen, 6), cableM);
    rod.position.set(sx * 1.15, 0.96 + rodLen / 2, 0);
    g.add(rod);
  }
  segs.push({ g, z0: zc, u: (i + 0.5) / NSEG });
}

// Main catenary cables (left & right)
const cables = [];
for (const sx of [-1.52, 1.52]) {
  const pts = [];
  for (let k = 0; k <= 32; k++) {
    const u = k / 32;
    pts.push(V(sx, 4.6 - Math.sin(u * Math.PI) * 3.1, lerp(Z_A, Z_B, u)));
  }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.055, 8, false);
  const cm = new THREE.Mesh(geo, cableM);
  cm.castShadow = true;
  BRIDGE_G.add(cm);
  cables.push(cm);
}

// Snapping hero anchor bolt (close-up shot!) + HDR spark burst
const BOLT_POS = V(1.52, 4.65, Z_A + 0.3);
const boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#4a505c') });
const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.36, 8), boltMat);
bolt.rotation.z = Math.PI / 2;
bolt.position.copy(BOLT_POS);
scene.add(bolt);

const sparks = Array.from({ length: 18 }, () => {
  const sp = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 6, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 2.2, 0.5) })
  );
  sp.visible = false;
  scene.add(sp);
  return sp;
});

// ---------- 3D Science Analogy Prop: Resonance Swing & Wave Stack (at x = 22, z = 0) ----------
const SCI_G = new THREE.Group();
SCI_G.position.set(22, 0, 0);
SCI_G.visible = false;
scene.add(SCI_G);
{
  const baseP = box(10, 0.3, 10, pbr('#2d3342', 0.7, 0.1), SCI_G);
  baseP.position.y = -0.15;
  for (const sx of [-1.6, 1.6]) {
    const legA = box(0.18, 4.4, 0.18, ironM, SCI_G);
    legA.position.set(sx, 2.1, 0);
  }
  const topBar = box(3.6, 0.22, 0.22, ironM, SCI_G);
  topBar.position.set(0, 4.2, 0);
}
const SWING_PIVOT = new THREE.Group();
SWING_PIVOT.position.set(0, 4.15, 0);
SCI_G.add(SWING_PIVOT);
{
  for (const sx of [-0.55, 0.55]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.7, 6), cableM);
    r.position.set(sx, -1.35, 0);
    SWING_PIVOT.add(r);
  }
  const seat = box(1.3, 0.12, 0.55, pbr('#e89a25', 0.5, 0.1), SWING_PIVOT);
  seat.position.set(0, -2.7, 0);
  const weight = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 18, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.2, 0.35) })
  );
  weight.position.set(0, -2.3, 0);
  SWING_PIVOT.add(weight);
}
const sciWaves = Array.from({ length: 16 }, (_, i) => {
  const b = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 1.0, 0.32),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.65, 0.25) })
  );
  b.position.set(-2.6 + i * 0.35, 0.5, 2.1);
  SCI_G.add(b);
  return b;
});

// ---------- bridge animation helper ----------
function updateBridge(t, resonance, snapT, collapseT) {
  for (let i = 0; i < NSEG; i++) {
    const s = segs[i];
    const centerBias = Math.sin(s.u * Math.PI);
    const wave = Math.sin(t * Math.PI * 4 - s.u * 4.2) * resonance * centerBias;
    const fall = collapseT > 0 ? eio(clamp(collapseT * 1.15 - Math.abs(s.u - 0.5) * 0.35)) : 0;
    s.g.position.y = wave * 0.9 - fall * 15.5;
    s.g.position.x = Math.sin(t * 9 + s.u * 5) * resonance * 0.25 * centerBias + fall * (s.u - 0.5) * 2.5;
    s.g.rotation.z = wave * 0.42 + fall * 1.1 * (i % 2 ? 1 : -1);
    s.g.rotation.x = Math.cos(t * Math.PI * 4 - s.u * 4.2) * resonance * 0.18;

    // Glowing red-orange bloom on stress peaks!
    const stress = clamp(resonance * centerBias * (0.65 + 0.35 * Math.sin(t * 14 - s.u * 8)));
    const c = glowMats[i].color;
    if (stress > 0.05) {
      c.setRGB(lerp(0.21, 3.6, stress), lerp(0.22, 0.55, stress), lerp(0.26, 0.18, stress));
    } else {
      c.set('#353942');
    }
  }
  cables.forEach((cm, idx) => {
    cm.rotation.z = collapseT > 0 ? collapseT * 0.5 * (idx === 0 ? -1 : 1) : Math.sin(t * Math.PI * 4) * resonance * 0.04;
    cm.position.y = collapseT > 0 ? -collapseT * 8.0 : 0;
  });
  if (snapT > 0) {
    boltMat.color.setRGB(4.5, 3.4, 1.4);
    bolt.position.set(BOLT_POS.x + snapT * 1.2, BOLT_POS.y - snapT * snapT * 8.0, BOLT_POS.z - snapT * 1.4);
    bolt.rotation.x = snapT * 12;
    sparks.forEach((sp, k) => {
      sp.visible = snapT < 0.7;
      const ang = k * 0.83, spd = 1.8 + (k % 4) * 0.9;
      sp.position.set(
        BOLT_POS.x + Math.cos(ang) * spd * snapT,
        BOLT_POS.y + Math.sin(ang * 1.3) * spd * snapT - snapT * snapT * 6.0,
        BOLT_POS.z + Math.sin(ang) * spd * snapT
      );
      sp.scale.setScalar(Math.max(0.05, 1.0 - snapT * 1.3));
    });
  } else {
    boltMat.color.set(resonance > 0.35 ? new THREE.Color(2.4, 0.8, 0.3) : new THREE.Color('#4a505c'));
    bolt.position.copy(BOLT_POS);
    bolt.rotation.set(0, 0, Math.PI / 2);
    sparks.forEach(sp => { sp.visible = false; });
  }
}

function deckY(z, t, resonance, collapseT) {
  if (z <= Z_A || z >= Z_B) return 0;
  const u = (z - Z_A) / SPAN;
  const centerBias = Math.sin(u * Math.PI);
  const wave = Math.sin(t * Math.PI * 4 - u * 4.2) * resonance * centerBias;
  const fall = collapseT > 0 ? eio(clamp(collapseT * 1.15 - Math.abs(u - 0.5) * 0.35)) : 0;
  return wave * 0.9 - fall * 15.5;
}

// ---------- camera + DOF + shots ----------
let focus = V(0, 1, 0), shadowR = 16, dofOn = null;
function look(p, tg, fov = 44, roll = 0) {
  camera.position.copy(p);
  camera.up.set(0, 1, 0);
  camera.lookAt(tg);
  if (roll) camera.rotateZ(roll);
  camera.fov = fov;
  camera.aspect = WW / HH;
  camera.updateProjectionMatrix();
  focus = tg.clone();
}
const dof = (dist, a = 0.01) => { dofOn = [dist, a]; };
const hand = (t, a = 1) => V(Math.sin(t * 1.1) * 0.025 * a, Math.sin(t * 1.6 + 1) * 0.018 * a, 0);

const SHOTS = [];
const shot = (t0, fn) => SHOTS.push({ t0, fn });

// 1. HOOK (0 → context): Hero orders his squad to break step & shuffle at bridge entrance
shot(0, (t) => {
  const u = clamp(t / E('hook', 0));
  updateBridge(t, 0.12, 0, 0);
  place(hero, -0.35, 0.08, Z_A - 1.3, 0.2);
  idle(hero, t);
  stopHand(hero);
  face(hero, talking('hook', t) ? 'serioust' : 'serious');
  heroSquad.forEach((c, i) => {
    const z = Z_A - 3.0 - i * 1.15 + u * 2.2;
    const x = (i % 2 ? -0.75 : 0.45) + Math.sin(t * 2.5 + i) * 0.08;
    place(c, x, deckY(z, t, 0.12, 0) + 0.08, z, 0.05);
    // Out-of-step asymmetric shuffle!
    march(c, t * (0.75 + (i % 3) * 0.22) + i * 0.9, 1.0);
    face(c, 'calm');
  });
  look(V(1.6 - u * 0.4, 1.35 + u * 0.15, Z_A + 2.8 - u * 1.1).add(hand(t, 0.6)), headC(hero).add(V(0, -0.2, 0)), 38);
  dof(3.6, 0.01); shadowR = 12;
});

// 2. CONTEXT: High crane-down establishing the deep canyon, river, two rival squads & fort
shot(L('context', 1) - 0.08, (t) => {
  const t0 = L('context', 1) - 0.08, u = clamp((t - t0) / (E('context', 1) - t0));
  updateBridge(t, 0.06, 0, 0);
  place(hero, -0.85, 0.08, Z_A - 1.8, 0.15); idle(hero, t); face(hero, 'serious');
  heroSquad.forEach((c, i) => { place(c, -0.95 + (i % 2) * 0.55, 0.08, Z_A - 3.6 - i * 1.1, 0); march(c, t * 0.8 + i * 0.7); });
  place(rival, 0.95, 0.08, Z_A - 2.0, -0.15); idle(rival, t); face(rival, 'smug');
  rivalSquad.forEach((c, i) => { place(c, 0.9 + (i % 2) * 0.45, 0.08, Z_A - 3.8 - i * 1.0, 0); idle(c, t); });
  look(
    V(lerp(-14, -7.5, eio(u)), lerp(18, 6.2, eio(u)), lerp(-16, -9.5, eio(u))),
    V(0, lerp(-3.5, 0.8, eio(u)), lerp(4, 10, u)),
    lerp(50, 44, u)
  );
  shadowR = 28;
});

// 3. MOCK: Low-angle Rival Captain laughing & pointing across at Hero's squad
shot(L('mock', 2) - 0.08, (t) => {
  const t0 = L('mock', 2) - 0.08, u = clamp((t - t0) / (E('mock', 2) - t0));
  updateBridge(t, 0.05, 0, 0);
  place(hero, -1.0, 0.08, Z_A - 2.6, 1.2); idle(hero, t); face(hero, 'calm');
  place(rival, 0.8, 0.08, Z_A - 2.2, yawTo(0.8, Z_A - 2.2, -1.0, Z_A - 2.6) * 0.6);
  if (u < 0.42) { laughPose(rival, t); face(rival, 'laugh'); }
  else { idle(rival, t); pointAt(rival, V(-1.0, 1.3, Z_A - 2.6), 'Left'); face(rival, talking('mock', t) ? 'smugt' : 'smug'); }
  rivalSquad.forEach((c, i) => { place(c, 0.9 + (i % 2) * 0.55, 0.08, Z_A - 4.0 - i * 0.95, -0.2); laughPose(c, t); face(c, 'laugh'); });
  const rh = headC(rival);
  look(rh.clone().add(V(1.3 - u * 0.3, -0.25, 2.3 - u * 0.5)).add(hand(t, 0.5)), rh.clone().add(V(-0.15, -0.15, 0)), 38);
  dof(2.6, 0.012); shadowR = 10;
});

// 4. STUBBORN: Tight close-up push-in on Hero Captain
shot(L('stubborn', 3) - 0.08, (t) => {
  const t0 = L('stubborn', 3) - 0.08, u = clamp((t - t0) / (E('stubborn', 3) - t0));
  updateBridge(t, 0.05, 0, 0);
  place(hero, -0.8, 0.08, Z_A - 2.0, 0.15); idle(hero, t);
  face(hero, talking('stubborn', t) ? 'serioust' : 'serious');
  const hh = headC(hero);
  look(hh.clone().add(V(-0.45, -0.05, lerp(2.15, 1.65, eio(u)))), hh.clone().add(V(0, -0.12, 0)), 34);
  dof(lerp(2.2, 1.7, eio(u)), 0.016); shadowR = 8;
});

// 5. EARLY: Rival column marching in exact 2 Hz lockstep across the center of the bridge
shot(L('early', 4) - 0.08, (t) => {
  const t0 = L('early', 4) - 0.08, u = clamp((t - t0) / (E('early', 4) - t0));
  const res = lerp(0.14, 0.42, eio(u));
  updateBridge(t, res, 0, 0);
  const zLead = lerp(Z_A + 2.5, 3.0, eio(u));
  place(rival, 0.5, deckY(zLead + 1.1, t, res, 0) + 0.08, zLead + 1.1, -0.25);
  // 2 steps per second lockstep march
  march(rival, t * 1.4);
  face(rival, 'grin');
  rivalSquad.forEach((c, i) => {
    const z = zLead - i * 1.15;
    const x = (i % 2 ? -0.45 : 0.45);
    place(c, x, deckY(z, t, res, 0) + 0.08, z, 0);
    march(c, t * 1.4); // exact lockstep!
    face(c, 'calm');
  });
  look(V(lerp(3.2, 2.2, u), lerp(0.95, 1.35, u), zLead + lerp(4.8, 3.2, u)).add(hand(t, 0.8)), V(0, 1.0, zLead - 0.8), 40);
  dof(4.5, 0.008); shadowR = 16;
});

// 6. DISASTER PART A: Whip-pan + snap-zoom on glowing red stress cracks & snapping main bolt
shot(L('disaster', 5) - 0.08, (t) => {
  const t0 = L('disaster', 5) - 0.08, dur = E('disaster', 5) - t0, u = clamp((t - t0) / dur);
  const res = lerp(0.45, 1.15, clamp(u / 0.55));
  const snapT = clamp((t - (t0 + dur * 0.48)) / 1.2);
  const collapseT = clamp((t - (t0 + dur * 0.62)) / (dur * 0.38));
  updateBridge(t, res, snapT, collapseT);

  const zLead = 3.2 + clamp(u * 0.5) * 1.2;
  const dy = deckY(zLead, t, res, collapseT);
  const tilt = collapseT > 0 ? collapseT * 0.75 : Math.sin(t * 14) * res * 0.12;
  place(rival, 0.45, dy + 0.08, zLead, Math.PI * 0.85, 0, tilt);
  idle(rival, t);
  if (collapseT > 0.05) waveArms(rival, t);
  face(rival, collapseT > 0.05 ? 'palet' : 'wide');
  rivalSquad.forEach((c, i) => {
    const z = zLead - 1.1 - i * 1.1;
    const sy = deckY(z, t, res, collapseT);
    place(c, (i % 2 ? -0.5 : 0.5), sy + 0.08, z, 0, 0, tilt * (i % 2 ? -1 : 1));
    idle(c, t);
    if (collapseT > 0.02) waveArms(c, t + i);
    face(c, 'wide');
  });

  if (u < 0.36) {
    // Low tracking shot along glowing deck planks
    const k = eio(u / 0.36);
    look(V(lerp(2.6, 1.2, k), lerp(0.8, 1.4, k), lerp(-4.5, 0.5, k)), V(0, 0.4, lerp(0, 3.0, k)), 42);
    dof(4.2, 0.01);
  } else if (u < 0.62) {
    // Whip-pan & snap-zoom to the white-hot anchor bolt snapping!
    const k = eio((u - 0.36) / 0.12);
    const snapZoom = clamp((u - 0.46) / 0.14);
    const pA = V(2.4, 2.2, -5.0), pB = BOLT_POS.clone().add(V(1.6, 0.5, -1.7));
    look(vl(pA, pB, k), vl(V(0, 0.8, 2), BOLT_POS, k), lerp(40, 26, snapZoom), k < 0.95 ? 0.05 : 0);
    dof(2.3, 0.014);
  } else {
    // Vertigo Dolly-Zoom + Dutch tilt on Rival Captain as bridge twists sideways into river!
    const k = eio((u - 0.62) / 0.38);
    const rh = headC(rival);
    const dz = lerp(1.6, 4.6, k);
    const fov = 2 * Math.atan(0.55 / dz) * 180 / Math.PI;
    look(V(rh.x + 1.8, rh.y + 1.2, rh.z + dz), rh.clone().add(V(0, -0.2, 0)), clamp(fov, 22, 65), -0.14 * k);
    window.__bang = rh.clone().add(V(0.35, 0.48, 0));
    dof(dz, 0.014);
  }
  shadowR = 20;
});

// 7. SCIENCE: 3D Resonance Swing + 2 Hz -> 40x Force wave bars
shot(L('science', 6) - 0.08, (t) => {
  const t0 = L('science', 6) - 0.08, u = clamp((t - t0) / (E('science', 6) - t0));
  SCI_G.visible = true;
  // Swing amplitude grows geometrically on each 2 Hz push!
  const amp = lerp(0.15, 1.05, eio(u));
  SWING_PIVOT.rotation.x = Math.sin(t * Math.PI * 2.2) * amp;
  sciWaves.forEach((b, i) => {
    const h = 0.25 + ((i + 1) / sciWaves.length) * (0.4 + 2.6 * eio(u)) * (0.85 + 0.15 * Math.sin(t * 10 - i * 0.6));
    b.scale.y = h;
    b.position.y = h * 0.5;
  });
  look(
    V(22 + lerp(4.6, 3.2, u), lerp(3.4, 2.4, u), lerp(6.8, 5.4, u)),
    V(22, 1.7, 0.4),
    42
  );
  dof(6.2, 0.008); shadowR = 12;
});

// 8. LOOP: Next canyon bridge — Hero raises whistle, seamless cut back to Shot 1
shot(L('loop', 7) - 0.08, (t) => {
  const t0 = L('loop', 7) - 0.08, u = clamp((t - t0) / Math.max(0.5, DUR - t0));
  SCI_G.visible = false;
  updateBridge(t, 0.04, 0, 0);
  place(hero, -0.35, 0.08, Z_A - 1.3, 0.2);
  idle(hero, t);
  if (u > 0.35) {
    // Whistle hand to mouth
    arm(hero, 'Right', headC(hero).add(V(-0.08, -0.04, 0.26)), dirW(hero, -1, 0.2, 0));
    face(hero, 'serious');
  } else {
    face(hero, 'calm');
  }
  heroSquad.forEach((c, i) => {
    place(c, (i % 2 ? -0.75 : 0.45), 0.08, Z_A - 3.2 - i * 1.1, 0);
    march(c, t * 1.1);
    face(c, 'calm');
  });
  const hh = headC(hero);
  look(V(lerp(2.4, 1.6, eio(u)), lerp(1.75, 1.35, eio(u)), Z_A + lerp(4.2, 2.8, eio(u))), hh.clone().add(V(0, -0.2, 0)), 38);
  dof(3.5, 0.01); shadowR = 12;
});

SHOTS.sort((a, b) => a.t0 - b.t0);

// ---------- 2D overlay: pop-in Inter-Black word captions + Anton cards + ! bubble ----------
const out2 = document.createElement('canvas');
out2.width = WW; out2.height = HH;
const og = out2.getContext('2d');
const backOut = x => { x = clamp(x); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const ALLW = FL.flatMap(l => l.words);
const NOCAP = Q.has('nocap');

function caption(t) {
  if (NOCAP) return;
  let w = null, i = -1;
  for (let k = 0; k < ALLW.length; k++) if (t >= ALLW[k].t - 0.02) { w = ALLW[k]; i = k; }
  if (!w) return;
  const nx = ALLW[i + 1];
  const end = nx ? Math.min(nx.t - 0.02, w.e + 0.35) : w.e + 0.35;
  if (t > end) return;
  const txt = w.w.replace(/["“”]/g, '');
  const S = WW / 1080, p = backOut((t - w.t + 0.02) / 0.12);
  og.save();
  og.translate(WW / 2, HH * 0.70);
  og.scale(S * (0.82 + 0.18 * p), S * (0.82 + 0.18 * p));
  og.font = '96px InterB, sans-serif';
  og.textAlign = 'center';
  og.textBaseline = 'middle';
  og.lineJoin = 'round';
  const k = Math.min(1, 900 / Math.max(1, og.measureText(txt).width));
  og.scale(k, k);
  og.lineWidth = 22;
  og.strokeStyle = '#000';
  og.strokeText(txt, 0, 0);
  og.fillStyle = '#fff';
  og.fillText(txt, 0, 0);
  og.restore();
}

const resolveCardT = (val, plus = 0) => {
  if (val === 'end') return DUR + (plus || 0);
  if (typeof val === 'string' && BY_ID[val]) return BY_ID[val].start + (plus || 0);
  return (+val || 0) + (plus || 0);
};
function drawCards(t) {
  for (const c of CARDS) {
    const t0 = resolveCardT(c.from, c.plus), t1 = resolveCardT(c.to ?? 'end', c.toPlus);
    if (t < t0 || t > t1) continue;
    const k = backOut((t - t0) / 0.28) * clamp((t1 - t) / 0.18);
    const S = WW / 1080;
    og.save();
    og.translate(WW / 2, HH * (c.y ?? 0.16));
    og.scale(k * S, k * S);
    og.rotate(-0.025);
    const sz = c.size ?? 100;
    og.font = `${sz}px Anton, sans-serif`;
    og.textAlign = 'center';
    og.textBaseline = 'middle';
    og.lineJoin = 'round';
    og.lineWidth = sz * 0.2;
    og.strokeStyle = '#000';
    og.strokeText(c.text, 0, 0);
    og.fillStyle = c.color || '#ffe36b';
    og.fillText(c.text, 0, 0);
    og.restore();
  }
}

function bang(P, t) {
  const p = P.clone().project(camera);
  if (p.z > 1) return;
  const x = (p.x + 1) / 2 * WW, y = (1 - p.y) / 2 * HH, S = WW / 1080;
  const s = 1 + 0.08 * Math.sin(t * 30);
  og.save();
  og.translate(x, y);
  og.scale(S * s, S * s);
  og.font = '120px Anton, sans-serif';
  og.textAlign = 'center';
  og.textBaseline = 'middle';
  og.lineWidth = 18;
  og.strokeStyle = '#000';
  og.strokeText('!', 0, 0);
  og.fillStyle = '#ffe14d';
  og.fillText('!', 0, 0);
  og.restore();
}

function resetScene() {
  ALL.forEach(c => {
    c.root.visible = false;
    c.root.rotation.set(0, 0, 0);
    c.hm.material.uniforms.base.value.copy(c.tint);
  });
  SCI_G.visible = false;
  dofOn = null;
  shadowR = 16;
  window.__bang = null;
}

function render(t) {
  let i = 0;
  for (let k = 0; k < SHOTS.length; k++) if (t >= SHOTS[k].t0) i = k;
  const S = SHOTS[i];
  resetScene();
  S.fn(t);
  ALL.forEach(c => SR.updateLimbs(c));
  const f = focus.clone();
  sun.target.position.copy(f);
  sun.position.copy(f).addScaledVector(SUNDIR, 60);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -shadowR;
  sc.right = sc.top = shadowR;
  sc.near = 1;
  sc.far = 140;
  sc.updateProjectionMatrix();
  post.bokeh.enabled = !!dofOn;
  if (dofOn) {
    post.bokeh.uniforms.focus.value = dofOn[0];
    post.bokeh.uniforms.aperture.value = dofOn[1];
  }
  U.uTime.value = t;
  post.render();

  og.clearRect(0, 0, WW, HH);
  og.drawImage(canvas, 0, 0);
  if (window.__bang) bang(window.__bang, t);
  drawCards(t);
  caption(t);
  return out2.toDataURL('image/jpeg', 0.92);
}

window.DUR = DUR;
window.frame = render;
window.FL = FL;
window.ready = true;
