// Language switch, smooth scroll and the scroll choreography. Everything is readable without this file.
(() => {
  'use strict';
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------- FR / EN ----------------
  const FR = {};
  document.querySelectorAll('[data-i18n]').forEach((el) => { FR[el.dataset.i18n] = el.innerHTML; });
  const loc = () => (root.lang === 'en' ? 'en-GB' : 'fr-FR');
  function formatNum(el, v = +el.dataset.value) {
    const d = +el.dataset.dec || 0;
    let s = Math.abs(v).toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });
    if (root.lang === 'fr') s = s.replace(/ /g, ' ');
    const sign = v < 0 ? '−' : (el.dataset.sign || '');
    let unit = el.dataset.unit || '';
    if (root.lang === 'en' && unit === ' %') unit = '%';
    el.textContent = sign + s + unit;
  }
  function setLang(l) {
    root.lang = l;
    const dict = l === 'en' ? window.I18N_EN : FR;
    document.querySelectorAll('[data-i18n]').forEach((el) => { const v = dict[el.dataset.i18n]; if (v != null) el.innerHTML = v; });
    document.querySelectorAll('[data-value]').forEach((el) => formatNum(el));
    const meta = window.I18N_META[l];
    document.title = meta.title;
    document.querySelector('meta[name="description"]').setAttribute('content', meta.desc);
    document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === l)));
    try { localStorage.setItem('lang', l); } catch (e) {}
    document.dispatchEvent(new Event('langchange'));
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
  let initial = new URLSearchParams(location.search).get('lang');
  if (!initial) { try { initial = localStorage.getItem('lang'); } catch (e) {} }
  if (!initial && !/^fr\b/i.test(navigator.language || '') && /^en\b/i.test(navigator.language || '')) initial = 'en';
  if (initial === 'en') setLang('en');

  // ---------------- nav ----------------
  const nav = document.querySelector('.nav');
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const gsap = window.gsap, ST = window.ScrollTrigger;
  if (!gsap || !ST || still) return; // static page: everything already visible
  gsap.registerPlugin(ST);

  // ---------------- smooth scroll ----------------
  let lenis = null;
  if (window.Lenis) {
    lenis = new Lenis({ duration: 1.15, easing: (t) => 1 - Math.pow(1 - t, 4) });
    lenis.on('scroll', ST.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
      const target = document.querySelector(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target, { offset: a.getAttribute('href') === '#top' ? 0 : -64 });
      history.replaceState(null, '', a.getAttribute('href'));
    }));
  }

  // ---------------- hero entrance ----------------
  const intro = gsap.timeline({ defaults: { ease: 'expo.out' } });
  intro.from('.hero-title .line > span', { yPercent: 110, duration: 1.4, stagger: 0.12, delay: 0.15 })
       .from('.hero-lead, .hero-actions', { y: 24, opacity: 0, duration: 1.1, stagger: 0.08 }, '-=0.9')
       .from('.nav-row', { y: -16, opacity: 0, duration: 1 }, '-=1')
       .from('.hero-hint', { opacity: 0, duration: 1.2 }, '-=0.4');
  // the hero text drifts up and fades as the field takes the screen
  gsap.to('.hero-inner', { yPercent: -18, opacity: 0.15, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

  // ---------------- section titles: rise from under a mask ----------------
  document.querySelectorAll('.section-title, .contact-title').forEach((h) => {
    gsap.from(h, { y: 48, opacity: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: h, start: 'top 85%' } });
  });

  // ---------------- DGM: four frames pinned to the scroll ----------------
  const frames = gsap.utils.toArray('.frame');
  const ticks = gsap.utils.toArray('.ticks li');
  const counter = document.querySelector('.frame [data-count]');
  const tl = gsap.timeline({
    scrollTrigger: { trigger: '.dgm', start: 'top top', end: '+=' + frames.length * 90 + '%', pin: true, scrub: 0.8, anticipatePin: 1 },
  });
  const num = { v: 0 };
  tl.set(ticks[0], { '--fill': 0 })
    .to(num, { v: 261082, duration: 1, ease: 'power2.out', onUpdate: () => formatNum(counter, Math.round(num.v)) }, 0)
    .to(ticks[0], { '--fill': 1, duration: 1, ease: 'none' }, 0);
  frames.forEach((fr, i) => {
    if (i === 0) return;
    const at = i * 1.4;
    tl.to(frames[i - 1], { autoAlpha: 0, y: -40, duration: 0.4, ease: 'power2.in' }, at)
      .fromTo(fr, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power2.out' }, at + 0.3)
      .to(ticks[i], { '--fill': 1, duration: 1, ease: 'none' }, at + 0.3);
    fr.querySelectorAll('[data-scale]').forEach((bar, k) => {
      tl.fromTo(bar, { scaleX: 0 }, { scaleX: +bar.dataset.scale, duration: 0.7, ease: 'power3.out' }, at + 0.45 + k * 0.15);
    });
  });
  tl.to({}, { duration: 0.6 });

  // ---------------- path: the trajectory draws itself ----------------
  const line = document.querySelector('.traj-line path');
  if (line) {
    const len = line.getTotalLength();
    gsap.set(line, { strokeDasharray: len, strokeDashoffset: len });
    gsap.to(line, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '.trajectory', start: 'top 70%', end: 'bottom 60%', scrub: true } });
    gsap.utils.toArray('.steps li').forEach((li) => {
      gsap.from(li, { x: 32, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: li, start: 'top 80%' } });
    });
  }

  // ---------------- club: numbers count up once ----------------
  document.querySelectorAll('.facts dd[data-count]').forEach((dd) => {
    const end = parseInt(dd.textContent, 10), o = { v: 0 };
    gsap.to(o, { v: end, duration: 1.6, ease: 'power3.out', scrollTrigger: { trigger: dd, start: 'top 85%' }, onUpdate: () => { dd.textContent = Math.round(o.v); } });
  });

  // ---------------- work rows: a short cascade ----------------
  gsap.from('.index .row', { y: 24, opacity: 0, duration: 0.9, ease: 'expo.out', stagger: 0.07, scrollTrigger: { trigger: '.index', start: 'top 80%' } });

  addEventListener('load', () => ST.refresh());
})();
