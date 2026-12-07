import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { snake, snakePath } from '../src/patterns/snake.js';
import { validatePayload } from '../scripts/validate-payload.mjs';
import { asPayload, toToggles, TWO_SECTIONS } from './toggles.mjs';

const tiny = JSON.parse(readFileSync(new URL('../examples/tiny.json', import.meta.url), 'utf8'));
const venue = {
  sections: { 101: { rows: tiny.sections['101'].rows, cols: tiny.sections['101'].cols } },
  layout: { 101: { row: 0, col: 0 } },
};
const options = { venue, startMs: 1000, durationMs: 2000, length: 2, stepMs: 100 };

// The head at step k is the seat whose pulse starts at startMs + k * stepMs.
function headPositions(sections, { startMs, stepMs }, steps) {
  const heads = [];
  for (let step = 0; step < steps; step += 1) {
    const time = startMs + step * stepMs;
    const hits = [];
    for (const [code, { cells }] of Object.entries(sections)) {
      for (const [cell, timeline] of Object.entries(cells)) {
        for (let index = 0; index < timeline.length; index += 2) {
          if (timeline[index] === time) hits.push(`${code}:${cell}`);
        }
      }
    }
    assert.equal(hits.length, 1, `exactly one head at ${time} ms`);
    heads.push(hits[0]);
  }
  return heads;
}

function assertFlashCap(sections) {
  for (const { cells } of Object.values(sections)) {
    for (const timeline of Object.values(cells)) {
      for (let index = 2; index < timeline.length; index += 2) {
        assert.ok(timeline[index] - timeline[index - 2] >= 334);
      }
    }
  }
}

// Must match the frame sequence in docs/snake.md.
const SERPENTINE_TINY = ['0,0', '0,1', '0,2', '1,2', '1,1', '1,0', '2,0', '2,1', '2,2'].map(cell => `101:${cell}`);

test('head follows the serpentine path on the tiny fixture', () => {
  const output = snake(options);
  const sections = toToggles(output);
  assert.deepEqual(output.seats['101-1-2'], [{ time: 1300, action: 'on' }, { time: 1500, action: 'off' }]);
  assert.deepEqual(headPositions(sections, options, 9), SERPENTINE_TINY);
  assert.deepEqual(sections['101'].cells['0,0'], [1000, 1200]);
  assert.deepEqual(sections['101'].cells['2,2'], [1800, 2000]);
  validatePayload(asPayload(output));
});

test('row-major runs every row left to right', () => {
  const heads = headPositions(toToggles(snake({ ...options, path: 'row-major' })), options, 9);
  assert.deepEqual(heads.slice(3, 6), ['101:1,0', '101:1,1', '101:1,2']);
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

test('a looping snake keeps every seat within 3 flashes per second', () => {
  const looping = { ...options, stepMs: 40, loops: 3 };
  const output = snake(looping);
  const sections = toToggles(output);
  assert.deepEqual(sections['101'].cells['0,0'], [1000, 1080, 1360, 1440, 1720, 1800]);
  assert.deepEqual(headPositions(sections, looping, 27).slice(9, 12), SERPENTINE_TINY.slice(0, 3));
  assertFlashCap(sections);
  validatePayload(asPayload(output));
});

test('a loop that revisits a seat within 334 ms is rejected', () => {
  // 9 seats x 30 ms = 270 ms between passes.
  assert.throws(() => snake({ ...options, stepMs: 30, loops: 2 }), /270 ms after its last ON.*334 ms/);
  // One pass never revisits a seat, so a fast single pass is fine.
  assertFlashCap(toToggles(snake({ ...options, stepMs: 30 })));
});

test('a snake as long as the path merges passes into one steady pulse', () => {
  const output = snake({ ...options, stepMs: 30, length: 9, loops: 3 });
  const sections = toToggles(output);
  assert.deepEqual(sections['101'].cells['0,0'], [1000, 1810]);
  assert.deepEqual(sections['101'].cells['2,2'], [1240, 2050]);
  validatePayload(asPayload(output));
});

test('equivalence: same on/off times as the toggle-array generator', () => {
  // Captured from the toggle-array implementation before the v2 port.
  const output = snake({ venue: TWO_SECTIONS, startMs: 10, durationMs: 1900, length: 3, stepMs: 40, loops: 3 });
  assert.deepEqual(toToggles(output), {
    A: { rows: 2, cols: 3, cells: {
      '0,0': [10, 130, 490, 610, 970, 1090], '0,1': [50, 170, 530, 650, 1010, 1130],
      '0,2': [90, 210, 570, 690, 1050, 1170], '1,2': [210, 330, 690, 810, 1170, 1290],
      '1,1': [250, 370, 730, 850, 1210, 1330], '1,0': [290, 410, 770, 890, 1250, 1370],
    } },
    B: { rows: 3, cols: 2, cells: {
      '0,1': [130, 250, 610, 730, 1090, 1210], '0,0': [170, 290, 650, 770, 1130, 1250],
      '1,0': [330, 450, 810, 930, 1290, 1410], '1,1': [370, 490, 850, 970, 1330, 1450],
      '2,1': [410, 530, 890, 1010, 1370, 1490], '2,0': [450, 570, 930, 1050, 1410, 1530],
    } },
  });
});

test('stops at the pattern end, clipping lit seats and omitting unreached ones', () => {
  const sections = toToggles(snake({ ...options, durationMs: 450 }));
  assert.deepEqual(sections['101'].cells['1,2'], [1300, 1450]);
  assert.deepEqual(sections['101'].cells['1,1'], [1400, 1450]);
  assert.equal(sections['101'].cells['1,0'], undefined);
});

test('rejects invalid timing and venues', () => {
  for (const invalid of [
    { startMs: -1 }, { durationMs: 0 }, { length: 0 }, { stepMs: 1.5 }, { loops: 0 },
    { path: 'spiral' }, { venue: { sections: venue.sections } },
  ]) {
    assert.throws(() => snake({ ...options, ...invalid }), RangeError);
  }
});
