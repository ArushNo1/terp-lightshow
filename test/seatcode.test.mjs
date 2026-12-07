import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { buildPayload } from '../lib/compiler/build-show.mjs';
import { tapToSeat } from '../lib/runtime/seat.js';
import { parseSeatcode, seatcode, seatcodes, tapToSeatcode } from '../lib/runtime/seatcode.js';
import { getTimeline } from '../lib/runtime/timeline.js';

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const venue = readJson('../shows/venue.json');
const plans = readdirSync(new URL('../shows/plans/', import.meta.url)).filter(name => name.endsWith('.plan.json'));

// The seatcode a fan reaches by tapping the center of each cell of each section.
function tappedSeatcodes(target) {
  const codes = [];
  for (const [section, { rows, cols }] of Object.entries(target.sections)) {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) codes.push(tapToSeatcode(target, section, (col + 0.5) / cols, (row + 0.5) / rows));
    }
  }
  return codes;
}

test('seatcode and parseSeatcode round-trip', () => {
  for (const [section, row, col] of [['109', 0, 0], ['A', 3, 12], ['UPPER-2', 7, 4], ['a-b-c', 0, 10]]) {
    const code = seatcode(section, row, col);
    assert.deepEqual(parseSeatcode(code), { section, row, col });
  }
  assert.equal(seatcode('UPPER-2', 7, 4), 'UPPER-2-7-4');
});

test('seatcode helpers reject malformed input', () => {
  assert.throws(() => seatcode('', 0, 0), TypeError);
  assert.throws(() => seatcode('A', -1, 0), RangeError);
  assert.throws(() => seatcode('A', 0, 1.5), RangeError);
  for (const bad of ['A-1', '-1-2', 'A-01-2', 'A-1-x', 42]) {
    assert.throws(() => parseSeatcode(bad), SyntaxError, String(bad));
  }
  assert.throws(() => tapToSeatcode(venue, 'Z', 0.5, 0.5), RangeError);
  assert.throws(() => tapToSeatcode(venue, 'A', 1.5, 0.5), RangeError);
});

test('seatcodes enumerates every venue cell exactly once', () => {
  const codes = seatcodes(venue);
  const cells = Object.values(venue.sections).reduce((sum, { rows, cols }) => sum + rows * cols, 0);
  assert.equal(codes.length, cells);
  assert.equal(new Set(codes).size, cells);
  for (const code of codes) {
    const { section, row, col } = parseSeatcode(code);
    assert.ok(row < venue.sections[section].rows && col < venue.sections[section].cols, code);
  }
  assert.deepEqual(seatcodes({ sections: { A: { rows: 1, cols: 2 }, B: { rows: 1, cols: 1 } } }), ['A-0-0', 'A-0-1', 'B-0-0']);
});

test('tap to seatcode to cell is stable for every cell of every venue section', () => {
  for (const [section, sectionInfo] of Object.entries(venue.sections)) {
    const { rows, cols } = sectionInfo;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = (col + 0.5) / cols, y = (row + 0.5) / rows;
        const code = tapToSeatcode(venue, section, x, y);
        assert.deepEqual(parseSeatcode(code), { section, row, col }, code);
        assert.deepEqual(tapToSeat(sectionInfo, x, y), { row, col }, code);
        assert.equal(tapToSeatcode(venue, section, x, y), code, 'same tap, same seatcode');
      }
    }
  }
  assert.deepEqual(tappedSeatcodes(venue), seatcodes(venue));
});

test('every seatcode the compiler emits is reachable by a tap, and every tap resolves', () => {
  for (const name of plans) {
    const payload = buildPayload(readJson(`../shows/plans/${name}`), venue);
    const tapped = tappedSeatcodes(payload);
    const reachable = new Set(tapped);
    assert.deepEqual(tapped, seatcodes(payload), name);
    for (const [section, { rows, cols }] of Object.entries(payload.sections)) {
      assert.deepEqual({ rows, cols }, { rows: venue.sections[section].rows, cols: venue.sections[section].cols }, name);
    }
    for (const [code, events] of Object.entries(payload.seats)) {
      assert.ok(reachable.has(code), `${name}: ${code} is not reachable by a tap`);
      assert.equal(getTimeline(payload, code), events);
    }
    for (const code of tapped) assert.deepEqual(getTimeline(payload, code), payload.seats[code] ?? [], code);
  }
});
