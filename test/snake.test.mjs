import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { snake, snakePath } from '../lib/patterns/snake.js';
import { v1ToV2 } from '../lib/runtime/payloadV2.js';
import { validatePayload } from '../lib/compiler/validate-payload.mjs';

const tiny = JSON.parse(readFileSync(new URL('../fixtures/tiny.json', import.meta.url), 'utf8'));
const show = seats => ({ ...v1ToV2(tiny), seats });
const pulse = (on, off) => [{ time: on, action: 'on' }, { time: off, action: 'off' }];
const times = events => events.map(({ time }) => time);
const venue = {
  sections: { 101: { rows: tiny.sections['101'].rows, cols: tiny.sections['101'].cols } },
  layout: { 101: { row: 0, col: 0 } },
};
const options = { venue, startMs: 1000, durationMs: 2000, length: 2, stepMs: 100 };

// The head at step k is the seat whose pulse starts at startMs + k * stepMs.
function headPositions(seats, { startMs, stepMs }, steps) {
  const heads = [];
  for (let step = 0; step < steps; step += 1) {
    const time = startMs + step * stepMs;
    const hits = Object.entries(seats)
      .filter(([, events]) => events.some(event => event.action === 'on' && event.time === time))
      .map(([code]) => code);
    assert.equal(hits.length, 1, `exactly one head at ${time} ms`);
    heads.push(hits[0]);
  }
  return heads;
}

function assertOnGap(seats) {
  for (const events of Object.values(seats)) {
    const ons = events.filter(({ action }) => action === 'on');
    for (let index = 1; index < ons.length; index += 1) {
      assert.ok(ons[index].time - ons[index - 1].time >= 334);
    }
  }
}

// Must match the frame sequence in docs/snake.md.
const SERPENTINE_TINY = ['0,0', '0,1', '0,2', '1,2', '1,1', '1,0', '2,0', '2,1', '2,2'].map(cell => `101-${cell.replace(',', '-')}`);

test('head follows the serpentine path on the tiny fixture', () => {
  const seats = snake(options);
  assert.deepEqual(headPositions(seats, options, 9), SERPENTINE_TINY);
  assert.deepEqual(seats['101-0-0'], pulse(1000, 1200));
  assert.deepEqual(seats['101-1-2'], pulse(1300, 1500));
  assert.deepEqual(seats['101-2-2'], pulse(1800, 2000));
  validatePayload(show(seats));
});

test('row-major runs every row left to right', () => {
  const heads = headPositions(snake({ ...options, path: 'row-major' }), options, 9);
  assert.deepEqual(heads.slice(3, 6), ['101-1-0', '101-1-1', '101-1-2']);
  assert.throws(() => snakePath(venue, 'diagonal'), RangeError);
});

test('the snake crosses section boundaries on the shared grid', () => {
  const twoSections = {
    sections: { A: { rows: 2, cols: 2 }, B: { rows: 2, cols: 2 } },
    layout: { A: { row: 0, col: 0 }, B: { row: 0, col: 2 } },
  };
  const order = snakePath(twoSections).map(({ section, row, col }) => `${section}:${row},${col}`);
  assert.deepEqual(order, ['A:0,0', 'A:0,1', 'B:0,0', 'B:0,1', 'B:1,1', 'B:1,0', 'A:1,1', 'A:1,0']);
  assert.throws(() => snakePath({ ...twoSections, layout: { ...twoSections.layout, B: { row: 0, col: 1 } } }), /overlaps/);
});

test('a looping snake keeps ON transitions at least 334 ms apart per seat', () => {
  const looping = { ...options, stepMs: 40, loops: 3 };
  const seats = snake(looping);
  assert.deepEqual(times(seats['101-0-0']), [1000, 1080, 1360, 1440, 1720, 1800]);
  assert.deepEqual(headPositions(seats, looping, 27).slice(9, 12), SERPENTINE_TINY.slice(0, 3));
  assertOnGap(seats);
  validatePayload(show(seats));
});

test('a loop that revisits a seat within 334 ms fails payload validation', () => {
  // 9 seats x 30 ms = 270 ms between passes.
  const seats = snake({ ...options, stepMs: 30, loops: 2 });
  assert.throws(() => validatePayload(show(seats)), /ON transitions must be at least 334 ms apart/);
  // One pass never revisits a seat, so a fast single pass is fine.
  assertOnGap(snake({ ...options, stepMs: 30 }));
});

test('a snake as long as the path merges passes into one steady pulse', () => {
  const seats = snake({ ...options, stepMs: 30, length: 9, loops: 3 });
  assert.deepEqual(seats['101-0-0'], pulse(1000, 1810));
  assert.deepEqual(seats['101-2-2'], pulse(1240, 2050));
  validatePayload(show(seats));
});

test('stops at the pattern end, clipping lit seats and omitting unreached ones', () => {
  const seats = snake({ ...options, durationMs: 450 });
  assert.deepEqual(seats['101-1-2'], pulse(1300, 1450));
  assert.deepEqual(seats['101-1-1'], pulse(1400, 1450));
  assert.equal(seats['101-1-0'], undefined);
});

test('rejects invalid timing and venues', () => {
  for (const invalid of [
    { startMs: -1 }, { durationMs: 0 }, { length: 0 }, { stepMs: 1.5 }, { loops: 0 },
    { path: 'spiral' }, { venue: { sections: venue.sections } },
  ]) {
    assert.throws(() => snake({ ...options, ...invalid }), RangeError);
  }
});

test('output is a flat seatcode map of alternating on/off events', () => {
  const seats = snake(options);
  assert.equal(Object.keys(seats).length, 9);
  for (const [code, events] of Object.entries(seats)) {
    assert.match(code, /^101-[0-2]-[0-2]$/);
    assert.deepEqual(events.map(({ action }) => action), ['on', 'off']);
  }
});
