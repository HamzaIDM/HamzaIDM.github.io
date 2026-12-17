// Two course labs, computed live: descent on Rosenbrock (gradient + Armijo, or Newton) and Runge's phenomenon.
(() => {
  'use strict';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lang = () => document.documentElement.lang === 'en' ? 'en' : 'fr';
  const fmt = (x, d = 2) => x.toLocaleString(lang() === 'en' ? 'en-GB' : 'fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
  const sci = (x) => { if (x === 0) return '0'; const e = Math.floor(Math.log10(Math.abs(x))); return (e > -3 && e < 4) ? fmt(x, 4) : `${fmt(x / 10 ** e, 1)}×10${String(e).replace('-', '⁻').replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c])}`; };

  function setup(cv) {
    const ctx = cv.getContext('2d');
    const fit = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: r.width, h: r.height };
    };
    return { ctx, fit };
  }
  const C = () => ({ warm: Iso.css('--color-accent'), cold: Iso.css('--color-cold'), ink: Iso.css('--color-ink'), ink2: Iso.css('--color-ink-2'), muted: Iso.css('--color-muted'), rule: Iso.css('--color-rule'), level: Iso.css('--color-level') });
  const whenVisible = (el, fn) => new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); fn(); } }, { threshold: 0.35 }).observe(el);

  // ---------------- Rosenbrock ----------------
  const dcv = document.getElementById('descent');
  if (dcv) {
    const { ctx, fit } = setup(dcv);
    const out = document.getElementById('descent-out');
    const X0 = -2, X1 = 2, Y0 = -1, Y1 = 3;
    const f = (x, y) => (1 - x) ** 2 + 100 * (y - x * x) ** 2;
    const g = (x, y) => [-2 * (1 - x) - 400 * x * (y - x * x), 200 * (y - x * x)];
    let method = 'armijo', start = [-1.2, 1], path = [], shown = 0, anim = 0, size, bg = null, last = null;

    function solve(x, y) {
      const P = [[x, y]];
      for (let k = 0; k < 4000; k++) {
        const [gx, gy] = g(x, y), gn = Math.hypot(gx, gy);
        if (gn < 1e-6) break;
        let dx = -gx, dy = -gy;
        if (method === 'newton') {
          const a = 2 - 400 * (y - x * x) + 800 * x * x, b = -400 * x, c = 200, det = a * c - b * b;
          if (det > 0 && a > 0) { dx = -(c * gx - b * gy) / det; dy = -(-b * gx + a * gy) / det; }
        }
        let s = 1; const fx = f(x, y), slope = gx * dx + gy * dy;
        while (f(x + s * dx, y + s * dy) > fx + 1e-4 * s * slope && s > 1e-12) s *= 0.5;
        x += s * dx; y += s * dy; P.push([x, y]);
      }
      return P;
    }
    const toPx = (x, y) => [(x - X0) / (X1 - X0) * size.w, (Y1 - y) / (Y1 - Y0) * size.h];

    function background() {
      size = fit();
      const c = C(), step = 6, nx = Math.ceil(size.w / step) + 1, ny = Math.ceil(size.h / step) + 1, vals = new Float32Array(nx * ny);
      for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const x = X0 + (i * step) / size.w * (X1 - X0), y = Y1 - (j * step) / size.h * (Y1 - Y0);
        vals[k++] = Math.log1p(f(x, y));
      }
      bg = document.createElement('canvas'); bg.width = dcv.width; bg.height = dcv.height;
      const b = bg.getContext('2d'); b.setTransform(dcv.width / size.w, 0, 0, dcv.height / size.h, 0, 0);
      for (let l = 0.25; l < 8; l += 0.45) {
        const p = new Path2D(); Iso.traceLevel(vals, nx, ny, step, step, l, p);
        b.strokeStyle = c.level; b.globalAlpha = 0.25 + 0.5 * (1 - l / 8); b.lineWidth = 1; b.stroke(p);
      }
      const [mx, my] = toPx(1, 1);
      b.globalAlpha = 1; b.strokeStyle = c.cold; b.lineWidth = 1.5;
      b.beginPath(); b.moveTo(mx - 6, my); b.lineTo(mx + 6, my); b.moveTo(mx, my - 6); b.lineTo(mx, my + 6); b.stroke();
    }

    function render() {
      const c = C();
      ctx.clearRect(0, 0, size.w, size.h);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0); ctx.restore();
      if (!path.length) return;
      const n = Math.max(1, Math.floor(shown));
      ctx.strokeStyle = c.warm; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let i = 0; i < n; i++) { const [px, py] = toPx(...path[i]); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.stroke();
      const [sx, sy] = toPx(...path[0]), [ex, ey] = toPx(...path[n - 1]);
      ctx.fillStyle = c.ink; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, 7); ctx.fill();
      ctx.fillStyle = c.warm; ctx.beginPath(); ctx.arc(ex, ey, 5, 0, 7); ctx.fill();
      const [x, y] = path[n - 1];
      const label = method === 'newton' ? 'Newton' : (lang() === 'en' ? 'Gradient and Armijo' : 'Gradient et Armijo');
      out.textContent = `${label} : ${(n - 1).toLocaleString(lang() === 'en' ? 'en-GB' : 'fr-FR')} ${lang() === 'en' ? 'iterations' : 'itérations'}, f = ${sci(f(x, y))}`.replace(' :', lang() === 'en' ? ':' : ' :');
    }

    function run() {
      path = solve(...start); last = start;
      cancelAnimationFrame(anim);
      if (still) { shown = path.length; render(); return; }
      shown = 1; const total = path.length, dur = Math.min(2600, 600 + total * 1.2), t0 = performance.now();
      const tick = (now) => { const p = Math.min(1, (now - t0) / dur); shown = 1 + (total - 1) * (1 - (1 - p) ** 3); render(); if (p < 1) anim = requestAnimationFrame(tick); };
      anim = requestAnimationFrame(tick);
    }

    dcv.addEventListener('click', (e) => {
      const r = dcv.getBoundingClientRect();
      start = [X0 + (e.clientX - r.left) / r.width * (X1 - X0), Y1 - (e.clientY - r.top) / r.height * (Y1 - Y0)];
      run();
    });
    document.querySelectorAll('[data-method]').forEach((b) => b.addEventListener('click', () => {
      method = b.dataset.method;
      document.querySelectorAll('[data-method]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      run();
    }));
    background(); render();
    whenVisible(dcv, run);
    addEventListener('resize', () => { background(); render(); });
    document.addEventListener('langchange', render);
  }

  // ---------------- Runge ----------------
  const rcv = document.getElementById('runge');
  if (rcv) {
    const { ctx, fit } = setup(rcv);
    const out = document.getElementById('runge-out'), input = document.getElementById('runge-n'), nv = document.getElementById('runge-nv');
    const fn = (x) => 1 / (1 + 25 * x * x);
    const S = 400, xs = Array.from({ length: S + 1 }, (_, i) => -1 + 2 * i / S);
    const Y0 = -1.1, Y1 = 2.1;
    let kind = 'equi', size, cur = null, anim = 0;

    function interp(n) {
      const nodes = kind === 'equi' ? Array.from({ length: n }, (_, j) => -1 + 2 * j / (n - 1)) : Array.from({ length: n }, (_, j) => Math.cos((2 * j + 1) * Math.PI / (2 * n)));
      const w = nodes.map((xj, j) => 1 / nodes.reduce((p, xk, k) => (k === j ? p : p * (xj - xk)), 1));
      const fy = nodes.map(fn);
      const ys = xs.map((x) => {
        let num = 0, den = 0;
        for (let j = 0; j < n; j++) { const d = x - nodes[j]; if (Math.abs(d) < 1e-14) return fy[j]; const q = w[j] / d; num += q * fy[j]; den += q; }
        return num / den;
      });
      const err = Math.max(...ys.map((y, i) => Math.abs(y - fn(xs[i]))));
      return { nodes, ys, err };
    }
    const px = (x) => (x + 1) / 2 * (size.w - 32) + 16, py = (y) => (Y1 - y) / (Y1 - Y0) * size.h;

    function render(ys, target) {
      const c = C();
      ctx.clearRect(0, 0, size.w, size.h);
      ctx.strokeStyle = c.rule; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, py(0)); ctx.lineTo(size.w, py(0)); ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, size.w, size.h); ctx.clip();
      ctx.strokeStyle = c.ink2; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]); ctx.beginPath();
      xs.forEach((x, i) => (i ? ctx.lineTo(px(x), py(fn(x))) : ctx.moveTo(px(x), py(fn(x))))); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = kind === 'equi' ? c.warm : c.cold; ctx.lineWidth = 2; ctx.beginPath();
      xs.forEach((x, i) => { const y = Math.max(Y0 - 1, Math.min(Y1 + 1, ys[i])); i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y)); }); ctx.stroke();
      ctx.fillStyle = c.ink;
      target.nodes.forEach((x) => { ctx.beginPath(); ctx.arc(px(x), py(fn(x)), 3.5, 0, 7); ctx.fill(); });
      ctx.restore();
      out.textContent = `${lang() === 'en' ? 'max error' : 'erreur max'} : ${fmt(target.err, 3)}`.replace(' :', lang() === 'en' ? ':' : ' :');
    }

    function update(animate) {
      const n = +input.value; nv.textContent = n;
      const target = interp(n), from = cur ? cur.ys : target.ys;
      cancelAnimationFrame(anim);
      if (still || !animate) { cur = target; render(target.ys, target); return; }
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / 380), e = 1 - (1 - p) ** 3;
        render(from.map((y, i) => y + (target.ys[i] - y) * e), target);
        if (p < 1) anim = requestAnimationFrame(tick); else cur = target;
      };
      anim = requestAnimationFrame(tick);
    }
    input.addEventListener('input', () => update(true));
    document.querySelectorAll('[data-nodes]').forEach((b) => b.addEventListener('click', () => {
      kind = b.dataset.nodes;
      document.querySelectorAll('[data-nodes]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      update(true);
    }));
    size = fit(); update(false);
    addEventListener('resize', () => { size = fit(); update(false); });
    document.addEventListener('langchange', () => update(false));
  }
})();
