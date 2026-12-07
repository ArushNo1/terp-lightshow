import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { parseSeatcode, seatcode, v1ToV2 } from '../lib/runtime/payloadV2.js';
import { validatePayload } from '../lib/compiler/validate-payload.mjs';

const script = new URL('../lib/compiler/validate-payload.mjs', import.meta.url);
const examples = new URL('../fixtures/', import.meta.url);
const readExample = (name) => JSON.parse(readFileSync(new URL(name, examples), 'utf8'));
const sampleV2 = () => v1ToV2(readExample('sample-show.json'));
const events = (...pairs) => pairs.map(([time, action]) => ({ time, action }));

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
});

test('v1ToV2 makes the implied alternation explicit', () => {
  const v1 = {
    version: 1, showId: 's', startUtc: '2026-12-09T23:30:00Z', endUtc: '2026-12-09T23:30:10Z',
    sections: { 'U-1': { rows: 2, cols: 2, cells: { '1,0': [100, 200, 600, 700], '0,1': [] } } },
  };
  assert.deepEqual(v1ToV2(v1), {
    version: 2, showId: 's', startUtc: v1.startUtc, endUtc: v1.endUtc,
    sections: { 'U-1': { rows: 2, cols: 2 } },
    seats: { 'U-1-1-0': events([100, 'on'], [200, 'off'], [600, 'on'], [700, 'off']) },
  });
  assert.throws(() => v1ToV2({ ...v1, version: 2 }), TypeError);
});

test('every v1 example passes as v1 and converted to v2', () => {
  for (const name of readdirSync(examples).filter((file) => file.endsWith('.json'))) {
    const v1 = readExample(name);
    assert.doesNotThrow(() => validatePayload(v1), name);
    assert.doesNotThrow(() => validatePayload(v1ToV2(v1)), `${name} as v2`);
  }
});

test('CLI accepts v1ToV2(sample-show.json)', (context) => {
  const directory = mkdtempSync(join(tmpdir(), 'terp-payload-v2-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, 'sample-v2.json');
  writeFileSync(path, JSON.stringify(sampleV2()));
  const result = spawnSync(process.execPath, [script.pathname, path], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('rejects unsupported versions', () => {
  for (const version of [0, 3, '2', undefined]) {
    assert.throws(() => validatePayload({ ...sampleV2(), version }), /unsupported payload version/);
  }
});

// The sample's only sections are 109 and 110 (4 x 6 each), and the show lasts 10000 ms.
const invalidSeats = [
  ['unknown section', 'Z-0-0', events([0, 'on'], [100, 'off']), /seat Z-0-0: unknown section "Z"/],
  ['row outside the grid', '109-4-0', events([0, 'on'], [100, 'off']), /seat 109-4-0: outside the section grid/],
  ['col outside the grid', '109-0-6', events([0, 'on'], [100, 'off']), /seat 109-0-6: outside the section grid/],
  ['out-of-order times', '109-0-0', events([0, 'on'], [500, 'off'], [400, 'on'], [900, 'off']), /at 400 ms: event times must be strictly increasing/],
  ['an event at show end', '109-0-0', events([0, 'on'], [10000, 'off']), /at 10000 ms: event must occur before show end/],
  ['two consecutive same actions', '109-0-0', events([0, 'on'], [500, 'on'], [900, 'off']), /at 500 ms: actions must alternate/],
  ['first action off', '109-0-0', events([0, 'off'], [500, 'on'], [900, 'off']), /at 0 ms: first action must be on/],
  ['final action on', '109-0-0', events([0, 'on'], [100, 'off'], [500, 'on']), /at 500 ms: last action must be off/],
  ['ON gap under 334 ms', '109-0-0', events([0, 'on'], [1, 'off'], [333, 'on'], [334, 'off']), /at 333 ms: ON transitions must be at least 334 ms apart/],
  ['a fourth ON within 1000 ms', '109-0-0',
    events([500, 'on'], [501, 'off'], [800, 'on'], [801, 'off'], [1100, 'on'], [1101, 'off'], [1400, 'on'], [1401, 'off']),
    /at 1400 ms: more than 3 flashes in one second/],
];

for (const [description, code, seatEvents, error] of invalidSeats) {
  test(`v2 rejects ${description}`, () => {
    const payload = sampleV2();
    payload.seats = { [code]: seatEvents };
    assert.throws(() => validatePayload(payload), error);
  });
}

test('v2 accepts a seat exactly at the cap and an empty event list', () => {
  const payload = sampleV2();
  payload.seats = {
    '109-0-0': events([0, 'on'], [100, 'off'], [334, 'on'], [434, 'off'], [668, 'on'], [768, 'off'], [1002, 'on'], [1102, 'off']),
    '110-3-5': [],
  };
  assert.doesNotThrow(() => validatePayload(payload));
});
