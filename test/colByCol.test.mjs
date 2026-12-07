import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { colByCol } from '../src/patterns/colByCol.js';
import { asPayload, toToggles, TWO_SECTIONS } from './toggles.mjs';

const options = {
  venue: { sections: { A: { rows: 2, cols: 3 }, B: { rows: 1, cols: 2 } } },
  direction: 'right', stepMs: 200, onMs: 100, startMs: 1000,
};

test('right starts at column zero and every seat in a column lights together', () => {
  const output = colByCol(options);
  assert.deepEqual(output.seats['A-1-2'], [{ time: 1400, action: 'on' }, { time: 1500, action: 'off' }]);
  const { A, B } = toToggles(output);
  assert.deepEqual(A, {
    rows: 2, cols: 3,
    cells: {
      '0,0': [1000, 1100], '0,1': [1200, 1300], '0,2': [1400, 1500],
      '1,0': [1000, 1100], '1,1': [1200, 1300], '1,2': [1400, 1500],
    },
  });
  assert.deepEqual(B.cells, { '0,0': [1000, 1100], '0,1': [1200, 1300] });
});

test('left starts at the last column of each section', () => {
  const { A, B } = toToggles(colByCol({ ...options, direction: 'left' }));
  assert.deepEqual([A.cells['0,2'], A.cells['0,1'], A.cells['0,0']], [
    [1000, 1100], [1200, 1300], [1400, 1500],
  ]);
  assert.deepEqual([B.cells['0,1'], B.cells['0,0']], [[1000, 1100], [1200, 1300]]);
});

test('the validator accepts overlapping columns because each seat pulses only once', context => {
  const directory = mkdtempSync(join(tmpdir(), 'terp-column-sweep-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const output = colByCol({ ...options, stepMs: 5, onMs: 10 });
  for (const { cells } of Object.values(toToggles(output))) {
    assert.ok(cells['0,1'][0] < cells['0,0'][1]);
    for (const timeline of Object.values(cells)) assert.equal(timeline.length, 2);
  }
  const path = join(directory, 'column-sweep.json');
  writeFileSync(path, JSON.stringify(asPayload(output)));
  const validator = fileURLToPath(new URL('../scripts/validate-payload.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [validator, path], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('equivalence: same on/off times as the toggle-array generator', () => {
  // Captured from the toggle-array implementation before the v2 port.
  const output = colByCol({ venue: TWO_SECTIONS, direction: 'left', stepMs: 120, onMs: 90, startMs: 0 });
  assert.deepEqual(toToggles(output), {
    A: { rows: 2, cols: 3, cells: {
      '0,0': [240, 330], '0,1': [120, 210], '0,2': [0, 90],
      '1,0': [240, 330], '1,1': [120, 210], '1,2': [0, 90],
    } },
    B: { rows: 3, cols: 2, cells: {
      '0,0': [120, 210], '0,1': [0, 90], '1,0': [120, 210],
      '1,1': [0, 90], '2,0': [120, 210], '2,1': [0, 90],
    } },
  });
});

test('rejects invalid direction and a sweep that overflows on its last column', () => {
  assert.throws(() => colByCol({ ...options, direction: 'up' }), RangeError);
  assert.throws(() => colByCol({ ...options, startMs: Number.MAX_SAFE_INTEGER - 400 }), RangeError);
});
