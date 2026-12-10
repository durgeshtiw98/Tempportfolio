'use strict';

// Cursor-driven perspective and artwork parallax, inspired by:
// https://demos.gsap.com/demo/cursor-driven-perspective-tilt/
(() => {
  const { gsap } = window;
  if (!gsap) return;
  const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const cards = [...document.querySelectorAll('.project-card')].map(card => {
    let row = card.querySelector('.project-card-surface');
    if (!row) {
      row = document.createElement('div');
      row.className = 'project-card-surface';
      row.append(...card.childNodes);
      card.append(row);
    }
    const visual = card.querySelector('.project-visual');
    let hitArea = visual.closest('.project-visual-frame');
    if (!hitArea) {
      hitArea = document.createElement('div');
      hitArea.className = 'project-visual-frame';
      visual.replaceWith(hitArea);
      hitArea.append(visual);
    }
    const surface = visual;
    const artwork = document.createElement('div');
    artwork.className = 'project-art';
    artwork.append(...[...visual.children].filter(node => !node.matches('.visual-label, .visual-metric')));
    visual.prepend(artwork);
    return { card, surface, artwork, hitArea };
  });
  let cleanup = () => {};

  function refresh() {
    cleanup();
    if (!motion.matches) return;
    const removers = [];
    const resets = [];
    const listen = (target, name, handler, options) => {
      target.addEventListener(name, handler, options);
      removers.push(() => target.removeEventListener(name, handler, options));
    };
    cards.forEach(({ card, surface, artwork, hitArea }) => {
      card.classList.add('has-tilt');
      gsap.set(surface, { transformPerspective: 1050, transformOrigin: '50% 50%' });
      const settings = { duration: .45, ease: 'power3.out' };
      const rotateX = gsap.quickTo(surface, 'rotationX', settings);
      const rotateY = gsap.quickTo(surface, 'rotationY', settings);
      const lift = gsap.quickTo(surface, 'y', settings);
      const artX = gsap.quickTo(artwork, 'x', settings);
      const artY = gsap.quickTo(artwork, 'y', settings);
      const tweens = [rotateX, rotateY, lift, artX, artY];
      let engaged = false;
      function reset() {
        if (!engaged) return;
        engaged = false;
        rotateX(0); rotateY(0); lift(0); artX(0); artY(0);
      }
      function move(event) {
        if (event.pointerType !== 'mouse' || event.buttons || document.querySelector('dialog[open]') || card.closest('[inert]')) return;
        // Measure the stable article, not the rotating surface, to avoid feedback jitter.
        const bounds = hitArea.getBoundingClientRect();
        if (!bounds.width || !bounds.height) return;
        const x = Math.max(-1, Math.min(1, (event.clientX - bounds.left) / bounds.width * 2 - 1));
        const y = Math.max(-1, Math.min(1, (event.clientY - bounds.top) / bounds.height * 2 - 1));
        engaged = true;
        rotateX(-y * 7);
        rotateY(x * 7);
        lift(-3);
        artX(x * 8);
        artY(y * 6);
      }
      listen(hitArea, 'pointermove', move);
      listen(hitArea, 'pointerleave', reset);
      listen(card, 'pointercancel', reset);
      listen(card, 'focusin', reset);
      resets.push(reset);
      removers.push(() => {
        tweens.forEach(tween => tween.tween.kill());
        gsap.set([surface, artwork], { clearProps: 'transform,transformOrigin' });
        card.classList.remove('has-tilt');
      });
    });
    const resetAll = () => resets.forEach(reset => reset());
    listen(document, 'scroll', resetAll, { capture: true, passive: true });
    listen(document, 'click', resetAll, true);
    listen(document, 'portfolio:sectionchange', resetAll);
    listen(window, 'blur', resetAll);
    listen(window, 'resize', resetAll, { passive: true });
    cleanup = () => { removers.forEach(remove => remove()); cleanup = () => {}; };
  }
  motion.addEventListener('change', refresh);
  refresh();
})();
