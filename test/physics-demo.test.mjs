import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildPayload } from '../lib/compiler/build-show.mjs';
import { validatePayload } from '../lib/compiler/validate-payload.mjs';
import { PHYSICS_DEMO_SEGMENTS, robustness } from '../scripts/demo-robustness.mjs';

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const venue = readJson('../shows/venue.json');
const plan = readJson('../shows/plans/physics-demo.plan.json');

test('physics demo plan compiles to a valid payload covering exactly the 20 P seats', () => {
  const payload = buildPayload(plan, venue);
  validatePayload(payload);
  assert.deepEqual(Object.keys(payload.sections), ['P']);
  const expected = [];
  for (let row = 0; row < 4; row += 1) for (let col = 0; col < 5; col += 1) expected.push(`P-${row}-${col}`);
  assert.deepEqual(Object.keys(payload.seats).sort(), expected.sort());
  for (const code of expected) assert.ok(payload.seats[code].length >= 2, `${code} has events`);
  assert.ok(Object.keys(payload.seats).every(code => code.startsWith('P-')));
  const lastOff = Math.max(...Object.values(payload.seats).map(events => events.at(-1).time));
  assert.ok(Date.parse(payload.startUtc) + lastOff <= Date.parse(payload.endUtc), 'endUtc covers the last event');
  assert.ok(lastOff >= 55000 && lastOff <= 60000, 'about a minute long');
});

test('the committed physics demo payload is current', () => {
  assert.deepEqual(readJson('../shows/payloads/physics-demo.json'), buildPayload(plan, venue));
});

test('with 30 percent of seats missing every segment still shows and the finale is fully lit', () => {
  const payload = buildPayload(plan, venue);
  for (let seed = 1; seed <= 50; seed += 1) {
    const rows = robustness(payload, PHYSICS_DEMO_SEGMENTS, 0.3, seed);
    for (const row of rows) {
      assert.equal(row.present, 14);
      assert.ok(row.remaining >= 2, `${row.name} seed ${seed}: ${row.remaining} lit`);
    }
    assert.equal(rows.at(-1).remaining, 14);
  }
});
