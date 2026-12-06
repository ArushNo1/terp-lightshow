import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import { ripple } from '../src/patterns/ripple.js';

const venue = {
  sections: { A: { rows: 2, cols: 2 }, B: { rows: 2, cols: 2 } },
  layout: { A: { row: 0, col: 0 }, B: { row: 0, col: 2 } },
};
const options = {
  venue, originSection: 'A', originRow: 0, originCol: 0,
  speed: 0.01, ringWidth: 0.5, startMs: 100, durationMs: 500,
};

test('an expanding ripple reaches farther seats later, across section boundaries', () => {
  const sections = ripple(options);
  assert.deepEqual(sections.A.cells['0,0'], [100, 150]);
  assert.deepEqual(sections.A.cells['0,1'], [200, 250]);
  assert.deepEqual(sections.A.cells['1,0'], sections.A.cells['0,1']);
  assert.ok(sections.A.cells['1,1'][0] > sections.A.cells['0,1'][0]);
  assert.deepEqual(sections.B.cells['0,0'], [300, 350]);
  assert.deepEqual(sections.B.cells['0,1'], [400, 450]);
  assert.deepEqual(ripple({ ...options, originSection: 'B' }).A.cells['0,1'], [200, 250]);
});

test('clips active seats at the pattern end and omits unreached seats', () => {
  const sections = ripple({ ...options, durationMs: 101 });
  assert.deepEqual(sections.A.cells['0,1'], [200, 201]);
  assert.equal(sections.A.cells['1,1'], undefined);
  assert.deepEqual(sections.B.cells, {});
});

test('output fits the show schema and each reached seat flashes only once', () => {
  const schema = JSON.parse(readFileSync(new URL('../schema/show.schema.json', import.meta.url), 'utf8'));
  const sample = JSON.parse(readFileSync(new URL('../examples/sample-show.json', import.meta.url), 'utf8'));
  // The generator supplies sections only; show timestamps come from the sample.
  const validate = new Ajv2020({ formats: { 'date-time': true } }).compile(schema);
  const sections = ripple(options);
  assert.equal(validate({ ...sample, sections }), true, JSON.stringify(validate.errors));

  for (const { cells } of Object.values(sections)) {
    for (const timeline of Object.values(cells)) {
      assert.equal(timeline.length, 2);
      assert.ok(timeline[0] < timeline[1]);
    }
  }
});

test('rejects invalid timing, origin, and missing section offsets', () => {
  for (const invalid of [
    { speed: 0 }, { ringWidth: Infinity }, { startMs: -1 }, { durationMs: 0 },
    { originSection: 'missing' }, { originCol: 2 },
    { venue: { ...venue, layout: { A: venue.layout.A } } },
  ]) {
    assert.throws(() => ripple({ ...options, ...invalid }), RangeError);
  }
});
