'use strict';

// Adaptations of the requested GSAP dock, image-sequence, ScrambleText,
// and image-mask demos. The browser owns all page scrolling.
(() => {
  const { gsap, ScrambleTextPlugin } = window;
  if (!gsap) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

  // Keep the dock's layout stationary; only its links magnify and spread.
  const dock = document.querySelector('.socials');
  const links = [...dock.querySelectorAll('a')];
  let cleanDock = () => {};
  function setupDock() {
    cleanDock();
    dock.classList.add('dock-ready');
    if (reduced.matches || !finePointer.matches) return;
    const motions = links.map(link => ({
      scaleX: gsap.quickTo(link, 'scaleX', { duration: .22, ease: 'power3.out' }),
      scaleY: gsap.quickTo(link, 'scaleY', { duration: .22, ease: 'power3.out' }),
      x: gsap.quickTo(link, 'x', { duration: .22, ease: 'power3.out' })
    }));
    function magnify(pointer) {
      links.forEach((link, index) => {
        const distance = link.offsetLeft + link.offsetWidth / 2 - pointer;
        const influence = Math.cos(Math.min(1, Math.abs(distance) / 100) * Math.PI / 2) ** 2;
        motions[index].scaleX(1 + .6 * influence);
        motions[index].scaleY(1 + .6 * influence);
        motions[index].x(Math.sin(Math.max(-1, Math.min(1, distance / 100)) * Math.PI) * 13 * influence);
      });
    }
    function reset() { motions.forEach(motion => { motion.scaleX(1); motion.scaleY(1); motion.x(0); }); }
    function move(event) {
      if (event.pointerType === 'mouse') magnify(event.clientX - dock.getBoundingClientRect().left);
    }
    function focus(event) {
      const link = event.target.closest('a');
      if (link) magnify(link.offsetLeft + link.offsetWidth / 2);
    }
    dock.addEventListener('pointermove', move);
    dock.addEventListener('pointerleave', reset);
    dock.addEventListener('focusin', focus);
    dock.addEventListener('focusout', reset);
    document.addEventListener('portfolio:sectionchange', reset);
    window.addEventListener('blur', reset);
    cleanDock = () => {
      dock.removeEventListener('pointermove', move);
      dock.removeEventListener('pointerleave', reset);
      dock.removeEventListener('focusin', focus);
      dock.removeEventListener('focusout', reset);
      document.removeEventListener('portfolio:sectionchange', reset);
      window.removeEventListener('blur', reset);
      motions.forEach(motion => { motion.scaleX.tween.kill(); motion.scaleY.tween.kill(); motion.x.tween.kill(); });
      gsap.set(links, { clearProps: 'transform' });
      cleanDock = () => {};
    };
  }
  finePointer.addEventListener('change', setupDock);
  setupDock();

  // Preserve stable layout and accessible copy while decorative text scrambles.
  const labels = [];
  if (ScrambleTextPlugin) {
    gsap.registerPlugin(ScrambleTextPlugin);
    document.querySelectorAll('.eyebrow, .project-category, .sequence-kicker').forEach(element => {
      const text = element.textContent.trim();
      if (!text || element.closest('dialog')) return;
      const accessible = document.createElement('span');
      accessible.className = 'sr-only';
      accessible.textContent = text;
      const ghost = document.createElement('span');
      ghost.className = 'scramble-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.textContent = text;
      const visual = document.createElement('span');
      visual.className = 'scramble-visual';
      visual.setAttribute('aria-hidden', 'true');
      visual.textContent = text;
      element.classList.add('scramble-label');
      element.replaceChildren(accessible, ghost, visual);
      labels.push({ element, visual, text, played: false, tween: null });
    });
  }
  function visible(element) {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.bottom > 72 && box.top < innerHeight;
  }
  function revealLabels() {
    if (reduced.matches || document.hidden) return;
    labels.forEach(label => {
      if (label.played || !visible(label.element)) return;
      label.played = true;
      label.tween = gsap.to(label.visual, {
        duration: .8, ease: 'none',
        scrambleText: { text: label.text, chars: 'upperAndLowerCase', speed: .35, revealDelay: .08, tweenLength: false },
        onComplete: () => { label.visual.textContent = label.text; label.tween = null; }
      });
    });
  }
  const labelObserver = new IntersectionObserver(revealLabels, { threshold: .2 });
  labels.forEach(label => labelObserver.observe(label.element));

  // Local SVG frames are decoded only when the project scene is needed.
  const story = document.querySelector('.sequence-story');
  const feature = story.querySelector('.sequence-feature');
  const visual = story.querySelector('.sequence-visual');
  const base = story.querySelector('.sequence-base');
  const color = story.querySelector('.sequence-color');
  const contexts = [base.getContext('2d'), color.getContext('2d')];
  const progressBar = story.querySelector('.sequence-progress span');
  const images = new Map();
  const mask = gsap.timeline({ paused: true, defaults: { duration: 1, ease: 'none' } })
    .fromTo(story.querySelector('.sequence-mask'), { xPercent: 100 }, { xPercent: 0 }, 0)
    .fromTo(color, { xPercent: -100 }, { xPercent: 0 }, 0);
  let frameIndex = 0;
  let drawn = -1;
  let loading = false;
  let generation = 0;
  let scheduled = false;
  let dirty = true;
  let start = 0;
  let travel = 1;
  let printing = false;
  const clamp = value => Math.max(0, Math.min(1, value));
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }
  function measure() {
    const inset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96;
    start = story.getBoundingClientRect().top + scrollY - inset;
    travel = Math.max(1, story.offsetHeight - feature.offsetHeight);
    dirty = false;
  }
  function draw() {
    if (!images.size) return;
    let index = frameIndex;
    if (!images.has(index)) index = [...images.keys()].reduce((a,b) => Math.abs(a-frameIndex) <= Math.abs(b-frameIndex) ? a : b);
    if (drawn === index) return;
    contexts.forEach(context => {
      context.clearRect(0, 0, base.width, base.height);
      context.drawImage(images.get(index), 0, 0, base.width, base.height);
    });
    drawn = index;
    visual.dataset.ready = 'true';
    visual.dataset.frame = String(index);
  }
  async function loadFrames() {
    if (loading || reduced.matches || printing || !contexts.every(Boolean)) return;
    loading = true;
    const token = generation;
    const step = finePointer.matches ? 1 : 2;
    const indices = Array.from({ length: 48 }, (_,i) => i).filter(i => i % step === 0 || i === 47);
    let cursor = 0;
    async function worker() {
      while (cursor < indices.length && token === generation && !reduced.matches && !printing) {
        const index = indices[cursor++];
        const image = new Image();
        image.decoding = 'async';
        const loaded = await new Promise(resolve => {
          image.onload = () => resolve(true);
          image.onerror = () => resolve(false);
          image.src = `assets/sequence/frame-${String(index).padStart(3,'0')}.svg?v=orange-1`;
        });
        if (loaded) {
          try { await image.decode(); } catch { continue; }
          if (token === generation) { images.set(index, image); schedule(); }
        }
      }
    }
    await Promise.all([worker(), worker(), worker()]);
  }
  function update() {
    scheduled = false;
    if (reduced.matches || printing) return;
    revealLabels();
    if (story.dataset.live) return; // motion.js renders the knot live instead of these frames
    if (dirty) measure();
    if (!visible(feature)) return;
    void loadFrames();
    const progress = clamp((scrollY - start) / travel);
    frameIndex = Math.round(progress * 47);
    mask.progress(clamp((progress - .08) / .8));
    progressBar.style.transform = `scaleX(${progress})`;
    draw();
  }
  function sync() { dirty = true; schedule(); }
  function applyMotion() {
    const animate = !reduced.matches && !printing && contexts.every(Boolean);
    story.classList.toggle('has-sequence', animate);
    if (!animate) {
      generation++;
      loading = false;
      images.clear();
      drawn = -1;
      visual.removeAttribute('data-ready');
      visual.removeAttribute('data-frame');
      mask.progress(1);
      labels.forEach(label => {
        if (label.tween) label.tween.kill();
        label.tween = null;
        label.visual.textContent = label.text;
      });
    } else mask.progress(0);
    sync();
  }
  document.addEventListener('scroll', schedule, { capture: true, passive: true });
  document.addEventListener('portfolio:sectionchange', sync);
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('resize', sync, { passive: true });
  const resize = new ResizeObserver(sync);
  resize.observe(feature);
  window.addEventListener('beforeprint', () => { printing = true; applyMotion(); });
  window.addEventListener('afterprint', () => { printing = false; applyMotion(); });
  reduced.addEventListener('change', () => { setupDock(); applyMotion(); });
  applyMotion();
})();
