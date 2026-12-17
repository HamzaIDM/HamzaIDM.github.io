// Night flight over Morocco. Relief from terrain.png (R = sqrt(elevation/4200 m), G = Morocco with its Sahara, B = land),
// Web Mercator over lon [-18, 0], lat [20.5, 37]. The camera follows window.FLIGHT.k (0 to 6), set by main.js from the scroll.
import * as THREE from 'three';

const root = document.documentElement;
const F = window.FLIGHT;
const D = window.DGM;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 60rem)').matches;
const loader = document.getElementById('loader'), fill = document.getElementById('loader-fill');
const step = (p) => { fill.style.transform = `scaleX(${p})`; };
const done = () => { step(1); setTimeout(() => loader.classList.add('done'), 250); dispatchEvent(new Event('worldready')); };
const fail = () => { root.classList.add('no-gl'); done(); };

THREE.ColorManagement.enabled = false;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('world'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { fail(); throw e; }
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75));

// colours come from the CSS tokens
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
function token(name) {
  probe.fillStyle = '#000'; probe.fillStyle = getComputedStyle(root).getPropertyValue(name).trim();
  probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data;
  return new THREE.Color(d[0] / 255, d[1] / 255, d[2] / 255);
}
const C = { paper: token('--color-paper'), paper3: token('--color-paper-3'), ink: token('--color-ink'), ink2: token('--color-ink-2'), muted: token('--color-muted'), warm: token('--color-accent'), cold: token('--color-cold'), level: token('--color-level') };

// ---------------- data ----------------
step(0.15);
const meta = await fetch('terrain.json').then((r) => r.json()).catch(() => null);
const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = 'terrain.png'; });
if (!meta || !img) { fail(); throw new Error('terrain'); }
step(0.55);
const cv = document.createElement('canvas'); cv.width = meta.w; cv.height = meta.h;
const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
const px = cx.getImageData(0, 0, meta.w, meta.h).data;

const W = 10, DEP = W * meta.h / meta.w, HS = 0.38;
const mx = (lon) => (lon + 180) / 360;
const my = (lat) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2; };
const uvOf = (lon, lat) => [(mx(lon) - mx(meta.lon[0])) / (mx(meta.lon[1]) - mx(meta.lon[0])), (my(lat) - my(meta.lat[1])) / (my(meta.lat[0]) - my(meta.lat[1]))];
function sample(u, v, ch) {
  const x = Math.min(meta.w - 1.001, Math.max(0, u * (meta.w - 1))), y = Math.min(meta.h - 1.001, Math.max(0, v * (meta.h - 1)));
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, at = (i, j) => px[((y0 + j) * meta.w + x0 + i) * 4 + ch] / 255;
  return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
}
const heightUV = (u, v) => { const r = sample(u, v, 0); return r * r * HS * Math.min(1, sample(u, v, 2) * 2); };
const heightXZ = (x, z) => heightUV(x / W + 0.5, z / DEP + 0.5);
const world = (lon, lat, lift = 0) => { const [u, v] = uvOf(lon, lat); return new THREE.Vector3((u - 0.5) * W, heightUV(u, v) + lift, (v - 0.5) * DEP); };

// ---------------- scene ----------------
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 200);

const tex = new THREE.Texture(img); tex.flipY = false; tex.needsUpdate = true;
tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
const U = {
  map: { value: tex }, hs: { value: HS }, texel: { value: new THREE.Vector2(1 / meta.w, 1 / meta.h) }, cell: { value: new THREE.Vector2(W / meta.w, DEP / meta.h) },
  cSea: { value: C.paper.clone().multiplyScalar(0.62) }, cLand: { value: C.paper3 }, cMor: { value: C.paper3.clone().lerp(C.cold, 0.18) },
  cPeak: { value: C.ink2.clone().multiplyScalar(0.8) }, cLine: { value: C.warm }, cCoast: { value: C.cold }, cFog: { value: C.paper.clone().multiplyScalar(0.75) },
  camPos: { value: new THREE.Vector3() }, dawn: { value: 0 }, density: { value: 0.075 },
};
const terrain = new THREE.Mesh(
  new THREE.PlaneGeometry(W, DEP, small ? 240 : 420, small ? 252 : 441).rotateX(-Math.PI / 2),
  new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`
      uniform sampler2D map; uniform float hs; uniform vec2 texel, cell;
      varying vec2 vUv; varying float vH; varying vec3 vW, vN;
      float h(vec2 p) { vec4 t = texture2D(map, p); return t.r * t.r * hs * min(1.0, t.b * 2.0) - (1.0 - t.b) * 0.03; }
      void main() {
        vUv = vec2(uv.x, 1.0 - uv.y);
        float y = h(vUv); vH = texture2D(map, vUv).r;
        float hl = h(vUv - vec2(texel.x, 0.)), hr = h(vUv + vec2(texel.x, 0.)), hu = h(vUv - vec2(0., texel.y)), hd = h(vUv + vec2(0., texel.y));
        vN = normalize(vec3((hl - hr) / (2.0 * cell.x), 1.0, (hu - hd) / (2.0 * cell.y)));
        vec4 w = modelMatrix * vec4(position.x, y, position.z, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform vec3 cSea, cLand, cMor, cPeak, cLine, cCoast, cFog, camPos; uniform float dawn, density;
      varying vec2 vUv; varying float vH; varying vec3 vW, vN;
      void main() {
        vec4 t = texture2D(map, vUv); float mor = t.g, land = t.b;
        vec3 L = normalize(vec3(-0.55, 0.75, -0.35));
        float lam = clamp(dot(vN, L), 0.0, 1.0);
        vec3 sea = cSea * (0.9 + 0.1 * sin(vW.x * 9.0 + vW.z * 7.0));
        vec3 other = cLand * (0.35 + 0.45 * lam);
        float e = vH;
        vec3 mo = mix(cMor, cPeak, smoothstep(0.08, 0.85, e)) * (0.38 + 0.85 * lam);
        float lv = e * 12.0; float iso = 1.0 - clamp(abs(fract(lv) - 0.5) / fwidth(lv) - 0.25, 0.0, 1.0);
        mo += cLine * iso * 0.24 * smoothstep(0.05, 0.14, e);
        vec3 col = mix(sea, mix(other, mo, smoothstep(0.35, 0.65, mor)), smoothstep(0.35, 0.65, land));
        float coast = pow(1.0 - abs(land - 0.5) * 2.0, 3.0);
        col += cCoast * coast * 0.55;
        float border = pow(1.0 - abs(mor - 0.5) * 2.0, 4.0) * smoothstep(0.4, 0.9, land);
        col += cLine * border * 0.35;
        col += cLine * dawn * 0.22 * lam * land;
        float edge = smoothstep(0.0, 0.16, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
        float d = length(vW - camPos);
        float fog = 1.0 - exp(-d * d * density * density);
        col = mix(col, cFog, clamp(fog, 0.0, 0.92));
        col = mix(cFog, col, edge);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
scene.add(terrain);

// sky: a gradient dome that warms at dawn
const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { top: { value: C.paper.clone().multiplyScalar(0.45) }, horizon: { value: U.cFog.value }, warm: { value: C.warm }, dawn: U.dawn },
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top, horizon, warm; uniform float dawn; varying vec3 vP;
    void main(){ float h = clamp(vP.y, 0., 1.); vec3 c = mix(horizon, top, pow(h, .45));
      float east = clamp(vP.x * .5 + .5, 0., 1.); c = mix(c, warm, dawn * pow(1. - h, 3.) * (.35 + .65 * east) * .8);
      gl_FragColor = vec4(c, 1.); }`,
}));
scene.add(sky);
{ const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: U.cFog.value })); floor.position.y = -0.04; scene.add(floor); }

// stars
{
  const n = small ? 700 : 1400, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.85 + 0.12); p.set([Math.cos(th) * Math.sin(ph) * 70, Math.cos(ph) * 70, Math.sin(th) * Math.sin(ph) * 70], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  var stars = new THREE.Points(g, new THREE.PointsMaterial({ color: C.ink, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.7, depthWrite: false }));
  scene.add(stars);
}

// ---------------- places and the road from Fès to Casablanca ----------------
const FES = world(-5.0003, 34.0331), CASA = world(-7.5898, 33.5731);
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
function beacon(pos) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: C.warm, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.position.copy(pos).add(new THREE.Vector3(0, 0.03, 0)); s.scale.setScalar(0.32); scene.add(s);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.07, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, depthWrite: false }));
  ring.position.copy(pos).add(new THREE.Vector3(0, 0.02, 0)); scene.add(ring);
  return { s, ring };
}
const beacons = [beacon(FES), beacon(CASA)];
const roadPts = [[-5.0003, 34.0331], [-5.5547, 33.8935], [-6.25, 33.95], [-6.8498, 34.0209], [-7.25, 33.80], [-7.5898, 33.5731]].map(([lo, la]) => world(lo, la, 0.05));
const roadCurve = new THREE.CatmullRomCurve3(roadPts);
const roadGeo = new THREE.TubeGeometry(roadCurve, 160, 0.011, 6, false);
const road = new THREE.Mesh(roadGeo, new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
scene.add(road);
const roadCount = roadGeo.index.count;

// ---------------- wind ----------------
const N = small ? 1800 : 4200;
const wx = new Float32Array(N), wz = new Float32Array(N), age = new Float32Array(N), life = new Float32Array(N);
const wpos = new Float32Array(N * 6), wcol = new Float32Array(N * 8);
function spawn(i) { wx[i] = (Math.random() - 0.5) * W * 1.1; wz[i] = (Math.random() - 0.5) * DEP * 1.05; age[i] = 0; life[i] = 2.5 + Math.random() * 4; }
for (let i = 0; i < N; i++) { spawn(i); age[i] = Math.random() * life[i]; }
const wGeo = new THREE.BufferGeometry();
wGeo.setAttribute('position', new THREE.BufferAttribute(wpos, 3).setUsage(THREE.DynamicDrawUsage));
wGeo.setAttribute('color', new THREE.BufferAttribute(wcol, 4).setUsage(THREE.DynamicDrawUsage));
const wind = new THREE.LineSegments(wGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
wind.frustumCulled = false; scene.add(wind);
const vel = (x, z, t) => {
  // north-east trade wind plus a divergence-free swirl (derivatives of a stream function)
  const a = 0.9 * x + 0.25 * t, b = 0.7 * z, c = 1.6 * z - 0.18 * t + 0.4 * x;
  const dpdz = -0.7 * Math.sin(a) * Math.sin(b) + 0.8 * Math.cos(c);
  const dpdx = 0.9 * Math.cos(a) * Math.cos(b) + 0.2 * Math.cos(c);
  const e = heightXZ(x, z) / HS;
  const slow = 1 - 0.55 * Math.min(1, e * 3);
  return [(-0.55 + 0.45 * dpdz) * slow, (0.34 - 0.45 * dpdx) * slow];
};
const windCol = C.ink;
function updateWind(dt, t, alpha) {
  for (let i = 0; i < N; i++) {
    age[i] += dt;
    if (age[i] > life[i] || Math.abs(wx[i]) > W * 0.58 || Math.abs(wz[i]) > DEP * 0.56) spawn(i);
    const [vx, vz] = vel(wx[i], wz[i], t);
    wx[i] += vx * dt * 0.38; wz[i] += vz * dt * 0.38;
    const y = heightXZ(wx[i], wz[i]) + 0.05, k = i * 6;
    wpos[k] = wx[i]; wpos[k + 1] = y; wpos[k + 2] = wz[i];
    wpos[k + 3] = wx[i] - vx * 0.07; wpos[k + 4] = y; wpos[k + 5] = wz[i] - vz * 0.07;
    const a = Math.sin(Math.PI * age[i] / life[i]) * alpha, q = i * 8;
    wcol[q] = windCol.r; wcol[q + 1] = windCol.g; wcol[q + 2] = windCol.b; wcol[q + 3] = a;
    wcol[q + 4] = windCol.r; wcol[q + 5] = windCol.g; wcol[q + 6] = windCol.b; wcol[q + 7] = 0;
  }
  wGeo.attributes.position.needsUpdate = true; wGeo.attributes.color.needsUpdate = true;
}

// ---------------- the instrument: eight columns over Casablanca ----------------
const inst = new THREE.Group(); inst.position.copy(CASA).add(new THREE.Vector3(0.05, 0.5, 0)); scene.add(inst);
const SP = 0.16, KE = 0.11, KB = 0.085, n = D.models.length;
const plate = new THREE.Mesh(new THREE.PlaneGeometry(SP * n + 0.1, 0.42).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.cold, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }));
const plateEdge = new THREE.LineSegments(new THREE.EdgesGeometry(plate.geometry), new THREE.LineBasicMaterial({ color: C.cold, transparent: true, opacity: 0.5 }));
inst.add(plate, plateEdge);
const box = new THREE.BoxGeometry(0.075, 1, 0.075).translate(0, 0.5, 0);
const ghostGeo = new THREE.EdgesGeometry(box);
const cols = D.models.map((m, i) => {
  const mesh = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: C.warm.clone(), transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }));
  const ghost = new THREE.LineSegments(ghostGeo, new THREE.LineBasicMaterial({ color: C.warm, transparent: true, opacity: 0 }));
  const x = (i - (n - 1) / 2) * SP, z = Math.pow((i - (n - 1) / 2) / n, 2) * 0.6;
  mesh.position.set(x, 0, z); ghost.position.set(x, 0, z);
  mesh.scale.set(1, 0.001, 1); ghost.scale.set(1, m.raw * KE, 1);
  inst.add(mesh, ghost);
  return { m, mesh, ghost, h: 0.001 };
});

// ---------------- labels (HTML, projected) ----------------
const layer = document.getElementById('labels');
const mkTag = (cls) => { const e = document.createElement('div'); e.className = 'tag ' + cls; layer.appendChild(e); return e; };
const tagFes = mkTag('city'), tagCasa = mkTag('city'); tagFes.textContent = 'Fès'; tagCasa.textContent = 'Casablanca';
cols.forEach((c) => { c.tag = mkTag('col'); });
const v3 = new THREE.Vector3();
function place(el, pos, on) {
  v3.copy(pos).project(camera);
  const vis = on && v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
  el.classList.toggle('on', vis);
  if (vis) el.style.transform = `translate(${(v3.x * 0.5 + 0.5) * innerWidth}px, ${(-v3.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -110%)`;
}
const fmt = (x, sign) => (sign && x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toLocaleString(root.lang === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: sign ? 1 : 2, maximumFractionDigits: sign ? 1 : 2 });

// ---------------- the flight path ----------------
const MID = FES.clone().lerp(CASA, 0.5);
const off = (p, x, y, z) => p.clone().add(new THREE.Vector3(x, y, z));
const keys = [
  { p: new THREE.Vector3(0.9, 8.2, 7.4), l: new THREE.Vector3(-0.2, 0, -0.9) },
  { p: off(FES, 0.35, 1.7, 2.4), l: off(FES, -0.7, 0, -0.3) },
  { p: off(CASA, 0.85, 1.5, 2.3), l: off(CASA, -0.6, 0.05, -0.3) },
  { p: off(CASA, -0.6, 1.05, 3.3), l: off(CASA, -1.55, 0.66, 0) },
  { p: off(CASA, -1.4, 2.4, 2.4), l: off(CASA, 1.2, 0, -1.4) },
  { p: off(MID, 0.2, 3.2, 3.4), l: off(MID, -0.8, 0, -0.6) },
  { p: new THREE.Vector3(0.6, 10.5, 5.6), l: new THREE.Vector3(-0.3, 0, -1.2) },
];
const pathP = new THREE.CatmullRomCurve3(keys.map((k) => k.p), false, 'centripetal');
const pathL = new THREE.CatmullRomCurve3(keys.map((k) => k.l), false, 'centripetal');
const camP = keys[0].p.clone().multiplyScalar(1.7), camL = keys[0].l.clone(), tp = new THREE.Vector3(), tl = new THREE.Vector3();
const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = 42; camera.clearViewOffset(); camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// Portrait screens (phones, tablets upright): show the part of a virtual 16:10 frame where the
// desktop composition puts its subject (right of the text), wider over the whole country at
// take-off and dawn, and lower while the instrument controls sit at the top of the screen.
function frameView(k, instVis) {
  const w = innerWidth, h = innerHeight;
  if (w / h >= 1.05) {
    if (camera.view && camera.view.enabled) { camera.clearViewOffset(); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    return;
  }
  const wide = Math.max(1 - smooth(0.25, 0.95, k), smooth(5.15, 5.85, k));
  const s = 0.56 + 0.36 * wide - 0.16 * instVis;
  const fullW = w / s, fullH = fullW / 1.6;
  const vy = 0.24 + 0.52 * instVis + 0.1 * wide;
  camera.aspect = 1.6;
  camera.setViewOffset(fullW, fullH, fullW * (0.975 - s), fullH * 0.5 - h * vy, w, h);
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let last = performance.now(), time = 0, running = true;
function frame(now) {
  if (!running) return;
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  const k = Math.min(6, Math.max(0, F.k)), u = k / 6;
  pathP.getPoint(u, tp); pathL.getPoint(u, tl);
  mouse.sx += (mouse.x - mouse.sx) * 0.04; mouse.sy += (mouse.y - mouse.sy) * 0.04;
  const sway = still ? 0 : 1;
  tp.x += (mouse.sx * 0.35 + Math.sin(time * 0.21) * 0.05) * sway; tp.y += (-mouse.sy * 0.2 + Math.sin(time * 0.17) * 0.03) * sway;
  const damp = 1 - Math.exp(-dt * (still ? 20 : 2.6));
  camP.lerp(tp, damp); camL.lerp(tl, damp);
  camera.position.copy(camP); camera.lookAt(camL);
  U.camPos.value.copy(camP);
  const dawn = smooth(5.0, 6.0, k); U.dawn.value = dawn;
  stars.material.opacity = 0.7 * (1 - dawn);
  U.density.value = 0.075 * (1 - 0.6 * smooth(4.5, 6, k));

  // wind: quieter while the instrument is on screen
  const instVis = smooth(2.62, 3.0, k) * (1 - smooth(3.75, 4.25, k));
  if (!still || time < 0.1) updateWind(still ? 0 : dt, time, 0.32 * (1 - 0.65 * instVis));

  // the road draws itself between Fès and Casablanca
  roadGeo.setDrawRange(0, Math.floor(roadCount * smooth(1.15, 2.0, k) / 3) * 3);
  beacons.forEach((b, i) => { const s = 1 + 0.35 * Math.sin(time * 2 + i); b.ring.scale.setScalar(still ? 1 : s); b.ring.material.opacity = 0.75 - 0.35 * (s - 1) / 0.35; });

  // columns
  inst.visible = instVis > 0.01; inst.scale.set(1, Math.max(0.001, instVis), 1);
  cols.forEach((c, i) => {
    const target = F.view === 'error' ? (F.fixed ? c.m.fixed : c.m.raw) * KE : c.m.bias[F.hour] * KB;
    c.h += (target - c.h) * (1 - Math.exp(-dt * (still ? 30 : 4.5)));
    c.mesh.scale.y = Math.abs(c.h) < 0.002 ? 0.002 : c.h;
    const warm = F.view === 'error' ? !F.fixed : c.h > 0;
    c.mesh.material.color.lerp(warm ? C.warm : C.cold, 0.12);
    c.ghost.material.opacity += ((F.view === 'error' && F.fixed ? 0.6 : 0) - c.ghost.material.opacity) * 0.1;
    const val = F.view === 'error' ? (F.fixed ? c.m.fixed : c.m.raw) : c.m.bias[F.hour];
    const text = `${c.m.name}<b>${fmt(val, F.view === 'bias')} °C</b>`;
    if (c.tag._t !== text) { c.tag.innerHTML = text; c.tag._t = text; }
    v3.set(c.mesh.position.x, (0.66 + (i % 2) * 0.1) * instVis, c.mesh.position.z).applyMatrix4(inst.matrixWorld);
    place(c.tag, v3.clone(), instVis > 0.6);
  });
  place(tagFes, off(FES, 0, 0.1, 0), k > 0.55 && k < 2.6);
  place(tagCasa, off(CASA, 0, 0.1, 0), k > 1.6 && k < 2.6 || k > 4.4 && k < 5.6);

  frameView(k, instVis);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) running = false; else if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } });
step(0.9);
requestAnimationFrame((t) => { last = t; frame(t); done(); });
