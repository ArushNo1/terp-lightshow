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
  let time = 0;
  const screen = createScreenFlash({ document, window: new EventTarget(), wakeLock, now: () => time });
  const confirm = () => document.body.children[0].children[0].children[1].onclick();
  return { document, screen, confirm, advance: () => { time += 334; } };
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

test('screen waits for brightness/warning acknowledgment then toggles white and black', async () => {
  const { screen, document, confirm } = setup();
  const started = screen.start();
  assert.match(document.body.children[0].children[0].children[0].textContent, /brightness to maximum/);
  await assert.rejects(screen.set(true), { code: 'NOT_STARTED' });
  confirm(); await started;
  await screen.set(true); assert.equal(document.body.children[0].style.background, 'white');
  await screen.set(false); assert.equal(document.body.children[0].style.background, 'black');
  await screen.stop(); assert.equal(document.body.children.length, 0);
});

test('wake lock requested after acknowledgment, released on stop', async () => {
  const lock = new EventTarget(); let released = 0, requested = 0;
  lock.release = async () => { released++; };
  const { screen, confirm } = setup({ request: async type => { assert.equal(type, 'screen'); requested++; return lock; } });
  const started = screen.start(); assert.equal(requested, 0);
  confirm(); await started; await flush(); assert.equal(requested, 1);
  await screen.stop(); assert.equal(released, 1);
});

test('denied wake lock degrades gracefully and a late lock is released after stop', async () => {
  const denied = setup({ request: async () => { throw new Error('denied'); } });
  const starting = denied.screen.start(); denied.confirm(); await starting; await flush();
  assert.match(denied.document.body.children[0].children[0].textContent, /manually/);
  await denied.screen.set(true); await denied.screen.stop();
  let resolveLock, released = 0;
  const late = setup({ request: () => new Promise(resolve => { resolveLock = resolve; }) });
  const started = late.screen.start(); late.confirm(); await started; await late.screen.stop();
  resolveLock({ release: async () => { released++; } }); await flush(); assert.equal(released, 1);
});

test('hidden pages stop, pending setup cancels, cooldown survives restart', async () => {
  const { screen, document, confirm, advance } = setup();
  const pending = screen.start(); const rejected = assert.rejects(pending, { code: 'ABORTED' });
  await screen.stop(); await rejected;
  let started = screen.start(); confirm(); await started; await screen.set(true);
  document.hidden = true; document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(document.body.children.length, 0);
  document.hidden = false; started = screen.start(); confirm(); await started;
  await assert.rejects(screen.set(true), { code: 'RATE_LIMIT' });
  advance(); await screen.set(true); await screen.set(true);
  await assert.rejects(screen.set('true'), { code: 'INVALID_STATE' });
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

test('automatic selection can restart after screen self-stop and keeps cooldown across selection', async () => {
  let time = 0;
  const torch = fakeDriver(false, { code: 'UNSUPPORTED' }), screen = fakeDriver();
  const light = createLight({ torchDriver: torch, screenDriver: screen, now: () => time });
  await light.start(); await light.set(true); await light.set(false);
  await light.stop(); await light.start();
  await assert.rejects(light.set(true), /334/);
  time = 334; await light.set(true);
  screen.isActive = false;
  assert.equal(light.isSupported(), false);
  assert.equal(light.mode, null);
  screen.start = async () => { screen.calls.push('start'); screen.isActive = true; };
  await light.start(); assert.equal(light.isSupported(), true);
  assert.equal(light.mode, 'screen');
  await light.stop();
});

test('self-stop resets ON state before switching to a different output', async () => {
  const torch = fakeDriver(true), screen = fakeDriver();
  const light = createLight({ torchDriver: torch, screenDriver: screen, now: () => 0 });
  await light.start({ screenOnly: true }); await light.set(true);
  screen.isActive = false;
  await light.start();
  await assert.rejects(light.set(true), /334/);
});

test('pending screen acknowledgment is deduplicated', async () => {
  let finish, starts = 0;
  const screen = fakeDriver(); screen.isActive = false;
  screen.start = () => { starts++; return new Promise(resolve => { finish = resolve; }); };
  const light = createLight({ torchDriver: fakeDriver(false), screenDriver: screen });
  const first = light.start({ screenOnly: true }); await flush();
  assert.equal(light.mode, null);
  assert.equal(light.start({ screenOnly: true }), first);
  assert.equal(starts, 1); screen.isActive = true; finish(); await first;
});
