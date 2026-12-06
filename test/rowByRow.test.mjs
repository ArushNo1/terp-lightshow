import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import { rowByRow } from '../src/patterns/rowByRow.js';

// A and B sit side by side on shared rows 0-1; C sits below A on shared row 2.
const venue = {
  sections: { A: { rows: 2, cols: 2 }, B: { rows: 2, cols: 2 }, C: { rows: 1, cols: 2 } },
  layout: { A: { row: 0, col: 0 }, B: { row: 0, col: 2 }, C: { row: 2, col: 0 } },
};
const options = { venue, direction: 'down', stepMs: 100, onMs: 50, startMs: 1000 };

test('direction "down" turns each shared row on stepMs after the row above, across sections', () => {
  const sections = rowByRow(options);
  assert.deepEqual(sections.A.cells['0,0'], [1000, 1050]);
  assert.deepEqual(sections.B.cells['0,1'], [1000, 1050]);
  assert.deepEqual(sections.A.cells['1,1'], [1100, 1150]);
  assert.deepEqual(sections.B.cells['1,0'], [1100, 1150]);
  assert.deepEqual(sections.C.cells['0,1'], [1200, 1250]);
});

test('direction "up" reverses the order, starting with the last shared row', () => {
  const sections = rowByRow({ ...options, direction: 'up' });
  assert.deepEqual(sections.C.cells['0,0'], [1000, 1050]);
  assert.deepEqual(sections.A.cells['1,0'], [1100, 1150]);
  assert.deepEqual(sections.B.cells['1,1'], [1100, 1150]);
  assert.deepEqual(sections.A.cells['0,1'], [1200, 1250]);
  assert.deepEqual(sections.B.cells['0,0'], [1200, 1250]);
});

test('every seat gets exactly one ON/OFF pulse', () => {
  for (const direction of ['down', 'up']) {
    const sections = rowByRow({ ...options, direction, onMs: 1 });
    for (const [code, { rows, cols, cells }] of Object.entries(sections)) {
      assert.equal(Object.keys(cells).length, rows * cols, code);
      for (const timeline of Object.values(cells)) {
        assert.equal(timeline.length, 2);
        assert.ok(Number.isSafeInteger(timeline[0]) && timeline[1] - timeline[0] >= 1);
      }
    }
  }
});

test('output fits the show schema and passes the payload validator', (context) => {
  const schema = JSON.parse(readFileSync(new URL('../schema/show.schema.json', import.meta.url), 'utf8'));
  const sample = JSON.parse(readFileSync(new URL('../examples/sample-show.json', import.meta.url), 'utf8'));
  // The generator supplies sections only; show timestamps come from the sample.
  const validate = new Ajv2020({ formats: { 'date-time': true } }).compile(schema);
  const directory = mkdtempSync(join(tmpdir(), 'terp-row-sweep-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));

  for (const direction of ['down', 'up']) {
    const payload = { ...sample, sections: rowByRow({ ...options, direction }) };
    assert.equal(validate(payload), true, JSON.stringify(validate.errors));
    const path = join(directory, `${direction}.json`);
    writeFileSync(path, JSON.stringify(payload));
    const script = new URL('../scripts/validate-payload.mjs', import.meta.url);
    const result = spawnSync(process.execPath, [script.pathname, path], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  }
});

test('rejects invalid direction, timing, and section grids', () => {
  for (const invalid of [
    { direction: 'left' }, { direction: undefined },
    { stepMs: -1 }, { stepMs: 1.5 }, { onMs: 0 }, { startMs: -1 }, { startMs: Infinity },
    { venue: { sections: {}, layout: {} } },
    { venue: { ...venue, layout: { A: venue.layout.A, B: venue.layout.B } } },
    { venue: { ...venue, sections: { ...venue.sections, C: { rows: 0, cols: 2 } } } },
  ]) {
    assert.throws(() => rowByRow({ ...options, ...invalid }), RangeError);
  }
});
