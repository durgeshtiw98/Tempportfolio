'use strict';

// Motion details adapted from the reference: preloader curtains, scroll ruler,
// kinetic hero letters, word reveals, cursor tooltip, scroll hint, tab title.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

// Each character sits in its own clipped slot; a changed character rolls the
// old glyph up and out while the new one rises in from below.
function rollDigits(host) {
  host.classList.add('roll-digits');
  let current = null;
  return value => {
    if (value === current) return;
    current = value;
    const chars = [...value];
    while (host.children.length < chars.length) host.prepend(Object.assign(document.createElement('span'), { className:'roll-digit' }));
    while (host.children.length > chars.length) host.firstElementChild.remove();
    chars.forEach((character, index) => {
      const slot = host.children[index];
      const glyph = character === ' ' ? ' ' : character;
      const old = slot.querySelector('span:not(.roll-out)');
      if (old && old.textContent === glyph) return;
      const next = document.createElement('span');
      next.textContent = glyph;
      if (old && !reducedMotion.matches) {
        next.className = 'roll-in';
        old.className = 'roll-out';
        old.addEventListener('animationend', () => old.remove(), { once:true });
        slot.append(next);
      } else {
        slot.replaceChildren(next);
      }
    });
  };
}

// Lenis smooth scrolling, driven by the GSAP ticker. It pauses whenever the
// menu or a dialog locks the page; scrollable panels keep native scrolling.
const anchorOffset = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
window.lenis = (() => {
  const { gsap, Lenis } = window;
  if (!gsap || !Lenis || reducedMotion.matches) return null;
  const lenis = new Lenis({ autoRaf:false, anchors:{ offset:-anchorOffset() } });
  gsap.ticker.add(time => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  document.querySelectorAll('.nav-links, dialog, .terminal-log').forEach(element => element.setAttribute('data-lenis-prevent', ''));
  const syncLock = () => { document.body.style.overflow === 'hidden' ? lenis.stop() : lenis.start(); };
  new MutationObserver(syncLock).observe(document.body, { attributes:true, attributeFilter:['style'] });
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) { lenis.destroy(); window.lenis = null; } });
  return lenis;
})();
function smoothScrollTo(target, { immediate = false } = {}) {
  if (window.lenis) return window.lenis.scrollTo(target, { immediate, offset:typeof target === 'number' ? 0 : -anchorOffset() });
  if (typeof target === 'number') scrollTo({ top:target, behavior:immediate || reducedMotion.matches ? 'auto' : 'smooth' });
  else target.scrollIntoView({ behavior:reducedMotion.matches ? 'auto' : 'smooth' });
}

// Two wavy curtains (black over white) cover the page while assets load, count
// to 100%, then sweep upward. swipe.js waits on window.preloaderDone.
window.preloaderDone = (() => {
  const { gsap } = window;
  if (!gsap || reducedMotion.matches) return Promise.resolve();
  const EDGE = .28;
  const MIN_DURATION = 2000;
  const TIMEOUT = 3500;
  const STAGGER = .035;
  document.documentElement.classList.add('is-preloading');
  function wobble(p, seed) {
    const n = Math.sin(p * Math.PI) * .2;
    return [
      n * (1 + Math.sin(p * (9 + seed)) * .3),
      n * (.6 + Math.sin(p * (14 + seed) + 2) * .25),
      n * (1 + Math.sin(p * (7 + seed) + 4) * .35),
      n * (.4 + Math.sin(p * (11 + seed) + 1) * .2)
    ];
  }
  function edgePath(seed) {
    const [a, b, c, d] = wobble(.5, seed);
    return `M 0,0 L 1,0 C 0.9,0 0.8,${d} 0.7,${d} S 0.55,${c} 0.35,${b} S 0.2,${b} 0.1,${a} L 0,0 Z`;
  }
  function curtain(color, seed, z) {
    const root = document.createElement('div');
    root.className = `preloader-curtain is-${color}`;
    root.style.zIndex = z;
    root.innerHTML = `<div class="preloader-rig"><div class="preloader-fill"><div class="preloader-content"></div></div>`
      + `<svg class="preloader-edge" viewBox="0 0 1 ${EDGE}" preserveAspectRatio="none" aria-hidden="true"><path d="${edgePath(seed)}"/></svg></div>`;
    document.body.append(root);
    const rig = root.querySelector('.preloader-rig');
    const content = root.querySelector('.preloader-content');
    const edge = root.querySelector('.preloader-edge');
    return {
      root, content,
      draw(p) {
        rig.style.transform = `translate3d(0,${-p * 100}%,0)`;
        content.style.transform = `translate3d(0,${p * 100}%,0)`;
        edge.style.transform = `scaleY(${Math.sin(p * Math.PI)})`;
      }
    };
  }
  const under = curtain('white', 0, 999);
  const top = curtain('black', 5, 1000);
  top.content.innerHTML = '<p class="preloader-name">Durgesh Tiwari<span>*</span></p>'
    + '<p class="preloader-counter" aria-hidden="true"><span class="preloader-value"></span><span class="preloader-suffix">%</span></p>';
  const setValue = rollDigits(top.content.querySelector('.preloader-value'));
  const show = progress => setValue(String(Math.round(progress * 100)).padStart(2, '0').padStart(3, ' '));
  show(0);
  const images = [...document.images].filter(image => image.loading !== 'lazy');
  const assets = [document.fonts.ready, ...images.map(image => image.decode ? image.decode().catch(() => {}) : Promise.resolve())];
  let loaded = 0;
  assets.forEach(asset => Promise.resolve(asset).finally(() => loaded++));
  const realProgress = () => assets.length ? loaded / assets.length : 1;
  return new Promise(resolve => {
    const start = performance.now();
    let last = start;
    let progress = 0;
    // The readout samples progress every 300ms so each digit has time to roll.
    const readout = setInterval(() => show(progress), 300);
    function tick(now) {
      const timedOut = now - start > TIMEOUT;
      const target = Math.min(timedOut ? 1 : realProgress(), (now - start) / MIN_DURATION, 1);
      progress += Math.max(0, target - progress) * (1 - Math.exp(-8 * (now - last) / 1000));
      last = now;
      if (target >= 1 && 1 - progress < .005) progress = 1;
      if (progress < 1) return requestAnimationFrame(tick);
      clearInterval(readout);
      show(1);
      setTimeout(exit, 600);
    }
    function exit() {
      const a = { p:0 }, b = { p:0 };
      gsap.to(a, { p:1, duration:1, ease:'power4.inOut', onUpdate:() => top.draw(a.p) });
      gsap.to(b, { p:1, duration:1, ease:'power4.inOut', delay:STAGGER, onUpdate:() => under.draw(b.p),
        onComplete:() => { top.root.remove(); under.root.remove(); } });
      // Let the hero start rising while the curtain is still lifting.
      setTimeout(() => {
        document.documentElement.classList.remove('is-preloading');
        window.lenis?.start();
        resolve();
      }, 450);
    }
    scrollTo(0, 0);
    window.lenis?.stop();
    requestAnimationFrame(tick);
  });
})();

// Canvas tick ruler on the right edge; ticks swell around scroll progress and
// the pointer, hovering shows the section label, clicking seeks.
(() => {
  const host = document.querySelector('.scroll-ruler');
  if (!host) return;
  const TICKS = 48, SPREAD = 1.8, STRETCH = 1.4, HOVER_GAIN = .55, STEP = .005, BASE = 8, THICK = 1, DRAG_SLOP = 5;
  host.innerHTML = '<canvas></canvas><span class="scroll-ruler-label" hidden></span><div class="scroll-ruler-menu" hidden><p>Sections</p><div></div></div>';
  const canvas = host.querySelector('canvas');
  const label = host.querySelector('.scroll-ruler-label');
  const menu = host.querySelector('.scroll-ruler-menu');
  const sections = [...document.querySelectorAll('main section[id]')];
  const titleOf = section => section.querySelector('h1,h2')?.innerText.replace(/\s+/g, ' ').trim() || section.id;
  menu.lastElementChild.append(...sections.map(section => {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = '<i></i><span></span>';
    button.lastChild.textContent = titleOf(section);
    button.addEventListener('click', () => {
      closeMenu();
      smoothScrollTo(section);
    });
    return button;
  }));
  ['pointerdown', 'pointermove', 'pointerup'].forEach(type => menu.addEventListener(type, event => event.stopPropagation()));
  function openMenu() {
    const probe = scrollY + innerHeight * .5;
    [...menu.lastElementChild.children].forEach((button, index) => {
      const next = sections[index + 1];
      const top = sections[index].getBoundingClientRect().top + scrollY;
      button.classList.toggle('is-active', top <= probe && (!next || next.getBoundingClientRect().top + scrollY > probe));
    });
    menu.hidden = false;
    label.hidden = true;
    document.addEventListener('pointerdown', outside);
    addEventListener('keydown', escape);
  }
  function closeMenu() {
    menu.hidden = true;
    document.removeEventListener('pointerdown', outside);
    removeEventListener('keydown', escape);
  }
  const outside = event => { if (!host.contains(event.target)) closeMenu(); };
  const escape = event => { if (event.key === 'Escape') closeMenu(); };
  const levels = [];
  let ctx, dpr = 1, gap = 0, color = '', progress = 0, hover = null, maxScroll = 1;
  let dragging = false, dragged = false, downY = 0;
  const width = Math.ceil(BASE * (1 + STRETCH));
  const gauss = (i, at) => { const d = i - at * (TICKS - 1); return Math.exp(-(d * d) / (2 * SPREAD * SPREAD)); };
  function size() {
    dpr = devicePixelRatio || 1;
    canvas.style.width = `${width}px`;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    gap = (canvas.clientHeight - THICK) / (TICKS - 1);
    ctx = canvas.getContext('2d');
    color = getComputedStyle(host).color;
    maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    levels.length = 0;
    draw();
  }
  function draw() {
    if (!ctx) return;
    let changed = false;
    for (let i = 0; i < TICKS; i++) {
      const level = Math.round(Math.max(gauss(i, progress), hover === null ? 0 : gauss(i, hover) * HOVER_GAIN) / STEP) * STEP;
      if (level !== levels[i]) { levels[i] = level; changed = true; }
    }
    if (!changed) return;
    const thick = Math.max(1, Math.round(THICK * dpr));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = color;
    for (let i = 0; i < TICKS; i++) {
      const length = BASE * (1 + levels[i] * STRETCH) * dpr;
      ctx.globalAlpha = .25 + levels[i] * .75;
      ctx.fillRect(canvas.width - length, Math.round(i * gap * dpr), length, thick);
    }
  }
  function sectionAt(p) {
    const probe = p * maxScroll + innerHeight * .5;
    let name = '';
    sections.forEach(section => {
      if (section.getBoundingClientRect().top + scrollY <= probe) name = titleOf(section);
    });
    return name || `${Math.round(p * 100)}%`;
  }
  const pointerProgress = event => {
    const box = canvas.getBoundingClientRect();
    return Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
  };
  const seek = (p, instant) => smoothScrollTo(p * maxScroll, { immediate:instant });
  function onScroll() { progress = Math.min(1, scrollY / maxScroll); draw(); }
  host.addEventListener('pointermove', event => {
    if (dragging && Math.abs(event.clientY - downY) > DRAG_SLOP) dragged = true;
    hover = pointerProgress(event);
    label.hidden = !menu.hidden;
    label.textContent = sectionAt(hover);
    label.style.top = `${hover * 100}%`;
    if (dragged) seek(hover, true);
    draw();
  });
  host.addEventListener('pointerdown', event => { dragging = true; dragged = false; downY = event.clientY; host.setPointerCapture(event.pointerId); });
  host.addEventListener('pointerup', event => {
    host.releasePointerCapture(event.pointerId);
    // A click (no drag) toggles the section list; dragging scrubs the page.
    if (dragging && !dragged) menu.hidden ? openMenu() : closeMenu();
    dragging = false;
  });
  host.addEventListener('pointerleave', () => { if (dragging) return; hover = null; label.hidden = true; draw(); });
  new MutationObserver(() => requestAnimationFrame(size)).observe(document.documentElement, { attributes:true, attributeFilter:['data-theme'] });
  addEventListener('scroll', onScroll, { passive:true });
  addEventListener('resize', size);
  addEventListener('load', size);
  size();
  onScroll();
})();

// Hero letters stretch vertically and turn accent as the pointer nears them.
(() => {
  const { gsap } = window;
  if (!gsap || !finePointer.matches) return;
  const RADIUS = 220, GAIN = .32, ACCENT_AT = .55;
  let setters = [], letters = [], frame = 0, pointer = null, active = false;
  function update() {
    frame = 0;
    letters.forEach((letter, index) => {
      let strength = 0;
      if (pointer && active && !reducedMotion.matches) {
        const box = letter.getBoundingClientRect();
        const distance = Math.hypot(pointer.x - (box.left + box.width / 2), pointer.y - (box.top + box.height / 2));
        strength = Math.max(0, 1 - distance / RADIUS);
      }
      setters[index](1 + strength * GAIN);
      letter.classList.toggle('is-kinetic', strength > ACCENT_AT);
    });
  }
  const schedule = () => { frame ||= requestAnimationFrame(update); };
  Promise.all([window.preloaderDone, document.fonts.ready]).then(() => {
    // swipe.js splits the name into .hero-character spans; wait for its reveal.
    setTimeout(() => {
      letters = [...document.querySelectorAll('#hero-title .hero-character')];
      setters = letters.map(letter => gsap.quickTo(letter, 'scaleY', { duration:.6, ease:'power3.out' }));
      active = true;
    }, 1400);
  });
  addEventListener('pointermove', event => { pointer = { x:event.clientX, y:event.clientY }; schedule(); }, { passive:true });
  document.documentElement.addEventListener('pointerleave', () => { pointer = null; schedule(); });
})();

// Paragraphs rise word by word from a clipped line as they enter the viewport.
(() => {
  const { gsap } = window;
  if (!gsap || reducedMotion.matches) return;
  const targets = [...document.querySelectorAll('.hero-lede, .heading-description p, .about-text p, .contact-bottom > p, .benchmark-note')];
  function split(element) {
    const words = [];
    const walk = node => {
      [...node.childNodes].forEach(child => {
        if (child.nodeType === Node.TEXT_NODE) {
          const fragment = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(part => {
            if (!part) return;
            if (/^\s+$/.test(part)) return fragment.append(part);
            const mask = document.createElement('span');
            mask.className = 'reveal-mask';
            const word = document.createElement('span');
            word.className = 'reveal-word';
            word.textContent = part;
            mask.append(word);
            fragment.append(mask);
            words.push(word);
          });
          child.replaceWith(fragment);
        } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== 'BR') {
          walk(child);
        }
      });
    };
    walk(element);
    return words;
  }
  const groups = new Map(targets.map(target => [target, split(target)]));
  groups.forEach(words => gsap.set(words, { yPercent:110 }));
  const play = target => gsap.to(groups.get(target), {
    yPercent:0, duration:.6, stagger:.04, ease:'power3.out',
    onComplete:() => gsap.set(groups.get(target), { clearProps:'transform' })
  });
  const observer = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    if (!isIntersecting) return;
    observer.unobserve(target);
    if (target.closest('.hero')) window.preloaderDone.then(() => setTimeout(() => play(target), 300));
    else play(target);
  }), { rootMargin:'0px 0px -15% 0px' });
  targets.forEach(target => observer.observe(target));
  const reveal = () => { observer.disconnect(); groups.forEach(words => gsap.set(words, { clearProps:'transform' })); };
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) reveal(); });
  addEventListener('beforeprint', reveal);
})();

// A pill label trails the cursor over project cards and the lab study.
(() => {
  const { gsap } = window;
  if (!gsap || !finePointer.matches) return;
  const OFFSET = 18;
  const pill = document.createElement('div');
  pill.className = 'cursor-tooltip';
  pill.setAttribute('aria-hidden', 'true');
  pill.innerHTML = '<span></span>';
  document.body.append(pill);
  const text = pill.firstChild;
  const moveX = gsap.quickTo(pill, 'x', { duration:.35, ease:'power3.out' });
  const moveY = gsap.quickTo(pill, 'y', { duration:.35, ease:'power3.out' });
  let scrollTimer;
  const targets = [
    ['.hero', 'Click to scatter'],
    ['.project-card', 'View project'],
    ['.sequence-story', 'Scroll'],
    ['.particle-signature', 'Click to throw'],
    ['.profile-photo', 'Hi there']
  ];
  targets.forEach(([selector, label]) => document.querySelectorAll(selector).forEach(element => {
    element.addEventListener('mouseenter', event => {
      text.textContent = label;
      gsap.set(pill, { x:event.clientX + OFFSET, y:event.clientY + OFFSET });
      pill.classList.add('is-visible');
    });
    element.addEventListener('mousemove', event => { moveX(event.clientX + OFFSET); moveY(event.clientY + OFFSET); });
    element.addEventListener('mouseleave', () => pill.classList.remove('is-visible'));
  }));
  addEventListener('wheel', () => {
    pill.classList.add('is-scrolling');
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => pill.classList.remove('is-scrolling'), 400);
  }, { passive:true, capture:true });
})();

// "Scroll to explore" with a bouncing arrow, dismissed once the page moves.
(() => {
  const hero = document.querySelector('.hero');
  if (!hero) return;
  const hint = document.createElement('div');
  hint.className = 'scroll-hint';
  hint.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12l7 7 7-7"/></svg>'
    + '<span>Scroll to explore</span><button type="button" aria-label="Dismiss scroll hint"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg></button>';
  hero.append(hint);
  const onScroll = () => { if (scrollY > 40) dismiss(); };
  function dismiss() {
    hint.classList.add('is-leaving');
    setTimeout(() => hint.remove(), 600);
    removeEventListener('scroll', onScroll);
  }
  hint.querySelector('button').addEventListener('click', dismiss);
  window.preloaderDone.then(() => setTimeout(() => hint.classList.add('is-visible'), 1200));
  addEventListener('scroll', onScroll, { passive:true });
})();

// Selected works pin in place on desktop; each next project wipes up over the
// last as you scroll, and a rolling counter tracks the current one.
(() => {
  const grid = document.querySelector('.projects-grid');
  if (!grid) return;
  const desktop = matchMedia('(min-width: 1024px)');
  const cards = [...grid.querySelectorAll('.project-card')];
  const pin = document.createElement('div');
  pin.className = 'works-pin';
  grid.before(pin);
  pin.append(grid);
  const counter = document.createElement('p');
  counter.className = 'works-counter';
  counter.setAttribute('aria-hidden', 'true');
  counter.innerHTML = '<span class="works-current"></span><span class="works-of">/</span><span class="works-total"></span>';
  grid.append(counter);
  const setCurrent = rollDigits(counter.querySelector('.works-current'));
  const setTotal = rollDigits(counter.querySelector('.works-total'));
  const pad = n => String(n).padStart(2, '0');
  let visible = [], step = 0, pinTop = 0, start = 0, enabled = false, frame = 0;
  const clamp = value => Math.max(0, Math.min(1, value));
  const smooth = t => t * t * (3 - 2 * t);
  function clear() {
    cards.forEach(card => { card.style.clipPath = card.style.transform = card.style.filter = card.style.visibility = card.style.zIndex = ''; });
  }
  function measure() {
    pin.classList.remove('is-pinned');
    clear();
    visible = cards.filter(card => !card.hidden);
    enabled = desktop.matches && !reducedMotion.matches && visible.length > 1;
    if (!enabled) { pin.style.cssText = ''; return; }
    const cardHeight = Math.max(...visible.map(card => card.offsetHeight));
    const headerBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0;
    pinTop = Math.max(headerBottom + 16, (innerHeight - cardHeight) / 2);
    step = innerHeight * .9;
    pin.style.setProperty('--card-height', `${cardHeight}px`);
    pin.style.setProperty('--pin-top', `${pinTop}px`);
    pin.style.setProperty('--pin-height', `${cardHeight + (visible.length - 1) * step}px`);
    pin.classList.add('is-pinned');
    start = pin.getBoundingClientRect().top + scrollY - pinTop;
    setTotal(pad(visible.length));
    update();
  }
  function update() {
    frame = 0;
    if (!enabled) return;
    const progress = (scrollY - start) / step;
    let current = 0;
    visible.forEach((card, index) => {
      const entering = index === 0 ? 1 : smooth(clamp(progress - (index - 1)));
      const covered = smooth(clamp(progress - index));
      card.style.zIndex = index + 1;
      card.style.clipPath = `inset(${(1 - entering) * 100}% 0 0 0)`;
      card.style.transform = `scale(${1 - covered * .05})`;
      // Darken rather than fade, so covered cards never show through each other.
      card.style.filter = covered ? `brightness(${1 - covered * .6})` : '';
      card.style.visibility = covered >= 1 ? 'hidden' : '';
      if (entering >= .5) current = index;
    });
    setCurrent(pad(current + 1));
  }
  const schedule = () => { frame ||= requestAnimationFrame(update); };
  new MutationObserver(() => requestAnimationFrame(measure)).observe(grid, { attributes:true, subtree:true, attributeFilter:['hidden'] });
  desktop.addEventListener('change', measure);
  reducedMotion.addEventListener('change', measure);
  addEventListener('resize', measure);
  addEventListener('load', measure);
  addEventListener('scroll', schedule, { passive:true });
  addEventListener('beforeprint', () => { pin.classList.remove('is-pinned'); clear(); });
  addEventListener('afterprint', measure);
  document.fonts.ready.then(measure);
})();

// Tech-stack rows: the words rise in one after another and the label fades in.
(() => {
  const { gsap } = window;
  if (!gsap || reducedMotion.matches) return;
  const rows = [...document.querySelectorAll('.stack-rows li')].map(row => {
    const label = row.querySelector('.stack-row-label');
    const items = [...row.querySelector(':scope > div').children].map(child => {
      const mask = document.createElement('span');
      mask.className = child.matches('.asterisk') ? 'reveal-mask is-mark' : 'reveal-mask';
      child.replaceWith(mask);
      mask.append(child);
      return child;
    });
    gsap.set(items, { yPercent:110 });
    gsap.set(label, { autoAlpha:0 });
    return { row, label, items };
  });
  const observer = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    if (!isIntersecting) return;
    observer.unobserve(target);
    const { label, items } = rows.find(entry => entry.row === target);
    gsap.timeline()
      .to(items, { yPercent:0, duration:.9, stagger:.05, ease:'power4.out', onComplete:() => gsap.set(items, { clearProps:'transform' }) }, 0)
      .to(label, { autoAlpha:1, duration:.6, ease:'power2.out' }, .1);
  }), { rootMargin:'0px 0px -15% 0px' });
  rows.forEach(({ row }) => observer.observe(row));
  const reveal = () => { observer.disconnect(); rows.forEach(({ label, items }) => gsap.set([label, ...items], { clearProps:'all' })); };
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) reveal(); });
  addEventListener('beforeprint', reveal);
})();

// The lab word rows become a reel: one scene at a time, words rising in, and
// an accent bar wiping across between scenes. Dots mark the current scene.
(() => {
  const { gsap } = window;
  const host = document.querySelector('.lab-words');
  if (!gsap || !host || reducedMotion.matches) return;
  const scenes = [...host.children].map(row => row.textContent.split('.').map(word => word.trim()).filter(Boolean));
  scenes.push(['latency', 'precision', 'detail']);
  host.classList.add('is-reel');
  host.innerHTML = `<div class="reel-stage">${scenes.map(words => `<div class="reel-scene">${
    words.map(word => `<span class="reveal-mask"><span class="reel-word">${word}<span>.</span></span></span>`).join(' ')
  }</div>`).join('')}<div class="reel-wipe"></div></div><div class="reel-dots">${scenes.map(() => '<i></i>').join('')}</div>`;
  const sceneEls = [...host.querySelectorAll('.reel-scene')];
  const dots = [...host.querySelectorAll('.reel-dots i')];
  const wipe = host.querySelector('.reel-wipe');
  const HOLD = 1.6, WIPE = .45;
  let timeline;
  function show(index) {
    sceneEls.forEach((scene, i) => scene.classList.toggle('is-active', i === index));
    dots.forEach((dot, i) => dot.classList.toggle('is-active', i === index));
  }
  function play(index) {
    const words = sceneEls[index].querySelectorAll('.reel-word');
    const next = (index + 1) % sceneEls.length;
    timeline = gsap.timeline({ onComplete:() => play(next) })
      .call(show, [index])
      .fromTo(words, { yPercent:110 }, { yPercent:0, duration:.7, stagger:.06, ease:'power4.out' })
      .fromTo(wipe, { scaleX:0, transformOrigin:'left center' }, { scaleX:1, duration:WIPE, ease:'power3.in' }, `+=${HOLD}`)
      .set(words, { yPercent:110 })
      .call(show, [next])
      .to(wipe, { scaleX:0, transformOrigin:'right center', duration:WIPE, ease:'power3.out' });
  }
  gsap.set(wipe, { scaleX:0 });
  gsap.set(host.querySelectorAll('.reel-word'), { yPercent:110 });
  show(0);
  let started = false;
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return timeline?.pause();
    if (!started) { started = true; play(0); } else timeline?.resume();
  }).observe(host);
})();

// The tab title misses you while you are away.
(() => {
  const original = document.title;
  let timer;
  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer);
    if (document.hidden) {
      document.title = 'I miss you :(';
    } else {
      document.title = 'Yay, you’re back :)';
      timer = setTimeout(() => { document.title = original; }, 1500);
    }
  });
})();
