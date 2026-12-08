import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildPayload, mergePulses } from '../lib/compiler/build-show.mjs';
import { validatePayload } from '../lib/compiler/validate-payload.mjs';
import { validatePlan } from '../lib/compiler/validate-plan.mjs';
import { frames } from '../lib/patterns/frames.js';

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const realVenue = readJson('../shows/venue.json');
const single = { sections: { P: { rows: 2, cols: 3 } } };
const two = {
  sections: { A: { rows: 2, cols: 2 }, B: { rows: 2, cols: 2 } },
  layout: { A: { row: 0, col: 0 }, B: { row: 0, col: 3 } },
};
const LIT = ['#....', '.....', '.....', '.....', '.....'];
const DARK = Array(5).fill('.....');
const times = events => events.map(({ time }) => time);
const base = { venue: single, startMs: 1000, frameMs: 500 };

test('a cell lit for consecutive frames is one pulse', () => {
  const seats = frames({ ...base, frames: [['#..', '...'], ['#..', '...'], ['...', '...']] });
  assert.deepEqual(Object.keys(seats), ['P-0-0']);
  assert.deepEqual(times(seats['P-0-0']), [1000, 2000]);
});

test('non-consecutive frames give separate pulses; never-lit cells are omitted', () => {
  const seats = frames({ ...base, frames: [['.#.', '...'], ['...', '...'], ['.#.', '...']] });
  assert.deepEqual(Object.keys(seats), ['P-0-1']);
  assert.deepEqual(times(seats['P-0-1']), [1000, 1500, 2000, 2500]);
  assert.deepEqual(seats['P-0-1'].map(e => e.action), ['on', 'off', 'on', 'off']);
});

test('loops repeat the sequence at the right offsets', () => {
  const seats = frames({ ...base, loops: 3, frames: [['#..', '...'], ['...', '...']] });
  assert.deepEqual(times(seats['P-0-0']), [1000, 1500, 2000, 2500, 3000, 3500]);
});

test('a cell lit in the last and first frame joins across loops after compile', () => {
  const plan = {
    showId: 'f', startUtc: '2027-01-01T00:00:00Z', endUtc: '2027-01-01T00:01:00Z',
    layout: { P: { row: 0, col: 0 } },
    steps: [{ pattern: 'frames', offsetMs: 1000, params: { frameMs: 500, loops: 2, frames: [LIT, DARK, LIT] } }],
  };
  // Raw: each loop emits its own runs, touching at the seam.
  const raw = frames({ venue: { sections: { P: realVenue.sections.P }, layout: plan.layout }, startMs: 1000, frameMs: 500, loops: 2, frames: [LIT, DARK, LIT] });
  assert.deepEqual(times(raw['P-0-0']), [1000, 1500, 2000, 2500, 2500, 3000, 3500, 4000]);
  const payload = buildPayload(plan, realVenue);
  assert.deepEqual(times(payload.seats['P-0-0']), [1000, 1500, 2000, 3000, 3500, 4000]);
});

test('compile bridges a blink shorter than 334 ms and keeps a slower one', () => {
  const plan = frameMs => ({
    showId: 'f', startUtc: '2027-01-01T00:00:00Z', endUtc: '2027-01-01T00:01:00Z',
    layout: { P: { row: 0, col: 0 } },
    steps: [{ pattern: 'frames', offsetMs: 0, params: { frameMs, loops: 2, frames: [LIT, DARK, LIT] } }],
  });
  const fast = buildPayload(plan(100), realVenue);
  validatePayload(fast);
  assert.deepEqual(times(fast.seats['P-0-0']), [0, 400, 500, 600]); // 200 ms and 300 ms ONs bridge into the first; the 500 ms ON stands
  const slow = buildPayload(plan(400), realVenue);
  validatePayload(slow);
  assert.deepEqual(times(slow.seats['P-0-0']), [0, 400, 800, 1600, 2000, 2400]);
});

test('a multi-section layout maps shared-grid cells to section seatcodes', () => {
  const seats = frames({ venue: two, startMs: 0, frameMs: 400, frames: [['#..#.', '.#..#']] });
  assert.deepEqual(Object.keys(seats).sort(), ['A-0-0', 'A-1-1', 'B-0-0', 'B-1-1'].sort().map(c => c));
  assert.deepEqual(times(seats['B-1-1']), [0, 400]);
});

test('frames rejects bad pictures and parameters', () => {
  const ok = { venue: single, startMs: 0, frameMs: 400, frames: [['#..', '...']] };
  frames(ok);
  assert.throws(() => frames({ ...ok, frames: [['#..', '...'], ['#..']] }), /frame 2 must have 2 rows/);
  assert.throws(() => frames({ ...ok, frames: [['#.', '...']] }), /frame 1 row 1/);
  assert.throws(() => frames({ ...ok, frames: [['#.x', '...']] }), /frame 1 row 1 column 3/);
  assert.throws(() => frames({ ...ok, frames: [['...', '..#'], ['...', '.X.']] }), /frame 2 row 2 column 2/);
  assert.throws(() => frames({ venue: two, startMs: 0, frameMs: 400, frames: [['..#..', '.....']] }), /frame 1 lights row 1 column 3/);
  assert.throws(() => frames({ venue: { sections: two.sections }, startMs: 0, frameMs: 400, frames: [['....', '....']] }), /needs a layout/);
  assert.throws(() => frames({ ...ok, frames: Array(201).fill(['...', '...']) }), /1 to 200/);
  assert.throws(() => frames({ ...ok, frames: [] }), /1 to 200/);
  frames({ ...ok, frames: Array(200).fill(['...', '...']) });
  for (const bad of [{ frameMs: 0 }, { frameMs: 1.5 }, { loops: 0 }, { loops: 1.5 }, { startMs: -1 }, { startMs: Number.MAX_SAFE_INTEGER }]) {
    assert.throws(() => frames({ ...ok, ...bad }), RangeError);
  }
});

test('plan schema accepts frames and rejects bad params', () => {
  const plan = params => ({
    showId: 'f', startUtc: '2027-01-01T00:00:00Z', endUtc: '2027-01-01T00:01:00Z',
    steps: [{ pattern: 'frames', offsetMs: 0, params }],
  });
  validatePlan(plan({ frameMs: 400, loops: 2, frames: [['#.', '.#']] }));
  assert.throws(() => validatePlan(plan({ frames: [['#']] })), /frameMs/);
  assert.throws(() => validatePlan(plan({ frameMs: 400, frames: [] })), /frames/);
  assert.throws(() => validatePlan(plan({ frameMs: 400, frames: [['#x']] })), /frames/);
  assert.throws(() => validatePlan(plan({ frameMs: 0, frames: [['#']] })), /frameMs/);
  assert.throws(() => validatePlan(plan({ frameMs: 400, frames: [['#']], extra: 1 })), /extra/);
});

test('the frames demo plan compiles and the committed payload is current', () => {
  const plan = readJson('../shows/plans/frames-demo.plan.json');
  const payload = buildPayload(plan, realVenue);
  validatePayload(payload);
  assert.deepEqual(readJson('../shows/payloads/frames-demo.json'), payload);
  assert.deepEqual(Object.keys(payload.sections), ['P']);
});
