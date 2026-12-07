import assert from 'node:assert/strict';
import test from 'node:test';
import { ripple } from '../src/patterns/ripple.js';
import { validatePayload } from '../scripts/validate-payload.mjs';
import { asPayload, toToggles, TWO_SECTIONS } from './toggles.mjs';

const venue = {
  sections: { A: { rows: 2, cols: 2 }, B: { rows: 2, cols: 2 } },
  layout: { A: { row: 0, col: 0 }, B: { row: 0, col: 2 } },
};
const options = {
  venue, originSection: 'A', originRow: 0, originCol: 0,
  speed: 0.01, ringWidth: 0.5, startMs: 100, durationMs: 500,
};

test('an expanding ripple reaches farther seats later, across section boundaries', () => {
  const { seats } = ripple(options);
  assert.deepEqual(seats['A-0-0'], [{ time: 100, action: 'on' }, { time: 150, action: 'off' }]);
  const sections = toToggles(ripple(options));
  assert.deepEqual(sections.A.cells['0,1'], [200, 250]);
  assert.deepEqual(sections.A.cells['1,0'], sections.A.cells['0,1']);
  assert.ok(sections.A.cells['1,1'][0] > sections.A.cells['0,1'][0]);
  assert.deepEqual(sections.B.cells['0,0'], [300, 350]);
  assert.deepEqual(sections.B.cells['0,1'], [400, 450]);
  assert.deepEqual(toToggles(ripple({ ...options, originSection: 'B' })).A.cells['0,1'], [200, 250]);
});

test('clips active seats at the pattern end and omits unreached seats', () => {
  const output = ripple({ ...options, durationMs: 101 });
  assert.deepEqual(output.sections, { A: { rows: 2, cols: 2 }, B: { rows: 2, cols: 2 } });
  assert.deepEqual(Object.keys(output.seats).sort(), ['A-0-0', 'A-0-1', 'A-1-0']);
  assert.deepEqual(toToggles(output).A.cells['0,1'], [200, 201]);
});

test('output validates as a v2 payload and each reached seat flashes only once', () => {
  const output = ripple(options);
  validatePayload(asPayload(output));
  for (const events of Object.values(output.seats)) {
    assert.equal(events.length, 2);
    assert.ok(events[0].time < events[1].time);
  }
});

test('equivalence: same on/off times as the toggle-array generator', () => {
  // Captured from the toggle-array implementation before the v2 port.
  const output = ripple({
    venue: TWO_SECTIONS, originSection: 'B', originRow: 1, originCol: 0,
    speed: 0.004, ringWidth: 1.5, startMs: 250, durationMs: 1000,
  });
  assert.deepEqual(toToggles(output), {
    A: { rows: 2, cols: 3, cells: {
      '0,0': [1152, 1250], '0,1': [958, 1250], '0,2': [810, 1185],
      '1,0': [1041, 1250], '1,1': [810, 1185], '1,2': [604, 979],
    } },
    B: { rows: 3, cols: 2, cells: {
      '0,0': [500, 875], '0,1': [604, 979], '1,0': [250, 625],
      '1,1': [500, 875], '2,0': [500, 875], '2,1': [604, 979],
    } },
  });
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
