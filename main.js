// Language switch, smooth scroll, flight progress and the instrument controls. The 3D scene (world.js) reads window.FLIGHT.
(() => {
  'use strict';
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const F = (window.FLIGHT = { k: 0, view: 'error', fixed: false, hour: 0 });

  // ---------------- FR / EN ----------------
  const FR = Object.assign({}, window.I18N_FR_EXTRA);
  document.querySelectorAll('[data-i18n]').forEach((el) => { FR[el.dataset.i18n] = el.innerHTML; });
  const t = (key) => (root.lang === 'en' ? window.I18N_EN : FR)[key];
  const nf = (x, d = 2, sign = false) => (sign && x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toLocaleString(root.lang === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  function setLang(l) {
    root.lang = l;
    document.querySelectorAll('[data-i18n]').forEach((el) => { const v = t(el.dataset.i18n); if (v != null) el.innerHTML = v; });
    const meta = window.I18N_META[l];
    document.title = meta.title;
    document.querySelector('meta[name="description"]').setAttribute('content', meta.desc);
    document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === l)));
    try { localStorage.setItem('lang', l); } catch (e) {}
    renderInstrument();
    measure();
  }
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));

  // ---------------- the instrument ----------------
  const D = window.DGM, hourInput = document.getElementById('hour'), hourOut = document.getElementById('hour-v');
  const fixBtn = document.getElementById('fix'), readout = document.getElementById('readout');
  function renderInstrument() {
    const M = D.models;
    document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === F.view)));
    document.querySelectorAll('.view').forEach((v) => { v.hidden = v.dataset.for !== F.view; });
    fixBtn.textContent = F.fixed ? t('c3.unfix') : t('c3.fix');
    fixBtn.setAttribute('aria-pressed', String(F.fixed));
    const hh = String(D.hours[F.hour]).padStart(2, '0') + ' h';
    hourOut.textContent = hh;
    const en = root.lang === 'en';
    if (F.view === 'error') {
      const byRaw = [...M].sort((a, b) => a.raw - b.raw);
      if (!F.fixed) {
        readout.textContent = en
          ? `Raw error: from ${nf(byRaw[0].raw)} °C (${byRaw[0].name}) to ${nf(byRaw.at(-1).raw)} °C (${byRaw.at(-1).name}).`
          : `Erreur brute : de ${nf(byRaw[0].raw)} °C (${byRaw[0].name}) à ${nf(byRaw.at(-1).raw)} °C (${byRaw.at(-1).name}).`;
      } else {
        const a = M.find((m) => m.id === 'aifs'), gains = M.map((m) => m.gain);
        readout.textContent = en
          ? `After correction: AIFS goes from ${nf(a.raw)} to ${nf(a.fixed)} °C. Every model improves, by ${nf(Math.min(...gains), 1)} to ${nf(Math.max(...gains), 1)}%.`
          : `Après correction : AIFS passe de ${nf(a.raw)} à ${nf(a.fixed)} °C. Tous les modèles s’améliorent, de ${nf(Math.min(...gains), 1)} à ${nf(Math.max(...gains), 1)} %.`;
      }
    } else {
      const big = M.filter((m) => Math.abs(m.bias[F.hour]) >= 1.5).sort((a, b) => Math.abs(b.bias[F.hour]) - Math.abs(a.bias[F.hour]));
      const list = big.map((m) => `${m.name} ${nf(m.bias[F.hour], 1, true)} °C`).join(', ');
      const rest = M.length - big.length;
      readout.textContent = en
        ? `At ${hh}: ${list || 'no model above 1.5 °C'}${big.length ? `; the other ${rest} stay within 1.5 °C.` : '.'}`
        : `À ${hh} : ${list || 'aucun modèle au-delà de 1,5 °C'}${big.length ? ` ; les ${rest} autres restent à moins de 1,5 °C.` : '.'}`;
    }
  }
  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { F.view = b.dataset.view; renderInstrument(); }));
  fixBtn.addEventListener('click', () => { F.fixed = !F.fixed; renderInstrument(); });
  hourInput.addEventListener('input', () => { F.hour = +hourInput.value; renderInstrument(); });

  // ---------------- flight progress ----------------
  const chapters = [...document.querySelectorAll('.chapter')];
  const routeLinks = [...document.querySelectorAll('.route a')];
  let tops = [];
  function measure() { tops = chapters.map((c) => c.offsetTop).concat(document.documentElement.scrollHeight); }
  function progress(y) {
    const mid = y + innerHeight * 0.35;
    let i = 0;
    while (i < chapters.length - 1 && mid >= tops[i + 1]) i++;
    const f = Math.min(1, Math.max(0, (mid - tops[i]) / (tops[i + 1] - tops[i])));
    F.k = Math.min(chapters.length - 1, i + f);
    const cur = Math.round(F.k - 0.3 < 0 ? 0 : Math.min(chapters.length - 1, Math.floor(F.k + 0.3)));
    routeLinks.forEach((a, n) => (n === cur ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
  }
  addEventListener('resize', measure);
  if (window.ResizeObserver) new ResizeObserver(measure).observe(document.querySelector('main'));
  addEventListener('load', measure);

  let lenis = null;
  if (window.Lenis && !still) {
    lenis = new Lenis({ duration: 1.3, easing: (x) => 1 - Math.pow(1 - x, 4) });
    lenis.on('scroll', ({ scroll }) => progress(scroll));
    const raf = (time) => { lenis.raf(time); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  } else {
    addEventListener('scroll', () => progress(scrollY), { passive: true });
  }
  document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const target = document.querySelector(a.getAttribute('href'));
    if (!target) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(target, { duration: 2.2 }); else target.scrollIntoView();
    history.replaceState(null, '', a.getAttribute('href'));
  }));

  // ---------------- start ----------------
  let initial = new URLSearchParams(location.search).get('lang');
  if (!initial) { try { initial = localStorage.getItem('lang'); } catch (e) {} }
  if (!initial && /^en\b/i.test(navigator.language || '')) initial = 'en';
  measure();
  if (initial === 'en') setLang('en'); else renderInstrument();
  progress(scrollY);

  // the hero title rises once the map is ready (world.js fires 'worldready'; a timeout covers no-WebGL)
  const rise = () => {
    if (still || rise.done) return; rise.done = true;
    document.querySelectorAll('.hero-title .line > span').forEach((s, i) =>
      s.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }], { duration: 1400, delay: 150 + i * 120, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' }));
    document.querySelectorAll('.hero-lead, .hint').forEach((s, i) =>
      s.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 1100, delay: 700 + i * 120, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' }));
  };
  addEventListener('worldready', rise);
  setTimeout(rise, 4000);
})();
