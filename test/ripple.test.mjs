import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { v1ToV2 } from '../lib/runtime/payloadV2.js';
import { validatePayload } from '../lib/compiler/validate-payload.mjs';
import { ripple } from '../lib/patterns/ripple.js';

const venue = {
  sections: { A: { rows: 2, cols: 2 }, B: { rows: 2, cols: 2 } },
  layout: { A: { row: 0, col: 0 }, B: { row: 0, col: 2 } },
};
const pulse = (on, off) => [{ time: on, action: 'on' }, { time: off, action: 'off' }];
const options = {
  venue, originSection: 'A', originRow: 0, originCol: 0,
  speed: 0.01, ringWidth: 0.5, startMs: 100, durationMs: 500,
};

test('an expanding ripple reaches farther seats later, across section boundaries', () => {
  const seats = ripple(options);
  assert.deepEqual(seats['A-0-0'], pulse(100, 150));
  assert.deepEqual(seats['A-0-1'], pulse(200, 250));
  assert.deepEqual(seats['A-1-0'], seats['A-0-1']);
  assert.ok(seats['A-1-1'][0].time > seats['A-0-1'][0].time);
  assert.deepEqual(seats['B-0-0'], pulse(300, 350));
  assert.deepEqual(seats['B-0-1'], pulse(400, 450));
  assert.deepEqual(ripple({ ...options, originSection: 'B' })['A-0-1'], pulse(200, 250));
});

test('clips active seats at the pattern end and omits unreached seats', () => {
  const seats = ripple({ ...options, durationMs: 101 });
  assert.deepEqual(seats['A-0-1'], pulse(200, 201));
  assert.equal(seats['A-1-1'], undefined);
  assert.equal(Object.keys(seats).some(code => code.startsWith('B-')), false);
});

test('output validates as a v2 payload and each reached seat flashes only once', () => {
  const sample = JSON.parse(readFileSync(new URL('../fixtures/sample-show.json', import.meta.url), 'utf8'));
  // The generator supplies seats only; show timestamps come from the sample.
  const seats = ripple(options);
  validatePayload({ ...v1ToV2(sample), sections: venue.sections, seats });

  for (const events of Object.values(seats)) {
    assert.equal(events.length, 2);
    assert.ok(events[0].time < events[1].time);
  }
});

test('rejects invalid timing, origin, and missing section offsets', () => {
  for (const invalid of [
    { speed: 0 }, { ringWidth: Infinity }, { startMs: -1 }, { durationMs: 0 },
    { originSection: 'missing' }, { originCol: 2 },
    { venue: { ...venue, layout: { A: venue.layout.A } } },
  ]) {
    assert.throws(() => ripple({ ...options, ...invalid }), RangeError);
  }
});
