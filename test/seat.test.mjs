import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Ajv from 'ajv';
import { fanView, tapToSeat } from '../lib/runtime/seat.js';

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const venue = readJson('../shows/venue.json');
const validate = new Ajv({ allErrors: true }).compile(readJson('../schema/venue.schema.json'));

test('venue fixture contains seven valid sections', () => {
  assert.equal(validate(venue), true, JSON.stringify(validate.errors));
  assert.equal(Object.keys(venue.sections).length, 7);
});

test('venue schema rejects invalid shapes, dimensions, codes and unknown fields', () => {
  for (const mutate of [
    v => { v.sections.A.rows = 0; },
    v => { v.sections.A.cols = 1.5; },
    v => { v.sections.A.shape.aspectRatio = 0; },
    v => { v.sections.A.shape.type = 'circle'; },
    v => { delete v.sections.A.label; },
    v => { v.sections.A.extra = true; },
    v => { v.sections['bad code'] = v.sections.A; },
    v => { v.sections = {}; },
  ]) {
    const invalid = structuredClone(venue);
    mutate(invalid);
    assert.equal(validate(invalid), false);
  }
});

test('corners, center and all four edges map correctly in every sample section', () => {
  for (const section of Object.values(venue.sections)) {
    const { rows, cols } = section;
    for (const [x, y, row, col] of [
      [0, 0, 0, 0], [1, 0, 0, cols - 1],
      [0, 1, rows - 1, 0], [1, 1, rows - 1, cols - 1],
      [0.5, 0.5, Math.floor(rows / 2), Math.floor(cols / 2)],
      [0.5, 0, 0, Math.floor(cols / 2)], [0.5, 1, rows - 1, Math.floor(cols / 2)],
      [0, 0.5, Math.floor(rows / 2), 0], [1, 0.5, Math.floor(rows / 2), cols - 1],
    ]) assert.deepEqual(tapToSeat(section, x, y), { row, col });
  }
});

test('internal boundaries belong to the cell below and to the right', () => {
  const section = { rows: 4, cols: 8 };
  assert.deepEqual(tapToSeat(section, -0, -0), { row: 0, col: 0 });
  assert.deepEqual(tapToSeat(section, 0.25, 0.5), { row: 2, col: 2 });
  assert.deepEqual(tapToSeat(section, 0.25 - 1e-8, 0.5 - 1e-8), { row: 1, col: 1 });
  assert.deepEqual(tapToSeat({ rows: 1, cols: 1 }, 1, 1), { row: 0, col: 0 });
});

test('invalid taps and invalid grid dimensions fail explicitly', () => {
  for (const bad of [-0.01, 1.01, NaN, Infinity, '0.5', null, undefined]) {
    assert.throws(() => tapToSeat({ rows: 4, cols: 8 }, bad, 0.5), RangeError);
    assert.throws(() => tapToSeat({ rows: 4, cols: 8 }, 0.5, bad), RangeError);
  }
  for (const section of [null, {}, { rows: 0, cols: 2 }, { rows: 2, cols: 1.5 },
    { rows: '2', cols: 3 }, { rows: 2, cols: Infinity }]) {
    assert.throws(() => tapToSeat(section, 0, 0), TypeError);
  }
});

test('fanView turns the audience-view grid 180 degrees and is its own inverse', () => {
  const section = { rows: 3, cols: 4 };
  // The fan's front-left seat is the audience view's bottom-right cell.
  assert.deepEqual(fanView(section, 0, 0), { row: 2, col: 3 });
  assert.deepEqual(fanView(section, 2, 3), { row: 0, col: 0 });
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const fan = fanView(section, row, col);
      assert.deepEqual(fanView(section, fan.row, fan.col), { row, col });
    }
  }
});
