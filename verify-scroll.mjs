import assert from 'node:assert/strict';

const origin = process.env.PORTFOLIO_ORIGIN || 'http://127.0.0.1:8000';
const target = await (await fetch('http://127.0.0.1:9222/json/new?about:blank', { method: 'PUT' })).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let id = 0;
const pending = new Map();
const runtimeErrors = [];
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails.text);
  const call = pending.get(message.id);
  if (!call) return;
  pending.delete(message.id);
  clearTimeout(call.timeout);
  message.error ? call.reject(new Error(JSON.stringify(message.error))) : call.resolve(message.result);
};
function cdp(method, params = {}) {
  return new Promise((resolve, reject) => {
    const callId = ++id;
    const timeout = setTimeout(() => { pending.delete(callId); reject(new Error(`Timed out: ${method}`)); }, 15000);
    pending.set(callId, { resolve, reject, timeout });
    socket.send(JSON.stringify({ id: callId, method, params }));
  });
}
async function evaluate(expression) {
  const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(expression, message) {
  for (let i = 0; i < 60; i++) {
    if (await evaluate(expression)) return;
    await pause(50);
  }
  const state = await evaluate('({y:scrollY,hash:location.hash,gallery:document.querySelector("#project-gallery").getBoundingClientRect().top,projects:document.querySelector("#projects").getBoundingClientRect().top})');
  throw new Error(`${message} ${JSON.stringify(state)}`);
}
async function load(path = '/') {
  await cdp('Page.navigate', { url: `${origin}${path}` });
  await pause(250);
  for (let i = 0; i < 60; i++) {
    if (await evaluate('document.readyState === "complete"')) break;
    await pause(100);
  }
  await evaluate('document.fonts.ready');
  await pause(500);
}
async function key(key, code, number) {
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: number });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: number });
}
async function wheel(deltaY, count) {
  const positions = [];
  const sections = new Set();
  for (let i = 0; i < count; i++) {
    await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 700, y: 500, deltaX: 0, deltaY });
    await pause(12);
    const state = await evaluate('({y:scrollY,section:document.documentElement.dataset.section})');
    positions.push(state.y);
    sections.add(state.section);
  }
  await pause(250);
  sections.add(await evaluate('document.documentElement.dataset.section'));
  return { positions, sections };
}
try {
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await load();
  assert.ok(await evaluate('document.documentElement.scrollHeight > innerHeight * 4'), 'The document must contain every section.');
  assert.equal(await evaluate('getComputedStyle(document.body).overflowY'), 'visible');
  assert.equal(await evaluate('document.querySelectorAll("main section[inert], .swipe-content").length'), 0);
  assert.ok(await evaluate('document.querySelector("main").dispatchEvent(new WheelEvent("wheel", {deltaY:120,bubbles:true,cancelable:true}))'), 'Wheel input must not be canceled.');

  // Regression: a continuous gesture previously stopped at the About boundary.
  const down = await wheel(240, 100);
  assert.ok(down.sections.has('journey') && down.sections.has('projects') && down.sections.has('contact'), [...down.sections].join(', '));
  assert.ok(new Set(down.positions).size > 20, 'Continuous input must keep moving the document.');
  assert.ok(await evaluate('scrollY + innerHeight >= document.documentElement.scrollHeight - 4'), 'Scrolling must reach the footer.');
  const up = await wheel(-240, 100);
  assert.ok(up.sections.has('projects') && up.sections.has('journey') && up.sections.has('home'));
  assert.ok(await evaluate('scrollY < 4'), 'Reversing input must return to the top without a gesture reset.');

  await key('End', 'End', 35); await pause(600);
  assert.ok(await evaluate('scrollY + innerHeight >= document.documentElement.scrollHeight - 4'));
  await key('Home', 'Home', 36); await pause(600);
  assert.ok(await evaluate('scrollY < 4'));
  await evaluate(`document.querySelector('.nav-link[href="#projects"]').click()`);
  await waitFor('(()=>{const r=document.querySelector("#projects").getBoundingClientRect();return r.top>=70&&r.top<=parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)+8;})()', 'Projects navigation did not reach its target.');
  assert.equal(await evaluate('document.documentElement.dataset.section'), 'projects');
  await evaluate('document.querySelector(".sequence-skip").click()');
  await waitFor('(()=>{const r=document.querySelector("#project-gallery").getBoundingClientRect();return r.top>=70&&r.top<=parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)+20;})()', 'The image scene skip link did not reach the gallery.');
  assert.ok(await evaluate('(()=>{const r=document.querySelector("#project-gallery").getBoundingClientRect();return r.top>=70&&r.top<innerHeight;})()'));
  for (const filter of ['systems', 'ml']) {
    await evaluate(`document.querySelector('[data-filter="${filter}"]').click()`);
    assert.equal(await evaluate('document.querySelectorAll(".project-card:not([hidden])").length'), 2);
  }
  await evaluate('document.querySelector("[data-filter=all]").click()');
  await evaluate('document.querySelector("[data-project=sidewatch]").click()');
  assert.equal(await evaluate('document.querySelector("dialog").open'), true);
  await key('Escape', 'Escape', 27); await pause(100);
  assert.equal(await evaluate('document.querySelector("dialog").open'), false);
  assert.equal(await evaluate('getComputedStyle(document.body).overflowY'), 'visible');
  const beforeWheel = await evaluate('scrollY');
  await wheel(180, 3);
  assert.ok(await evaluate('scrollY') > beforeWheel, 'Closing a dialog must release document scrolling.');

  // The sequence may pin its artwork, but the page must still move through it.
  await evaluate(`(()=>{const s=document.querySelector('.sequence-story');window.qaStart=s.getBoundingClientRect().top+scrollY-parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);window.qaTravel=s.offsetHeight-s.querySelector('.sequence-feature').offsetHeight;window.scrollTo({top:qaStart+qaTravel*.6,behavior:'instant'});})()`);
  for (let i = 0; i < 60; i++) {
    if (await evaluate('Number(document.querySelector(".sequence-visual").dataset.frame)>20')) break;
    await pause(100);
  }
  assert.ok(await evaluate('Number(document.querySelector(".sequence-visual").dataset.frame)>20'));
  assert.ok(await evaluate('gsap.getProperty(document.querySelector(".sequence-mask"),"xPercent")<60'));
  const beforeSequence = await evaluate('scrollY');
  await wheel(160, 4);
  assert.ok(await evaluate('scrollY') > beforeSequence + 300, 'The image scene must not trap scroll input.');

  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await pause(150);
  assert.equal(await evaluate('getComputedStyle(document.body).overflowY'), 'visible');
  assert.equal(await evaluate('document.querySelectorAll(".has-sequence, .has-tilt").length'), 0);
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  for (const width of [320, 390, 768, 1440]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 600 });
    await load();
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'), `Horizontal overflow at ${width}px`);
    assert.ok(await evaluate('[...document.querySelectorAll("main>section")].every(s=>getComputedStyle(s).visibility==="visible"&&s.getBoundingClientRect().height>0)'));
    if (width === 390) {
      await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
      await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 350, y: 650 }] });
      for (let y = 620; y >= 250; y -= 40) {
        await cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 350, y }] });
        await pause(18);
      }
      await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await pause(400);
      assert.ok(await evaluate('scrollY > 80'), 'A touch swipe must scroll the page.');
      await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  }
  await load('/#education');
  await waitFor('(()=>{const r=document.querySelector("#education").getBoundingClientRect();const padding=parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);return Math.abs(r.top-padding)<3;})()', 'The education deep link should finish at the header offset.');
  assert.deepEqual(runtimeErrors, []);
  console.log('PASS: uninterrupted wheel scrolling down/up through every section and the image scene; native keyboard/touch scrolling; navigation and deep links; dialog unlock; filters; reduced motion; 320–1440px layouts; no runtime errors.');
} finally {
  await cdp('Page.close').catch(() => {});
  socket.close();
}
