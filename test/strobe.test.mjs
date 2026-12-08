import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPayload } from '../lib/compiler/build-show.mjs';
import { MIN_ON_GAP_MS, validatePayload } from '../lib/compiler/validate-payload.mjs';
import { strobe } from '../lib/patterns/strobe.js';
import { readFileSync } from 'node:fs';

const venue = { sections: { A: { rows: 2, cols: 2 }, B: { rows: 1, cols: 3 } } };
const times = events => events.map(({ time }) => time);

test('strobe pulses every seat at the same times', () => {
  const seats = strobe({ venue, startMs: 100, periodMs: 400, onMs: 150, durationMs: 1000 });
  assert.equal(Object.keys(seats).length, 7);
  for (const events of Object.values(seats)) {
    assert.deepEqual(times(events), [100, 250, 500, 650, 900, 1050]);
  }
});

test('strobe clips the last pulse to the duration and drops empty ones', () => {
  const clipped = strobe({ venue, startMs: 0, periodMs: 400, onMs: 300, durationMs: 500 });
  assert.deepEqual(times(clipped['A-0-0']), [0, 300, 400, 500]);
  const exact = strobe({ venue, startMs: 0, periodMs: 400, onMs: 300, durationMs: 400 });
  assert.deepEqual(times(exact['A-0-0']), [0, 300]);
});

test('strobe rejects bad parameters', () => {
  const ok = { venue, startMs: 0, periodMs: 400, onMs: 200, durationMs: 1000 };
  for (const bad of [{ startMs: -1 }, { startMs: 1.5 }, { periodMs: MIN_ON_GAP_MS - 1 }, { onMs: 0 }, { onMs: 400 }, { durationMs: 0 }]) {
    assert.throws(() => strobe({ ...ok, ...bad }), RangeError);
  }
});

test('a strobe plan at the minimum period compiles and validates', () => {
  const example = JSON.parse(readFileSync(new URL('../shows/plans/example.plan.json', import.meta.url), 'utf8'));
  const venueJson = JSON.parse(readFileSync(new URL('../shows/venue.json', import.meta.url), 'utf8'));
  const plan = { ...example, steps: [{ pattern: 'strobe', offsetMs: 0, params: { periodMs: MIN_ON_GAP_MS, onMs: 100, durationMs: 3000 } }] };
  validatePayload(buildPayload(plan, venueJson));
});
