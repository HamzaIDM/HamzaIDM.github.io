// Isolines: a marching-squares contour tracer shared by the hero field and the Rosenbrock plot,
// and the hero itself: drifting pressure systems, the cursor as a low, clicks drop marbles that follow the gradient.
(() => {
  'use strict';
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  // Trace one level of a scalar grid (nx*ny values, spacing sx/sy in canvas px) into a Path2D.
  function traceLevel(vals, nx, ny, sx, sy, level, path) {
    for (let j = 0; j < ny - 1; j++) {
      const r0 = j * nx, r1 = r0 + nx, y0 = j * sy;
      for (let i = 0; i < nx - 1; i++) {
        const a = vals[r0 + i], b = vals[r0 + i + 1], c = vals[r1 + i + 1], d = vals[r1 + i];
        let k = 0;
        if (a > level) k |= 8; if (b > level) k |= 4; if (c > level) k |= 2; if (d > level) k |= 1;
        if (k === 0 || k === 15) continue;
        const x0 = i * sx;
        // edge points: top (a-b), right (b-c), bottom (d-c), left (a-d)
        const top = () => [x0 + sx * (level - a) / (b - a), y0];
        const right = () => [x0 + sx, y0 + sy * (level - b) / (c - b)];
        const bottom = () => [x0 + sx * (level - d) / (c - d), y0 + sy];
        const left = () => [x0, y0 + sy * (level - a) / (d - a)];
        const seg = (p, q) => { path.moveTo(p[0], p[1]); path.lineTo(q[0], q[1]); };
        switch (k) {
          case 1: case 14: seg(left(), bottom()); break;
          case 2: case 13: seg(bottom(), right()); break;
          case 3: case 12: seg(left(), right()); break;
          case 4: case 11: seg(top(), right()); break;
          case 6: case 9: seg(top(), bottom()); break;
          case 7: case 8: seg(left(), top()); break;
          case 5: seg(left(), top()); seg(bottom(), right()); break;
          case 10: seg(top(), right()); seg(left(), bottom()); break;
        }
      }
    }
  }
  window.Iso = { traceLevel, css };

  // ---------------- hero field ----------------
  const canvas = document.getElementById('field');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const hero = canvas.parentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0, H = 0, M = 1, dpr = 1, step = 10, nx = 0, ny = 0, vals = null;
  let colors = {};
  const systems = [
    // base position (fraction of width/height), amplitude, radius (fraction of min side), drift
    { bx: 0.18, by: 0.30, a: 1.0, r: 0.30, ax: 0.10, ay: 0.08, w: 0.050, p: 0.0 },
    { bx: 0.62, by: 0.22, a: -0.9, r: 0.26, ax: 0.12, ay: 0.06, w: 0.041, p: 1.7 },
    { bx: 0.86, by: 0.62, a: 0.85, r: 0.32, ax: 0.08, ay: 0.10, w: 0.036, p: 3.1 },
    { bx: 0.40, by: 0.78, a: -0.8, r: 0.28, ax: 0.14, ay: 0.06, w: 0.046, p: 4.4 },
    { bx: 0.08, by: 0.85, a: 0.6, r: 0.22, ax: 0.06, ay: 0.08, w: 0.058, p: 2.2 },
    { bx: 0.95, by: 0.10, a: -0.6, r: 0.20, ax: 0.05, ay: 0.07, w: 0.052, p: 5.0 },
    { bx: 0.50, by: 0.50, a: 0.45, r: 0.40, ax: 0.20, ay: 0.12, w: 0.027, p: 0.9 },
  ];
  const mouse = { x: 0.7, y: 0.4, tx: 0.7, ty: 0.4, s: 0, ts: 0 };
  const marbles = [];
  const LEVELS = [];
  for (let l = -1.5; l <= 1.5001; l += 0.15) LEVELS.push(+l.toFixed(2));
  let t = 0, reveal = still ? 1 : 0, running = false, visible = true, last = 0, raf = 0;

  function readColors() {
    colors = { warm: css('--color-accent'), cold: css('--color-cold'), zero: css('--color-ink-2'), ink: css('--color-ink') };
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = r.width; H = r.height; M = Math.min(W, H);
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    step = Math.max(8, Math.round(W / 170));
    nx = Math.ceil(W / step) + 1; ny = Math.ceil(H / step) + 1;
    vals = new Float32Array(nx * ny);
    if (still) draw();
  }

  // field value at canvas point (px)
  function F(x, y) {
    let v = 0;
    for (const s of systems) {
      const cx = (s.bx + s.ax * Math.sin(t * s.w + s.p)) * W;
      const cy = (s.by + s.ay * Math.cos(t * s.w * 1.3 + s.p)) * H;
      const rr = s.r * M, dx = x - cx, dy = y - cy;
      v += s.a * Math.exp(-(dx * dx + dy * dy) / (rr * rr));
    }
    if (mouse.s > 0.001) {
      const rr = 0.13 * M, dx = x - mouse.x * W, dy = y - mouse.y * H;
      v -= 1.1 * mouse.s * Math.exp(-(dx * dx + dy * dy) / (rr * rr));
    }
    return v;
  }

  function sample() {
    let k = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) vals[k++] = F(i * step, j * step);
  }

  function draw() {
    sample();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 1;
    const maxL = 1.5 * reveal;
    for (const l of LEVELS) {
      if (Math.abs(l) > maxL + 1e-6) continue;
      const p = new Path2D();
      traceLevel(vals, nx, ny, step, step, l, p);
      if (l === 0) { ctx.strokeStyle = colors.zero; ctx.globalAlpha = 0.28; ctx.setLineDash([3, 5]); }
      else {
        ctx.strokeStyle = l > 0 ? colors.warm : colors.cold;
        ctx.globalAlpha = 0.14 + 0.62 * Math.abs(l) / 1.5;
        ctx.setLineDash([]);
      }
      ctx.lineWidth = Math.abs(l) > 1.2 ? 1.6 : 1;
      ctx.stroke(p);
    }
    ctx.setLineDash([]);
    // marbles and their trails
    for (const m of marbles) {
      ctx.globalAlpha = 0.85 * m.life;
      ctx.strokeStyle = colors.ink; ctx.lineWidth = 1.5;
      ctx.beginPath();
      m.trail.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.fillStyle = colors.ink; ctx.globalAlpha = m.life;
      ctx.beginPath(); ctx.arc(m.x, m.y, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function stepMarbles(dt) {
    const h = 2;
    for (let i = marbles.length - 1; i >= 0; i--) {
      const m = marbles[i];
      const gx = (F(m.x + h, m.y) - F(m.x - h, m.y)) / (2 * h);
      const gy = (F(m.x, m.y + h) - F(m.x, m.y - h)) / (2 * h);
      // heavy-ball gradient descent, in px
      m.vx = 0.9 * m.vx - 900 * M * gx * dt * 0.06;
      m.vy = 0.9 * m.vy - 900 * M * gy * dt * 0.06;
      const sp = Math.hypot(m.vx, m.vy), max = 9;
      if (sp > max) { m.vx *= max / sp; m.vy *= max / sp; }
      m.x += m.vx; m.y += m.vy;
      m.trail.push([m.x, m.y]); if (m.trail.length > 260) m.trail.shift();
      m.age += dt;
      if (m.age > 9) m.life -= dt / 1.5;
      if (m.life <= 0 || m.x < -50 || m.y < -50 || m.x > W + 50 || m.y > H + 50) marbles.splice(i, 1);
    }
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    t += dt;
    reveal = Math.min(1, reveal + dt / 1.8);
    mouse.x += (mouse.tx - mouse.x) * 0.08; mouse.y += (mouse.ty - mouse.y) * 0.08;
    mouse.s += (mouse.ts - mouse.s) * 0.05;
    stepMarbles(dt);
    const t0 = performance.now();
    draw();
    if (performance.now() - t0 > 14 && step < 18) { step += 2; nx = Math.ceil(W / step) + 1; ny = Math.ceil(H / step) + 1; vals = new Float32Array(nx * ny); }
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!running && visible && !still && !document.hidden) { running = true; last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  hero.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.tx = (e.clientX - r.left) / r.width; mouse.ty = (e.clientY - r.top) / r.height; mouse.ts = 1;
  });
  hero.addEventListener('pointerleave', () => { mouse.ts = 0; });
  canvas.addEventListener('click', (e) => {
    if (still) return;
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    marbles.push({ x, y, vx: 0, vy: 0, trail: [[x, y]], age: 0, life: 1 });
    if (marbles.length > 6) marbles.shift();
  });

  new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? start() : stop(); }).observe(hero);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  addEventListener('resize', () => { resize(); });

  readColors(); resize();
  if (still) draw(); else start();
  // a first marble so the idea is visible before anyone clicks
  if (!still) setTimeout(() => { if (!marbles.length) marbles.push({ x: W * 0.72, y: H * 0.18, vx: 0, vy: 0, trail: [], age: 0, life: 1 }); }, 1600);
})();
