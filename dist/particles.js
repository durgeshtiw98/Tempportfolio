// One particle system that spins as a 3D orb, morphs into a shape for each
// section, scatters on click inside the hero, and parts around the cursor.
(() => {
  const canvas = document.querySelector('.particle-field');
  const signature = document.querySelector('.particle-signature canvas');
  const hero = document.querySelector('.hero');
  const contact = document.getElementById('contact');
  const stage = document.querySelector('.hero-stage') || hero;
  const photo = document.querySelector('.profile-photo');
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sections = ['home', 'projects', 'lab', 'about', 'journey', 'stack', 'contact'].map(id => document.getElementById(id));
  const SAMPLE = 200, PULSE = 1100, REPEL = 90, CYCLE = 3600;
  let w, h, scale, color = '#f97316', points = [], raf = 0, pulseUntil = 0, pointer = null, ready = false;
  // Per section: a shape (null = orb, array = lines that cycle) and where it
  // sits, either a viewport position or an anchor element it draws inside.
  const contactLines = ['Say hi', '@', 'Let’s build'];
  const stations = [
    { shape:'face', x:.72, y:.42, size:.62 },
    { shape:null, x:.78, y:.5, size:.42 },
    { shape:null, x:.72, y:.5, size:.36, flat:true },
    { shape:'portrait', anchor:photo },
    { shape:'C++', x:.75, y:.5, size:.32 },
    { shape:'</>', x:.75, y:.5, size:.32 },
    { shape:contactLines, x:.76, y:.6, size:.2, maxWidth:.34 }
  ];
  const shapes = {};
  const rand = n => { const x = Math.sin(n * 127.1 + 19.7) * 43758.5453; return x - Math.floor(x); };

  // Each shape is a list of points normalised to a box of height 1, centred on
  // 0; `aspect` is that box's width over its height.
  function sample(draw, keep, width = SAMPLE, height = SAMPLE) {
    const buffer = document.createElement('canvas');
    buffer.width = width; buffer.height = height;
    const b = buffer.getContext('2d', { willReadFrequently:true });
    draw(b, width, height);
    const data = b.getImageData(0, 0, width, height).data;
    const found = [];
    for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      if (keep(data[i], data[i + 1], data[i + 2], data[i + 3], x + y * width)) found.push({ x:(x - width / 2) / height, y:y / height - .5 });
    }
    // Deterministic shuffle so neighbouring particles spread across the whole shape.
    for (let i = found.length - 1; i > 0; i--) { const j = Math.floor(rand(i + 77) * (i + 1)); [found[i], found[j]] = [found[j], found[i]]; }
    found.aspect = width / height;
    return found;
  }
  function textShape(text) {
    const font = `700 ${SAMPLE * .62}px 'Plus Jakarta Sans', sans-serif`;
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = font;
    const width = Math.min(SAMPLE * 4, Math.max(SAMPLE, Math.ceil(probe.measureText(text).width + SAMPLE * .2)));
    return sample((b, bw, bh) => {
      b.fillStyle = '#fff'; b.textAlign = 'center'; b.textBaseline = 'middle'; b.font = font;
      b.fillText(text, bw / 2, bh / 2, bw * .94);
    }, (r, g, bl, a) => a > 128, width);
  }
  // The whole photo for the About section; darker areas get more particles.
  function portraitShape(image) {
    const height = SAMPLE, width = Math.round(SAMPLE * image.naturalWidth / image.naturalHeight);
    return sample((b, bw, bh) => b.drawImage(image, 0, 0, bw, bh), (r, g, bl, a, n) => {
      const darkness = 1 - (.299 * r + .587 * g + .114 * bl) / 255;
      return rand(n + 13) < Math.pow(darkness, 1.6) * 1.3;
    }, width, height);
  }
  function asteriskShape() {
    return sample(b => {
      b.fillStyle = '#fff'; b.translate(SAMPLE / 2, SAMPLE / 2);
      for (let i = 0; i < 3; i++) { b.fillRect(-SAMPLE * .09, -SAMPLE * .45, SAMPLE * .18, SAMPLE * .9); b.rotate(Math.PI / 3); }
    }, (r, g, bl, a) => a > 128);
  }
  // Dark pixels of the portrait's face crop (hair, brows, eyes, beard) become particles.
  function faceShape(image) {
    const crop = { x:.27, y:.2, w:.44, h:.52 };
    return sample(b => {
      const sw = image.naturalWidth * crop.w, sh = image.naturalHeight * crop.h;
      const dw = SAMPLE * sw / sh;
      b.drawImage(image, image.naturalWidth * crop.x, image.naturalHeight * crop.y, sw, sh, (SAMPLE - dw) / 2, 0, dw, SAMPLE);
    }, (r, g, bl, a, n) => {
      if (a < 128) return false;
      const darkness = 1 - (.299 * r + .587 * g + .114 * bl) / 255;
      return rand(n) < Math.pow(darkness, 2.2) * 1.6;
    });
  }
  function buildShapes() {
    shapes.asterisk = asteriskShape();
    ['C++', '</>', ...contactLines].forEach(text => { shapes[text] = textShape(text); });
    const image = new Image();
    image.onload = () => { shapes.face = faceShape(image); shapes.portrait = portraitShape(image); };
    image.src = 'assets/durgesh-tiwari.png';
  }

  function resize() {
    w = innerWidth; h = innerHeight; scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = w * scale; canvas.height = h * scale; ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const count = w < 700 ? 900 : 1800;
    if (points.length !== count) {
      // Fibonacci sphere coordinates for the orb; start scattered across the screen.
      points = Array.from({ length:count }, (_, i) => {
        const y = 1 - (i + .5) / count * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996;
        return { ox:Math.cos(a) * r, oy:y, oz:Math.sin(a) * r, seed:rand(i + 9000), x:rand(i) * w, y:rand(i + 5000) * h, vx:0, vy:0 };
      });
    }
    readColor();
    drawSignature(); schedule();
  }
  function readColor() { color = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#f97316'; }
  // Footer name as thrown dust: a handful flies in from the lower left, drifts
  // and swirls on the air, then slowly settles grain by grain into the letters.
  // The cursor kicks the dust up again; a click throws a fresh handful.
  const dust = { grains:[], width:0, height:0, ctx:null, raf:0, start:0, last:0, played:false, pointer:null };
  function drawSignature() {
    const box = signature.getBoundingClientRect(); if (!box.width) return;
    const d = Math.min(devicePixelRatio || 1, 2); signature.width = box.width*d; signature.height = box.height*d;
    const c = signature.getContext('2d'); c.setTransform(d,0,0,d,0,0);
    const buffer = document.createElement('canvas'); buffer.width = Math.ceil(box.width); buffer.height = Math.ceil(box.height);
    const b = buffer.getContext('2d'); b.fillStyle = '#fff'; b.textAlign = 'center'; b.textBaseline = 'middle';
    let size = Math.min(box.height*.56, box.width/6.5); b.font = `700 ${size}px 'Plus Jakarta Sans', sans-serif`; b.fillText('Durgesh Tiwari', box.width/2, box.height/2, box.width*.94);
    const pixels = b.getImageData(0,0,buffer.width,buffer.height).data;
    const gap = box.width < 600 ? 4 : 5;
    const grains = [];
    for(let y=0;y<buffer.height;y+=gap) for(let x=0;x<buffer.width;x+=gap) if(pixels[(y*buffer.width+x)*4+3]>100 && rand(x+y*box.width)>.06) {
      const n = grains.length;
      grains.push({ tx:x, ty:y, x, y, vx:0, vy:0, seed:rand(n + 4242), alpha:.55 + rand(n + 99) * .45 });
    }
    Object.assign(dust, { grains, width:box.width, height:box.height, ctx:c });
    if (dust.played && !dust.raf) renderDust(1);
    else if (!dust.played) c.clearRect(0, 0, box.width, box.height);
  }
  function renderDust(settledAll) {
    const { ctx:c, grains } = dust;
    c.clearRect(0, 0, dust.width, dust.height);
    c.fillStyle = '#ff710e';
    for (const g of grains) {
      c.globalAlpha = settledAll ? g.alpha : g.alpha * Math.min(1, g.fade ?? 1);
      c.fillRect(settledAll ? g.tx : g.x, settledAll ? g.ty : g.y, 2.5, 2.5);
    }
    c.globalAlpha = 1;
  }
  function throwDust() {
    if (!dust.grains.length) return;
    if (reduced.matches) { dust.played = true; renderDust(1); return; }
    const { width:bw, height:bh } = dust;
    dust.grains.forEach((g, i) => {
      // Leave the hand from the lower left, flung up and to the right.
      g.x = -20 + rand(i + 1) * bw * .15; g.y = bh + 10 + rand(i + 2) * 40;
      g.vx = 6 + rand(i + 3) * 14; g.vy = -(5 + rand(i + 4) * 11);
      g.delay = rand(i + 5) * 900;                 // grains leave the hand over ~1s
      g.settle = 1600 + rand(i + 6) * 2600;        // then take 1.6–4.2s to come to rest
      g.fade = 0;
    });
    dust.played = true;
    dust.start = dust.last = performance.now();
    if (!dust.raf) dust.raf = requestAnimationFrame(stepDust);
  }
  function stirDust() { if (dust.played && !dust.raf && !reduced.matches) { dust.last = performance.now(); dust.raf = requestAnimationFrame(stepDust); } }
  function stepDust(now) {
    dust.raf = 0;
    const f = Math.min(3, (now - dust.last) / 16.67); dust.last = now;
    const elapsed = now - dust.start;
    let moving = false;
    for (const g of dust.grains) {
      const age = elapsed - (g.delay || 0);
      if (age < 0) { moving = true; continue; }
      // Pull toward the letter ramps from 0 to 1, so grains fly freely first.
      const t = Math.min(1, Math.max(0, (age - 500) / g.settle));
      const pull = t * t * (3 - 2 * t);
      g.fade = Math.min(1, age / 400);
      const swirl = (1 - pull) * .35;
      g.vx += (Math.sin(g.y * .02 + now * .0016 + g.seed * 9) * swirl + (g.tx - g.x) * .045 * pull) * f;
      g.vy += (Math.cos(g.x * .018 + now * .0013 + g.seed * 7) * swirl + .16 * (1 - pull) + (g.ty - g.y) * .045 * pull) * f;
      if (dust.pointer) {
        const dx = g.x - dust.pointer.x, dy = g.y - dust.pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < 3600 && d2 > .01) { const dd = Math.sqrt(d2), k = (1 - dd / 60) * 1.8; g.vx += dx / dd * k * f; g.vy += dy / dd * k * f - .4 * f; }
      }
      // Air drag thickens as the grain settles, so it lands softly.
      const drag = Math.pow(.985 - pull * .2, f);
      g.vx *= drag; g.vy *= drag;
      g.x += g.vx * f; g.y += g.vy * f;
      if (pull < 1 || Math.abs(g.x - g.tx) > .3 || Math.abs(g.y - g.ty) > .3 || Math.abs(g.vx) + Math.abs(g.vy) > .05) moving = true;
    }
    renderDust(0);
    if (moving || dust.pointer) dust.raf = requestAnimationFrame(stepDust);
    else renderDust(1);
  }
  const signatureBox = signature.parentElement;
  new IntersectionObserver(([entry]) => { if (entry.isIntersecting && !dust.played) throwDust(); }, { threshold:.35 }).observe(signatureBox);
  signatureBox.addEventListener('click', throwDust);
  signatureBox.addEventListener('pointermove', event => {
    const box = signature.getBoundingClientRect();
    dust.pointer = { x:event.clientX - box.left, y:event.clientY - box.top };
    stirDust();
  });
  signatureBox.addEventListener('pointerleave', () => { dust.pointer = null; });

  function draw(now) {
    raf = 0; ctx.clearRect(0, 0, w, h); if (reduced.matches) return;
    const footer = document.querySelector('.particle-signature').getBoundingClientRect();
    if (footer.top < h * .9) return;
    let index = 0; sections.forEach((section, i) => { if (section && section.getBoundingClientRect().top < h * .55) index = i; });
    const station = stations[index];
    // Hero pin progress: the face breaks into the orb as soon as scrolling
    // starts, the orb fades while the star grows, and returns after the wave.
    const stageBox = stage.getBoundingClientRect();
    const heroProgress = Math.max(0, Math.min(1, -stageBox.top / Math.max(1, stageBox.height - h)));
    const ease = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
    const fade = 1 - ease((heroProgress - .05) / .3) * (1 - ease((h * .9 - stageBox.bottom) / (h * .5)));
    if (fade <= .01) { photo?.classList.remove('is-particle'); raf = requestAnimationFrame(draw); return; }
    const heroBroken = index === 0 && heroProgress > .04;
    const narrow = w < 700;
    const key = Array.isArray(station.shape) ? station.shape[Math.floor(now / CYCLE) % station.shape.length] : station.shape;
    const shape = ready && now >= pulseUntil && key && !heroBroken ? shapes[key] : null;
    let cx, cy, size;
    if (station.anchor) {
      const box = station.anchor.getBoundingClientRect();
      cx = box.left + box.width / 2; cy = box.top + box.height / 2; size = box.height * .94;
    } else {
      cx = w * (narrow ? .5 : station.x); cy = h * station.y;
      size = Math.min(h * station.size, 560, w * (narrow ? .9 : station.maxWidth || .5) / (shape?.aspect || 1));
    }
    photo?.classList.toggle('is-particle', !!(station.anchor === photo && shape));
    const t = now * .0004, spin = t * 1.6, tilt = station.flat ? 1.15 : .35;
    const cosS = Math.cos(spin), sinS = Math.sin(spin), cosT = Math.cos(tilt), sinT = Math.sin(tilt);
    const radius = size * .42;
    ctx.fillStyle = color;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      let tx, ty, depth = 1;
      if (!ready) { tx = p.x; ty = p.y; }
      else if (shape && shape.length) {
        const s = shape[i % shape.length];
        const wobble = i >= shape.length ? 3 : 0; // reused points get a little jitter
        tx = cx + s.x * size + (rand(i + 31) - .5) * wobble;
        ty = cy + s.y * size + (rand(i + 63) - .5) * wobble;
      } else {
        const x1 = p.ox * cosS - p.oz * sinS, z1 = p.ox * sinS + p.oz * cosS;
        const y2 = p.oy * cosT - z1 * sinT, z2 = p.oy * sinT + z1 * cosT;
        const breathe = 1 + .06 * Math.sin(t * 3 + p.seed * 6);
        tx = cx + x1 * radius * breathe; ty = cy + y2 * radius * breathe;
        depth = .35 + (z2 + 1) * .325;
      }
      // Spring toward the target; slower particles give the morph its stagger.
      const k = .018 + p.seed * .035;
      p.vx = (p.vx + (tx - p.x) * k) * .84;
      p.vy = (p.vy + (ty - p.y) * k) * .84;
      if (pointer) {
        const dx = p.x - pointer.x, dy = p.y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < REPEL * REPEL && d2 > .01) { const d = Math.sqrt(d2), f = (1 - d / REPEL) * 2.4; p.vx += dx / d * f; p.vy += dy / d * f; }
      }
      p.x += p.vx; p.y += p.vy;
      ctx.globalAlpha = (.3 + p.seed * .7) * depth * fade;
      const s = p.seed > .85 ? 3 : 2;
      ctx.fillRect(p.x, p.y, s, s);
    }
    ctx.globalAlpha = 1; raf = requestAnimationFrame(draw);
  }
  function schedule() { if (!raf && !reduced.matches) raf = requestAnimationFrame(draw); }
  function scatter(event) {
    if (event.target.closest('a,button,input')) return;
    points.forEach(p => {
      const dx = p.x - event.clientX, dy = p.y - event.clientY, d = Math.hypot(dx, dy) || 1, force = 14 + p.seed * 22;
      p.vx += dx / d * force; p.vy += dy / d * force;
    });
    pulseUntil = performance.now() + PULSE;
    schedule();
  }

  addEventListener('resize', resize, { passive:true });
  addEventListener('scroll', schedule, { passive:true });
  addEventListener('pointermove', event => { pointer = { x:event.clientX, y:event.clientY }; }, { passive:true });
  document.documentElement.addEventListener('pointerleave', () => { pointer = null; });
  hero?.addEventListener('click', scatter);
  contact?.addEventListener('click', scatter);
  new MutationObserver(readColor).observe(document.documentElement, { attributes:true, attributeFilter:['data-theme'] });
  reduced.addEventListener('change', () => { if (reduced.matches) { cancelAnimationFrame(raf); raf = 0; ctx.clearRect(0, 0, w, h); } else schedule(); });
  document.fonts.ready.then(() => { drawSignature(); buildShapes(); });
  // Particles hold their scattered start until the preloader curtain lifts.
  Promise.resolve(window.preloaderDone).then(() => { ready = true; schedule(); });
  resize();
})();
