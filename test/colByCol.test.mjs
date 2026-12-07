import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { v1ToV2 } from '../lib/runtime/payloadV2.js';
import { colByCol } from '../lib/patterns/colByCol.js';

const on = (time) => ({ time, action: 'on' });
const off = (time) => ({ time, action: 'off' });
const pulse = (a, b) => [on(a), off(b)];
const options = {
  venue: { sections: { A: { rows: 2, cols: 3 }, B: { rows: 1, cols: 2 } } },
  direction: 'right', stepMs: 200, onMs: 100, startMs: 1000,
};

test('right starts at column zero and every seat in a column lights together', () => {
  assert.deepEqual(colByCol(options), {
    'A-0-0': pulse(1000, 1100), 'A-0-1': pulse(1200, 1300), 'A-0-2': pulse(1400, 1500),
    'A-1-0': pulse(1000, 1100), 'A-1-1': pulse(1200, 1300), 'A-1-2': pulse(1400, 1500),
    'B-0-0': pulse(1000, 1100), 'B-0-1': pulse(1200, 1300),
  });
});

test('left starts at the last column of each section', () => {
  const seats = colByCol({ ...options, direction: 'left' });
  assert.deepEqual(['A-0-2', 'A-0-1', 'A-0-0'].map(code => seats[code]), [
    pulse(1000, 1100), pulse(1200, 1300), pulse(1400, 1500),
  ]);
  assert.deepEqual(['B-0-1', 'B-0-0'].map(code => seats[code]), [pulse(1000, 1100), pulse(1200, 1300)]);
});

test('the validator accepts overlapping columns because each seat pulses only once', context => {
  const directory = mkdtempSync(join(tmpdir(), 'terp-column-sweep-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const sample = JSON.parse(readFileSync(new URL('../fixtures/sample-show.json', import.meta.url), 'utf8'));
  const seats = colByCol({ ...options, stepMs: 5, onMs: 10 });
  assert.ok(seats['A-0-1'][0].time < seats['A-0-0'][1].time);
  for (const events of Object.values(seats)) assert.equal(events.length, 2);
  const path = join(directory, 'column-sweep.json');
  writeFileSync(path, JSON.stringify({ ...v1ToV2(sample), sections: options.venue.sections, seats }));
  const validator = fileURLToPath(new URL('../lib/compiler/validate-payload.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [validator, path], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('rejects invalid direction and a sweep that overflows on its last column', () => {
  assert.throws(() => colByCol({ ...options, direction: 'up' }), RangeError);
  assert.throws(() => colByCol({ ...options, startMs: Number.MAX_SAFE_INTEGER - 400 }), RangeError);
});
