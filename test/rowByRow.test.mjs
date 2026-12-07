import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { rowByRow } from '../src/patterns/rowByRow.js';
import { asPayload, toToggles, TWO_SECTIONS } from './toggles.mjs';

const sample = JSON.parse(readFileSync(new URL('../examples/sample-show.json', import.meta.url), 'utf8'));
const options = {
  venue: { sections: { A: { rows: 3, cols: 2 }, B: { rows: 2, cols: 1 } } },
  direction: 'down', stepMs: 200, onMs: 100, startMs: 1000,
};

test('all seats in a row light together and successive rows start one step apart', () => {
  const output = rowByRow(options);
  assert.deepEqual(output.seats['A-1-0'], [{ time: 1200, action: 'on' }, { time: 1300, action: 'off' }]);
  const { A, B } = toToggles(output);
  assert.deepEqual(A, {
    rows: 3, cols: 2,
    cells: {
      '0,0': [1000, 1100], '0,1': [1000, 1100],
      '1,0': [1200, 1300], '1,1': [1200, 1300],
      '2,0': [1400, 1500], '2,1': [1400, 1500],
    },
  });
  assert.deepEqual(B.cells, { '0,0': [1000, 1100], '1,0': [1200, 1300] });
});

test('up starts at the last row in each section and moves toward row zero', () => {
  const { A, B } = toToggles(rowByRow({ ...options, direction: 'up' }));
  assert.deepEqual([A.cells['2,0'], A.cells['1,0'], A.cells['0,0']], [
    [1000, 1100], [1200, 1300], [1400, 1500],
  ]);
  assert.deepEqual([B.cells['1,0'], B.cells['0,0']], [[1000, 1100], [1200, 1300]]);
});

test('the generated v2 payload passes validation even when different rows overlap', context => {
  const directory = mkdtempSync(join(tmpdir(), 'terp-row-sweep-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const output = rowByRow({
    ...options, venue: { sections: sample.sections }, startMs: 0, stepMs: 5, onMs: 10,
  });
  for (const { cells } of Object.values(toToggles(output))) {
    assert.ok(cells['1,0'][0] < cells['0,0'][1]);
    for (const timeline of Object.values(cells)) assert.equal(timeline.length, 2);
  }
  const path = join(directory, 'row-sweep.json');
  writeFileSync(path, JSON.stringify(asPayload(output)));
  const validator = fileURLToPath(new URL('../scripts/validate-payload.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [validator, path], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('equivalence: same on/off times as the toggle-array generator', () => {
  // Captured from the toggle-array implementation before the v2 port.
  const output = rowByRow({ venue: TWO_SECTIONS, direction: 'up', stepMs: 150, onMs: 400, startMs: 50 });
  assert.deepEqual(toToggles(output), {
    A: { rows: 2, cols: 3, cells: {
      '0,0': [200, 600], '0,1': [200, 600], '0,2': [200, 600],
      '1,0': [50, 450], '1,1': [50, 450], '1,2': [50, 450],
    } },
    B: { rows: 3, cols: 2, cells: {
      '0,0': [350, 750], '0,1': [350, 750], '1,0': [200, 600],
      '1,1': [200, 600], '2,0': [50, 450], '2,1': [50, 450],
    } },
  });
});

test('rejects invalid direction, timing, and overflow', () => {
  for (const invalid of [
    { direction: 'left' }, { startMs: -1 }, { stepMs: 0 }, { onMs: 0.5 },
    { startMs: Number.MAX_SAFE_INTEGER },
  ]) {
    assert.throws(() => rowByRow({ ...options, ...invalid }), RangeError);
  }
});
