// Step "Fès": the real relief around the city, and the water that runs on it. world.js loads this file once the first
// screen is on. The heights come from fes.webp (tools/make_fes.py); flow.js works out where the water goes; here we draw.
import * as THREE from 'three';

const LON = [-6.15, -3.75], LAT = [33.05, 35.0], CITY = [-5.0003, 34.0331];
const FIRST = [-4.991, 33.51], HIGH = [[-4.15, 33.66], [-4.51, 34.84], [-5.11, 33.53], [-4.97, 34.1]]; // drops that need no click
const pause = (ms = 0) => new Promise((r) => setTimeout(r, ms)); // between two parts of the work the animation goes on

export default async function fes({ scene, camera, renderer, U, C, W, DEP, uvOf, smooth, small, still, F, mkTag, place, glowTex }) {
  const v = new URL(import.meta.url).search, quiet = performance.now() + 1600;
  const [{ flow, wayDown, smoothLine, rivers }, img] = await Promise.all([import('./flow.js' + v),
    new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'fes.webp' + v; })]);
  while (performance.now() < quiet && F.k < 0.2) await pause(100); // the name rises on the first screen: wait, unless somebody is on the way here

  // ---------------- the heights, and where the water goes ----------------
  const w = img.naturalWidth, h = img.naturalHeight, n = w * h, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
  const px = cx.getImageData(0, 0, w, h).data, H = new Uint16Array(n); let jumps = 0;
  for (let c = 0; c < n; c++) { H[c] = (px[c * 4] >> 2) << 6 | px[c * 4 + 1] >> 2; if (c) jumps += Math.abs(H[c] - H[c - 1]); }
  if (jumps / n > 200) throw new Error('fes.webp: this browser does not give the real pixels'); // some hide them for privacy
  await pause();
  const f = flow(H, w, h);
  await pause();
  const lines = rivers(f, small ? 88 : 33); // rivers that collect the rain of more than 19 or 7 km²
  await pause();
  // the relief as drawn: each height softened with its neighbours. The altitudes shown stay the real ones
  const S = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += (2 - Math.abs(i)) * (2 - Math.abs(j)) * H[Math.min(h - 1, Math.max(0, y + j)) * w + Math.min(w - 1, Math.max(0, x + i))];
    S[y * w + x] = s / 16;
  }

  // ---------------- from cells and degrees to the scene ----------------
  const [u0, v0] = uvOf(LON[0], LAT[1]), [u1, v1] = uvOf(LON[1], LAT[0]);
  const X0 = (u0 - 0.5) * W, Z0 = (v0 - 0.5) * DEP, XW = (u1 - u0) * W, ZD = (v1 - v0) * DEP, UP = 0.26 / 4200;
  const cell = ([lon, lat]) => { const [a, b] = uvOf(lon, lat); return [(a - u0) / (u1 - u0) * w, (b - v0) / (v1 - v0) * h]; };
  const height = (x, y) => {
    const a = Math.min(w - 1.001, Math.max(0, x - 0.5)), b = Math.min(h - 1.001, Math.max(0, y - 0.5)), i = a | 0, j = b | 0, k = j * w + i, p = a - i, q = b - j;
    return ((S[k] * (1 - p) + S[k + 1] * p) * (1 - q) + (S[k + w] * (1 - p) + S[k + w + 1] * p) * q) * UP;
  };
  const point = (x, y, lift) => new THREE.Vector3(X0 + x / w * XW, height(x, y) + lift, Z0 + y / h * ZD);
  const border = (x, y) => Math.pow(Math.pow(2 * x / w - 1, 4) + Math.pow(2 * y / h - 1, 4), 0.25); // 0 in the middle, 1 on the border, where the relief fades

  // ---------------- the relief ----------------
  const half = new Uint16Array(n); for (let c = 0; c < n; c++) half[c] = THREE.DataUtils.toHalfFloat(S[c] * UP);
  const map = new THREE.DataTexture(half, w, h, THREE.RedFormat, THREE.HalfFloatType); map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  const box = { value: new THREE.Vector4(X0, Z0, XW, ZD) }, vis = { value: 0 }; U.sbox.value.copy(box.value);
  const EDGE = 'float border(vec2 p) { p = abs(p * 2. - 1.); p *= p; p *= p; return pow(p.x + p.y, .25); }';
  const plane = new THREE.PlaneGeometry(1, 1, small ? 240 : w, small ? 236 : h); plane.deleteAttribute('normal');
  const relief = new THREE.Mesh(plane, new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      map: { value: map }, texel: { value: new THREE.Vector2(1 / w, 1 / h) }, size: { value: new THREE.Vector2(XW / w, ZD / h) }, metre: { value: UP }, box, vis,
      cLow: { value: C.paper3.clone().lerp(C.cold, 0.1) }, cHigh: { value: C.ink2.clone().multiplyScalar(0.72) }, cLine: U.cLine, cFog: U.cFog, camPos: U.camPos,
    },
    vertexShader: /* glsl */`
      uniform sampler2D map; uniform vec4 box; varying vec2 vUv; varying vec3 vW;
      void main() {
        vUv = vec2(uv.x, 1. - uv.y);
        vW = vec3(box.x + vUv.x * box.z, texture2D(map, vUv).r, box.y + vUv.y * box.w);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform vec2 texel, size; uniform float metre, vis; uniform vec3 cLow, cHigh, cLine, cFog, camPos; varying vec2 vUv; varying vec3 vW;
      ${EDGE}
      float at(float x, float y) { return texture2D(map, vUv + vec2(x, y) * texel).r; }
      void main() {
        float metres = at(0., 0.) / metre;
        vec3 N = normalize(vec3((at(-1., 0.) - at(1., 0.)) / (2. * size.x), 1., (at(0., -1.) - at(0., 1.)) / (2. * size.y)));
        float light = clamp(dot(N, normalize(vec3(-.62, .60, -.50))), 0., 1.);
        vec3 col = mix(cLow, cHigh, smoothstep(250., 2700., metres)) * (.16 + 1.02 * light);
        float level = metres / 250.; // one contour line every 250 m
        col += cLine * .13 * (1. - clamp(abs(fract(level - .5) - .5) / fwidth(level) - .15, 0., 1.));
        float d = length(vW - camPos); col = mix(col, cFog, clamp(1. - exp(-d * d * .035), 0., .9));
        gl_FragColor = vec4(col, vis * (1. - smoothstep(.70, .985, border(vUv))));
      }`,
  }));
  relief.frustumCulled = false; relief.renderOrder = 1;
  await pause();

  // ---------------- lines of water: a width in pixels, and a front that runs from the spring down ----------------
  // lines: for each point [place, size 0 to 1, when the front gets there 0 to 1]
  function ribbon(lines, { color, thin, thick, front, order, blending = THREE.NormalBlending }) {
    const m = lines.reduce((s, L) => s + L.length, 0), P = new Float32Array(m * 6), A = new Float32Array(m * 6), B = new Float32Array(m * 6), Q = new Float32Array(m * 6), I = new Uint32Array((m - lines.length) * 6);
    let i = 0, j = 0;
    for (const L of lines) L.forEach(([p, size, when], k) => {
      const a = L[Math.max(0, k - 1)][0], b = L[Math.min(L.length - 1, k + 1)][0];
      for (const side of [-1, 1]) { p.toArray(P, i); a.toArray(A, i); b.toArray(B, i); Q[i] = side; Q[i + 1] = size; Q[i + 2] = when; i += 3; }
      if (k) { const e = i / 3; I.set([e - 4, e - 3, e - 2, e - 2, e - 3, e - 1], j); j += 6; }
    });
    const g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(I, 1));
    [['position', P], ['before', A], ['after', B], ['q', Q]].forEach(([k, a]) => g.setAttribute(k, new THREE.BufferAttribute(a, 3)));
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending,
      uniforms: { color: { value: color }, screen: { value: new THREE.Vector2(1, 1) }, width: { value: new THREE.Vector2(thin, thick) }, t: { value: 0 }, vis: { value: 0 }, clock: { value: 0 }, front: { value: front }, box },
      vertexShader: /* glsl */`
        attribute vec3 before, after, q; uniform vec2 screen, width; uniform vec4 box; varying vec3 vQ; varying float vE;
        ${EDGE}
        void main() {
          mat4 M = projectionMatrix * viewMatrix; vec4 c = M * vec4(position, 1.), a = M * vec4(before, 1.), b = M * vec4(after, 1.);
          vec2 d = (b.xy / b.w - a.xy / a.w) * screen; d = length(d) > 1e-5 ? normalize(d) : vec2(1., 0.);
          c.xy += vec2(-d.y, d.x) / screen * q.x * mix(width.x, width.y, q.y) * c.w; c.z -= .0022 * c.w;
          vQ = q; vE = 1. - smoothstep(.74, .97, border((position.xz - box.xy) / box.zw)); gl_Position = c;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 color; uniform float t, vis, clock, front; varying vec3 vQ; varying float vE;
        void main() {
          if (vQ.z > t) discard;
          float a = (1. - smoothstep(.35, 1., abs(vQ.x))) * vis * vE, head = smoothstep(t - front, t, vQ.z) * step(t, .999), run = .82 + .18 * sin(vQ.z * 260. - clock * 5.);
          gl_FragColor = vec4(mix(color, vec3(1.), head * .7) * (mix(.42, 1., vQ.y) * run + head), a * (mix(.22, 1., smoothstep(0., .75, vQ.y)) + head * .5));
        }`,
    }));
    mesh.frustumCulled = false; mesh.renderOrder = order; return mesh;
  }
  const big = Math.log10(n * 0.6), least = Math.log10(33), far = lines.reduce((s, L) => Math.max(s, L[L.length - 1][3]), 1);
  const water = ribbon(lines.map((L) => L.map(([x, y, sum, up]) => [point(x, y, 0.0012), Math.min(1, Math.max(0, (Math.log10(sum) - least) / (big - least))), up / far])),
    { color: C.cold, thin: small ? 0.8 : 0.95, thick: small ? 3.2 : 4.6, front: 0.03, order: 3, blending: THREE.AdditiveBlending });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.0165, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.ink, transparent: true, depthTest: false, depthWrite: false }));
  ring.position.copy(point(...cell(CITY), 0.004)); ring.renderOrder = 7;
  const all = new THREE.Group(); all.add(relief, water, ring); all.visible = false; scene.add(all);
  await pause();
  renderer.initTexture(map); await renderer.compileAsync(all, camera, scene); // nothing left to prepare when the camera arrives

  // ---------------- names and altitude ----------------
  const names = [['Rif', -4.72, 34.66], ['m.atlas', -4.7, 33.6], ['Sebou', -5.3, 34.3]].map(([text, lon, lat]) => {
    const e = mkTag(text === 'Sebou' ? 'land river' : 'land'); if (text.startsWith('m.')) { e.dataset.i18n = text; text = F.t(text); } e.textContent = text;
    return [e, point(...cell([lon, lat]), 0.02)];
  });
  const tag = mkTag('drop'), at3 = new THREE.Vector3(), metres = (x) => `${x.toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR')} m`;
  // the altitude of the last drop: over it while it runs, then "from → to" under the place where it fell
  function label(d) {
    const end = d.u >= 1, i = Math.floor(d.u * d.last), text = end ? `${metres(d.alt[0])} → ${metres(d.alt[d.last])}` : metres(d.alt[i]);
    if (tag._t !== text) tag.textContent = tag._t = text;
    at3.copy(end ? d.pts[0] : d.head.position).project(camera);
    const { x0, x1, y0, y1 } = F.free, a = tag.offsetWidth / 2 + 14, b = tag.offsetHeight; // the part of the screen the text leaves free
    let x = (at3.x * 0.5 + 0.5) * innerWidth, y = (0.5 - at3.y * 0.5) * innerHeight + (end ? b + 10 : -18);
    if (end && y > y1 - 4) x -= a; // no room under the start: beside the line, not on it
    x = Math.min(x1 - a, Math.max(x0 + a, x)); y = Math.min(y1 - 4, Math.max(y0 + b + 6, y));
    const c = document.querySelector('.tag.city.on')?.getBoundingClientRect(); // never over the name of the city: beside it, on the drop's side
    if (c && x + a - 14 > c.left - 8 && x - a + 14 < c.right + 8 && y > c.top - 2 && y - b < c.bottom + 2) x = x <= (c.left + c.right) / 2 ? c.left - 8 - a + 14 : c.right + 8 + a - 14;
    tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }

  // ---------------- drops ----------------
  const drops = [];
  function fall([x, y]) {
    const cells = wayDown(f, (y | 0) * w + (x | 0)); if (cells.length < 4) return;
    const pts = smoothLine(cells, w).map(([i, j]) => point(i, j, 0.003)), last = pts.length - 1;
    let low = Infinity; const alt = cells.map((c) => (low = Math.min(low, H[c]))); // a narrow gorge looks higher than the water in it: water never climbs
    const line = ribbon([pts.map((p, i) => [p, 1, i / last])], { color: C.warm, thin: 1.6, thick: small ? 2.4 : 2.8, front: 0.012, order: 5 });
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: C.warm, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    head.renderOrder = 6; head.scale.setScalar(0.085); all.add(line, head);
    drops.push({ line, head, pts, alt, last, u: still || F.paused ? 1 : 0, time: Math.min(7, 2.2 + last / 95), light: 1 });
    if (drops.length > 3) { const old = drops.shift(); all.remove(old.line, old.head); old.line.geometry.dispose(); old.line.material.dispose(); old.head.material.dispose(); }
  }
  // the point of the relief under this point of the screen, if there is one: follow the ray until it meets the ground
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function at(sx, sy) {
    ray.setFromCamera(ndc.set(sx / innerWidth * 2 - 1, 1 - sy / innerHeight * 2), camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    for (let s = 0.2; s < 6; s += 0.004) {
      const y = o.y + d.y * s; if (y < 0) return null;
      const i = (o.x + d.x * s - X0) / XW * w, j = (o.z + d.z * s - Z0) / ZD * h;
      if (border(i, j) < 0.9 && y <= height(i, j)) return [i, j];
    }
    return null;
  }
  let turn = 0; const next = () => fall(cell(HIGH[turn++ % HIGH.length]));

  // ---------------- each frame: the relief comes up, one drop falls by itself, then it rains and the rivers appear ----------------
  let seen = 0, clock = 0, opened = false, rain = 0, shown = true, warm = 2;
  function update(k, dt, dt0, time) {
    seen = Math.min(1, seen + dt0 * 1.6);
    const on = seen * smooth(0.45, 0.85, k) * (1 - smooth(1.12, 1.45, k)), calm = still || F.paused;
    all.visible = on > 0.01 || warm-- > 0; // the first two frames send everything to the graphics card, unseen
    if (on <= 0.01) { if (shown) { shown = false; tag.classList.remove('on'); names.forEach(([e, p]) => place(e, p, false)); } return 0; }
    shown = true; vis.value = on; ring.material.opacity = on;
    if (on > 0.98 && !opened) { clock += dt0; if (calm || clock > 0.5) { opened = true; clock = 0; if (!drops.length) fall(cell(FIRST)); if (calm) rain = 1; } }
    else if (opened && rain < 1) { clock += dt; if (clock > 5.2) rain = Math.min(1, rain + dt / 5); }
    const set = (mesh, t, light) => { const u = mesh.material.uniforms; u.screen.value.set(innerWidth, innerHeight); u.t.value = t; u.vis.value = on * light; u.clock.value = still ? 0 : time; };
    set(water, rain >= 1 ? 1 : Math.pow(rain, 2.6), 0.95);
    drops.forEach((d, n) => {
      d.u = Math.min(1, d.u + dt / d.time); d.light += ((n === drops.length - 1 ? 1 : 0.45) - d.light) * Math.min(1, dt0 * 3); set(d.line, d.u, d.light);
      const i = d.u * d.last, a = Math.floor(i); d.head.position.copy(d.pts[a]).lerp(d.pts[Math.min(d.last, a + 1)], i - a); d.head.visible = d.u < 1;
    });
    names.forEach(([e, p]) => place(e, p, on > 0.9));
    const d = drops[drops.length - 1]; tag.classList.toggle('on', !!d && on > 0.9); if (d && on > 0.9) label(d);
    return on;
  }
  return { update, at, fall, next, city: point(...cell(CITY), 0.012) };
}
