import assert from 'node:assert/strict';
import { writeFile, readFile } from 'node:fs/promises';

const origin = 'http://127.0.0.1:8000';
const target = await (await fetch('http://127.0.0.1:9222/json/new?about:blank', { method: 'PUT' })).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let id = 0;
const pending = new Map();
const errors = [];
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id) {
    const call = pending.get(message.id);
    if (!call) return;
    pending.delete(message.id);
    message.error ? call.reject(new Error(JSON.stringify(message.error))) : call.resolve(message.result);
  }
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
};
function cdp(method, params = {}) {
  return new Promise((resolve, reject) => {
    const callId = ++id;
    pending.set(callId, { resolve, reject });
    socket.send(JSON.stringify({ id: callId, method, params }));
  });
}
async function evaluate(expression) {
  const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
async function load(url) {
  await cdp('Page.navigate', { url });
  for (let i = 0; i < 60; i++) {
    if (await evaluate('document.readyState === "complete"')) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  await evaluate('document.fonts.ready.then(() => true)');
  await evaluate('Promise.all([...document.images].map(image => image.decode().catch(() => {})))');
  await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
}
async function screenshot(path) {
  const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(path, Buffer.from(shot.data, 'base64'));
}
try {
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await load(origin);
  assert.equal(await evaluate('document.title'), 'Durgesh Tiwari | Software Engineer');
  assert.equal(await evaluate('document.querySelectorAll(".timeline-item").length'), 4);
  assert.equal(await evaluate('document.querySelectorAll(".project-card:not([hidden])").length'), 4);
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  assert.equal(await evaluate('document.querySelector(".hero-photo img").naturalWidth > 0'), true);
  assert.equal(await evaluate('document.querySelector(".socials a[aria-label=GitHub]").href'), 'https://github.com/codemonk33');
  assert.equal(await evaluate('document.querySelector(".socials a[aria-label=LinkedIn]").href'), 'https://linkedin.com/in/durgesh-t-b22448455/');
  await screenshot('/tmp/durgesh-desktop.png');

  await evaluate('document.querySelector(".theme-toggle").click()');
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'dark');
  await load(origin);
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'dark');
  await screenshot('/tmp/durgesh-dark.png');
  await evaluate('document.querySelector(".theme-toggle").click()');

  for (const category of ['systems', 'ml']) {
    await evaluate(`document.querySelector('[data-filter="${category}"]').click()`);
    assert.equal(await evaluate('document.querySelectorAll(".project-card:not([hidden])").length'), 2);
    assert.equal(await evaluate(`Array.from(document.querySelectorAll('.project-card:not([hidden])')).every(c => c.dataset.category === '${category}')`), true);
  }
  await evaluate('document.querySelector("[data-filter=all]").click()');
  for (const project of ['sidewatch', 'orders', 'cuda', 'onnx']) {
    await evaluate(`document.querySelector('[data-project="${project}"]').click()`);
    assert.equal(await evaluate('document.getElementById("project-dialog").open'), true);
    assert.equal(await evaluate('document.getElementById("dialog-title").textContent.length > 0'), true);
    assert.equal(await evaluate('document.getElementById("dialog-points").children.length >= 3'), true);
    assert.equal(await evaluate('getComputedStyle(document.getElementById("dialog-github")).display !== "none"'), project === 'sidewatch');
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    assert.equal(await evaluate('document.getElementById("project-dialog").open'), false);
    assert.equal(await evaluate('new Promise(resolve => requestAnimationFrame(() => resolve(document.body.style.overflow)))'), '');
  }
  const resumeData = await evaluate(`({
    experience: document.querySelector('.timeline').innerHTML,
    education: [...document.querySelectorAll('.education-card')].map(e => e.innerHTML).join(''),
    skills: document.querySelector('.skills-grid').innerHTML,
    projects: Object.values(projects).map(p => '<article><h3>'+p.title+'</h3><p class="stack">'+p.stack.join(' · ')+'</p><ul>'+p.points.map(point => '<li>'+point+'</li>').join('')+'</ul></article>').join('')
  })`);
  const resume = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Durgesh Tiwari — Résumé</title><style>
  @page{size:A4;margin:15mm 15mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#222;font-size:9pt;line-height:1.45;margin:0}h1{font-size:25pt;margin:0 0 5px}header{text-align:center;padding-bottom:10px;border-bottom:2px solid #bd8a28}header p{font-size:9pt;margin:0}a{color:#222;text-decoration:none}h2{font-size:11pt;text-transform:uppercase;letter-spacing:.08em;border-bottom:1px solid #ccc;padding-bottom:4px;margin:17px 0 9px}h3,h4{font-size:10pt;margin:6px 0 3px}p{margin:4px 0}ul{margin:5px 0 10px;padding-left:15px}li{margin-bottom:4px}.period{float:right;font-size:8pt;color:#555;margin:0}.organization{font-weight:bold;margin:2px 0}.organization span{font-weight:normal;font-size:8pt}.organization span:before{content:' | '}.current-label,.mini-tags,.school-mark{display:none}.timeline-item{break-inside:avoid;margin-bottom:12px}.skills>div{display:inline}.skills h4{display:inline;font-size:9pt}.skills h4:after{content:': '}.skills p{display:inline;font-size:8.5pt}.skills p:after{content:'';display:block;margin:3px}.stack{font-size:8pt;color:#555}article{break-inside:avoid}.education .period{float:none;margin-top:10px}.education h4{margin-top:3px}.grade{font-size:8pt;color:#555}.print-link{font-size:8pt;margin:8px 0;text-align:right}@media print{.print-link{display:none}}
  </style></head><body><header><h1>Durgesh Tiwari</h1><p><a href="mailto:tiwaridurgesh0904@gmail.com">tiwaridurgesh0904@gmail.com</a> | <a href="https://github.com/codemonk33">github.com/codemonk33</a> | <a href="https://linkedin.com/in/durgesh-t-b22448455/">linkedin.com/in/durgesh-t-b22448455/</a></p></header><p class="print-link"><a href="Durgesh-Tiwari-Resume.pdf">Download PDF</a></p><h2>Summary</h2><p>C++ and Python engineer focused on real-time, concurrent systems. Designed the multithreaded architecture of a C++ engine for XR headsets under an 11 ms frame budget, ran on-device inference across Core ML, CUDA, and CPU, and traced a silent CPU fallback to the hardware layer. Created Sidewatch, a sensor-fusion collision warning simulator with ROS 2 and rosbag replay adapters, and a lock-free pipeline at 255K orders per second. ICPC Regionalist 2020, top 1% of B.E. class.</p><h2>Technical Skills</h2><div class="skills">${resumeData.skills}</div><h2>Experience</h2>${resumeData.experience}<h2>Projects</h2>${resumeData.projects}<h2>Education</h2><div class="education">${resumeData.education}</div><p><strong>Achievement:</strong> ICPC Regionalist 2020 · Top 1% of B.E. class</p></body></html>`;
  await writeFile(new URL('./dist/resume.html', import.meta.url), resume);
  await load(`${origin}/resume.html`);
  const pdf = await cdp('Page.printToPDF', { printBackground: true, preferCSSPageSize: true });
  await writeFile(new URL('./dist/Durgesh-Tiwari-Resume.pdf', import.meta.url), Buffer.from(pdf.data, 'base64'));
  assert.equal((await readFile(new URL('./dist/Durgesh-Tiwari-Resume.pdf', import.meta.url))).subarray(0, 5).toString(), '%PDF-');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await load(origin);
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  await screenshot('/tmp/durgesh-mobile.png');
  await evaluate('document.querySelector(".menu-toggle").click()');
  assert.equal(await evaluate('document.querySelector(".menu-toggle").getAttribute("aria-expanded")'), 'true');
  await evaluate(`document.querySelector('.nav-link[href="#projects"]').click()`);
  assert.equal(await evaluate('document.querySelector(".menu-toggle").getAttribute("aria-expanded")'), 'false');
  await evaluate('document.querySelector("#projects").scrollIntoView({behavior:"instant"})');
  await screenshot('/tmp/durgesh-projects-mobile.png');
  const internalLinks = await evaluate(`[...document.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href')).filter(href => !document.getElementById(href.slice(1)))`);
  assert.deepEqual(internalLinks, []);
  for (const asset of ['/', '/styles.css', '/app.js', '/favicon.svg', '/Durgesh-Tiwari-Resume.pdf', '/resume.html']) assert.equal((await fetch(`${origin}${asset}`)).status, 200);
  assert.deepEqual(errors, []);
  console.log('PASS: Desktop/mobile layouts, no horizontal overflow, 4 experience entries, project filtering, all 4 dialogs, Escape dismissal, valid repository visibility, persistent themes, mobile navigation, section anchors, all local assets, generated PDF, and zero runtime exceptions.');
} finally {
  await cdp('Page.close').catch(() => {});
  socket.close();
}
