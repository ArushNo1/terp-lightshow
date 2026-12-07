import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { v1ToV2 } from '../lib/runtime/payloadV2.js';
import { rowByRow } from '../lib/patterns/rowByRow.js';

const sample = JSON.parse(readFileSync(new URL('../fixtures/sample-show.json', import.meta.url), 'utf8'));
const on = (time) => ({ time, action: 'on' });
const off = (time) => ({ time, action: 'off' });
const pulse = (a, b) => [on(a), off(b)];
const options = {
  venue: { sections: { A: { rows: 3, cols: 2 }, B: { rows: 2, cols: 1 } } },
  direction: 'down', stepMs: 200, onMs: 100, startMs: 1000,
};

test('all seats in a row light together and successive rows start one step apart', () => {
  assert.deepEqual(rowByRow(options), {
    'A-0-0': pulse(1000, 1100), 'A-0-1': pulse(1000, 1100),
    'A-1-0': pulse(1200, 1300), 'A-1-1': pulse(1200, 1300),
    'A-2-0': pulse(1400, 1500), 'A-2-1': pulse(1400, 1500),
    'B-0-0': pulse(1000, 1100), 'B-1-0': pulse(1200, 1300),
  });
});

test('up starts at the last row in each section and moves toward row zero', () => {
  const seats = rowByRow({ ...options, direction: 'up' });
  assert.deepEqual(['A-2-0', 'A-1-0', 'A-0-0'].map(code => seats[code]), [
    pulse(1000, 1100), pulse(1200, 1300), pulse(1400, 1500),
  ]);
  assert.deepEqual(['B-1-0', 'B-0-0'].map(code => seats[code]), [pulse(1000, 1100), pulse(1200, 1300)]);
});

test('the generated payload passes validation even when different rows overlap', context => {
  const directory = mkdtempSync(join(tmpdir(), 'terp-row-sweep-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const seats = rowByRow({
    ...options, venue: { sections: sample.sections }, startMs: 0, stepMs: 5, onMs: 10,
  });
  for (const code of Object.keys(sample.sections)) {
    assert.ok(seats[`${code}-1-0`][0].time < seats[`${code}-0-0`][1].time);
  }
  for (const events of Object.values(seats)) assert.equal(events.length, 2);
  const path = join(directory, 'row-sweep.json');
  writeFileSync(path, JSON.stringify({ ...v1ToV2(sample), seats }));
  const validator = fileURLToPath(new URL('../lib/compiler/validate-payload.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [validator, path], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('rejects invalid direction, timing, and overflow', () => {
  for (const invalid of [
    { direction: 'left' }, { startMs: -1 }, { stepMs: 0 }, { onMs: 0.5 },
    { startMs: Number.MAX_SAFE_INTEGER },
  ]) {
    assert.throws(() => rowByRow({ ...options, ...invalid }), RangeError);
  }
});
