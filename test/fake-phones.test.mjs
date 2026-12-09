import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildPayload } from '../lib/compiler/build-show.mjs';
import { MIN_ON_GAP_MS, validatePayload } from '../lib/compiler/validate-payload.mjs';
import { getTimeline } from '../lib/runtime/timeline.js';
import { classroomPhones, runFakePhones } from '../scripts/fake-phones.mjs';

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const physicsDemo = readJson('../shows/payloads/physics-demo.json');
const venue = readJson('../shows/venue.json');
// The issue's proposed 7x6 classroom (42 seats), compiled from a short plan of the demo's patterns.
const classroom7x6 = buildPayload({ showId: 'classroom-7x6', startUtc: '2027-05-01T18:00:00Z', endUtc: '2027-05-01T18:00:40Z',
  layout: { P: { row: 0, col: 0 } }, steps: [
    { pattern: 'ripple', offsetMs: 1000, params: { originSection: 'P', originRow: 3, originCol: 2, speed: 0.0012, ringWidth: 1, durationMs: 5000 } },
    { pattern: 'rowByRow', offsetMs: 7000, params: { direction: 'down', stepMs: 600, onMs: 1200 } },
    { pattern: 'colByCol', offsetMs: 13000, params: { direction: 'right', stepMs: 700, onMs: 1400 } },
    { pattern: 'snake', offsetMs: 19000, params: { durationMs: 12000, length: 9, stepMs: 300, path: 'serpentine', loops: 1 } },
    { pattern: 'rowByRow', offsetMs: 33000, params: { direction: 'down', stepMs: 1, onMs: 5000 } },
  ] }, { ...venue, sections: { ...venue.sections, P: { ...venue.sections.P, rows: 7, cols: 6 } } });

const LATENCY_MS = [20, 120]; // One-way Date-header latency per phone.
// The Date header has 1 s resolution, so a corrected phone can be off by up to 500 ms either way plus half
// its round trip; two phones by 1000 ms plus one full round trip. Add two 10 ms ticks of scheduling phase.
const SYNC_LIMIT_MS = 1000 + 2 * LATENCY_MS[1] + 20;

function assertShowPlays(metrics) {
  assert.equal(metrics.incomplete, 0, 'every located phone fires all of its events in order');
  assert.equal(metrics.firedEvents, metrics.expectedEvents);
  assert.equal(metrics.deviceErrors, 0);
  assert.ok(metrics.minOnGapMs >= MIN_ON_GAP_MS, `ON spacing ${metrics.minOnGapMs} ms`);
}

for (const [name, payload, perSeat] of [['physics demo 5x5, 2 phones per seat', physicsDemo, 2], ['7x6 classroom', classroom7x6, 1]]) {
  test(`${name}: every phone fires every event, in sync, deterministically`, async t => {
    validatePayload(payload);
    const phones = classroomPhones(payload, { perSeat, latencyMs: LATENCY_MS });
    assert.ok(phones.length >= 35, `${phones.length} phones`);
    const { phones: results, metrics } = await runFakePhones(payload, phones);
    t.diagnostic(`offset on: ${JSON.stringify(metrics)}`);
    assertShowPlays(metrics);
    assert.equal(metrics.located, phones.length);
    for (const phone of results) assert.ok(phone.expected.length > 0, `${phone.seat} has a timeline`);
    assert.ok(metrics.spreadMs < SYNC_LIMIT_MS, `spread ${metrics.spreadMs} ms < ${SYNC_LIMIT_MS} ms`);
    assert.deepEqual((await runFakePhones(payload, phones)).metrics, metrics, 'same inputs, same measurements');
  });
}

test('clock skew: offset correction keeps the spread bounded, without it the spread follows the skew', async t => {
  const phones = classroomPhones(classroom7x6, { skewMs: 5000, latencyMs: LATENCY_MS, seed: 7 });
  const on = (await runFakePhones(classroom7x6, phones)).metrics;
  const off = (await runFakePhones(classroom7x6, phones, { useTimeOffset: false })).metrics;
  t.diagnostic(`skew +-5000 ms, offset on: ${JSON.stringify(on)}`);
  t.diagnostic(`skew +-5000 ms, offset off: ${JSON.stringify(off)}`);
  assertShowPlays(on);
  assertShowPlays(off);
  assert.ok(on.spreadMs < SYNC_LIMIT_MS);
  const skews = phones.map(phone => phone.skewMs);
  assert.ok(off.spreadMs >= Math.max(...skews) - Math.min(...skews) - 20, 'uncorrected spread matches the skew range');
  assert.ok(off.spreadMs > 3 * on.spreadMs);
});

const unlocated = [
  { id: 'no-tap', latencyMs: [50, 50] },
  { id: 'section-only', section: 'P', skewMs: 1200, latencyMs: [30, 90] },
  { id: 'unknown-section', section: 'Z', skewMs: -800, latencyMs: [80, 40] },
];

test('unlocated phones stay dark today and do not disturb seated phones', async t => {
  const phones = [...classroomPhones(physicsDemo, { perSeat: 2, latencyMs: LATENCY_MS }), ...unlocated];
  const { phones: results, metrics } = await runFakePhones(physicsDemo, phones);
  t.diagnostic(`with 3 unlocated: ${JSON.stringify(metrics)}`);
  assert.equal(metrics.unlocated, 3);
  assert.equal(metrics.litUnlocated, 0);
  for (const phone of results.slice(-3)) assert.deepEqual(phone.records, []);
  assertShowPlays(metrics);
  assert.ok(metrics.spreadMs < SYNC_LIMIT_MS);
});

test('the locate hook drives unlocated phones through real playback (seam for the #83 fallback)', async () => {
  // Stand-in fallback: any phone without a seat plays seat P-0-0's timeline.
  const locate = (payload, phone) => getTimeline(payload, phone.seat ?? 'P-0-0');
  const { phones: results, metrics } = await runFakePhones(physicsDemo, unlocated, { locate });
  assert.equal(metrics.located, 3);
  assertShowPlays(metrics);
  for (const phone of results) assert.equal(phone.transitions.length, physicsDemo.seats['P-0-0'].length);
});

// Clock sync (#173): every request draws its own one-way delay, so the up and down legs are asymmetric.
const JITTER_MS = [20, 80];
const HARSH_JITTER_MS = [20, 150];
const HEADER_ONLY_LIMIT_MS = 1000 + 2 * HARSH_JITTER_MS[1] + 20; // Date-header resolution plus two worst round trips.

test('time-endpoint sync keeps 42+ phones within 60 ms under asymmetric per-request jitter', async t => {
  for (const seed of [1, 2, 3]) {
    const phones = classroomPhones(physicsDemo, { perSeat: 2, seed });
    assert.ok(phones.length >= 35);
    const { metrics } = await runFakePhones(physicsDemo, phones, { timeSync: true, jitterMs: JITTER_MS, seed });
    t.diagnostic(`seed ${seed}, ${JITTER_MS} ms each way: ${JSON.stringify(metrics)}`);
    assertShowPlays(metrics);
    assert.ok(metrics.spreadMs <= 60, `seed ${seed}: spread ${metrics.spreadMs} ms <= 60 ms`);
  }
});

test('time-endpoint sync under harsher 20-150 ms jitter stays within 120 ms, far tighter than the Date-header path', async t => {
  const phones = classroomPhones(classroom7x6, { skewMs: 5000, seed: 4 });
  const sync = (await runFakePhones(classroom7x6, phones, { timeSync: true, jitterMs: HARSH_JITTER_MS, seed: 4 })).metrics;
  const header = (await runFakePhones(classroom7x6, phones, { jitterMs: HARSH_JITTER_MS, seed: 4 })).metrics;
  t.diagnostic(`sync: ${JSON.stringify(sync)}`);
  t.diagnostic(`Date header only: ${JSON.stringify(header)}`);
  assertShowPlays(sync);
  assertShowPlays(header);
  assert.ok(sync.spreadMs <= 120, `sync spread ${sync.spreadMs} ms`);
  // Regression visibility: the 1 s Date header alone stays bounded but is an order of magnitude looser.
  assert.ok(header.spreadMs < HEADER_ONLY_LIMIT_MS, `header spread ${header.spreadMs} ms < ${HEADER_ONLY_LIMIT_MS} ms`);
  assert.ok(header.spreadMs > 5 * sync.spreadMs);
});
