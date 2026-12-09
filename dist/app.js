'use strict';

const root = document.documentElement;
const themeToggle = document.querySelector('.theme-toggle');
try { if (localStorage.getItem('durgesh-theme') === 'dark') root.dataset.theme = 'dark'; } catch {}
function updateThemeLabel() {
  themeToggle.setAttribute('aria-label', `Switch to ${root.dataset.theme === 'dark' ? 'light' : 'dark'} mode`);
}
updateThemeLabel();
themeToggle.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('durgesh-theme', root.dataset.theme); } catch {}
  updateThemeLabel();
});

const header = document.querySelector('.site-header');
const menuToggle = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.nav-links');
function closeMenu() {
  navigation.classList.remove('open');
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-label', 'Open navigation');
}
menuToggle.addEventListener('click', () => {
  const isOpen = navigation.classList.toggle('open');
  menuToggle.setAttribute('aria-expanded', String(isOpen));
  menuToggle.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
});
navigation.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
document.addEventListener('click', event => { if (!header.contains(event.target)) closeMenu(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });
const navigationLinks = [...document.querySelectorAll('.nav-link')];
const sections = [...document.querySelectorAll('main > section[id]')];
let scrollScheduled = false;
function updateNavigation() {
  header.classList.toggle('scrolled', window.scrollY > 25);
  let current = sections[0].id;
  for (const section of sections) if (section.getBoundingClientRect().top <= 160) current = section.id;
  for (const link of navigationLinks) {
    const active = link.hash === `#${current}`;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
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
    ], stack: ['C++17', 'Python', 'ROS 2', 'ctypes', 'Sensor fusion'], github: 'https://github.com/durgeshtiw98/Sidewatch'
  },
  orders: {
    title: 'Lock-Free Order Processing', category: 'Concurrency · Low latency',
    description: 'An order-processing simulator replaying historical Coinbase data through a lock-free pipeline, with no heap allocations on the hot path.',
    metrics: [['255K', 'orders per second'], ['127 ns', 'P50 latency'], ['80M', 'orders replayed']],
    points: [
      'Lock-free single-producer / single-consumer ring buffers with acquire and release atomics.',
      'A lock-free memory pool with version tags to prevent the ABA problem, and zero hot-path heap allocations.',
      'Latency tracking from P50 through P999 in an HDR histogram. Figures are simulator benchmarks on the historical replay workload; they do not represent end-to-end exchange execution latency.'
    ], stack: ['C++17', 'Linux', 'Atomics', 'SPSC ring buffers', 'HDR histogram'], github: 'https://github.com/durgeshtiw98/low_latency_trading_system'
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
  document.body.style.overflow = 'hidden';
}));
document.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  const bounds = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
});
dialog.addEventListener('close', () => { document.body.style.overflow = ''; });

let toastTimeout;
function toast(message) {
  const element = document.getElementById('toast');
  element.textContent = message; element.classList.add('visible');
  clearTimeout(toastTimeout); toastTimeout = setTimeout(() => element.classList.remove('visible'), 3500);
}
document.getElementById('copy-email').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('durgeshse98@gmail.com');
    toast('Email address copied.');
  } catch { toast('Email: durgeshse98@gmail.com'); }
});
