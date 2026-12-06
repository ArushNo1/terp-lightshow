import assert from 'node:assert/strict';
import test from 'node:test';
import { reduceTimeline } from '../src/lib/reducedMode.js';

/** Shared safety checks: ordered, in range, ends dark, every change is a >= 1 s ramp, <= 3 changes/sec. */
function assertReduced(keyframes, durationMs) {
  assert.ok(keyframes.length >= 1);
  assert.equal(keyframes[0].tMs, 0);
  assert.equal(keyframes[0].level, 0);
  assert.equal(keyframes.at(-1).level, 0);
  for (const [i, { tMs, level }] of keyframes.entries()) {
    assert.ok(tMs >= 0 && tMs < durationMs, `keyframe ${i} at ${tMs} is outside the show`);
    assert.ok(level >= 0 && level <= 1);
    if (i === 0) continue;
    const prev = keyframes[i - 1];
    assert.ok(tMs > prev.tMs, 'keyframes must keep time order');
    if (level !== prev.level) assert.ok(tMs - prev.tMs >= 1000, `change at ${prev.tMs} ramps in under 1 s`);
  }
  const changeStarts = keyframes.slice(0, -1)
    .filter((k, i) => k.level !== keyframes[i + 1].level).map(k => k.tMs);
  for (const start of changeStarts) {
    const inSecond = changeStarts.filter(t => t >= start && t < start + 1000).length;
    assert.ok(inSecond <= 3, `${inSecond} changes in the second after ${start}`);
  }
}

test('an inline sample timeline holds steady while ON and fades over whole seconds', () => {
  const timeline = [1000, 4000, 6000, 6200];
  const keyframes = reduceTimeline(timeline, { durationMs: 10000 });
  assert.deepEqual(keyframes, [
    { tMs: 0, level: 0 }, { tMs: 1000, level: 1 }, { tMs: 3000, level: 1 },
    { tMs: 4000, level: 0 }, { tMs: 9000, level: 0 },
  ]);
  assertReduced(keyframes, 10000);
});

test('a 100 ms toggle pattern never flashes; it reduces to a steady light', () => {
  const timeline = Array.from({ length: 100 }, (_, i) => i * 100); // ON/OFF every 100 ms for 10 s
  const keyframes = reduceTimeline(timeline, { durationMs: 10000 });
  assert.deepEqual(keyframes, [{ tMs: 0, level: 0 }, { tMs: 9000, level: 0 }]);
  assertReduced(keyframes, 10000);
});

test('dense bursts become slow fades at whole-window times derived from the show clock', () => {
  const timeline = [];
  for (const [from, to] of [[2000, 6000], [10000, 14000]])
    for (let t = from; t < to; t += 100) timeline.push(t, t + 80); // 80 ms ON, 20 ms OFF
  const keyframes = reduceTimeline(timeline, { durationMs: 20000 });
  assert.deepEqual(keyframes, [
    { tMs: 0, level: 0 }, { tMs: 1000, level: 0 }, { tMs: 2000, level: 1 }, { tMs: 5000, level: 1 },
    { tMs: 6000, level: 0 }, { tMs: 9000, level: 0 }, { tMs: 10000, level: 1 }, { tMs: 13000, level: 1 },
    { tMs: 14000, level: 0 }, { tMs: 19000, level: 0 },
  ]);
  assertReduced(keyframes, 20000);
  assert.ok(keyframes.every(k => k.tMs % 1000 === 0), 'no drift from the show clock');
});

test('an empty timeline stays dark', () => {
  const keyframes = reduceTimeline([], { durationMs: 5000 });
  assert.deepEqual(keyframes, [{ tMs: 0, level: 0 }, { tMs: 4000, level: 0 }]);
  assertReduced(keyframes, 5000);
});

test('a single ON/OFF toggle pair fades in, holds and fades out; a lone toggle is rejected', () => {
  const keyframes = reduceTimeline([500, 3500], { durationMs: 5000 });
  assert.deepEqual(keyframes, [
    { tMs: 0, level: 0 }, { tMs: 1000, level: 1 }, { tMs: 2000, level: 1 },
    { tMs: 3000, level: 0 }, { tMs: 4000, level: 0 },
  ]);
  assertReduced(keyframes, 5000);
  assert.throws(() => reduceTimeline([500], { durationMs: 5000 }), /end OFF/);
});

test('a show shorter than one window stays dark', () => {
  assert.deepEqual(reduceTimeline([0, 700], { durationMs: 800 }), [{ tMs: 0, level: 0 }]);
});

test('options can only make the mapping slower, never faster', () => {
  assert.throws(() => reduceTimeline([], { durationMs: 5000, minFadeMs: 500 }), /minFadeMs/);
  assert.throws(() => reduceTimeline([], { durationMs: 5000, maxChangesPerSec: 4 }), /maxChangesPerSec/);
  assert.throws(() => reduceTimeline([], { durationMs: 5000, maxChangesPerSec: 0 }), /maxChangesPerSec/);
  const slower = reduceTimeline([2000, 8000], { durationMs: 12000, minFadeMs: 2000, maxChangesPerSec: 1 });
  assert.deepEqual(slower, [
    { tMs: 0, level: 0 }, { tMs: 2000, level: 1 }, { tMs: 6000, level: 1 },
    { tMs: 8000, level: 0 }, { tMs: 10000, level: 0 },
  ]);
  assertReduced(slower, 12000);
});

test('the mapping is deterministic, does not mutate input, and rejects malformed timelines', () => {
  const timeline = [1000, 4000];
  assert.deepEqual(reduceTimeline(timeline, { durationMs: 6000 }), reduceTimeline(timeline, { durationMs: 6000 }));
  assert.deepEqual(timeline, [1000, 4000]);
  assert.throws(() => reduceTimeline([4000, 1000], { durationMs: 6000 }), /increase/);
  assert.throws(() => reduceTimeline([1000, 6000], { durationMs: 6000 }), /fit the show/);
  assert.throws(() => reduceTimeline([], {}), /durationMs/);
});
