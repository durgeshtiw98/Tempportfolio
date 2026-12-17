'use strict';

// Section reveals enhance native document scrolling; no wheel or touch handling.
(() => {
  const { gsap } = window;
  if (!gsap) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const targets = [...document.querySelectorAll('main h2, .profile-photo')];
  const played = new Set();
  const animations = new Map();
  function restore() {
    animations.forEach(animation => animation.kill());
    animations.clear();
    gsap.set(targets, { clearProps: 'transform,opacity,clipPath' });
  }
  const observer = new IntersectionObserver(entries => {
    if (reduced.matches) return;
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting || played.has(target)) return;
      played.add(target);
      observer.unobserve(target);
      try {
        const animation = gsap.fromTo(target,
          { y: 24, opacity: .85, clipPath: 'inset(0 0 15% 0)' },
          { y: 0, opacity: 1, clipPath: 'inset(0 0 0% 0)', duration: .55, ease: 'power3.out',
            onComplete: () => {
              gsap.set(target, { clearProps: 'transform,opacity,clipPath' });
              animations.delete(target);
            }
          });
        animations.set(target, animation);
      } catch {
        gsap.set(target, { clearProps: 'transform,opacity,clipPath' });
      }
    });
  }, { threshold: .12 });
  function observe() {
    observer.disconnect();
    restore();
    if (!reduced.matches) targets.forEach(target => { if (!played.has(target)) observer.observe(target); });
  }
  reduced.addEventListener('change', observe);
  window.addEventListener('beforeprint', restore);
  observe();
})();

// Clipped, staggered name reveal, with a static fallback for reduced motion.
(() => {
  const { gsap } = window;
  if (!gsap) return;
  const title = document.getElementById('hero-title');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const characters = [];
  let animation;
  title.setAttribute('aria-label', 'Durgesh Tiwari');
  [...title.children].forEach(line => {
    line.classList.add('hero-title-line');
    line.setAttribute('aria-hidden', 'true');
    [...line.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).forEach(node => {
      const fragment = document.createDocumentFragment();
      for (const character of node.textContent) {
        const span = document.createElement('span');
        span.className = 'hero-character';
        span.textContent = character;
        fragment.append(span);
        characters.push(span);
      }
      const word = document.createElement('span');
      word.className = 'hero-word';
      word.append(fragment);
      node.replaceWith(word);
    });
  });
  // motion.js holds the reveal until the preloader curtain starts lifting.
  if (!reduced.matches) gsap.set(characters, { yPercent:115 });
  Promise.all([document.fonts.ready, window.preloaderDone]).then(() => {
    if (reduced.matches || title.getBoundingClientRect().bottom < 0) return gsap.set(characters, { clearProps:'transform' });
    animation = gsap.fromTo(characters, { yPercent:115 }, {
      yPercent:0, duration:.7, stagger:.035, ease:'power3.out',
      onComplete:() => gsap.set(characters, { clearProps:'transform' })
    });
  });
  function restore() {
    if (animation) animation.kill();
    gsap.set(characters, { clearProps:'transform' });
  }
  reduced.addEventListener('change', () => { if (reduced.matches) restore(); });
  window.addEventListener('beforeprint', restore);
})();

// One star grows from the name, fills the viewport, then becomes a wave curtain.
// Sticky positioning provides the scroll range; wheel/touch input stays native.
(() => {
  const stage = document.querySelector('.hero-stage');
  const hero = stage.querySelector('.hero');
  const original = document.querySelector('#hero-title .asterisk');
  const wave = document.getElementById('hero-wave');
  const path = document.getElementById('hero-wave-path');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const overlay = original.cloneNode(true);
  overlay.setAttribute('class', 'hero-star-overlay');
  overlay.setAttribute('hidden', '');
  document.body.append(overlay);
  let geometry;
  let dirty = true;
  let scheduled = false;
  const clamp = value => Math.max(0, Math.min(1, value));
  function restore() {
    overlay.setAttribute('hidden', '');
    original.style.visibility = '';
    wave.style.visibility = 'hidden';
    document.body.classList.remove('hero-in-transition');
    hero.querySelectorAll('.hero-meta,.hero-lede,.hero-word').forEach(element => {
      element.style.opacity = '';
      element.style.transform = '';
    });
  }
  function measure() {
    const top = stage.getBoundingClientRect().top + scrollY;
    const height = hero.getBoundingClientRect().height;
    const pinEnd = top + stage.offsetHeight - height;
    const box = original.getBoundingClientRect();
    geometry = { top, height, pinEnd, end:top+stage.offsetHeight,
      x:box.x, y:box.y + Math.max(0,scrollY-pinEnd), size:box.width };
    overlay.style.width = `${box.width}px`;
    overlay.style.height = `${box.height}px`;
    dirty = false;
  }
  function update() {
    scheduled = false;
    if (reduced.matches) { restore(); return; }
    if (dirty || !geometry) measure();
    const { top, height, pinEnd, end, x, y, size } = geometry;
    const local = scrollY - top;
    if (local <= 0 || scrollY >= end) { restore(); return; }
    document.body.classList.toggle('hero-in-transition', local>height*.05 && scrollY<end-height*.02);
    const ui = 1-clamp(local/(height*.22));
    hero.querySelectorAll('.hero-meta,.hero-lede').forEach(element => { element.style.opacity=String(ui); });
    const fade = clamp((local/height-.35)/.4);
    hero.querySelectorAll('.hero-word').forEach((word,index) => {
      word.style.opacity=String((1-fade)**2);
      word.style.transform=`translate3d(${-fade*innerWidth*(index===0?.3:.15)}px,0,0)`;
    });
    const growth = clamp((local/height-.35)/.75);
    overlay.toggleAttribute('hidden', growth<=0 || scrollY>=pinEnd);
    original.style.visibility = growth>0 ? 'hidden' : '';
    if (!overlay.hasAttribute('hidden')) {
      const cx=x+size/2, cy=y+size/2;
      const radius=Math.max(Math.hypot(cx,cy),Math.hypot(innerWidth-cx,cy),Math.hypot(cx,innerHeight-cy),Math.hypot(innerWidth-cx,innerHeight-cy));
      const maximum=Math.max(1,radius/(size*.18)*1.08);
      const scale=1+(maximum-1)*growth**4;
      overlay.style.transform=`translate3d(${x}px,${y}px,0) rotate(${growth*30}deg) scale(${scale})`;
    }
    const showWave=local>=height*1.1 && scrollY<end;
    wave.style.visibility=showWave?'visible':'hidden';
    if (showWave) {
      const progress=clamp((scrollY-pinEnd)/height);
      const edge=1150-550*progress;
      const amplitude=60+460*progress;
      const rise=40+240*progress;
      path.setAttribute('d',`M0 0H1440V${edge} C1200 ${edge+amplitude} 1080 ${edge+amplitude} 792 ${edge} C504 ${edge-rise} 360 ${edge-rise} 0 ${edge}Z`);
    }
  }
  function schedule() { if(!scheduled){scheduled=true;requestAnimationFrame(update);} }
  function invalidate() { dirty=true; schedule(); }
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',invalidate,{passive:true});
  reduced.addEventListener('change',invalidate);
  document.fonts.ready.then(invalidate);
  window.addEventListener('beforeprint',restore);
  window.addEventListener('afterprint',invalidate);
  update();
})();

// Button labels roll upward word by word, then reset to an identical copy.
(() => {
  const { gsap } = window;
  if (!gsap) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = matchMedia('(hover: hover) and (pointer: fine)');
  const targets = [...document.querySelectorAll('.header-contact,.menu-toggle,.project-detail,.text-link,.button,.filter')];
  const animations = new Map();
  function prepare(target) {
    if (!target.hasAttribute('aria-label')) {
      const label = target.cloneNode(true);
      label.querySelectorAll('svg,[aria-hidden="true"]').forEach(node => node.remove());
      target.setAttribute('aria-label', label.textContent.replace(/\s+/g, ' ').trim());
    }
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT, {
      acceptNode: node => node.parentElement.closest('svg,.contact-mark,.menu-sign,.button-roll-label') || !node.textContent.trim()
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      const label = document.createElement('span');
      label.className = 'button-roll-label';
      label.setAttribute('aria-hidden', 'true');
      node.textContent.split(/(\s+)/).forEach(word => {
        if (!word.trim()) { label.append(document.createTextNode(word)); return; }
        const viewport = document.createElement('span');
        viewport.className = 'button-roll-word';
        const copy = document.createElement('span');
        copy.className = 'button-roll-copy';
        copy.textContent = copy.dataset.text = word;
        viewport.append(copy);
        label.append(viewport);
      });
      node.replaceWith(label);
    });
    return [...target.querySelectorAll('.button-roll-copy')];
  }
  function reset(target) {
    animations.get(target)?.kill();
    animations.delete(target);
    gsap.set(target.querySelectorAll('.button-roll-copy'), { clearProps:'transform' });
  }
  targets.forEach(target => {
    prepare(target);
    function play() {
      const words = prepare(target); // Menu / Close replaces its label after a click.
      if (motion.matches || !pointer.matches || animations.has(target)) return;
      animations.set(target, gsap.fromTo(words, { yPercent:0 }, {
        yPercent:-110, duration:.5, stagger:.08, ease:'power2.out',
        onComplete:() => reset(target)
      }));
    }
    target.addEventListener('pointerenter', play);
    target.addEventListener('focusin', play);
    target.addEventListener('click', () => reset(target));
  });
  function resetAll() { targets.forEach(reset); }
  motion.addEventListener('change', resetAll);
  pointer.addEventListener('change', resetAll);
  window.addEventListener('blur', resetAll);
  window.addEventListener('beforeprint', resetAll);
})();
