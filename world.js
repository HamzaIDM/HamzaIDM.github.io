// Night flight over Morocco. Relief from terrain.webp (R = sqrt(elevation/4200 m), G = Morocco with its Sahara, B = land),
// Web Mercator over lon [-18, 0], lat [20.5, 37]. The camera follows window.FLIGHT.k (0 to 6), set by main.js.
import * as THREE from 'three';

const root = document.documentElement;
const F = window.FLIGHT;
const D = window.DGM;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 60rem)').matches;
const calm = still || matchMedia('(pointer: coarse)').matches; // phones and tablets: nothing moves by itself, so that the scene can stop between two gestures
const loader = document.getElementById('loader'), fill = document.getElementById('loader-fill');
const step = (p) => { fill.style.transform = `scaleX(${p})`; };
const done = () => { step(1); setTimeout(() => loader.classList.add('done'), 250); dispatchEvent(new Event('worldready')); };
const fail = () => { root.classList.add('no-gl'); dispatchEvent(new Event('worldfail')); done(); };

THREE.ColorManagement.enabled = false;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('world'), antialias: true, powerPreference: calm ? 'low-power' : 'default' }); }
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
const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = 'terrain.webp'; });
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
  lmap: { value: null }, lay: { value: 0 }, // step Fès: the relief rebuilt from a few layers, and how much of it shows
};
// step Fès: modes.bin holds the relief as a sum of layers, strongest first (tools/make_modes.py)
const layers = new Uint8Array(meta.w * meta.h);
const lmap = U.lmap.value = new THREE.DataTexture(layers, meta.w, meta.h, THREE.RedFormat);
lmap.minFilter = lmap.magFilter = THREE.LinearFilter; lmap.needsUpdate = true;
let modes = null, asked = false;
function loadModes() {
  asked = true;
  fetch('modes.bin').then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((buf) => {
    const { w, h } = meta, R = (buf.byteLength - 4 * h) / (4 + h + w);
    if (R % 1) throw 0;
    const mean = new Float32Array(buf, 0, h), scale = new Float32Array(buf, 4 * h, R), code = new Int8Array(buf, 4 * (h + R));
    const sum = new Float32Array(w * h); for (let y = 0; y < h; y++) sum.fill(mean[y], y * w, (y + 1) * w);
    let have = 0;
    modes = (n) => { // add or remove the layers between the ones already there and the n asked for
      if (n === have) return;
      while (have !== n) {
        const up = have < n, k = up ? have : have - 1, o = k * (h + w), g = up ? scale[k] : -scale[k];
        for (let y = 0, i = 0; y < h; y++) { const a = code[o + y] * g; for (let x = 0; x < w; x++, i++) sum[i] += a * code[o + h + x]; }
        have += up ? 1 : -1;
      }
      for (let i = 0; i < sum.length; i++) { const v = sum[i]; layers[i] = v < 0 ? 0 : v > 255 ? 255 : v; }
      lmap.needsUpdate = true;
    };
    wake();
  }).catch(() => { root.classList.add('no-layers'); dispatchEvent(new Event('nolayers')); });
}
const terrain = new THREE.Mesh(
  new THREE.PlaneGeometry(W, DEP, small ? 240 : 420, small ? 252 : 441).rotateX(-Math.PI / 2),
  new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`
      uniform sampler2D map, lmap; uniform float hs, lay; uniform vec2 texel, cell;
      varying vec2 vUv; varying float vH; varying vec3 vW, vN;
      float e(vec2 p, float r) { return lay > 0.0 ? mix(r, texture2D(lmap, p).r, lay) : r; }
      float h(vec2 p) { vec4 t = texture2D(map, p); t.r = e(p, t.r); return t.r * t.r * hs * min(1.0, t.b * 2.0) - (1.0 - t.b) * 0.03; }
      void main() {
        vUv = vec2(uv.x, 1.0 - uv.y);
        float y = h(vUv); vH = e(vUv, texture2D(map, vUv).r);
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
        vec3 other = mix(sea, cLand * (0.4 + 0.5 * lam), 0.42);
        float e = vH;
        vec3 mo = mix(cMor, cPeak, smoothstep(0.08, 0.85, e)) * (0.38 + 0.85 * lam);
        float lv = e * 12.0; float iso = 1.0 - clamp(abs(fract(lv) - 0.5) / fwidth(lv) - 0.25, 0.0, 1.0);
        mo += cLine * iso * 0.24 * smoothstep(0.05, 0.14, e);
        vec3 col = mix(sea, mix(other, mo, smoothstep(0.35, 0.65, mor)), smoothstep(0.35, 0.65, land));
        float coast = pow(1.0 - abs(land - 0.5) * 2.0, 3.0);
        col += cCoast * coast * 0.55;
        float border = pow(1.0 - abs(mor - 0.5) * 2.0, 4.0) * smoothstep(0.4, 0.9, land);
        col += cLine * border * 0.35;
        col += cLine * dawn * 0.22 * lam * land * smoothstep(0.35, 0.65, mor); // Morocco only: the land around stays dark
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

// ---------------- the instrument: eight columns over Casablanca, one per model ----------------
const inst = new THREE.Group(); inst.position.copy(CASA).add(new THREE.Vector3(0.05, 0.5, 0)); scene.add(inst);
const SP = 0.16, KE = 0.11, n = D.models.length;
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
const tagFes = mkTag('city'), tagCasa = mkTag('city'); tagFes.textContent = 'FST Fès'; tagCasa.textContent = 'EHTP'; // the schools, not only the cities
cols.forEach((c) => { c.tag = mkTag('col'); });
const v3 = new THREE.Vector3();
function place(el, pos, on) {
  v3.copy(pos).project(camera);
  let vis = on && v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
  if (vis && el.matches('.city, .land')) { // the name of a place: whole, and not on the card, or not at all
    const x = (v3.x * 0.5 + 0.5) * innerWidth, y = (-v3.y * 0.5 + 0.5) * innerHeight, w = el.offsetWidth / 2 + 8, c = F.card;
    vis = x - w > 0 && x + w < innerWidth && !(c && x + w > c.left && x - w < c.right && y > c.top && y - 40 < c.bottom);
  }
  el.classList.toggle('on', vis);
  el._x = vis ? (v3.x * 0.5 + 0.5) * innerWidth : null; el._y = (-v3.y * 0.5 + 0.5) * innerHeight;
  if (vis) el.style.transform = `translate(${el._x}px, ${el._y}px) translate(-50%, -110%)`;
}
// the names over the columns: each one moves up until it touches no other
function spreadTags() {
  const done = [];
  cols.map((c) => c.tag).filter((e) => e._x !== null).sort((a, b) => b._y - a._y).forEach((e) => {
    if (!e._w) { e._w = e.offsetWidth; e._h = e.offsetHeight; }
    for (let n = 0; n < 8; n++) { const hit = done.find((d) => Math.abs(d._x - e._x) < (d._w + e._w) / 2 + 6 && Math.abs(d._y - e._y) < (d._h + e._h) / 2 + 2); if (!hit) break; e._y = hit._y - (hit._h + e._h) / 2 - 3; }
    e.style.transform = `translate(${e._x}px, ${e._y}px) translate(-50%, -110%)`; done.push(e);
  });
}
const fmt = (x) => x.toLocaleString(root.lang === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// main.js registers elements to keep over a place on the map: the cities of the game, the first hint
const nav = document.querySelector('.nav');
function placePins() {
  (F.pins || []).forEach((p) => {
    const on = p.on(); if (!on) { if (p.was !== false) { if (!p.el.follow) p.el.classList.remove('on'); p.was = false; } return; }
    p.pos = p.pos || world(p.lon, p.lat, 0.02);
    v3.copy(p.pos).project(camera);
    const vis = v3.z < 1 && Math.abs(v3.x) < 1 && Math.abs(v3.y) < 1;
    p.el.classList.toggle('on', vis); p.was = true;
    if (!vis) return;
    let x = (v3.x * 0.5 + 0.5) * innerWidth, y = (-v3.y * 0.5 + 0.5) * innerHeight;
    if (p.label) { // a text beside the place: above it, or below when the top bar is in the way, never off the screen
      const w = p.el.offsetWidth / 2 + 8, h = p.el.offsetHeight / 2; x = Math.max(w, Math.min(innerWidth - w, x)); y += y - 2 * h - 24 < nav.offsetHeight ? h + 20 : -h - 20;
    }
    p.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  });
}

// the round trip of the game: one arc per leg, the visitor's in orange, the best one in teal
const arcs = new THREE.Group(); scene.add(arcs);
const LEGS = 40;
const big = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, depthTest: false, depthWrite: false }), LEGS);
const bigBest = new THREE.InstancedMesh(big.geometry, new THREE.MeshBasicMaterial({ color: C.cold, transparent: true, depthTest: false, depthWrite: false }), LEGS);
const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 12, 8), new THREE.MeshBasicMaterial({ color: C.ink, transparent: true, depthTest: false, depthWrite: false }), LEGS);
[bigBest, big, dots].forEach((m, i) => { m.renderOrder = 2 + i; m.frustumCulled = false; m.visible = false; scene.add(m); });
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), d3 = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
function drawLegs(mesh, order, at, size) {
  mesh.visible = !!order; if (!order) return;
  mesh.count = order.length - 1;
  for (let i = 1; i < order.length; i++) {
    const a = at[order[i - 1]], b = at[order[i]]; d3.subVectors(b, a); const len = d3.length();
    mesh.setMatrixAt(i - 1, m4.compose(v3.addVectors(a, b).multiplyScalar(0.5), q4.setFromUnitVectors(X, d3.divideScalar(len)), s3.set(len, size, size)));
  }
  mesh.instanceMatrix.needsUpdate = true;
}
let tripV = -1, places = null;
function drawTrip() {
  const T = F.trip; if (!T || T.v === tripV) return; tripV = T.v;
  arcs.children.slice().forEach((m) => { arcs.remove(m); m.geometry.dispose(); m.material.dispose(); });
  big.visible = bigBest.visible = dots.visible = false;
  if (T.big) {
    if (!places) { places = T.cities.map((c) => world(c[1], c[2], 0.05)); places.forEach((p, i) => dots.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z))); dots.count = places.length; dots.instanceMatrix.needsUpdate = true; }
    dots.visible = true; drawLegs(bigBest, T.best, places, 0.042); drawLegs(big, T.you, places, 0.017); return;
  }
  const leg = (a, b, color, lift, r) => {
    const A = world(T.cities[a][1], T.cities[a][2], 0.03), B = world(T.cities[b][1], T.cities[b][2], 0.03), M = A.clone().lerp(B, 0.5); M.y += 0.06 + A.distanceTo(B) * lift;
    arcs.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, M, B), 40, r, 6, false), new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false })));
  };
  if (T.best) T.best.forEach((c, i) => i && leg(T.best[i - 1], c, C.cold, 0.1, 0.022));
  T.you.forEach((c, i) => i && leg(T.you[i - 1], c, C.warm, 0.22, 0.014));
}

// ---------------- the flight path ----------------
const MID = FES.clone().lerp(CASA, 0.5);
const off = (p, x, y, z) => p.clone().add(new THREE.Vector3(x, y, z));
const keys = [
  { p: new THREE.Vector3(0.9, 8.2, 7.4), l: new THREE.Vector3(-0.2, 0, -0.9) },
  { p: world(-5.6, 32.5).add(new THREE.Vector3(0, 3.5, 3.9)), l: world(-5.6, 32.5) }, // the mountains of the north, seen from the side: the layers change their shape
  { p: world(-5.6, 32.5).add(new THREE.Vector3(0, 5.2, 2.7)), l: world(-5.6, 32.5) }, // the whole north, seen from above, for the game
  { p: off(CASA, 0.05, 1.25, 2.05), l: off(CASA, 0.05, 0.86, 0) },
  { p: off(CASA, -1.4, 2.4, 2.4), l: off(CASA, 1.2, 0, -1.4) },
  { p: off(MID, 0.2, 3.2, 3.4), l: off(MID, -0.8, 0, -0.6) },
  { p: new THREE.Vector3(0.6, 10.5, 5.6), l: new THREE.Vector3(-0.3, 0, -1.2) },
];
const pathP = new THREE.CatmullRomCurve3(keys.map((k) => k.p), false, 'centripetal');
const pathL = new THREE.CatmullRomCurve3(keys.map((k) => k.l), false, 'centripetal');
const camP = keys[0].p.clone().multiplyScalar(1.7), camL = keys[0].l.clone(), tp = new THREE.Vector3(), tl = new THREE.Vector3();
const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });

function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.fov = 42; }
addEventListener('resize', resize); resize();

// The camera frames a virtual 16:10 picture of height dH px, centred on the part of the screen the text leaves
// free (main.js sets FLIGHT.frame per step); it glides there when the step changes.
const fr = { cx: 0, cy: 0, dH: 0 };
function frameView(dt) {
  const w = innerWidth, h = innerHeight, t = F.frame || { cx: w / 2, cy: h / 2, dH: h };
  const a = fr.dH ? 1 - Math.exp(-dt * (still ? 30 : 2.6)) : 1;
  fr.cx += (t.cx - fr.cx) * a; fr.cy += (t.cy - fr.cy) * a; fr.dH += (t.dH - fr.dH) * a;
  if (Math.abs(t.cx - fr.cx) + Math.abs(t.cy - fr.cy) + Math.abs(t.dH - fr.dH) > 0.4) busy = true;
  const dW = fr.dH * 1.6;
  camera.aspect = 1.6;
  camera.setViewOffset(dW, fr.dH, dW / 2 - fr.cx, fr.dH / 2 - fr.cy, w, h);
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// The scene is drawn only while something moves. On a phone nothing moves by itself: once the camera has arrived, the
// loop stops, and any change in FLIGHT (main.js) or any gesture starts it again. This is what keeps the phone cool.
let last = performance.now(), time = 0, asleep = true, busy = false, until = 0;
function wake(ms = 250) { until = Math.max(until, performance.now() + ms); if (asleep && !document.hidden && !F.simple) { asleep = false; last = performance.now(); requestAnimationFrame(frame); } }
F.wake = wake;
['pointerdown', 'pointerup', 'keydown', 'resize', 'orientationchange'].forEach((e) => addEventListener(e, () => wake(), { passive: true }));
if (!calm) addEventListener('pointermove', () => wake(), { passive: true });
function frame(now) {
  if (document.hidden || F.simple) { asleep = true; return; }
  busy = false;
  const dt0 = Math.min(0.05, (now - last) / 1000), dt = F.paused ? 0 : dt0; last = now; time += dt;
  const k = Math.min(6, Math.max(0, F.k)), u = k / 6;
  pathP.getPoint(u, tp); pathL.getPoint(u, tl);
  mouse.sx += (mouse.x - mouse.sx) * 0.04; mouse.sy += (mouse.y - mouse.sy) * 0.04;
  const sway = calm || F.paused ? 0 : 1;
  tp.x += (mouse.sx * 0.35 + Math.sin(time * 0.21) * 0.05) * sway; tp.y += (-mouse.sy * 0.2 + Math.sin(time * 0.17) * 0.03) * sway;
  const damp = 1 - Math.exp(-dt0 * (still ? 20 : 2.6));
  camP.lerp(tp, damp); camL.lerp(tl, damp);
  if (camP.distanceToSquared(tp) + camL.distanceToSquared(tl) > 4e-7) busy = true;
  camera.position.copy(camP); camera.lookAt(camL);
  U.camPos.value.copy(camP);
  const dawn = smooth(5.0, 6.0, k); U.dawn.value = dawn;
  stars.material.opacity = 0.7 * (1 - dawn);
  U.density.value = 0.075 * (1 - 0.6 * smooth(4.5, 6, k));

  const instVis = smooth(2.62, 3.0, k) * (1 - smooth(3.15, 3.6, k));
  const gameVis = smooth(1.6, 1.95, k) * (1 - smooth(2.1, 2.5, k));

  // step Fès: the relief melts into its layers, and back into the real one when leaving
  if (k > 0.05 && !asked) loadModes();
  if (modes && F.layers) modes(F.layers);
  const lay = modes && !F.real && k > 0.5 && k < 1.5 ? 1 : 0, d = lay - U.lay.value;
  U.lay.value = Math.abs(d) < 0.004 ? lay : U.lay.value + d * (1 - Math.exp(-dt0 * (still ? 30 : 5)));
  if (U.lay.value !== lay) busy = true;

  // the road draws itself between Fès and Casablanca
  roadGeo.setDrawRange(0, Math.floor(roadCount * smooth(1.15, 1.7, k) / 3) * 3);
  road.material.opacity = 0.95 * (1 - gameVis); road.visible = gameVis < 0.98;
  drawTrip(); arcs.visible = gameVis > 0.02; arcs.children.forEach((m) => { m.material.opacity = gameVis; });
  [bigBest, big, dots].forEach((m) => { m.material.opacity = gameVis; if (gameVis <= 0.02) m.visible = false; else if (F.trip.big) m.visible = m !== bigBest || !!F.trip.best; });
  beacons.forEach((b, i) => { const s = calm ? 1 : 1 + 0.35 * Math.sin(time * 2 + i); b.ring.scale.setScalar(calm || F.paused ? 1 : s); b.ring.material.opacity = 0.75 - 0.35 * (s - 1) / 0.35; });

  // columns
  inst.visible = instVis > 0.01; inst.scale.set(1, Math.max(0.001, instVis), 1);
  cols.forEach((c, i) => {
    const val = F.fixed ? c.m.fixed : c.m.raw;
    c.h += (val * KE - c.h) * (1 - Math.exp(-dt0 * (still ? 30 : 4.5)));
    if (instVis > 0.01 && Math.abs(val * KE - c.h) > 0.0004) busy = true;
    c.mesh.scale.y = Math.max(0.002, c.h);
    c.mesh.material.color.lerp(F.fixed ? C.cold : C.warm, 0.12);
    c.ghost.material.opacity += ((F.fixed ? 0.6 : 0) - c.ghost.material.opacity) * 0.1;
    const text = `${c.m.name}<b>${fmt(val)} °C</b>`;
    if (c.tag._t !== text) { c.tag.innerHTML = text; c.tag._t = text; c.tag._w = 0; }
    v3.set(c.mesh.position.x, (c.h + 0.05) * instVis, c.mesh.position.z).applyMatrix4(inst.matrixWorld);
    place(c.tag, v3.clone(), instVis > 0.6);
  });
  if (instVis > 0.6) spreadTags();
  place(tagFes, off(FES, 0, 0.1, 0), k > 0.55 && k < 1.6);
  place(tagCasa, off(CASA, 0, 0.1, 0), k > 0.55 && k < 1.6 || k > 4.4 && k < 5.6);

  frameView(dt0);
  camera.updateMatrixWorld(); placePins();
  renderer.render(scene, camera);
  if (busy) until = Math.max(until, now + 250); // a little longer, for the colours that fade
  if (calm || F.paused ? now < until : true) requestAnimationFrame(frame); else asleep = true;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
step(0.9);
requestAnimationFrame(() => { wake(1500); done(); });
