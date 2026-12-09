import test from 'node:test';
import assert from 'node:assert/strict';
import { createScreenFlash } from '../lib/runtime/screenFlash.js';
import { createLight } from '../lib/runtime/light.js';

class Element extends EventTarget {
  children = []; style = {}; textContent = '';
  append(...children) { for (const child of children) { child.parent = this; this.children.push(child); } }
  remove() { this.parent.children = this.parent.children.filter(child => child !== this); }
  setAttribute() {}
}
function setup(wakeLock) {
  const document = new EventTarget();
  document.body = new Element(); document.hidden = false;
  document.createElement = () => new Element();
  const screen = createScreenFlash({ document, window: new EventTarget(), wakeLock });
  return { document, screen };
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

test('screen starts immediately with a brightness prompt and toggles white and black', async () => {
  const { screen, document } = setup();
  await assert.rejects(screen.set(true), { code: 'NOT_STARTED' });
  await screen.start();
  assert.match(document.body.children[0].children[0].textContent, /brightness to maximum/);
  await screen.set(true); assert.equal(document.body.children[0].style.background, 'white');
  await screen.set(false); assert.equal(document.body.children[0].style.background, 'black');
  await screen.set(true); await screen.set(true);
  await assert.rejects(screen.set('true'), { code: 'INVALID_STATE' });
  await screen.stop(); assert.equal(document.body.children.length, 0);
});

test('wake lock requested on start, released on stop', async () => {
  const lock = new EventTarget(); let released = 0, requested = 0;
  lock.release = async () => { released++; };
  const { screen } = setup({ request: async type => { assert.equal(type, 'screen'); requested++; return lock; } });
  await screen.start(); await flush(); assert.equal(requested, 1);
  await screen.stop(); assert.equal(released, 1);
});

test('denied wake lock degrades gracefully and a late lock is released after stop', async () => {
  const denied = setup({ request: async () => { throw new Error('denied'); } });
  await denied.screen.start(); await flush();
  assert.match(denied.document.body.children[0].children[0].textContent, /manually/);
  await denied.screen.set(true); await denied.screen.stop();
  let resolveLock, released = 0;
  const late = setup({ request: () => new Promise(resolve => { resolveLock = resolve; }) });
  await late.screen.start(); await late.screen.stop();
  resolveLock({ release: async () => { released++; } }); await flush(); assert.equal(released, 1);
});

test('hidden pages stop the screen and it can start again', async () => {
  const { screen, document } = setup();
  await screen.start(); await screen.set(true);
  document.hidden = true; document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(document.body.children.length, 0);
  await assert.rejects(screen.set(false), { code: 'NOT_STARTED' });
  document.hidden = false; await screen.start(); await screen.set(true);
  assert.equal(document.body.children[0].style.background, 'white');
  await screen.stop();
});

function fakeDriver(supported = true, error) {
  return { calls: [], isActive: true, isSupported: () => supported,
    async start() { this.calls.push('start'); if (error) throw error; },
    async stop() { this.calls.push('stop'); }, async set(on) { this.calls.push(on); } };
}
test('automatic selection uses torch when live, screen when unsupported or denied', async () => {
  for (const code of [null, 'UNSUPPORTED', 'PERMISSION_DENIED']) {
    const torch = fakeDriver(code === null, code ? { code } : null), screen = fakeDriver();
    const light = createLight({ torchDriver: torch, screenDriver: screen });
    await light.start(); await light.set(true);
    assert.equal(light.mode, code ? 'screen' : 'torch');
    assert.ok((code ? screen : torch).calls.includes(true));
    await light.stop(); assert.equal(light.mode, null);
  }
});

test('stop during camera setup prevents late fallback startup', async () => {
  let finish;
  const torch = fakeDriver(false), screen = fakeDriver();
  torch.start = () => new Promise(resolve => { finish = resolve; });
  const light = createLight({ torchDriver: torch, screenDriver: screen });
  const pending = light.start(); const rejected = assert.rejects(pending);
  await light.stop(); finish(); await rejected;
  assert.ok(!screen.calls.includes('start'));
});

test('automatic selection can restart after screen self-stop', async () => {
  const torch = fakeDriver(false, { code: 'UNSUPPORTED' }), screen = fakeDriver();
  const light = createLight({ torchDriver: torch, screenDriver: screen });
  await light.start(); await light.set(true); await light.set(false);
  screen.isActive = false;
  assert.equal(light.isSupported(), false);
  assert.equal(light.mode, null);
  screen.start = async () => { screen.calls.push('start'); screen.isActive = true; };
  await light.start(); assert.equal(light.isSupported(), true);
  assert.equal(light.mode, 'screen');
  await light.stop();
});

test('after screen self-stop, the next start can switch to the torch', async () => {
  const torch = fakeDriver(true), screen = fakeDriver();
  const light = createLight({ torchDriver: torch, screenDriver: screen });
  await light.start({ screenOnly: true }); await light.set(true);
  screen.isActive = false;
  await light.start(); assert.equal(light.mode, 'torch');
  await light.set(true); assert.ok(torch.calls.includes(true));
});

test('pending screen start is deduplicated', async () => {
  let finish, starts = 0;
  const screen = fakeDriver(); screen.isActive = false;
  screen.start = () => { starts++; return new Promise(resolve => { finish = resolve; }); };
  const light = createLight({ torchDriver: fakeDriver(false), screenDriver: screen });
  const first = light.start({ screenOnly: true }); await flush();
  assert.equal(light.mode, null);
  assert.equal(light.start({ screenOnly: true }), first);
  assert.equal(starts, 1); screen.isActive = true; finish(); await first;
});

test('the overlay shows the optional panel between the prompt and the stop button', async () => {
  const document = new EventTarget();
  document.body = new Element(); document.hidden = false;
  document.createElement = () => new Element();
  const panel = new Element();
  const screen = createScreenFlash({ document, window: new EventTarget(), panel });
  await screen.start();
  assert.equal(document.body.children[0].children[1], panel);
  await screen.stop(); await screen.start();
  assert.equal(document.body.children[0].children[1], panel, 'the same panel returns on restart');
  await screen.stop();
});

test('light reports why it fell back to the screen (#175)', async () => {
  for (const code of ['UNSUPPORTED', 'PERMISSION_DENIED', 'INSECURE_CONTEXT', 'CAMERA_UNAVAILABLE']) {
    const light = createLight({ torchDriver: fakeDriver(false, { code }), screenDriver: fakeDriver() });
    await light.start();
    assert.equal(light.fallbackReason, code);
    await light.stop(); assert.equal(light.fallbackReason, null);
  }
  // Torch started but exposes no live torch: the screen is used and the reason is UNSUPPORTED.
  const noTorch = createLight({ torchDriver: fakeDriver(false), screenDriver: fakeDriver() });
  await noTorch.start(); assert.equal(noTorch.fallbackReason, 'UNSUPPORTED');
  const chosen = createLight({ torchDriver: fakeDriver(true), screenDriver: fakeDriver() });
  await chosen.start({ screenOnly: true }); assert.equal(chosen.fallbackReason, 'SCREEN_ONLY');
  const lit = createLight({ torchDriver: fakeDriver(true), screenDriver: fakeDriver() });
  await lit.start(); assert.equal(lit.mode, 'torch'); assert.equal(lit.fallbackReason, null);
});
