import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { reduceTimeline } from '../src/lib/reducedMode.js';

const validator = new URL('../scripts/validate-payload.mjs', import.meta.url);

/** Wrap a timeline in a one-cell payload and run the repo's payload validator on it. */
function assertValidPayload(timeline, durationMs) {
  const directory = mkdtempSync(join(tmpdir(), 'terp-reduced-'));
  try {
    const start = Date.parse('2026-12-09T23:30:00Z');
    const payload = {
      version: 1, showId: 'reduced-mode-test',
      startUtc: new Date(start).toISOString(), endUtc: new Date(start + durationMs).toISOString(),
      sections: { 109: { rows: 1, cols: 1, cells: { '0,0': timeline } } },
    };
    const path = join(directory, 'reduced.json');
    writeFileSync(path, JSON.stringify(payload));
    const result = spawnSync(process.execPath, [validator.pathname, path], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** Shared safety checks on every output, then the payload validator. */
function assertReduced(out, durationMs, minGapMs = 334) {
  assert.equal(out.length % 2, 0, 'output must end dark');
  for (const [i, t] of out.entries()) {
    assert.ok(Number.isInteger(t) && t >= 0 && t < durationMs, `toggle ${i} at ${t} is outside the show`);
    if (i > 0) assert.ok(t > out[i - 1], `toggle ${i} at ${t} is not after ${out[i - 1]}`);
  }
  const ons = out.filter((_, i) => i % 2 === 0);
  for (let i = 1; i < ons.length; i++)
    assert.ok(ons[i] - ons[i - 1] >= minGapMs, `ONs at ${ons[i - 1]} and ${ons[i]} are under ${minGapMs} ms apart`);
  for (const on of ons) {
    const inSecond = ons.filter(t => t >= on && t < on + 1000).length;
    assert.ok(inSecond <= 3, `${inSecond} flashes in the second after ${on}`);
  }
  assertValidPayload(out, durationMs);
}

/** Expected square wave: ONs every `gap` from `from`, `count` pulses of `onMs`. */
const wave = (from, count, gap = 334, onMs = 167) =>
  Array.from({ length: count }, (_, k) => [from + k * gap, from + k * gap + onMs]).flat();

test('an inline sample timeline of slow pulses passes through unchanged', () => {
  const timeline = [1000, 1200, 1500, 1700, 5000, 5200];
  const out = reduceTimeline(timeline, { durationMs: 10000 });
  assert.deepEqual(out, timeline);
  assertReduced(out, 10000);
});

test('a 50% strobe toggling every 100 ms still flashes, downsampled to 3 per second', () => {
  const timeline = Array.from({ length: 100 }, (_, i) => i * 100); // ON/OFF every 100 ms for 10 s
  const out = reduceTimeline(timeline, { durationMs: 10000 });
  assert.ok(out.length > 0, 'a strobe must not become steady dark');
  assert.ok(out.at(-1) - out[0] > 9000 && out.length / 2 >= 25, 'flashing must last as long as the strobe');
  assert.deepEqual(out, wave(0, 30));
  assertReduced(out, 10000);
});

test('dense 80/20 ms bursts become cap-rate square waves spanning each burst', () => {
  const timeline = [];
  for (const [from, to] of [[2000, 6000], [10000, 14000]])
    for (let t = from; t < to; t += 100) timeline.push(t, t + 80);
  const out = reduceTimeline(timeline, { durationMs: 20000 });
  assert.deepEqual(out, [...wave(2000, 12), ...wave(10000, 12)]);
  assert.ok(out.at(-1) <= 13980 && out[23] <= 5980, 'each wave ends by its burst\'s final OFF');
  assertReduced(out, 20000);
});

test('a burst between slow pulses keeps the slow pulses and clips its wave before the next one', () => {
  const burst = [];
  for (let t = 2000; t < 2900; t += 100) burst.push(t, t + 50);
  burst.push(2900, 3200); // long last pulse: an unclipped wave would put an ON at 3002, 298 ms before 3300
  const out = reduceTimeline([1000, 1200, ...burst, 3300, 3500], { durationMs: 5000 });
  assert.deepEqual(out, [1000, 1200, ...wave(2000, 3), 3300, 3500]);
  assertReduced(out, 5000);
});

test('an empty timeline stays dark', () => {
  const out = reduceTimeline([], { durationMs: 5000 });
  assert.deepEqual(out, []);
  assertReduced(out, 5000);
});

test('a single ON/OFF pair passes through; a lone toggle is rejected', () => {
  const out = reduceTimeline([500, 3500], { durationMs: 5000 });
  assert.deepEqual(out, [500, 3500]);
  assertReduced(out, 5000);
  assert.throws(() => reduceTimeline([500], { durationMs: 5000 }), /end OFF/);
});

test('a show shorter than one gap, and a burst shorter than one pulse, still yield one flash', () => {
  const short = reduceTimeline([0, 50, 100, 150, 200, 250], { durationMs: 300 });
  assert.deepEqual(short, [0, 167]);
  assertReduced(short, 300);
  const tiny = reduceTimeline([0, 10, 20, 30], { durationMs: 1000 });
  assert.deepEqual(tiny, [0, 30]);
  assertReduced(tiny, 1000);
});

test('options can only slow the output, never speed it up', () => {
  for (const maxFlashesPerSec of [4, 3.01, 0, -1, NaN, Infinity])
    assert.throws(() => reduceTimeline([], { durationMs: 5000, maxFlashesPerSec }), /maxFlashesPerSec/);
  const strobe = Array.from({ length: 50 }, (_, i) => i * 100);
  const slower = reduceTimeline(strobe, { durationMs: 5000, maxFlashesPerSec: 1 });
  assert.deepEqual(slower, wave(0, 5, 1000, 500));
  assertReduced(slower, 5000, 1000);
  const twoAndHalf = reduceTimeline(strobe, { durationMs: 5000, maxFlashesPerSec: 2.5 });
  assert.deepEqual(twoAndHalf, wave(0, 12, 400, 200));
  assertReduced(twoAndHalf, 5000, 400);
});

test('the mapping is deterministic, does not mutate input, and rejects malformed timelines', () => {
  const timeline = [0, 100, 200, 300, 1000, 4000];
  const copy = [...timeline];
  assert.deepEqual(reduceTimeline(timeline, { durationMs: 6000 }), reduceTimeline(timeline, { durationMs: 6000 }));
  assert.deepEqual(timeline, copy);
  for (const bad of [[4000, 1000], [1000, 6000], [1000, 1000], [-1, 100], [1.5, 100], ['1', 100]])
    assert.throws(() => reduceTimeline(bad, { durationMs: 6000 }), /increase, end OFF, and fit the show/);
  assert.throws(() => reduceTimeline([], {}), /durationMs/);
  assert.throws(() => reduceTimeline([], { durationMs: 0 }), /durationMs/);
});
