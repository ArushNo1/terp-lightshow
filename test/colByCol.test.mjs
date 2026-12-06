import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { colByCol } from '../src/patterns/colByCol.js';

const venue = {
  sections: { A: { rows: 2, cols: 2 }, B: { rows: 3, cols: 2 } },
  layout: { A: { row: 0, col: 0 }, B: { row: 0, col: 2 } },
};
const options = { venue, direction: 'right', stepMs: 400, onMs: 200, startMs: 100 };

test('"right" turns column 0 on first, each next column stepMs later, across sections', () => {
  const sections = colByCol(options);
  assert.deepEqual(sections.A.cells['0,0'], [100, 300]);
  assert.deepEqual(sections.A.cells['1,0'], [100, 300]);
  assert.deepEqual(sections.A.cells['0,1'], [500, 700]);
  assert.deepEqual(sections.B.cells['0,0'], [900, 1100]);
  assert.deepEqual(sections.B.cells['2,0'], [900, 1100]);
  assert.deepEqual(sections.B.cells['2,1'], [1300, 1500]);
});

test('"left" turns the last column on first and reverses the order', () => {
  const sections = colByCol({ ...options, direction: 'left' });
  assert.deepEqual(sections.B.cells['0,1'], [100, 300]);
  assert.deepEqual(sections.B.cells['1,0'], [500, 700]);
  assert.deepEqual(sections.A.cells['0,1'], [900, 1100]);
  assert.deepEqual(sections.A.cells['1,0'], [1300, 1500]);
});

test('every seat gets exactly one pulse with OFF after ON', () => {
  const sections = colByCol({ ...options, onMs: 1 });
  for (const [code, { rows, cols, cells }] of Object.entries(sections)) {
    assert.equal(Object.keys(cells).length, rows * cols, code);
    for (const timeline of Object.values(cells)) {
      assert.equal(timeline.length, 2);
      assert.ok(timeline[1] - timeline[0] >= 1);
      assert.ok(timeline.every(Number.isSafeInteger));
    }
  }
});

test('a payload built around the output passes the schema and safety validator', (context) => {
  const directory = mkdtempSync(join(tmpdir(), 'terp-colbycol-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const sample = JSON.parse(readFileSync(new URL('../examples/sample-show.json', import.meta.url), 'utf8'));
  // The generator supplies sections only; show timestamps come from the sample.
  const path = join(directory, 'col-sweep.json');
  for (const direction of ['right', 'left']) {
    writeFileSync(path, JSON.stringify({ ...sample, sections: colByCol({ ...options, direction }) }));
    const script = new URL('../scripts/validate-payload.mjs', import.meta.url);
    const result = spawnSync(process.execPath, [script.pathname, path], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  }
});

test('rejects invalid direction, timing, and missing section offsets', () => {
  for (const invalid of [
    { direction: 'down' }, { direction: undefined },
    { stepMs: -1 }, { stepMs: 1.5 }, { onMs: 0 }, { onMs: Infinity }, { startMs: -1 }, { startMs: '0' },
    { venue: { ...venue, layout: { A: venue.layout.A } } },
    { venue: { ...venue, sections: { A: { rows: 0, cols: 2 } } } },
  ]) {
    assert.throws(() => colByCol({ ...options, ...invalid }), RangeError);
  }
});
