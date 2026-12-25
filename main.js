// Step-by-step tour: one chapter per screen, moved by buttons, arrow keys, the step list, one wheel turn or one swipe.
// The 3D scene (world.js) reads window.FLIGHT: k (0 to 6) for the camera, frame for where on screen the scene is centred.
(() => {
  'use strict';
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const F = (window.FLIGHT = { k: 0, fixed: false, paused: false, simple: false, frame: null, pins: [], trip: { v: 0, you: [], best: null } });

  // ---------------- FR / EN ----------------
  const FR = Object.assign({}, window.I18N_FR_EXTRA);
  document.querySelectorAll('[data-i18n]').forEach((el) => { FR[el.dataset.i18n] = el.innerHTML; });
  document.querySelectorAll('[data-i18n-label]').forEach((el) => { FR[el.dataset.i18nLabel] = el.getAttribute('aria-label'); });
  const t = (key) => (root.lang === 'en' ? window.I18N_EN : FR)[key];
  const nf = (x, d = 2, sign = false) => (sign && x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toLocaleString(root.lang === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  function setLang(l, chosen = false) {
    root.lang = l;
    document.querySelectorAll('[data-i18n]').forEach((el) => { const v = t(el.dataset.i18n); if (v != null) el.innerHTML = v; });
    document.querySelectorAll('[data-i18n-label]').forEach((el) => { const v = t(el.dataset.i18nLabel); if (v != null) el.setAttribute('aria-label', v); });
    const meta = window.I18N_META[l];
    document.title = meta.title;
    document.querySelector('meta[name="description"]').setAttribute('content', meta.desc);
    document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === l)));
    if (chosen) { try { localStorage.setItem('lang-choice', l); } catch (e) {} }
    renderInstrument(); renderTools(); renderDeck(); renderGame(); renderFly();
  }
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang, true)));

  // ---------------- the internship: the error before and after the correction ----------------
  const D = window.DGM, fixBtn = document.getElementById('fix'), errOut = document.getElementById('err'), mini = document.getElementById('mini');
  const mean = (key) => D.models.reduce((x, m) => x + m[key], 0) / D.models.length;
  function renderInstrument() {
    fixBtn.textContent = t(F.fixed ? 'c3.unfix' : 'c3.fix'); fixBtn.setAttribute('aria-pressed', String(F.fixed));
    errOut.textContent = `${nf(mean(F.fixed ? 'fixed' : 'raw'), 1)} °C`; errOut.classList.toggle('cold', F.fixed);
    const top = Math.max(...D.models.map((m) => m.raw));
    mini.innerHTML = D.models.map((m) => { const v = F.fixed ? m.fixed : m.raw;
      return `<li><span class="mn">${m.name}</span><span class="mb"><i class="${F.fixed ? 'cold' : 'warm'}" style="--v:${(v / top).toFixed(3)}"></i></span><span class="mv num">${nf(v, 1)} °C</span></li>`; }).join('');
  }
  fixBtn.addEventListener('click', () => { F.fixed = !F.fixed; renderInstrument(); });

  // ---------------- the shortest round trip, played on the 3D map ----------------
  const CITIES = [['Casablanca', -7.5898, 33.5731], ['Tanger', -5.834, 35.7595, 'Tangier'], ['Fès', -5.0003, 34.0331], ['Oujda', -1.9076, 34.6814], ['Errachidia', -4.4266, 31.9314], ['Marrakech', -7.9811, 31.6295], ['Agadir', -9.5981, 30.4278]];
  const rad = (x) => x * Math.PI / 180;
  const km = ([, o1, a1], [, o2, a2]) => 12742 * Math.asin(Math.sqrt(Math.sin(rad(a2 - a1) / 2) ** 2 + Math.cos(rad(a1)) * Math.cos(rad(a2)) * Math.sin(rad(o2 - o1) / 2) ** 2));
  const tripKm = (o) => o.reduce((x, c, i) => (i ? x + km(CITIES[o[i - 1]], CITIES[c]) : 0), 0);
  const BEST = (() => { // every order is tried: 6! = 720, each trip counted in both directions
    let best = null, len = Infinity;
    (function next(o, left) { if (!left.length) { const l = tripKm([...o, 0]); if (l < len - 1e-9) { len = l; best = [...o, 0]; } return; } left.forEach((c) => next([...o, c], left.filter((x) => x !== c))); })([0], CITIES.map((_, i) => i).slice(1));
    return { order: best, len };
  })();
  const touchy = matchMedia('(pointer: coarse)').matches;
  const game = document.getElementById('game'), pinsBox = document.getElementById('pins'), gMsg = document.getElementById('game-msg');
  const gSolve = document.getElementById('g-solve'), gReset = document.getElementById('g-reset'), kmYou = document.getElementById('km-you'), kmBest = document.getElementById('km-best');
  let trip = [0], end = '', note = ''; // end: '' while playing, then 'win', 'lose' or 'shown'
  const cityName = (c) => (root.lang === 'en' && c[3]) || c[0];
  const pins = CITIES.map((c, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'town' + (i ? '' : ' home'); b.innerHTML = i ? '<i></i><span></span>' : '<i></i><em></em><span></span>';
    b.addEventListener('click', () => visit(i)); pinsBox.appendChild(b);
    F.pins.push({ el: b, lon: c[1], lat: c[2], on: () => cur === 2 && !F.simple }); return b;
  });
  const roundKm = (x) => `${Math.round(x).toLocaleString(root.lang === 'en' ? 'en-GB' : 'fr-FR')} km`;
  function renderGame() {
    pins.forEach((b, i) => { b.lastChild.textContent = cityName(CITIES[i]); const n = trip.indexOf(i); b.classList.toggle('seen', n >= 0); b.firstChild.textContent = i && n > 0 ? n : ''; b.disabled = !!end || (i > 0 && n > 0); });
    pins[0].children[1].textContent = t('g.start'); pinsBox.classList.toggle('wait', !end && trip.length === 1);
    const left = CITIES.length - trip.length, ask = note || (left === 6 ? (touchy ? 'g.first.t' : 'g.first') : left === 1 ? 'g.last' : 'g.next');
    kmYou.textContent = roundKm(tripKm(trip)); kmBest.textContent = roundKm(BEST.len);
    document.getElementById('km-bestbox').hidden = !end; kmYou.parentElement.hidden = end === 'shown'; gSolve.hidden = !!end; gReset.hidden = !end && trip.length < 2;
    gMsg.textContent = end ? t('g.' + end).replace('{d}', Math.round(tripKm(trip) - BEST.len).toLocaleString(root.lang === 'en' ? 'en-GB' : 'fr-FR')) : t(ask).replace('{n}', left);
    gMsg.classList.toggle('ask', !end);
    F.trip = { v: F.trip.v + 1, you: trip.slice(), best: end && end !== 'win' ? BEST.order : null, cities: CITIES };
    markAll();
  }
  function visit(i) {
    if (end) return;
    if (!i) { note = trip.length > 1 ? 'g.back' : 'g.home'; renderGame(); return; } // Casablanca is where the truck already is
    if (trip.includes(i)) return;
    note = ''; trip.push(i);
    if (trip.length === CITIES.length) { trip.push(0); end = tripKm(trip) - BEST.len < 1 ? 'win' : 'lose'; }
    renderGame();
  }
  gSolve.addEventListener('click', () => { end = 'shown'; note = ''; if (trip.length < CITIES.length) trip = [0]; renderGame(); gReset.focus({ preventScroll: true }); });
  gReset.addEventListener('click', () => { trip = [0]; end = note = ''; renderGame(); });

  // ---------------- pictures drawn from the numbers ----------------
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, at, up) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (up) up.appendChild(e); return e; };
  // Fès: a zellige pattern set by one angle (Hankin's "polygons in contact"). Octagons and squares cover the plane; from
  // the middle of each side two lines leave at the chosen angle, and the points where they meet draw the stars.
  const ZW = 440, ZH = 150, ZU = 50, zBox = document.getElementById('zellige'), zIn = document.getElementById('angle'), zOut = document.getElementById('deg');
  const zSvg = svgEl('svg', { viewBox: `0 0 ${ZW} ${ZH}`, preserveAspectRatio: 'xMidYMid slice' }, zBox);
  const zStars = ['z0', 'z1', 'z2', 'zs', 'zc'].map((c) => svgEl('path', { class: c }, zSvg)), zTiles = [], zs = ZU / (1 + Math.SQRT2);
  for (let j = 0; j <= ZH / ZU; j++) for (let i = 0; i <= Math.ceil(ZW / ZU); i++) {
    const x = i * ZU - 5, y = j * ZU, tone = (i * 7 + j * 5 + i * j) % 3; // three blues, like glazes that never come out the same
    zTiles.push([tone, x, y, 8, ZU / 2, 0, 1], [3, x + ZU / 2, y + ZU / 2, 4, zs / 2, Math.PI / 4, 1], [4, x, y, 8, ZU / 2, 0, 0.4]);
  }
  function drawZellige(deg) {
    const th = deg * Math.PI / 180, d = zStars.map(() => ''), h = zs / 2;
    const inner = (a) => { const t = h / (Math.cos(th) + h / a * Math.sin(th)); return Math.hypot(a - t * Math.sin(th), t * Math.cos(th)); };
    zTiles.forEach(([k, x, y, n, a, p, z]) => { const r = inner(a) * z, R = a * z;
      for (let q = 0; q < 2 * n; q++) { const u = p + q * Math.PI / n, l = q % 2 ? r : R; d[k] += `${q ? 'L' : 'M'}${(x + l * Math.cos(u)).toFixed(1)} ${(y + l * Math.sin(u)).toFixed(1)}`; } d[k] += 'Z'; });
    zStars.forEach((e, k) => e.setAttribute('d', d[k])); zOut.textContent = `${Math.round(deg)}°`;
  }
  let zAnim = 0;
  const setAngle = (v) => { cancelAnimationFrame(zAnim); zIn.value = v; drawZellige(+zIn.value); };
  zIn.addEventListener('input', () => setAngle(zIn.value));
  const zDrag = (e) => { const r = zBox.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); setAngle(+zIn.min + x * (zIn.max - zIn.min)); };
  zBox.addEventListener('pointerdown', (e) => { if (e.button) return; zBox.setPointerCapture(e.pointerId); zDrag(e); });
  zBox.addEventListener('pointermove', (e) => { if (zBox.hasPointerCapture(e.pointerId)) zDrag(e); });
  drawZellige(+zIn.value);
  // club: one ring per number, one dot per person, team or event
  const orbit = svgEl('svg', { viewBox: '-150 -150 300 300' }, document.getElementById('orbit')), rings = [];
  [[8, 52, 8], [5, 94, 11], [10, 136, 8]].forEach(([n, r, s], k) => {
    svgEl('circle', { r, class: 'track' }, orbit);
    const g = svgEl('g', { class: `ring r${k}` }, orbit); rings.push(g);
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI - Math.PI / 2; svgEl('circle', { cx: (r * Math.cos(a)).toFixed(2), cy: (r * Math.sin(a)).toFixed(2), r: s }, g); }
  });
  svgEl('text', { y: 6, 'text-anchor': 'middle' }, orbit).textContent = 'HITC';
  const keyRows = [...document.querySelectorAll('#keys li')];
  const pick = (k) => { orbit.classList.toggle('picked', k >= 0); rings.forEach((g, i) => g.classList.toggle('hot', i === k)); keyRows.forEach((l, i) => l.classList.toggle('hot', i === k)); };
  keyRows.forEach((l, k) => { l.addEventListener('pointerenter', () => pick(k)); l.addEventListener('pointerleave', () => pick(-1)); l.addEventListener('click', () => pick(k)); });
  rings.forEach((g, k) => { g.addEventListener('pointerenter', () => pick(k)); g.addEventListener('pointerleave', () => pick(-1)); });

  // projects: one picture at a time, chosen from the small ones
  const tabs = [...document.querySelectorAll('.tab')], worksEl = [...document.querySelectorAll('.work')];
  tabs.forEach((b, n) => b.addEventListener('click', () => {
    tabs.forEach((o, i) => o.setAttribute('aria-pressed', String(i === n))); worksEl.forEach((w, i) => w.classList.toggle('on', i === n)); markAll();
  }));

  // ---------------- the tour ----------------
  const chapters = [...document.querySelectorAll('.chapter')], N = chapters.length;
  const stepLinks = [...document.querySelectorAll('.steps a')];
  const prevBtn = document.getElementById('prev'), nextBtn = document.getElementById('next');
  const pos = document.getElementById('pos'), bar = document.getElementById('bar'), deck = document.querySelector('.deck');
  chapters.forEach((c) => { const h = c.querySelector('h1, h2'); if (h) h.tabIndex = -1; });
  let cur = 0, anim = 0;

  function renderDeck() {
    stepLinks.forEach((a, n) => { n === cur ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'); a.classList.toggle('past', n < cur); });
    prevBtn.disabled = cur === 0; nextBtn.querySelector('span').textContent = t(cur === N - 1 ? 'restart' : 'next'); routeW = 0; // the label changes the room left for the route
    const name = stepLinks[cur].textContent.trim();
    pos.textContent = t('pos').replace('{n}', cur + 1).replace('{total}', N).replace('{name}', name);
    plane.setAttribute('aria-valuenow', cur + 1); plane.setAttribute('aria-valuetext', name);
    setPlane(F.simple ? cur : F.k);
  }

  // the plane on the route: it shows where the visitor is, and dragging it flies the camera
  const route = document.getElementById('route'), plane = document.getElementById('plane'), tip = document.getElementById('tip');
  let routeW = 0, planeK = 0, drag = null;
  function setPlane(k) {
    if (!routeW) routeW = route.clientWidth;
    if (Math.abs(k - planeK) > 0.002) plane.classList.toggle('back', k < planeK);
    planeK = k;
    plane.style.transform = `translate(${(k + 0.5) / N * routeW}px, 0)`; bar.style.transform = `scaleX(${k / (N - 1)})`;
  }
  const kAt = (x) => { const r = route.getBoundingClientRect(); return Math.max(0, Math.min(N - 1, (x - r.left) / r.width * N - 0.5)); };
  plane.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); plane.focus({ preventScroll: true }); plane.setPointerCapture(e.pointerId); cancelAnimationFrame(anim); drag = { x: e.clientX, moved: false }; root.classList.add('flying'); });
  plane.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.x) > 4) drag.moved = true;
    if (!drag.moved) return;
    F.k = kAt(e.clientX); setPlane(F.k); tipDone();
    const n = Math.round(F.k); if (n !== cur) show(n, 0);
  });
  const drop = () => { if (!drag) return; drag = null; root.classList.remove('flying'); go(cur); };
  plane.addEventListener('pointerup', drop); plane.addEventListener('pointercancel', drop);

  // one hint at a time: first where to click, on the map or beside the mouse; then, once, that the plane can be dragged
  const fly = document.getElementById('fly'), NEXT = { 0: CITIES[2], 1: CITIES[0] };
  let moves = 0, tipTimer = 0;
  const FREE = 'a, button, input, label, select, textarea, summary, details, [contenteditable], .nav, .deck, .loader, .gal, .club, .game, .mini, .zellige, .turn-row';
  F.pins.push({ el: fly, label: true, lon: CITIES[2][1], lat: CITIES[2][2], on: () => cur === 0 && !F.simple && !fly.follow });
  function renderFly() { const c = NEXT[cur]; if (c) fly.textContent = t(touchy ? 'fly.touch' : 'fly.mouse').replace('{city}', cityName(c)); if (cur > 1 || (cur === 1 && !fly.follow)) fly.classList.remove('on'); }
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || F.simple || cur > 1 || drag) return;
    fly.follow = !(e.target instanceof Element && e.target.closest(FREE + ', h1, h2, p, li'));
    fly.classList.toggle('follow', fly.follow); fly.classList.toggle('on', fly.follow);
    if (fly.follow) { const w = fly.offsetWidth; fly.style.transform = `translate(${Math.min(innerWidth - w - 12, e.clientX + 18)}px, ${Math.min(innerHeight - 56, e.clientY + 18)}px)`; }
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { fly.follow = false; fly.classList.remove('follow', 'on'); });
  const tipDone = () => { clearTimeout(tipTimer); tip.classList.remove('on'); moves = 99; };

  // where the scene should be centred: the screen area the text leaves free
  function computeFrame() {
    const w = innerWidth, h = innerHeight, c = chapters[cur];
    const nav = document.querySelector('.nav').getBoundingClientRect().bottom;
    const r = c.querySelector('.panel').getBoundingClientRect();
    const wide = w / h >= 1.05, hero = c.matches('.intro, .outro');
    F.card = hero ? null : r;
    let x0 = 0, x1 = w, y0 = nav, y1 = deck.getBoundingClientRect().top - 8;
    if (wide && hero) x0 = w * 0.45;
    else if (wide) x0 = Math.min(w * 0.7, r.right + 16);
    else y1 = Math.max(y0 + 120, r.top - 8);
    const fit = Math.min((x1 - x0) / 1.6, y1 - y0);
    if (cur === 2) { // the game: the seven cities and their names must all fit
      const dH = Math.min((y1 - y0) * 1.15, (x1 - x0 - (wide ? 110 : 72)) / 0.95); // from Agadir to Oujda the map takes 0.95 dH
      F.frame = { cx: (x0 + x1) / 2 + 0.065 * dH, cy: (y0 + y1) / 2, dH }; return;
    }
    F.frame = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, dH: Math.min(h * 1.05, fit * (wide ? 1.35 : 1.6)) };
  }

  function tween(a, b) {
    cancelAnimationFrame(anim);
    if (still || a === b) { F.k = b; setPlane(b); return 0; }
    const d = Math.min(3200, 1300 + 450 * Math.abs(b - a)), t0 = performance.now();
    const run = (now) => {
      const x = Math.min(1, (now - t0) / d), e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      F.k = a + (b - a) * e; setPlane(F.k);
      if (x < 1) anim = requestAnimationFrame(run);
    };
    anim = requestAnimationFrame(run);
    return d;
  }

  function show(i, d) {
    cur = i; if (i > 0) root.classList.add('moved');
    chapters.forEach((c, n) => {
      const on = n === i;
      c.style.setProperty('--in-delay', `${Math.round(d * 0.5)}ms`);
      if (on && !c.classList.contains('on')) c.querySelectorAll('.scroll').forEach((p) => { p.scrollTop = 0; });
      c.classList.toggle('on', on); c.inert = !on;
    });
    computeFrame(); renderDeck(); renderFly(); markAll();
    if (i === 1 && !show.opened && !still) { show.opened = true; setTimeout(openPattern, Math.round(d * 0.5) + 300); }
    history.replaceState(null, '', i ? `#c${i}` : location.pathname + location.search);
  }
  function go(i, opt = {}) {
    i = Math.max(0, Math.min(N - 1, i));
    if (F.simple) { cur = i; chapters[i].scrollIntoView({ behavior: still ? 'auto' : 'smooth' }); renderDeck(); return; }
    if (i !== cur && !opt.instant && ++moves === 3) { tip.classList.add('on'); tipTimer = setTimeout(tipDone, 9000); }
    const d = opt.instant ? (cancelAnimationFrame(anim), F.k = i, 0) : tween(F.k, i);
    show(i, d);
    if (opt.focus) chapters[i].querySelector('h1, h2')?.focus({ preventScroll: true });
  }
  // on arrival the slider moves by itself once: it shows what it does to the pattern
  function openPattern() {
    const to = +zIn.value, t0 = performance.now();
    const run = (now) => { const x = Math.max(0, Math.min(1, (now - t0) / 2400)), v = 12 + (to - 12) * (1 - Math.pow(1 - x, 3)); zIn.value = v; drawZellige(v); if (x < 1) zAnim = requestAnimationFrame(run); };
    zAnim = requestAnimationFrame(run);
  }
  prevBtn.addEventListener('click', () => go(cur - 1));
  nextBtn.addEventListener('click', () => go(cur === N - 1 ? 0 : cur + 1));
  document.querySelectorAll('a[href^="#c"]').forEach((a) => a.addEventListener('click', (e) => {
    const m = a.getAttribute('href').match(/^#c(\d)$/); if (!m) return;
    e.preventDefault();
    if (F.simple && a.id === 'start') { setSimple(false); go(1); return; }
    go(+m[1], { focus: !a.closest('.deck') });
  }));

  const nearPin = (e) => pins.some((b) => { const r = b.getBoundingClientRect(); return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < 60; });
  // a click or tap anywhere that is not a control moves the tour on (selecting text does not)
  addEventListener('click', (e) => {
    if (F.simple || e.button !== 0 || e.defaultPrevented) return;
    if (e.target.closest(FREE)) return;
    if (cur === 2 && !end && (trip.length > 1 || nearPin(e))) return; // a tap that just misses a city is not a "next"
    if (String(getSelection() || '').length) return;
    if (cur === 3 && !F.fixed) { fixBtn.click(); return; } // the first tap here does what the text says
    if (cur < N - 1) go(cur + 1); // on the last step, only the button starts again
  });
  // can this element (or a panel around it) still scroll in this direction? then the gesture is for the panel
  function canScroll(el, dir) {
    for (let n = el instanceof Element ? el : null; n && n !== document.body; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) {
        return dir > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0;
      }
    }
    return false;
  }
  addEventListener('keydown', (e) => {
    if (F.simple || e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input, textarea, select, [contenteditable]')) return;
    const k = e.key, onCtl = e.target.closest('button, a');
    let to = null;
    if (k === 'ArrowRight' || k === 'PageDown' || (k === 'ArrowDown' && !canScroll(e.target, 1)) || (k === ' ' && !onCtl && !canScroll(e.target, 1))) to = cur + 1;
    else if (k === 'ArrowLeft' || k === 'PageUp' || (k === 'ArrowUp' && !canScroll(e.target, -1))) to = cur - 1;
    else if (k === 'Home') to = 0; else if (k === 'End') to = N - 1;
    if (to === null) return;
    e.preventDefault(); go(to);
  });
  // One wheel or trackpad gesture does one thing. A gesture is a run of events less than 250 ms apart (trackpads keep
  // sending them for a while). If the card on screen has text left, the gesture scrolls it and never changes the step,
  // even after its end, and even when the pointer is over the map.
  let gest = { t: -1e9, acc: 0, used: false };
  addEventListener('wheel', (e) => {
    if (F.simple || e.ctrlKey || !e.deltaY) return;
    const now = e.timeStamp, dir = Math.sign(e.deltaY), px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
    if (now - gest.t > (gest.used ? 250 : 400)) gest = { t: now, acc: 0, used: false, card: false };
    gest.t = now;
    const sc = chapters[cur].querySelector('.scroll'), inside = canScroll(e.target, dir);
    if (inside || (!gest.used || gest.card) && canScroll(sc, dir)) { gest.used = gest.card = true; if (!inside) sc.scrollTop += px; return; }
    if (gest.used) return;
    gest.acc += px;
    if (Math.abs(gest.acc) > 40) { gest.used = true; go(cur + Math.sign(gest.acc)); }
  }, { passive: true });
  let touch = null;
  addEventListener('touchstart', (e) => {
    if (F.simple || e.touches.length > 1) { touch = null; return; }
    const p = e.touches[0];
    touch = { x: p.clientX, y: p.clientY, t: performance.now(), down: canScroll(e.target, 1), up: canScroll(e.target, -1), ctl: !!e.target.closest('.deck, .nav, .zellige, .turn-row') };
  }, { passive: true });
  addEventListener('touchend', (e) => {
    if (!touch || touch.ctl) return;
    const p = e.changedTouches[0], dx = touch.x - p.clientX, dy = touch.y - p.clientY, dt = performance.now() - touch.t;
    const s = touch; touch = null;
    if (dt > 900) return;
    if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx)) { if (dy > 0 ? !s.down : !s.up) go(cur + Math.sign(dy)); }
    else if (Math.abs(dx) > 60) go(cur + Math.sign(dx));
  }, { passive: true });
  // a card's text scrolls in its own area; when there is more below, a fade and a "More" button under it
  document.querySelectorAll('.chapter > .panel').forEach((p) => {
    const sc = document.createElement('div'); sc.className = 'scroll';
    while (p.firstChild) sc.appendChild(p.firstChild);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'more-btn';
    b.innerHTML = '<span data-i18n="more">Voir la suite</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>';
    b.addEventListener('click', () => sc.scrollBy({ top: sc.clientHeight * 0.7, behavior: still ? 'auto' : 'smooth' }));
    p.append(sc, b);
  });
  const markMore = (sc) => { const m = !F.simple && sc.scrollTop + sc.clientHeight < sc.scrollHeight - 4; sc.classList.toggle('more', m); sc.parentElement.classList.toggle('has-more', m); };
  const markAll = () => document.querySelectorAll('.scroll').forEach(markMore);
  document.addEventListener('scroll', (e) => { if (e.target instanceof Element && e.target.matches('.scroll')) markMore(e.target); }, { capture: true, passive: true });
  addEventListener('resize', () => { routeW = 0; setPlane(F.simple ? cur : F.k); if (!F.simple) computeFrame(); markAll(); });
  // "Read more": the text opens under the picture
  const reads = [...document.querySelectorAll('details.read')];
  reads.forEach((d) => d.addEventListener('toggle', () => { if (F.simple) return; if (d.open) root.classList.add('has-read'); computeFrame(); markAll(); if (d.open) d.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }); }));

  // ---------------- simple version, pause ----------------
  const simpleBtn = document.getElementById('simple'), pauseBtn = document.getElementById('pause');
  function renderTools() {
    simpleBtn.innerHTML = F.simple ? t('simple.off') : `<span class="tl">${t('simple')}</span><span class="ts">${t('simple.s')}</span>`; simpleBtn.setAttribute('aria-pressed', String(F.simple));
    pauseBtn.textContent = t(F.paused ? 'pause.off' : 'pause'); pauseBtn.setAttribute('aria-pressed', String(F.paused));
  }
  function setSimple(on, keep = true) {
    F.simple = on;
    root.classList.toggle('simple', on); root.classList.toggle('tour', !on);
    reads.forEach((d) => { d.open = on; });
    if (on) { cancelAnimationFrame(anim); chapters.forEach((c) => { c.inert = false; }); requestAnimationFrame(() => chapters[cur].scrollIntoView()); }
    else { scrollTo(0, 0); go(cur, { instant: true }); }
    if (keep) { try { localStorage.setItem('simple', on ? '1' : ''); } catch (e) {} }
    renderTools(); markAll();
  }
  simpleBtn.addEventListener('click', () => setSimple(!F.simple));
  const copyBtn = document.getElementById('copy');
  copyBtn.addEventListener('click', () => {
    const done = () => { copyBtn.textContent = t('copied'); setTimeout(() => { copyBtn.textContent = t('c6.copy'); }, 2000); };
    if (navigator.clipboard) navigator.clipboard.writeText('hamzaidrissimeliani@gmail.com').then(done, () => {}); 
  });
  pauseBtn.addEventListener('click', () => { F.paused = !F.paused; root.classList.toggle('paused', F.paused); renderTools(); });
  addEventListener('worldfail', () => setSimple(true, false));
  // in the simple version the page scrolls: keep track of the chapter in view
  addEventListener('scroll', () => {
    if (!F.simple) return;
    const mid = innerHeight * 0.4;
    chapters.forEach((c, n) => { const r = c.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) cur = n; });
  }, { passive: true });

  // ---------------- start ----------------
  // language: ?lang= in the link, else the visitor's own choice (FR/EN buttons), else the system language:
  // the first French or English entry in the browser's language list; Arabic alone gives French
  // (Morocco's usual second language), any other language English
  function systemLang() {
    const L = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || '']).map((x) => x.toLowerCase());
    for (const x of L) { if (x.startsWith('fr')) return 'fr'; if (x.startsWith('en')) return 'en'; }
    return L.some((x) => x.startsWith('ar')) ? 'fr' : 'en';
  }
  let initial = new URLSearchParams(location.search).get('lang');
  if (initial !== 'fr' && initial !== 'en') { initial = null; try { initial = localStorage.getItem('lang-choice'); } catch (e) {} }
  if (initial !== 'fr' && initial !== 'en') initial = systemLang();
  const m = location.hash.match(/^#c(\d)$/);
  cur = m ? Math.min(N - 1, +m[1]) : 0;
  if (initial === 'en') setLang('en'); else { renderInstrument(); renderTools(); renderGame(); renderFly(); }
  if (root.classList.contains('simple')) { F.simple = true; reads.forEach((d) => { d.open = true; }); renderTools(); renderDeck(); if (m) requestAnimationFrame(() => chapters[cur].scrollIntoView()); }
  else go(cur, { instant: true });

  // the hero rises once the map is ready (world.js fires 'worldready'; a timeout covers no-WebGL)
  const rise = () => {
    if (still || rise.done) return; rise.done = true;
    if (!F.simple) computeFrame();
    // nothing may scroll while the name rises: the moving letters would bring up a scrollbar beside it
    const ease = { easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' };
    root.classList.add('rising');
    const all = [...document.querySelectorAll('.hero-title .line > span')].map((s, i) => s.animate([{ transform: 'translateY(115%)' }, { transform: 'translateY(0)' }], { duration: 1400, delay: 150 + i * 120, ...ease }));
    document.querySelectorAll('.intro .hero-lead, .hero-actions').forEach((s, i) => all.push(s.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1100, delay: 700 + i * 120, ...ease })));
    Promise.allSettled(all.map((a) => a.finished)).then(() => { root.classList.remove('rising'); markAll(); });
  };
  addEventListener('worldready', rise);
  setTimeout(rise, 4000);
})();
