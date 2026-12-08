import test from 'node:test';
import assert from 'node:assert/strict';
import { syncClock } from '../lib/runtime/clock.js';
import { createPlaybackClock } from '../lib/runtime/playbackClock.js';

// Each fake sample is { up, down, serverOffset }: one-way latencies (ms) and server clock minus device clock.
function fakeNetwork(samples, { deviceStart = 1_000_000 } = {}) {
  let t = 0, i = 0;
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const sample = samples[i++];
    if (sample === 'fail') { t += 10; throw new Error('offline'); }
    t += sample.up;
    const serverMs = deviceStart + t + sample.serverOffset;
    t += sample.down;
    return { ok: true, json: async () => ({ serverMs }) };
  };
  return { fetchImpl, wall: () => deviceStart + t, mono: () => t, calls };
}

test('syncClock picks the minimum-rtt sample and discards the first', async () => {
  const net = fakeNetwork([
    { up: 5, down: 5, serverOffset: 9999 }, // fastest, but it is the warm-up sample
    { up: 100, down: 100, serverOffset: 4000 },
    { up: 30, down: 30, serverOffset: 4000 },
    { up: 80, down: 20, serverOffset: 4000 },
  ]);
  const result = await syncClock({ samples: 4, ...net });
  assert.equal(result.method, 'time-endpoint');
  assert.equal(result.rttMs, 60);
  assert.equal(result.offsetMs, 4000);
  assert.equal(net.calls.length, 4);
  assert.deepEqual(net.calls[0], { url: '/api/time', init: { cache: 'no-store' } });
});

test('syncClock offset sign is server minus device; asymmetry error is bounded by rtt/2', async () => {
  const pair = serverOffset => [{ up: 10, down: 10, serverOffset }, { up: 10, down: 10, serverOffset }];
  assert.equal((await syncClock({ samples: 2, ...fakeNetwork(pair(2500)) })).offsetMs, 2500);
  assert.equal((await syncClock({ samples: 2, ...fakeNetwork(pair(-2500)) })).offsetMs, -2500);
  const skewed = await syncClock({ samples: 2, ...fakeNetwork([{ up: 0, down: 0, serverOffset: 0 }, { up: 140, down: 20, serverOffset: 0 }]) });
  assert.equal(skewed.rttMs, 160);
  assert.ok(Math.abs(skewed.offsetMs) <= skewed.rttMs / 2, `error ${skewed.offsetMs} within rtt/2`);
});

test('syncClock skips failed and malformed samples, returns null without a valid one, never throws', async () => {
  const mixed = await syncClock({ samples: 4, ...fakeNetwork(['fail', 'fail', { up: 20, down: 20, serverOffset: 700 }, 'fail']) });
  assert.equal(mixed.offsetMs, 700);
  assert.equal(await syncClock({ samples: 3, ...fakeNetwork(['fail', 'fail', 'fail']) }), null);
  assert.equal(await syncClock({ samples: 1, ...fakeNetwork([{ up: 5, down: 5, serverOffset: 0 }]) }), null, 'only the discarded sample');
  const bad = [{ ok: false }, { ok: true, json: async () => ({ serverMs: 'x' }) }, { ok: true, json: async () => ({}) }];
  assert.equal(await syncClock({ samples: 4, fetchImpl: async () => bad.shift() ?? { ok: true, json: async () => { throw new Error('bad json'); } } }), null);
});

const synced = { offsetMs: 1234, rttMs: 40, method: 'time-endpoint' };

test('time endpoint wins over the Date header and info() reports it', async () => {
  let headerCalls = 0;
  const clock = createPlaybackClock({ timeUrl: '/api/time', samples: 3, resyncMs: 0,
    sync: async options => { assert.equal(options.url, '/api/time'); assert.equal(options.samples, 3); return synced; },
    readOffset: async () => { headerCalls++; return 999; } });
  await clock.ready;
  assert.equal(clock.clockOffset(), 1234);
  assert.deepEqual(clock.info(), synced);
  assert.equal(headerCalls, 0);
});

test('failed time endpoint falls back to the Date header, then to zero', async () => {
  const header = createPlaybackClock({ timeUrl: '/api/time', resyncMs: 0, sync: async () => null, readOffset: async () => 3500 });
  await header.ready;
  assert.deepEqual(header.info(), { offsetMs: 3500, rttMs: null, method: 'date-header' });
  const none = createPlaybackClock({ timeUrl: '/api/time', resyncMs: 0, sync: async () => { throw new Error('x'); }, readOffset: async () => 0 });
  await none.ready;
  assert.deepEqual(none.info(), { offsetMs: 0, rttMs: null, method: 'none' });
  assert.equal(none.clockOffset(), 0);
});

test('a stalled time endpoint hits the overall timeout and a late result is ignored', async () => {
  let release;
  const clock = createPlaybackClock({ timeUrl: '/api/time', timeoutMs: 5, resyncMs: 0,
    sync: () => new Promise(resolve => { release = () => resolve(synced); }), readOffset: async () => 0 });
  await clock.ready;
  assert.equal(clock.info().method, 'none');
  release();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(clock.clockOffset(), 0);
});

test('resync repeats the check; the timer skips rounds while busy', async () => {
  let calls = 0, busy = true;
  const clock = createPlaybackClock({ timeUrl: '/api/time', resyncMs: 20, isBusy: () => busy,
    sync: async () => ({ ...synced, offsetMs: 100 * ++calls }) });
  await clock.ready;
  assert.equal(clock.clockOffset(), 100);
  await new Promise(resolve => setTimeout(resolve, 90));
  assert.equal(calls, 1, 'no sync traffic while a playback is running');
  busy = false;
  await new Promise(resolve => setTimeout(resolve, 90));
  assert.ok(calls > 1, 'syncs again once idle');
  busy = true;
  await new Promise(resolve => setTimeout(resolve, 30));
  const settled = calls;
  await clock.resync();
  assert.equal(clock.clockOffset(), 100 * (settled + 1));
});
