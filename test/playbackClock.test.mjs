import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlaybackClock } from '../lib/runtime/playbackClock.js';
import { createPlayback } from '../lib/runtime/playback.js';
import { createFlashGuard } from '../lib/runtime/safety.js';

function run(clockOffset) {
  let now = 0, id = 0;
  const jobs = new Map(), events = [];
  const player = createPlayback({ startUtc: new Date(5000).toISOString(), endUtc: new Date(7000).toISOString(),
    timeline: [0, 200, 1000, 1200], clockOffset, safety: { accepted: true }, flashGuard: createFlashGuard(),
    clock: { wall: () => 0, now: () => now, schedule: fn => { jobs.set(++id, fn); return id; }, cancel: key => jobs.delete(key) },
    setTorch: on => events.push([now, on]) });
  player.start();
  while (now < 10000) { now += 10; const batch = [...jobs.values()]; jobs.clear(); batch.forEach(fn => fn()); }
  return events.filter(([, on]) => on).map(([time]) => time);
}

test('mocked +3 s and -3 s estimates shift actual playback in the right direction', async () => {
  const baseline = run(() => 0);
  assert.deepEqual(baseline, [5000, 6000]);
  for (const offset of [3000, -3000]) {
    let calls = 0;
    const clock = createPlaybackClock({ readOffset: async () => { calls++; return offset; } });
    await clock.ready;
    assert.deepEqual(run(clock.clockOffset), baseline.map(time => time - offset));
    assert.equal(calls, 1);
  }
});

test('flag off matches no-offset playback and never probes the network', async () => {
  const clock = createPlaybackClock({ useTimeOffset: false, readOffset: () => { throw new Error('must not call'); } });
  await clock.ready;
  assert.deepEqual(run(clock.clockOffset), run(() => 0));
});

test('real header estimator is wired to the app clock with an uncached HEAD request', async () => {
  let count = 0;
  const server = Date.now() + 3000;
  const clock = createPlaybackClock({ url: 'clock-check.js', fetchImpl: async (url, init) => {
    count++; assert.equal(url, 'clock-check.js'); assert.equal(init.method, 'HEAD'); assert.equal(init.cache, 'no-store');
    return new Response(null, { headers: { Date: new Date(server).toUTCString() } });
  } });
  await clock.ready;
  assert.ok(Math.abs(clock.clockOffset() - 3000) < 1000);
  run(clock.clockOffset); run(clock.clockOffset);
  assert.equal(count, 1, 'starting shows makes no further requests');
});

test('rejection, synchronous failure, missing header and nonfinite estimates use zero', async () => {
  for (const options of [
    { readOffset: async () => { throw new Error('offline'); } },
    { readOffset: () => { throw new Error('failure'); } },
    { fetchImpl: async () => new Response(null) },
    { readOffset: async () => NaN },
  ]) {
    const clock = createPlaybackClock(options); await clock.ready;
    assert.equal(clock.clockOffset(), 0); assert.deepEqual(run(clock.clockOffset), [5000, 6000]);
  }
});

test('stalled request times out, aborts, and cannot change the session offset later', async () => {
  let finish, signal;
  const clock = createPlaybackClock({ timeoutMs: 5, fetchImpl: (_, init) => {
    signal = init.signal;
    return new Promise(resolve => { finish = resolve; });
  } });
  await clock.ready;
  assert.equal(signal.aborted, true); assert.equal(clock.clockOffset(), 0);
  finish(new Response(null, { headers: { Date: new Date(Date.now() + 60000).toUTCString() } }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(clock.clockOffset(), 0); assert.deepEqual(run(clock.clockOffset), [5000, 6000]);
});

test('HTTP errors with Date headers also fall back to uncorrected playback', async () => {
  for (const status of [404, 405, 500]) {
    const clock = createPlaybackClock({ fetchImpl: async () => new Response(null, {
      status, headers: { Date: new Date(Date.now() + 60000).toUTCString() },
    }) });
    await clock.ready; assert.equal(clock.clockOffset(), 0);
    assert.deepEqual(run(clock.clockOffset), [5000, 6000]);
  }
});
