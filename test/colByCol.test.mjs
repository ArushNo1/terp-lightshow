import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { colByCol } from '../lib/patterns/colByCol.js';

const options = {
  venue: { sections: { A: { rows: 2, cols: 3 }, B: { rows: 1, cols: 2 } } },
  direction: 'right', stepMs: 200, onMs: 100, startMs: 1000,
};

test('right starts at column zero and every seat in a column lights together', () => {
  const { A, B } = colByCol(options);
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
  const { A, B } = colByCol({ ...options, direction: 'left' });
  assert.deepEqual([A.cells['0,2'], A.cells['0,1'], A.cells['0,0']], [
    [1000, 1100], [1200, 1300], [1400, 1500],
  ]);
  assert.deepEqual([B.cells['0,1'], B.cells['0,0']], [[1000, 1100], [1200, 1300]]);
});

test('the validator accepts overlapping columns because each seat pulses only once', context => {
  const directory = mkdtempSync(join(tmpdir(), 'terp-column-sweep-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const sample = JSON.parse(readFileSync(new URL('../fixtures/sample-show.json', import.meta.url), 'utf8'));
  const sections = colByCol({ ...options, stepMs: 5, onMs: 10 });
  for (const { cells } of Object.values(sections)) {
    assert.ok(cells['0,1'][0] < cells['0,0'][1]);
    for (const timeline of Object.values(cells)) assert.equal(timeline.length, 2);
  }
  const path = join(directory, 'column-sweep.json');
  writeFileSync(path, JSON.stringify({ ...sample, sections }));
  const validator = fileURLToPath(new URL('../lib/compiler/validate-payload.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [validator, path], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('rejects invalid direction and a sweep that overflows on its last column', () => {
  assert.throws(() => colByCol({ ...options, direction: 'up' }), RangeError);
  assert.throws(() => colByCol({ ...options, startMs: Number.MAX_SAFE_INTEGER - 400 }), RangeError);
});
