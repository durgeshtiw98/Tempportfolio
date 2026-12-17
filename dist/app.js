'use strict';

const root = document.documentElement;
const themeToggle = document.querySelector('.theme-toggle');
try { const saved = localStorage.getItem('durgesh-editorial-theme'); if (saved === 'dark' || saved === 'light') root.dataset.theme = saved; } catch {}
function updateThemeLabel() {
  themeToggle.setAttribute('aria-label', `Switch to ${root.dataset.theme === 'dark' ? 'light' : 'dark'} mode`);
  document.querySelector('meta[name="theme-color"]').content = root.dataset.theme === 'dark' ? '#000000' : '#ffffff';
}
updateThemeLabel();
// Reveal a snapshot of the new theme from the control, without locking scroll.
const themeMotion = matchMedia('(prefers-reduced-motion: reduce)');
let themeTransition;
// The new theme washes in as a diagonal sweep of soft, drifting blobs: a
// linear-gradient front plus six radial blobs, each mask layer sliding from
// one corner to the other at a slightly different angle.
const BLOBS = [[24, 30, 70, 3], [30, 38, 63, -2], [22, 46, 54, 3.5], [28, 54, 47, -3], [25, 62, 38, 2], [21, 70, 31, -3.5]];
function blobPosition(offset, drift, reverse) {
  const x = offset + drift, y = offset - drift;
  return reverse ? `${100 - x}% ${100 - y}%` : `${x}% ${y}%`;
}
function blobReveal(reverse) {
  const layers = [
    { image:`linear-gradient(to ${reverse ? 'top left' : 'bottom right'}, #000 42%, transparent 51%)`, drift:0 },
    ...BLOBS.map(([size, x, y, drift]) => ({
      image:`radial-gradient(circle ${size}vmax at ${reverse ? 100 - x : x}% ${reverse ? 100 - y : y}%, #000 0 35%, rgb(0 0 0 / .6) 65%, transparent 100%)`,
      drift
    }))
  ];
  const base = { maskImage:layers.map(layer => layer.image).join(', '), maskSize:'300% 300%', maskRepeat:'no-repeat' };
  return root.animate([
    { ...base, maskPosition:layers.map(layer => blobPosition(78, layer.drift, reverse)).join(', ') },
    { ...base, maskPosition:layers.map(layer => blobPosition(0, -layer.drift, reverse)).join(', ') }
  ], { duration:1100, easing:'cubic-bezier(.35,.2,.2,1)', pseudoElement:'::view-transition-new(root)' });
}
function applyTheme(theme) {
  root.dataset.theme = theme;
  try { localStorage.setItem('durgesh-editorial-theme', theme); } catch {}
  updateThemeLabel();
}
function finishThemeTransition() {
  if (!themeTransition) return;
  const active = themeTransition;
  themeTransition = null;
  active.transition?.skipTransition();
  clearTimeout(active.timer);
  active.layer?.remove();
  applyTheme(active.theme);
  root.classList.remove('theme-transitioning');
  themeToggle.removeAttribute('aria-busy');
  themeToggle.removeAttribute('aria-disabled');
}
themeToggle.addEventListener('click', event => {
  if (themeTransition) return;
  const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  if (themeMotion.matches || document.hidden) { applyTheme(theme); return; }
  const box = themeToggle.getBoundingClientRect();
  const x = event.detail ? event.clientX : box.x + box.width / 2;
  const y = event.detail ? event.clientY : box.y + box.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 8;
  root.style.setProperty('--theme-x', `${x}px`);
  root.style.setProperty('--theme-y', `${y}px`);
  root.style.setProperty('--theme-radius', `${radius}px`);
  const active = themeTransition = { theme };
  themeToggle.setAttribute('aria-busy', 'true');
  themeToggle.setAttribute('aria-disabled', 'true');
  if (typeof document.startViewTransition === 'function') {
    root.classList.add('theme-transitioning');
    try {
      active.transition = document.startViewTransition(() => applyTheme(theme));
      active.transition.ready.then(() => blobReveal(theme === 'dark')).catch(() => {});
      active.transition.finished.catch(() => {}).finally(() => {
        if (themeTransition === active) finishThemeTransition();
      });
      active.timer = setTimeout(finishThemeTransition, 2400);
      return;
    } catch { root.classList.remove('theme-transitioning'); }
  }
  // Older browsers use the same expanding curtain, then uncover the new page.
  const layer = active.layer = document.createElement('div');
  layer.className = 'theme-curtain';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.background = theme === 'dark' ? '#000000' : '#ffffff';
  layer.style.width = layer.style.height = `${radius * 2}px`;
  document.body.append(layer);
  active.timer = setTimeout(() => {
    if (themeTransition !== active) return;
    applyTheme(theme);
    layer.classList.add('theme-curtain-finished');
    active.timer = setTimeout(finishThemeTransition, 250);
  }, 1100);
});
themeMotion.addEventListener('change', () => { if (themeMotion.matches) finishThemeTransition(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) finishThemeTransition(); });
window.addEventListener('beforeprint', finishThemeTransition);

const header = document.querySelector('.site-header');
const menuToggle = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.nav-links');
const backdrop = document.querySelector('.menu-backdrop');
function updatePageLock() {
  const menuOpen = navigation.classList.contains('open');
  document.body.style.overflow = menuOpen || document.querySelector('dialog[open]') ? 'hidden' : '';
  document.querySelector('main').inert = menuOpen;
  document.querySelector('footer').inert = menuOpen;
  backdrop.hidden = !menuOpen;
}
function closeMenu(restoreFocus = false) {
  if (!navigation.classList.contains('open')) return;
  navigation.classList.remove('open');
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-label', 'Open navigation');
  menuToggle.querySelector('.menu-word').textContent = 'Menu';
  menuToggle.querySelector('.menu-sign').textContent = '=';
  updatePageLock();
  if (restoreFocus) menuToggle.focus({ preventScroll: true });
}
menuToggle.addEventListener('click', () => {
  const isOpen = navigation.classList.toggle('open');
  menuToggle.setAttribute('aria-expanded', String(isOpen));
  menuToggle.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
  menuToggle.querySelector('.menu-word').textContent = isOpen ? 'Close' : 'Menu';
  menuToggle.querySelector('.menu-sign').textContent = isOpen ? '×' : '=';
  updatePageLock();
  if (isOpen) navigation.querySelector('a').focus({ preventScroll: true });
});
header.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
backdrop.addEventListener('click', () => closeMenu(true));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeMenu(true);
  if (event.key !== 'Tab' || !navigation.classList.contains('open') || document.querySelector('dialog[open]')) return;
  const focusable = [...header.querySelectorAll('a,button')].filter(element => element.getClientRects().length);
  const first = focusable[0], last = focusable.at(-1);
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
});
const navigationLinks = [...document.querySelectorAll('.nav-link')];
const sections = [...document.querySelectorAll('main section[id]')];
let scrollScheduled = false;
let observedSection;
function updateNavigation() {
  header.classList.toggle('scrolled', window.scrollY > 25);
  let current = sections[0].id;
  for (const section of sections) if (section.getBoundingClientRect().top <= 160) current = section.id;
  if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) current = sections.at(-1).id;
  for (const link of navigationLinks) {
    const active = link.hash === `#${current}`;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
  if (current !== observedSection) {
    observedSection = current;
    root.dataset.section = current;
    document.dispatchEvent(new Event('portfolio:sectionchange'));
  }
  const range = document.documentElement.scrollHeight - window.innerHeight;
  root.style.setProperty('--page-progress', String(range > 0 ? Math.max(0, Math.min(1, window.scrollY / range)) : 0));
  scrollScheduled = false;
}
window.addEventListener('scroll', () => {
  if (!scrollScheduled) { scrollScheduled = true; requestAnimationFrame(updateNavigation); }
}, { passive: true });
updateNavigation();
document.getElementById('year').textContent = new Date().getFullYear();

const filters = [...document.querySelectorAll('.filter')];
filters.forEach(button => button.addEventListener('click', () => {
  filters.forEach(filter => {
    const active = filter === button;
    filter.classList.toggle('active', active);
    filter.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('.project-card').forEach(card => {
    card.hidden = button.dataset.filter !== 'all' && card.dataset.category !== button.dataset.filter;
  });
}));

const projects = {
  sidewatch: {
    title: 'Sidewatch', category: 'Sensor fusion · Real-time systems',
    description: 'A simulated blind-spot collision warning system for large vehicles, combining camera observations with vehicle speed, position, and heading.',
    metrics: [['4.5×', 'vs. Python backend¹'], ['107', 'passing tests'], ['1.2M', 'synthetic frames']],
    points: [
      'Dependency-free C++17 tracking and time-to-collision core, exposed to Python through a C ABI and ctypes. The ~4.5× speedup was measured on a synthetic 24-object benchmark.',
      'Three time-to-collision estimators, optional LiDAR fusion, ego-motion compensation, and graded warnings.',
      'Deterministic replay across 100,000 synthetic scenarios and 1.2 million frames, with C++ / Python parity checks and sanitizer runs.',
      'ROS 2 nodes and rosbag replay adapters, plus a Waymo Open Dataset Perception v2 Parquet reader for camera images and bounding boxes, tested on artificial fixtures.'
    ], stack: ['C++17', 'Python', 'ROS 2', 'ctypes', 'Sensor fusion'], github: 'https://github.com/codemonk33/Sidewatch'
  },
  orders: {
    title: 'Lock-Free Order Processing', category: 'Concurrency · Low latency',
    description: 'An order-processing simulator replaying historical Coinbase data through a lock-free pipeline, with no heap allocations on the hot path.',
    metrics: [['255K', 'orders per second'], ['127 ns', 'P50 latency'], ['80M', 'orders replayed']],
    points: [
      'Lock-free single-producer / single-consumer ring buffers with acquire and release atomics.',
      'A lock-free memory pool with version tags to prevent the ABA problem, and zero hot-path heap allocations.',
      'Latency tracking from P50 through P999 in an HDR histogram. Figures are simulator benchmarks on the historical replay workload; they do not represent end-to-end exchange execution latency.'
    ], stack: ['C++17', 'Linux', 'Atomics', 'SPSC ring buffers', 'HDR histogram']
  },
  cuda: {
    title: 'CUDA Motion Estimation', category: 'GPU computing · Computer vision',
    description: 'Frame-to-frame motion estimation using 16 × 16 block matching on sum of absolute differences (SAD) cost, with both a CPU reference and CUDA implementation.',
    metrics: [['16 × 16', 'block matching'], ['CPU + GPU', 'implementation paths']],
    points: [
      'A CPU reference path provides a baseline for the CUDA implementation.',
      'The CUDA path assigns one thread per block for SAD-based motion search.',
      'Cost gating rejects weak matches, and exponential moving average smoothing stabilizes motion estimates over time.'
    ], stack: ['C++17', 'CUDA', 'SAD block matching', 'Temporal smoothing']
  },
  onnx: {
    title: 'Embedding Inference Service', category: 'Machine learning · Inference',
    description: 'A Python and FastAPI embedding service using ONNX Runtime, with a MiniLM model exported to include pooling directly inside the graph.',
    metrics: [['2.5 ms', 'CPU latency · batch 1'], ['0.9999999', 'cosine vs. PyTorch'], ['16', 'concurrent clients']],
    points: [
      'Exported MiniLM to ONNX with pooling inside the graph, reducing CPU latency from 8.0 ms to 2.5 ms at batch size 1.',
      'Validated output fidelity against PyTorch with 0.9999999 cosine similarity.',
      'Load tested the FastAPI service with 16 concurrent clients and zero errors.'
    ], stack: ['Python', 'FastAPI', 'ONNX Runtime', 'MiniLM', 'PyTorch']
  }
};
const dialog = document.getElementById('project-dialog');
const githubLink = document.getElementById('dialog-github');
function setText(id, text) { document.getElementById(id).textContent = text; }
document.querySelectorAll('.project-detail').forEach(button => button.addEventListener('click', () => {
  const project = projects[button.dataset.project];
  setText('dialog-title', project.title);
  setText('dialog-category', project.category);
  setText('dialog-description', project.description);
  const metrics = document.getElementById('dialog-metrics');
  metrics.replaceChildren(...project.metrics.map(([value, label]) => {
    const div = document.createElement('div');
    const strong = document.createElement('strong');
    const span = document.createElement('span');
    strong.textContent = value; span.textContent = label; div.append(strong, span); return div;
  }));
  document.getElementById('dialog-points').replaceChildren(...project.points.map(point => {
    const li = document.createElement('li'); li.textContent = point; return li;
  }));
  document.getElementById('dialog-stack').replaceChildren(...project.stack.map(tag => {
    const span = document.createElement('span'); span.textContent = tag; return span;
  }));
  githubLink.hidden = !project.github;
  if (project.github) githubLink.href = project.github;
  else githubLink.removeAttribute('href');
  dialog.showModal();
  updatePageLock();
}));
document.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  const bounds = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
});
dialog.addEventListener('close', updatePageLock);

let toastTimeout;
function toast(message) {
  const element = document.getElementById('toast');
  element.textContent = message; element.classList.add('visible');
  clearTimeout(toastTimeout); toastTimeout = setTimeout(() => element.classList.remove('visible'), 3500);
}
document.getElementById('copy-email').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('tiwaridurgesh0904@gmail.com');
    toast('Email address copied.');
  } catch { toast('Email: tiwaridurgesh0904@gmail.com'); }
});

// A small, local command interface for the reference's terminal control.
const terminal = document.getElementById('terminal-dialog');
const terminalInput = document.getElementById('terminal-input');
const terminalLog = document.getElementById('terminal-log');
document.querySelector('.terminal-toggle').addEventListener('click', () => {
  closeMenu();
  terminal.showModal();
  updatePageLock();
  terminalInput.focus();
});
document.querySelector('.terminal-close').addEventListener('click', () => terminal.close());
terminal.addEventListener('close', updatePageLock);
terminal.addEventListener('click', event => {
  const bounds = terminal.getBoundingClientRect();
  if (event.target === terminal && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) terminal.close();
});
function terminalLine(text) {
  const line = document.createElement('p');
  line.textContent = text;
  terminalLog.append(line);
  terminalLog.scrollTop = terminalLog.scrollHeight;
}
document.getElementById('terminal-form').addEventListener('submit', event => {
  event.preventDefault();
  const command = terminalInput.value.trim().toLowerCase().slice(0, 80);
  terminalInput.value = '';
  if (!command) return;
  terminalLine(`durgesh@portfolio:~$ ${command}`);
  const destinations = { home:'home', works:'projects', projects:'projects', about:'about', journey:'journey', experience:'experience', education:'education', lab:'lab', stack:'stack', contact:'contact' };
  if (command === 'help') terminalLine('home · works · about · journey · education · lab · stack · contact\nwhoami · theme · clear');
  else if (command === 'whoami') terminalLine('Durgesh Tiwari. C++ and Python engineer building real-time systems, XR engines, and on-device machine learning.');
  else if (command === 'theme') themeToggle.click();
  else if (command === 'clear') terminalLog.replaceChildren();
  else if (Object.hasOwn(destinations, command)) {
    const destination = destinations[command];
    terminal.close();
    if (location.hash !== `#${destination}`) location.hash = destination;
    else smoothScrollTo(document.getElementById(destination));
  } else terminalLine(`Unknown command: ${command}. Type help for the available commands.`);
});
const utcFormatter = new Intl.DateTimeFormat('en-GB', { timeZone:'UTC', hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false });
function updateClocks() {
  const text = `${utcFormatter.format(new Date())} UTC`;
  document.querySelectorAll('[data-utc-clock]').forEach(clock => { clock.textContent = text; });
}
updateClocks();
setInterval(updateClocks, 1000);
