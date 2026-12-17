// Step-by-step tour: one chapter per screen, moved by buttons, arrow keys, the step list, one wheel turn or one swipe.
// The 3D scene (world.js) reads window.FLIGHT: k (0 to 6) for the camera, frame for where on screen the scene is centred.
(() => {
  'use strict';
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const F = (window.FLIGHT = { k: 0, view: 'error', fixed: false, hour: 0, paused: false, simple: false, frame: null, guess: null, said: null });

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
    renderInstrument(); renderTools(); renderDeck();
  }
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang, true)));

  // ---------------- the instrument ----------------
  const D = window.DGM, hourInput = document.getElementById('hour'), hourOut = document.getElementById('hour-v');
  const fixBtn = document.getElementById('fix'), readout = document.getElementById('readout'), mini = document.getElementById('mini'), guessBox = document.getElementById('guess');
  function renderInstrument() {
    const M = D.models;
    document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === F.view)));
    document.querySelectorAll('.view').forEach((v) => { v.hidden = v.dataset.for !== F.view; });
    guessBox.hidden = F.guess !== null; fixBtn.hidden = F.guess === null;
    fixBtn.textContent = F.fixed ? t('c3.unfix') : t('c3.fix');
    fixBtn.setAttribute('aria-pressed', String(F.fixed));
    const hh = String(D.hours[F.hour]).padStart(2, '0') + ' h';
    hourOut.textContent = hh;
    const en = root.lang === 'en';
    if (F.view === 'error') {
      const byRaw = [...M].sort((a, b) => a.raw - b.raw);
      if (!F.fixed) {
        readout.textContent = en
          ? `Average error before correction: from ${nf(byRaw[0].raw)} °C (${byRaw[0].name}) to ${nf(byRaw.at(-1).raw)} °C (${byRaw.at(-1).name}).`
          : `Erreur moyenne avant correction : de ${nf(byRaw[0].raw)} °C (${byRaw[0].name}) à ${nf(byRaw.at(-1).raw)} °C (${byRaw.at(-1).name}).`;
      } else if (F.said) {
        const g = M.map((m) => m.gain), avg = Math.round(g.reduce((x, y) => x + y, 0) / g.length);
        readout.textContent = `${t(F.said)}${root.lang === 'en' ? '' : '\u202f'}: ` + t('g.res').replace('{avg}', avg).replace('{min}', Math.round(Math.min(...g))).replace('{max}', Math.round(Math.max(...g)));
      } else {
        const a = M.find((m) => m.id === 'aifs'), gains = M.map((m) => m.gain);
        readout.textContent = en
          ? `After correction: AIFS goes from ${nf(a.raw)} to ${nf(a.fixed)} °C. Every model gets better, by ${nf(Math.min(...gains), 0)} to ${nf(Math.max(...gains), 0)} %.`
          : `Après correction : AIFS passe de ${nf(a.raw)} à ${nf(a.fixed)} °C. Tous les modèles s’améliorent, de ${nf(Math.min(...gains), 0)} à ${nf(Math.max(...gains), 0)} %.`;
      }
    } else {
      const big = M.filter((m) => Math.abs(m.bias[F.hour]) >= 1.5).sort((a, b) => Math.abs(b.bias[F.hour]) - Math.abs(a.bias[F.hour]));
      const list = big.map((m) => `${m.name} ${nf(m.bias[F.hour], 1, true)} °C`).join(', ');
      const rest = M.length - big.length;
      readout.textContent = en
        ? `At ${hh}: ${list || 'no model is off by more than 1.5 °C'}${big.length ? `; the other ${rest} stay within 1.5 °C.` : '.'}`
        : `À ${hh}\u202f: ${list || 'aucun modèle ne se trompe de plus de 1,5 °C'}${big.length ? `\u202f; les ${rest} autres restent à moins de 1,5 °C.` : '.'}`;
    }
    const vals = M.map((m) => (F.view === 'error' ? (F.fixed ? m.fixed : m.raw) : m.bias[F.hour]));
    const top = F.view === 'error' ? Math.max(...M.map((m) => m.raw)) : Math.max(...M.map((m) => Math.max(...m.bias.map(Math.abs))));
    mini.className = 'mini ' + (F.view === 'error' ? 'mini-err' : 'mini-bias');
    mini.innerHTML = M.map((m, i) => {
      const v = vals[i], cls = F.view === 'error' ? (F.fixed ? 'cold' : 'warm') : v >= 0 ? 'warm' : 'blue';
      const txt = Math.abs(v) < 0.05 ? nf(0, F.view === 'error' ? 2 : 1) : nf(v, F.view === 'error' ? 2 : 1, F.view !== 'error');
      return `<li><span class="mn">${m.name}</span><span class="mb"><i class="${cls}${v < 0 ? ' neg' : ''}" style="--v:${(Math.abs(v) / top).toFixed(3)}"></i></span><span class="mv num">${txt} °C</span></li>`;
    }).join('');
  }
  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { F.view = b.dataset.view; renderInstrument(); }));
  fixBtn.addEventListener('click', () => { F.fixed = !F.fixed; F.said = null; renderInstrument(); });
  // guess first: the closest choice to the average gain is right
  guessBox.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => {
    const g = +b.dataset.g;
    if (g) {
      const gains = D.models.map((m) => m.gain), avg = gains.reduce((x, y) => x + y, 0) / gains.length;
      const best = [5, 25, 70].reduce((a, c) => (Math.abs(c - avg) < Math.abs(a - avg) ? c : a));
      F.said = g === best ? 'g.ok' : 'g.no'; F.fixed = true;
    }
    F.guess = g; renderInstrument(); fixBtn.focus({ preventScroll: true });
  }));
  hourInput.addEventListener('input', () => { F.hour = +hourInput.value; renderInstrument(); });

  // ---------------- questions that reveal a detail ----------------
  const peeks = [...document.querySelectorAll('.peek')];
  peeks.forEach((b) => b.addEventListener('click', () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    peeks.forEach((o) => { o.setAttribute('aria-expanded', 'false'); document.getElementById(o.getAttribute('aria-controls')).hidden = true; });
    if (open) { b.setAttribute('aria-expanded', 'true'); const pk = document.getElementById(b.getAttribute('aria-controls')); pk.hidden = false; pk.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }); }
    markAll();
  }));
  const qs = [...document.querySelectorAll('.q')], allBtn = document.getElementById('reveal-all');
  function reveal(b) {
    if (b.getAttribute('aria-expanded') === 'true') return;
    b.setAttribute('aria-expanded', 'true');
    const el = b.querySelector('.q-n'), n = +b.dataset.n;
    if (!still) { const t0 = performance.now(), run = (now) => { const x = Math.min(1, (now - t0) / 800); el.textContent = Math.round(n * (1 - Math.pow(1 - x, 3))); if (x < 1) requestAnimationFrame(run); }; requestAnimationFrame(run); }
    allBtn.hidden = qs.every((q) => q.getAttribute('aria-expanded') === 'true');
  }
  qs.forEach((b) => b.addEventListener('click', () => reveal(b)));
  allBtn.addEventListener('click', () => { qs.forEach(reveal); });

  // ---------------- the tour ----------------
  const chapters = [...document.querySelectorAll('.chapter')], N = chapters.length;
  const stepLinks = [...document.querySelectorAll('.steps a')];
  const prevBtn = document.getElementById('prev'), nextBtn = document.getElementById('next');
  const pos = document.getElementById('pos'), bar = document.getElementById('bar'), deck = document.querySelector('.deck');
  chapters.forEach((c) => { const h = c.querySelector('h1, h2'); if (h) h.tabIndex = -1; });
  let cur = 0, anim = 0;

  function renderDeck() {
    stepLinks.forEach((a, n) => (n === cur ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
    prevBtn.disabled = cur === 0; nextBtn.querySelector('span').textContent = t(cur === N - 1 ? 'restart' : 'next');
    pos.textContent = t('pos').replace('{n}', cur + 1).replace('{total}', N).replace('{name}', stepLinks[cur].textContent);
    bar.style.transform = `scaleX(${cur / (N - 1)})`;
  }

  // where the scene should be centred: the screen area the text leaves free
  function computeFrame() {
    const w = innerWidth, h = innerHeight, c = chapters[cur];
    const nav = document.querySelector('.nav').getBoundingClientRect().bottom;
    const r = (c.querySelector('.stack') || c.querySelector('.panel')).getBoundingClientRect();
    const wide = w / h >= 1.05, hero = c.matches('.intro, .outro');
    let x0 = 0, x1 = w, y0 = nav, y1 = deck.getBoundingClientRect().top - 8;
    if (wide && hero) x0 = w * 0.45;
    else if (wide) x0 = Math.min(w * 0.7, r.right + 16);
    else y1 = Math.max(y0 + 120, r.top - 8);
    const fit = Math.min((x1 - x0) / 1.6, y1 - y0);
    F.frame = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, dH: Math.min(h * 1.05, fit * (wide ? 1.35 : 1.6)) };
  }

  function tween(a, b) {
    cancelAnimationFrame(anim);
    if (still || a === b) { F.k = b; return 0; }
    const d = Math.min(3200, 1300 + 450 * Math.abs(b - a)), t0 = performance.now();
    const run = (now) => {
      const x = Math.min(1, (now - t0) / d), e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      F.k = a + (b - a) * e;
      if (x < 1) anim = requestAnimationFrame(run);
    };
    anim = requestAnimationFrame(run);
    return d;
  }

  function go(i, opt = {}) {
    i = Math.max(0, Math.min(N - 1, i));
    if (i > 0) root.classList.add('moved');
    cur = i;
    if (F.simple) { chapters[i].scrollIntoView({ behavior: still ? 'auto' : 'smooth' }); renderDeck(); return; }
    const d = opt.instant ? (cancelAnimationFrame(anim), F.k = i, 0) : tween(F.k, i);
    chapters.forEach((c, n) => {
      const on = n === i;
      c.style.setProperty('--in-delay', `${Math.round(d * 0.5)}ms`);
      c.classList.toggle('on', on); c.inert = !on;
      if (on) c.querySelectorAll('.scroll, .panel-hero').forEach((p) => { p.scrollTop = 0; });
    });
    computeFrame(); renderDeck(); markAll();
    if (i === 1 && !go.counted && !still) { go.counted = true; setTimeout(countdown, Math.round(d * 0.5) + 300); }
    history.replaceState(null, '', i ? `#c${i}` : location.pathname + location.search);
    if (opt.focus) chapters[i].querySelector('h1, h2')?.focus({ preventScroll: true });
  }
  function countdown() {
    const el = document.querySelector('[data-i18n="c1.rank"]'), of = root.lang === 'en' ? ' of 386' : ' sur 386', t0 = performance.now();
    const run = (now) => { const x = Math.min(1, (now - t0) / 1600), n = Math.max(1, Math.round(386 - 385 * (1 - Math.pow(1 - x, 3))));
      if (x < 1) { el.textContent = n + of; requestAnimationFrame(run); } else el.innerHTML = t('c1.rank'); };
    requestAnimationFrame(run);
  }
  prevBtn.addEventListener('click', () => go(cur - 1));
  nextBtn.addEventListener('click', () => go(cur === N - 1 ? 0 : cur + 1));
  document.querySelectorAll('a[href^="#c"]').forEach((a) => a.addEventListener('click', (e) => {
    const m = a.getAttribute('href').match(/^#c(\d)$/); if (!m) return;
    e.preventDefault();
    if (F.simple && a.id === 'start') { setSimple(false); go(1); return; }
    go(+m[1], { focus: !a.closest('.deck') });
  }));

  // a click or tap anywhere that is not a control moves the tour on (selecting text does not)
  addEventListener('click', (e) => {
    if (F.simple || e.button !== 0 || e.defaultPrevented) return;
    if (e.target.closest('a, button, input, label, select, textarea, summary, [contenteditable], .nav, .deck, .loader, .instrument, .pk, .quiz')) return;
    if (String(getSelection() || '').length) return;
    go(cur === N - 1 ? 0 : cur + 1);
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
  let acc = 0, lock = 0, accT = 0;
  addEventListener('wheel', (e) => {
    if (F.simple || e.ctrlKey) return;
    const dir = Math.sign(e.deltaY); if (!dir || canScroll(e.target, dir)) return;
    const now = performance.now();
    if (now < lock) { lock = Math.max(lock, now + 300); return; }
    if (now - accT > 250) acc = 0; accT = now; acc += e.deltaY;
    if (Math.abs(acc) > 40) { go(cur + Math.sign(acc)); acc = 0; lock = now + 900; }
  }, { passive: true });
  let touch = null;
  addEventListener('touchstart', (e) => {
    if (F.simple || e.touches.length > 1) { touch = null; return; }
    const p = e.touches[0];
    touch = { x: p.clientX, y: p.clientY, t: performance.now(), down: canScroll(e.target, 1), up: canScroll(e.target, -1), ctl: !!e.target.closest('input') };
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
  document.querySelectorAll('.chapter > .panel, .stack').forEach((p) => {
    const sc = document.createElement('div'); sc.className = 'scroll';
    while (p.firstChild) sc.appendChild(p.firstChild);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'more-btn';
    b.innerHTML = '<span data-i18n="more">Suite</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>';
    b.addEventListener('click', () => sc.scrollBy({ top: sc.clientHeight * 0.7, behavior: still ? 'auto' : 'smooth' }));
    p.append(sc, b);
  });
  const markMore = (sc) => { const m = !F.simple && sc.scrollTop + sc.clientHeight < sc.scrollHeight - 4; sc.classList.toggle('more', m); sc.parentElement.classList.toggle('has-more', m); };
  const markAll = () => document.querySelectorAll('.scroll').forEach(markMore);
  document.addEventListener('scroll', (e) => { if (e.target instanceof Element && e.target.matches('.scroll')) markMore(e.target); }, { capture: true, passive: true });
  addEventListener('resize', () => { if (!F.simple) computeFrame(); markAll(); });

  // ---------------- simple version, pause ----------------
  const simpleBtn = document.getElementById('simple'), pauseBtn = document.getElementById('pause');
  function renderTools() {
    simpleBtn.innerHTML = F.simple ? t('simple.off') : `<span class="tl">${t('simple')}</span><span class="ts">${t('simple.s')}</span>`; simpleBtn.setAttribute('aria-pressed', String(F.simple));
    pauseBtn.textContent = t(F.paused ? 'pause.off' : 'pause'); pauseBtn.setAttribute('aria-pressed', String(F.paused));
  }
  function setSimple(on, keep = true) {
    F.simple = on;
    root.classList.toggle('simple', on); root.classList.toggle('tour', !on);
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
  pauseBtn.addEventListener('click', () => { F.paused = !F.paused; renderTools(); });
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
  if (initial === 'en') setLang('en'); else { renderInstrument(); renderTools(); }
  const m = location.hash.match(/^#c(\d)$/);
  cur = m ? Math.min(N - 1, +m[1]) : 0;
  if (root.classList.contains('simple')) { F.simple = true; renderTools(); renderDeck(); if (m) requestAnimationFrame(() => chapters[cur].scrollIntoView()); }
  else go(cur, { instant: true });

  // the hero rises once the map is ready (world.js fires 'worldready'; a timeout covers no-WebGL)
  const rise = () => {
    if (still || rise.done) return; rise.done = true;
    if (!F.simple) computeFrame();
    document.querySelectorAll('.hero-title .line > span').forEach((s, i) =>
      s.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }], { duration: 1400, delay: 150 + i * 120, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' }));
    document.querySelectorAll('.intro .hero-lead, .hero-actions, .hint').forEach((s, i) =>
      s.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 1100, delay: 700 + i * 120, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' }));
  };
  addEventListener('worldready', rise);
  setTimeout(rise, 4000);
})();
