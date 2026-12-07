import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTorch, TorchError, torch } from '../lib/runtime/torch.js';

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function camera(capability = true) {
  const track = new EventTarget();
  track.readyState = 'live';
  track.getCapabilities = () => ({ torch: capability });
  track.commands = [];
  track.applyConstraints = async constraints => { track.commands.push(constraints.advanced[0].torch); };
  track.stop = () => { track.readyState = 'ended'; };
  const extra = { stopped: false, stop() { this.stopped = true; } };
  return { track, extra, getVideoTracks: () => [track], getTracks: () => [track, extra] };
}
function setup(getUserMedia, clock = () => 1000) {
  const document = new EventTarget();
  document.hidden = false;
  const window = new EventTarget();
  const torch = createTorch({ secureContext: true, mediaDevices: { getUserMedia }, document, window, now: clock });
  return { torch, document, window };
}
const hasCode = code => error => error instanceof TorchError && error.code === code;

test('public singleton imports without browser globals', () => {
  assert.equal(torch.isSupported(), false);
});
test('rear-camera setup starts OFF and serializes manual toggles', async () => {
  const device = camera(); let request;
  const { torch } = setup(async options => { request = options; return device; });
  assert.equal(torch.isSupported(), false);
  await torch.start();
  assert.deepEqual(request, { audio: false, video: { facingMode: { ideal: 'environment' } } });
  assert.equal(torch.isSupported(), true);
  await Promise.all([torch.set(true), torch.set(false)]);
  assert.deepEqual(device.track.commands, [false, true, false]);
  await torch.stop(); await torch.stop();
  assert.equal(torch.isSupported(), false);
  assert.equal(device.track.readyState, 'ended');
  assert.equal(device.extra.stopped, true);
});
test('permission denial is a typed error with the browser cause', async () => {
  const cause = new DOMException('denied', 'NotAllowedError');
  const { torch } = setup(async () => { throw cause; });
  await assert.rejects(torch.start(), error => hasCode('PERMISSION_DENIED')(error) && error.cause === cause);
  assert.equal(torch.isSupported(), false);
});
test('unsupported cameras release capture and support remains false', async () => {
  for (const capability of [false, undefined, [false]]) {
    const device = camera(capability);
    if (capability === undefined) device.track.getCapabilities = undefined;
    const { torch } = setup(async () => device);
    await assert.rejects(torch.start(), hasCode('UNSUPPORTED'));
    assert.equal(torch.isSupported(), false);
    assert.equal(device.track.readyState, 'ended');
  }
  const { torch } = setup(async () => camera([false, true]));
  await torch.start(); assert.equal(torch.isSupported(), true); await torch.stop();
});
test('stop cancels pending permission setup and late capture is released', async () => {
  const permission = deferred(), device = camera();
  const { torch } = setup(() => permission.promise);
  const first = torch.start(), second = torch.start();
  assert.equal(first, second);
  await torch.stop(); permission.resolve(device);
  await assert.rejects(first, hasCode('ABORTED'));
  assert.equal(device.track.readyState, 'ended');
  assert.deepEqual(device.track.commands, []);
});
test('old device failure cannot release a replacement session', async () => {
  const first = camera(), second = camera(), pending = deferred();
  let calls = 0;
  const { torch } = setup(async () => calls++ ? second : first);
  await torch.start();
  first.track.applyConstraints = () => pending.promise;
  const oldCommand = torch.set(true);
  await Promise.resolve(); await torch.stop(); await torch.start();
  pending.reject(new Error('old camera failed'));
  await assert.rejects(oldCommand, hasCode('DEVICE_ERROR'));
  assert.equal(torch.isSupported(), true);
  assert.equal(second.track.readyState, 'live');
  await torch.stop();
});
test('stop releases a hung command and cancels queued ON requests', async () => {
  const device = camera(), pending = deferred();
  const { torch } = setup(async () => device);
  await torch.start();
  device.track.applyConstraints = () => pending.promise;
  const on = torch.set(true), off = torch.set(false);
  await Promise.resolve(); await torch.stop();
  assert.equal(device.track.readyState, 'ended');
  pending.resolve();
  await assert.rejects(on, hasCode('ABORTED'));
  await assert.rejects(off, hasCode('ABORTED'));
});
test('runtime ON spacing rejects rapid re-flashes and allows later retry', async () => {
  let time = 0; const device = camera();
  const { torch } = setup(async () => device, () => time);
  await torch.start(); await torch.set(true); await torch.set(false);
  time = 333; await assert.rejects(torch.set(true), hasCode('RATE_LIMIT'));
  time = 334; await torch.set(true); await torch.stop();
  assert.deepEqual(device.track.commands, [false, true, false, true]);
});
test('page hiding and pagehide release the camera, but visible events preserve it', async () => {
  const { torch, document, window } = setup(async () => camera());
  await torch.start(); document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(torch.isSupported(), true);
  document.hidden = true; document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(torch.isSupported(), false);
  await assert.rejects(torch.start(), hasCode('PAGE_HIDDEN'));
  document.hidden = false; await torch.start(); window.dispatchEvent(new Event('pagehide'));
  assert.equal(torch.isSupported(), false);
});
test('device failure releases all tracks and reports a typed error', async () => {
  const device = camera(); const { torch } = setup(async () => device);
  await torch.start(); device.track.applyConstraints = async () => { throw new Error('device error'); };
  await assert.rejects(torch.set(true), hasCode('DEVICE_ERROR'));
  assert.equal(torch.isSupported(), false); assert.equal(device.extra.stopped, true);
});
test('insecure contexts and unavailable APIs fail without a camera request', async () => {
  await assert.rejects(createTorch({ secureContext: false }).start(), hasCode('INSECURE_CONTEXT'));
  await assert.rejects(createTorch({ secureContext: true, mediaDevices: {} }).start(), hasCode('UNSUPPORTED'));
});
test('camera interruption invalidates support and permits a new start', async () => {
  const device = camera(); const { torch } = setup(async () => device);
  await torch.start(); device.track.readyState = 'ended'; device.track.dispatchEvent(new Event('ended'));
  assert.equal(torch.isSupported(), false);
  await assert.rejects(torch.set(true), hasCode('NOT_STARTED'));
});

test('restarting preserves cooldown after successful and pending ON commands', async () => {
  let time = 0;
  const { torch } = setup(async () => camera(), () => time);
  await torch.start(); await torch.set(true); await torch.stop(); await torch.start();
  await assert.rejects(torch.set(true), hasCode('RATE_LIMIT'));
  time = 334; await torch.set(true); await torch.stop();

  const device = camera(), pending = deferred();
  let requests = 0;
  const replacement = setup(async () => requests++ ? camera() : device, () => time).torch;
  await replacement.start(); device.track.applyConstraints = () => pending.promise;
  const command = replacement.set(true);
  await Promise.resolve(); await replacement.stop(); await replacement.start();
  await assert.rejects(replacement.set(true), hasCode('RATE_LIMIT'));
  pending.resolve(); await assert.rejects(command, hasCode('ABORTED'));
  await replacement.stop();
});
test('reported setting mismatch rejects ON and releases capture', async () => {
  const device = camera(); device.track.getSettings = () => ({ torch: false });
  const { torch } = setup(async () => device);
  await torch.start(); await assert.rejects(torch.set(true), hasCode('DEVICE_ERROR'));
  assert.equal(torch.isSupported(), false); assert.equal(device.extra.stopped, true);
});
test('initial OFF readback mismatch releases capture', async () => {
  const device = camera(); device.track.getSettings = () => ({ torch: true });
  const { torch } = setup(async () => device);
  await assert.rejects(torch.start(), hasCode('DEVICE_ERROR'));
  assert.equal(torch.isSupported(), false); assert.equal(device.track.readyState, 'ended');
});

test('reports raw torch capability while a live session is active and clears it on stop', async () => {
  const device = camera(true);
  const { torch } = setup(async () => device);
  assert.equal(torch.getCapabilities(), null);
  await torch.start();
  assert.equal(torch.getCapabilities().torch, true);
  await torch.stop();
  assert.equal(torch.getCapabilities(), null);
});
