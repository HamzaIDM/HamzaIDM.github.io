// Step-by-step tour: one chapter per screen, moved by buttons, arrow keys, the step list, one wheel turn or one swipe.
// The 3D scene (world.js) reads window.FLIGHT: k (0 to 6) for the camera, frame for where on screen the scene is centred.
(() => {
  'use strict';
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // any change made here wakes the 3D scene, which sleeps when nothing moves (world.js)
  const F = (window.FLIGHT = new Proxy({ k: 0, fixed: false, paused: false, simple: false, frame: null, pins: [], layers: 0, real: false, trip: { v: 0, you: [], best: null } },
    { set(o, key, v) { o[key] = v; if (o.wake) o.wake(); return true; } }));
  // the 3D scene is downloaded only when it is shown: not in the text version
  const version = new URL(document.currentScript.src).search;
  let worldAsked = false;
  function loadWorld() {
    if (worldAsked) return; worldAsked = true;
    import('./world.js' + version).catch(() => { if (root.classList.contains('no-gl')) return; root.classList.add('no-gl'); document.getElementById('loader').classList.add('done'); dispatchEvent(new Event('worldfail')); });
  }

  // ---------------- FR / EN ----------------
  const FR = Object.assign({}, window.I18N_FR_EXTRA);
  document.querySelectorAll('[data-i18n]').forEach((el) => { FR[el.dataset.i18n] = el.innerHTML; });
  document.querySelectorAll('[data-i18n-label]').forEach((el) => { FR[el.dataset.i18nLabel] = el.getAttribute('aria-label'); });
  const touchy = matchMedia('(pointer: coarse)').matches; // a finger: some texts say "touch" instead of "click" (keys ending in .t)
  const t = (F.t = (key) => { const L = root.lang === 'en' ? window.I18N_EN : FR; return (touchy && L[key + '.t']) || L[key]; });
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
    renderInstrument(); renderTools(); renderDeck(); renderGame(); renderFly(); renderLayers(); renderFake(); F.wake && F.wake();
  }
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang, true)));

  // ---------------- Fès: the relief of Morocco rebuilt from a few layers ----------------
  const slider = document.getElementById('modes'), realBtn = document.getElementById('m-real'), FULL = 640, ROWS = 672;
  const slide = document.getElementById('slide'), knob = document.getElementById('knob'), fill = document.getElementById('fill');
  const layersAt = () => Math.round(Math.pow(60, slider.value / 100)); // 1 to 60 layers, slowly at first: that is where the shape changes most
  function renderLayers() {
    const n = layersAt(), p = 100 * (n * (FULL + ROWS) + ROWS) / (FULL * ROWS), level = F.real ? 3 : p < 3 ? 0 : p < 9 ? 1 : 2;
    document.getElementById('m-n').textContent = F.real ? '100\u00a0%' : p < 1 ? t('m.less') : `${Math.round(p)}\u00a0%`;
    document.getElementById('m-p').textContent = t('m.' + level);
    slider.setAttribute('aria-valuetext', document.getElementById('m-n').textContent + ' ' + t('m.' + level)); knob.style.left = fill.style.width = `calc(14px + (100% - 28px) * ${slider.value / 100})`;
    realBtn.textContent = t(F.real ? 'c1.back' : 'c1.real'); realBtn.setAttribute('aria-pressed', String(F.real));
    if (F.layers !== n) F.layers = n;
  }
  // on the first visit the image goes from blurry to sharp by itself, so that there is nothing to understand before seeing it
  let demo = 0, demoSeen = false;
  const endDemo = () => { cancelAnimationFrame(demo); demo = 0; };
  function playDemo(wait) {
    if (demoSeen || still || F.simple) return; demoSeen = true;
    const goal = +slider.value, t0 = performance.now() + wait; slider.value = 0; renderLayers();
    const run = (now) => { const x = Math.max(0, Math.min(1, (now - t0) / 4500)); if (cur !== 1) { slider.value = goal; renderLayers(); demo = 0; return; } const v = Math.round(goal * x); if (+slider.value !== v) { slider.value = v; renderLayers(); } demo = x < 1 ? requestAnimationFrame(run) : 0; };
    demo = requestAnimationFrame(run);
  }
  slider.addEventListener('keydown', endDemo);
  slider.addEventListener('input', () => { endDemo(); F.real = false; renderLayers(); });
  // The bar is drawn and moved by the page, not by the browser: on iPhone the built-in one only follows a finger placed
  // exactly on its button. The real <input> stays there, invisible, for the keyboard and for screen readers.
  let grab = null;
  const slideTo = (x) => { const r = slide.getBoundingClientRect(); endDemo(); F.real = false; slider.value = Math.round(Math.max(0, Math.min(1, (x - r.left - 14) / (r.width - 28))) * 100); renderLayers(); };
  slide.addEventListener('pointerdown', (e) => { if (e.button) return; grab = { id: e.pointerId, x: e.clientX, on: e.pointerType === 'mouse' }; slide.setPointerCapture(e.pointerId); if (grab.on) { e.preventDefault(); slider.focus({ preventScroll: true }); slideTo(e.clientX); } });
  slide.addEventListener('pointermove', (e) => { if (!grab || e.pointerId !== grab.id) return; if (Math.abs(e.clientX - grab.x) > 3) grab.on = true; if (grab.on) slideTo(e.clientX); });
  slide.addEventListener('pointerup', (e) => { if (grab && e.pointerId === grab.id) { slideTo(e.clientX); grab = null; } });
  slide.addEventListener('pointercancel', () => { grab = null; }); // the finger was scrolling the text
  realBtn.addEventListener('click', () => { if (demo) { endDemo(); slider.value = 85; } F.real = !F.real; renderLayers(); });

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
  const game = document.getElementById('game'), pinsBox = document.getElementById('pins'), gMsg = document.getElementById('game-msg');
  const gSolve = document.getElementById('g-solve'), gReset = document.getElementById('g-reset'), kmYou = document.getElementById('km-you'), kmBest = document.getElementById('km-best'), gBig = document.getElementById('g-big'), kmYouL = document.getElementById('km-youl');
  let trip = [0], end = '', note = ''; // end: '' while playing, then 'win', 'lose' or 'shown'
  const cityName = (c) => (root.lang === 'en' && c[3]) || c[0];
  const pins = CITIES.map((c, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'town' + (i ? '' : ' home'); b.innerHTML = i ? '<i></i><span></span>' : '<i></i><em></em><span></span>';
    b.addEventListener('click', () => visit(i)); pinsBox.appendChild(b);
    F.pins.push({ el: b, lon: c[1], lat: c[2], on: () => cur === 2 && !F.simple && !big }); return b;
  });
  const roundKm = (x) => `${Math.round(x).toLocaleString(root.lang === 'en' ? 'en-GB' : 'fr-FR')} km`;
  function renderGame() {
    if (renderBig()) return;
    pins.forEach((b, i) => { b.lastChild.textContent = cityName(CITIES[i]); const n = trip.indexOf(i); b.classList.toggle('seen', n >= 0); b.firstChild.textContent = i && n > 0 ? n : ''; b.disabled = !!end || (i > 0 && n > 0); });
    game.classList.toggle('over', !!end);
    pins[0].children[1].textContent = t('g.start'); pinsBox.classList.toggle('wait', !end && trip.length === 1);
    const left = CITIES.length - trip.length, ask = note || (left === 6 ? (touchy ? 'g.first.t' : 'g.first') : left === 1 ? 'g.last' : 'g.next');
    kmYou.textContent = roundKm(tripKm(trip)); kmBest.textContent = roundKm(BEST.len);
    document.getElementById('km-bestbox').hidden = !end; kmYou.parentElement.hidden = end === 'shown'; gSolve.hidden = !!end; gReset.hidden = !end && trip.length < 2;
    gMsg.textContent = end ? t('g.' + end).replace('{d}', Math.round(tripKm(trip) - BEST.len).toLocaleString(root.lang === 'en' ? 'en-GB' : 'fr-FR')) : t(ask).replace('{n}', left);
    gMsg.classList.toggle('ask', !end);
    F.trip = { v: F.trip.v + 1, you: trip.slice(), best: end && end !== 'win' ? BEST.order : null, cities: CITIES };
    markAll();
  }
  // the same question with 40 cities: too many routes to try them all, so a random one is improved by moving one city at a
  // time, always the move that saves the most, until no move helps (relocation, as in my lab work at EHTP)
  const MANY = [['Casablanca', -7.62, 33.595], ['Rabat', -6.841, 34.022], ['Fès', -5.016, 34.035], ['Meknès', -5.532, 33.898], ['Tanger', -5.804, 35.769], ['Tétouan', -5.376, 35.57], ['Al Hoceïma', -3.931, 35.245], ['Nador', -2.937, 35.174], ['Oujda', -1.929, 34.678], ['Taza', -4.01, 34.23], ['Taourirt', -2.894, 34.413], ['Chefchaouen', -5.268, 35.169], ['Larache', -6.154, 35.195], ['Kénitra', -6.57, 34.265], ['Ouezzane', -5.582, 34.798], ['Azrou', -5.221, 33.434], ['Khénifra', -5.67, 32.936], ['Béni Mellal', -6.353, 32.334], ['Khouribga', -6.909, 32.886], ['Settat', -7.62, 33.002], ['El Jadida', -8.499, 33.243], ['Safi', -9.24, 32.299], ['Essaouira', -9.762, 31.512], ['Marrakech', -7.989, 31.626], ['Agadir', -9.584, 30.421], ['Taroudant', -8.878, 30.471], ['Berkane', -2.329, 34.927], ['Ouarzazate', -6.911, 30.92], ['Sefrou', -4.833, 33.825], ['Tinghir', -5.531, 31.521], ['Errachidia', -4.434, 31.929], ['Midelt', -4.74, 32.68], ['Missour', -3.993, 33.047], ['Bouarfa', -1.963, 32.533], ['Azilal', -6.571, 31.959], ['Chichaoua', -8.76, 31.546], ['Youssoufia', -8.532, 32.246], ['Guercif', -3.352, 34.226], ['Sidi Kacem', -5.711, 34.226], ['Boulemane', -4.73, 33.366]];
  const MANY_BEST = { order: [0, 1, 13, 12, 4, 5, 11, 14, 38, 3, 2, 28, 9, 37, 10, 6, 7, 26, 8, 33, 32, 39, 15, 16, 31, 30, 29, 17, 34, 27, 23, 35, 25, 24, 22, 21, 36, 20, 19, 18, 0], len: 0 }; // the shortest of all, proven once with an exact solver (HiGHS)
  const dist = MANY.map((a) => MANY.map((b) => km(a, b))), lenOf = (o) => o.reduce((x, c, i) => (i ? x + dist[o[i - 1]][c] : 0), 0);
  MANY_BEST.len = lenOf(MANY_BEST.order);
  function untangle() {
    const o = MANY.map((_, i) => i).slice(1);
    for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
    let tour = [0, ...o, 0]; const all = [tour];
    for (;;) {
      let gain = 1e-6, from = 0, to = 0;
      for (let i = 1; i < tour.length - 1; i++) {
        const a = tour[i - 1], c = tour[i], b = tour[i + 1], out = dist[a][c] + dist[c][b] - dist[a][b];
        for (let j = 0; j < tour.length - 1; j++) { if (j === i || j === i - 1) continue; const g = out - dist[tour[j]][c] - dist[c][tour[j + 1]] + dist[tour[j]][tour[j + 1]]; if (g > gain) { gain = g; from = i; to = j; } }
      }
      if (!from) return all;
      const c = tour[from]; tour = tour.slice(); tour.splice(from, 1); tour.splice(to < from ? to + 1 : to, 0, c); all.push(tour);
    }
  }
  let big = null, bigRun = 0, tries = []; // the length found at each try
  function startBig() {
    cancelAnimationFrame(bigRun);
    const all = untangle(), last = all.length - 1; let t0 = 0;
    const n = tries.length + 1, before = tries[n - 2], found = lenOf(all[last]), hold = n > 1 ? 2600 : 1600; tries.push(found);
    const end = found - MANY_BEST.len < 1 ? 'g.b3' : n === 1 ? 'g.b2' : Math.abs(found - before) < 1 ? 'g.b5' : 'g.b4';
    big = { tour: all[0], state: 'g.b0', done: false, n, before }; renderGame();
    const run = (now) => {
      if (!big) return;
      t0 = t0 || now; const x = still || cur !== 2 || F.simple ? 1 : Math.max(0, Math.min(1, (now - t0 - hold) / 7000)), i = Math.round(last * (1 - Math.pow(1 - x, 1.6)));
      if (x > 0 && (big.tour !== all[i] || x === 1)) { big = { tour: all[i], state: x === 1 ? end : 'g.b1', done: x === 1, n, before }; renderGame(); }
      if (x < 1) bigRun = requestAnimationFrame(run);
    };
    bigRun = requestAnimationFrame(run);
  }
  gBig.addEventListener('click', startBig);
  function renderBig() {
    game.classList.toggle('many', !!big); kmYouL.textContent = t(big ? 'g.route' : 'g.you'); gReset.textContent = t(big ? 'g.small' : 'g.reset');
    gBig.hidden = big ? !big.done : !end; gBig.textContent = t(big ? 'g.again' : 'g.big');
    kmYou.closest('.game-km').setAttribute('aria-live', big && !big.done ? 'off' : 'polite');
    if (!big) return false;
    const len = lenOf(big.tour), won = big.state === 'g.b3';
    kmYou.textContent = roundKm(len); kmBest.textContent = roundKm(MANY_BEST.len); document.getElementById('km-bestbox').hidden = !big.done || won;
    kmYou.parentElement.hidden = false; gSolve.hidden = true; gReset.hidden = false; pinsBox.classList.remove('wait');
    const say = (big.n > 1 ? t('g.try').replace('{n}', big.n) + ' ' : '') + t(big.state).replace('{x}', roundKm(len)).replace('{y}', big.before ? roundKm(big.before) : '').replace('{d}', Math.round(len - MANY_BEST.len).toLocaleString(root.lang === 'en' ? 'en-GB' : 'fr-FR'));
    if (gMsg.textContent !== say) gMsg.textContent = say; gMsg.classList.remove('ask');
    F.trip = { v: F.trip.v + 1, big: true, you: big.tour, best: big.done && !won ? MANY_BEST.order : null, cities: MANY };
    markAll(); return true;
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
  gReset.addEventListener('click', () => { big = null; tries = []; trip = [0]; end = note = ''; renderGame(); });

  // ---------------- pictures drawn from the numbers ----------------
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, at, up) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (up) up.appendChild(e); return e; };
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

  // fake websites: three small changes, and most of the pages are no longer found
  const fake = document.getElementById('fake'), fakeB = document.getElementById('fake-b'), fakeT = document.getElementById('fake-t');
  function renderFake() { const on = fake.classList.contains('hit'); fakeB.textContent = t(on ? 'w1c' : 'w1b'); fakeB.setAttribute('aria-pressed', String(on)); fakeT.innerHTML = t(on ? 'w1e' : 'w1d'); }
  fakeB.addEventListener('click', () => { fake.classList.toggle('hit'); renderFake(); markAll(); });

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

  // one hint at a time: first where to click, on the map until the mouse moves, then always beside the mouse; then, once, that the plane can be dragged
  const fly = document.getElementById('fly'), NEXT = { 0: CITIES[2], 1: CITIES[0] };
  let moves = 0, tipTimer = 0;
  const FREE = 'a, button, input, label, select, textarea, summary, details, [contenteditable], .nav, .deck, .loader, .gal, .club, .game, .mini, .layers';
  const CARD = '.chapter:not(.intro) > .panel'; // in the text frame people read: no gesture there changes the step, and no "click to fly" label
  F.pins.push({ el: fly, label: true, lon: CITIES[2][1], lat: CITIES[2][2], on: () => cur === 0 && !F.simple && !fly.mouse });
  function followMouse(el) { fly.follow = !(el && el.closest(FREE + ', ' + CARD)); fly.classList.toggle('follow', fly.follow); fly.classList.toggle('on', fly.follow); }
  function renderFly() {
    const c = NEXT[cur]; if (c) fly.textContent = t(touchy ? 'fly.touch' : 'fly.mouse').replace('{city}', t('to' + cur));
    if (fly.mouse && cur < 2) followMouse(document.elementFromPoint(fly.mx, fly.my)); // a new card may have arrived under a mouse that does not move
    if (cur > 1 || (cur === 1 && !fly.follow)) fly.classList.remove('on');
  }
  addEventListener('nolayers', () => { if (!F.simple) computeFrame(); markAll(); });
  addEventListener('pointermove', (e) => {
    const el = e.target instanceof Element ? e.target : null;
    if (e.pointerType !== 'mouse') { fly.mouse = false; return; }
    if (F.simple || cur > 1 || drag || (el && el.closest('.loader'))) return;
    fly.mouse = true; // from now on the label never goes back to the map: beside the mouse, or hidden where a click does something else
    fly.mx = e.clientX; fly.my = e.clientY; followMouse(el);
    const w = fly.offsetWidth; fly.style.transform = `translate(${Math.min(innerWidth - w - 12, e.clientX + 18)}px, ${Math.min(innerHeight - 56, e.clientY + 18)}px)`;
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
    F.free = { x0, x1, y0, y1 };
    const fit = Math.min((x1 - x0) / 1.6, y1 - y0);
    if (cur === 1) { F.frame = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, dH: Math.min(h * 1.1, fit * (wide ? 1.38 : 1.55)) }; return; } // Fès: the mountains fill the free part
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
    if (i > 2) root.classList.add('near'); // the pictures of the projects are downloaded only now
    if (phone.matches) reads.forEach((x) => { if (x.open && !chapters[i].contains(x)) x.open = false; });
    chapters.forEach((c, n) => {
      const on = n === i;
      c.style.setProperty('--in-delay', `${Math.round(d * 0.5)}ms`);
      if (on && !c.classList.contains('on')) c.querySelectorAll('.scroll').forEach((p) => { p.scrollTop = 0; });
      c.classList.toggle('on', on); c.inert = !on;
    });
    computeFrame(); renderDeck(); renderFly(); markAll(); if (i === 1) playDemo(d + 500);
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
  prevBtn.addEventListener('click', () => go(cur - 1));
  nextBtn.addEventListener('click', () => go(cur === N - 1 ? 0 : cur + 1));
  document.querySelectorAll('a[href^="#c"]').forEach((a) => a.addEventListener('click', (e) => {
    const m = a.getAttribute('href').match(/^#c(\d)$/); if (!m) return;
    e.preventDefault();
    if (F.simple && a.id === 'start') { setSimple(false); go(1); return; }
    go(+m[1], { focus: !a.closest('.deck') });
  }));

  const nearPin = (e) => pins.some((b) => { const r = b.getBoundingClientRect(); return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < (touchy ? 36 : 60); }); // on a phone the cities are close together: leave some empty sea and land
  // a click or tap anywhere that is not a control moves the tour on (selecting text does not)
  // Safari on iPhone sends no click for a touch on something that is not a control: there, "touchend" below calls onward()
  addEventListener('click', (e) => { if (e.button === 0 && !e.defaultPrevented) onward(e); });
  function onward(e) {
    if (F.simple || !(e.target instanceof Element) || e.target.closest(FREE + ', ' + CARD)) return false;
    if (cur === 2 && !end && !big && (trip.length > 1 || nearPin(e))) return false; // a tap that just misses a city is not a "next"
    if (String(getSelection() || '').length) return false;
    if (cur === 3 && !F.fixed) { fixBtn.click(); return true; } // the first tap here does what the text says
    if (cur === N - 1) return false; // on the last step, only the button starts again
    go(cur + 1); return true;
  }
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
    const k = e.key, onCtl = e.target.closest('button, a, summary');
    const down = k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !onCtl && !e.shiftKey), up = k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && !onCtl && e.shiftKey);
    if ((down || up) && chapters[cur].querySelector('details.read[open]')) { // "Read more" is open: these keys scroll the text; only left and right change the step
      const sc = chapters[cur].querySelector('.scroll'); e.preventDefault(); sc.scrollTop += (up ? -1 : 1) * (k.startsWith('Arrow') ? 60 : sc.clientHeight * 0.8); return;
    }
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
    if (e.target.closest(CARD)) { gest.used = gest.card = true; if (!inside && !e.target.closest('.scroll')) sc.scrollTop += px; return; }
    if (inside || (!gest.used || gest.card) && canScroll(sc, dir)) { gest.used = gest.card = true; if (!inside) sc.scrollTop += px; return; }
    if (gest.used) return;
    gest.acc += px;
    if (Math.abs(gest.acc) > 40) { gest.used = true; go(cur + Math.sign(gest.acc)); }
  }, { passive: true });
  let touch = null;
  addEventListener('touchstart', (e) => {
    if (F.simple || e.touches.length > 1) { touch = null; return; }
    const p = e.touches[0];
    touch = { x: p.clientX, y: p.clientY, t: performance.now(), down: canScroll(e.target, 1), up: canScroll(e.target, -1), ctl: !!e.target.closest('.deck, .nav, input, .slide'), card: !!e.target.closest(CARD) };
  }, { passive: true });
  addEventListener('touchend', (e) => {
    if (!touch || touch.ctl) return;
    const p = e.changedTouches[0], dx = touch.x - p.clientX, dy = touch.y - p.clientY, dt = performance.now() - touch.t;
    const s = touch; touch = null;
    if (dt > 900) return;
    if (Math.hypot(dx, dy) < 12) { if (onward({ target: e.target, clientX: p.clientX, clientY: p.clientY }) && e.cancelable) e.preventDefault(); return; } // no second, late click on the new card
    if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx)) { if (!s.card && (dy > 0 ? !s.down : !s.up)) go(cur + Math.sign(dy)); }
    else if (Math.abs(dx) > 60) go(cur + Math.sign(dx));
  }, { passive: false });
  // a card's text scrolls in its own area; when there is more below, a fade and a "More" button under it
  document.querySelectorAll('.chapter > .panel').forEach((p) => {
    const sc = document.createElement('div'); sc.className = 'scroll';
    while (p.firstChild) sc.appendChild(p.firstChild);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'more-btn';
    b.innerHTML = '<span data-i18n="more">Voir la suite</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>';
    b.addEventListener('click', () => sc.scrollBy({ top: sc.clientHeight * 0.7, behavior: still ? 'auto' : 'smooth' }));
    p.append(sc, b);
  });
  const markMore = (sc) => { sc.parentElement.classList.remove('has-more'); /* measured without the button, which takes room itself */ const m = !F.simple && sc.scrollTop + sc.clientHeight < sc.scrollHeight - 4; sc.classList.toggle('more', m); sc.parentElement.classList.toggle('has-more', m); };
  const markAll = () => document.querySelectorAll('.scroll').forEach(markMore);
  document.addEventListener('scroll', (e) => { if (e.target instanceof Element && e.target.matches('.scroll')) markMore(e.target); }, { capture: true, passive: true });
  addEventListener('resize', () => { routeW = 0; setPlane(F.simple ? cur : F.k); if (!F.simple) computeFrame(); markAll(); });
  // On a phone the card stays short, so that the picture and the text are seen together: what is not needed to understand
  // the picture waits behind "Read more", with the rest of the text.
  const phone = matchMedia('(max-width: 40rem), (max-height: 540px)');
  const deep = [...document.querySelectorAll('#c1 .scroll > .short, #c1 .when, #c2 .when, #c3 .when, .years, #c2 .scroll > .short, #orbit, #mini')].map((el) => { const home = document.createComment(''); el.before(home); return { el, home, box: el.closest('.chapter').querySelector('details.read') }; });
  const arrange = () => { const on = phone.matches && !F.simple; if (on) deep.slice().reverse().forEach(({ el, box }) => box.querySelector('summary').after(el)); else deep.forEach(({ el, home }) => home.after(el)); };
  phone.addEventListener('change', () => { arrange(); if (!F.simple) computeFrame(); markAll(); });
  // the card grows and shrinks with its text: the scene is centred again in the room left
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!F.simple) computeFrame(); }); document.querySelectorAll('.chapter > .panel').forEach((p) => ro.observe(p)); }
  // "Read more": the text opens under the picture
  const reads = [...document.querySelectorAll('details.read')];
  reads.forEach((d) => d.addEventListener('toggle', () => { if (F.simple) return; if (d.open) root.classList.add('has-read'); d.closest('.panel').classList.toggle('reading', d.open); computeFrame(); markAll();
    if (phone.matches) { if (d.open) { const sc = d.closest('.scroll'); sc.scrollTo({ top: sc.scrollTop + d.getBoundingClientRect().top - sc.getBoundingClientRect().top, behavior: still ? 'auto' : 'smooth' }); } else d.closest('.scroll').scrollTop = 0; }
    else if (d.open) d.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }); }));

  // ---------------- simple version, pause ----------------
  const simpleBtn = document.getElementById('simple'), pauseBtn = document.getElementById('pause');
  function renderTools() {
    simpleBtn.innerHTML = F.simple ? t('simple.off') : `<span class="tl">${t('simple')}</span><span class="ts">${t('simple.s')}</span>`; simpleBtn.setAttribute('aria-pressed', String(F.simple));
    pauseBtn.textContent = t(F.paused ? 'pause.off' : 'pause'); pauseBtn.setAttribute('aria-pressed', String(F.paused));
  }
  function setSimple(on, keep = true) {
    F.simple = on; if (!on) loadWorld(); arrange();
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
  setLang(initial);
  if (root.classList.contains('simple')) { F.simple = true; arrange(); reads.forEach((d) => { d.open = true; }); renderTools(); renderDeck(); if (m) requestAnimationFrame(() => chapters[cur].scrollIntoView()); }
  else { arrange(); go(cur, { instant: true }); loadWorld(); }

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
