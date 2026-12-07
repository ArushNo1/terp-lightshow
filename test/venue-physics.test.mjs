import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import Ajv from 'ajv';
import { validatePayload } from '../lib/compiler/validate-payload.mjs';
import { ripple } from '../lib/patterns/ripple.js';

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const venue = readJson('../shows/venue.json');
const sample = readJson('../fixtures/sample-show.json');
const validate = new Ajv({ allErrors: true }).compile(readJson('../schema/venue.schema.json'));

test('physics demo room is section P, 4 rows by 5 columns, and the venue still validates', () => {
  assert.equal(validate(venue), true, JSON.stringify(validate.errors));
  assert.deepEqual(venue.sections.P, {
    label: 'Physics Demo Room (placeholder 4x5)',
    shape: { type: 'rectangle', aspectRatio: 1.25 },
    rows: 4,
    cols: 5,
  });
});

test('a ripple generated for section P alone is a flat seat map for its 20 seats', () => {
  // Single block, so P is its own shared-grid coordinate space at offset (0, 0).
  const room = { sections: { P: venue.sections.P }, layout: { P: { row: 0, col: 0 } } };
  const seats = ripple({
    venue: room, originSection: 'P', originRow: 0, originCol: 0,
    speed: 0.025, ringWidth: 2, startMs: 0, durationMs: 3000,
  });

  assert.equal(Object.keys(seats).length, 20);
  assert.ok(Object.keys(seats).every(code => /^P-[0-3]-[0-4]$/.test(code)));
  assert.deepEqual(seats['P-0-0'], [{ time: 0, action: 'on' }, { time: 80, action: 'off' }]);
  assert.ok(seats['P-3-4'][0].time > seats['P-0-1'][0].time);
  const sections = { P: { rows: 4, cols: 5 } };
  assert.doesNotThrow(() => validatePayload({ ...sample, version: 2, sections, seats }));
});
