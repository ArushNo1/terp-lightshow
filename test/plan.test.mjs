import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildPayload, mergePulses } from '../lib/compiler/build-show.mjs';
import { MIN_ON_GAP_MS, validatePayload } from '../lib/compiler/validate-payload.mjs';
import { validatePlan } from '../lib/compiler/validate-plan.mjs';

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const example = readJson('../shows/plans/example.plan.json');
const venue = readJson('../shows/venue.json');

const plan = (...steps) => ({ ...example, steps });
const sweep = (offsetMs, pattern = 'rowByRow', direction = 'down') =>
  ({ pattern, offsetMs, params: { direction, stepMs: 50, onMs: 100 } });
const ripple = (offsetMs, originRow = 5, originCol = 10) => ({
  pattern: 'ripple', offsetMs,
  params: { originSection: 'A', originRow, originCol, speed: 0.025, ringWidth: 2, durationMs: 3000 },
});
const flat = events => events.map(({ time, action }) => `${action}@${time}`);

test('plan schema accepts the example plan and each pattern', () => {
  validatePlan(example);
  validatePlan(plan({ pattern: 'snake', offsetMs: 0, params: { durationMs: 100, length: 3, stepMs: 2, path: 'row-major', loops: 2 } }));
  validatePlan({ ...example, fallback: {} });
});

test('plan schema rejects bad plans', () => {
  const bad = (value, pattern) => assert.throws(() => validatePlan(value), pattern);
  bad({ ...example, showId: 'has space' }, /showId/);
  bad({ ...example, startUtc: 'tomorrow' }, /startUtc/);
  bad({ ...example, steps: [] }, /steps/);
  bad({ ...example, extra: 1 }, /additional/);
  bad({ ...example, layout: { A: { row: 0 } } }, /col/);
  bad(plan({ pattern: 'spiral', offsetMs: 0, params: {} }), /pattern/);
  bad(plan({ ...sweep(0), offsetMs: -1 }), /offsetMs/);
  bad(plan({ ...sweep(0), params: { direction: 'sideways', stepMs: 50, onMs: 100 } }), /direction/);
  bad(plan({ ...sweep(0), params: { direction: 'down', stepMs: 50, onMs: 100, speed: 1 } }), /speed/);
  bad(plan({ ...sweep(0, 'colByCol'), params: { direction: 'down', stepMs: 50, onMs: 100 } }), /direction/);
  bad(plan({ ...ripple(0), params: { originSection: 'A', originRow: 0, originCol: 0 } }), /required/);
});

test('two overlapping ripples OR together', () => {
  const payload = buildPayload(plan(ripple(0), ripple(50)), venue);
  validatePayload(payload);
  // The origin seat pulses [0, 80] and [50, 130]; the union is [0, 130].
  assert.deepEqual(flat(payload.seats['A-5-10']), ['on@0', 'off@130']);
  // A seat one column away: distance 1 gives [40, 120] and [90, 170], union [40, 170].
  assert.deepEqual(flat(payload.seats['A-5-11']), ['on@40', 'off@170']);
});

test('a ripple over a sweep merges where they touch and stays separate otherwise', () => {
  const payload = buildPayload(plan(sweep(0), ripple(0)), venue);
  validatePayload(payload);
  // Row 5 of the sweep is ON [250, 350]; the ripple origin pulses [0, 80]. Their ON times are 250 ms
  // apart, under the minimum gap, so they coalesce into one pulse.
  assert.deepEqual(flat(payload.seats['A-5-10']), ['on@0', 'off@350']);
  // A-0-0: sweep [0, 100], ripple [448, 528], 448 ms apart, so both pulses survive.
  assert.deepEqual(flat(payload.seats['A-0-0']), ['on@0', 'off@100', 'on@448', 'off@528']);
});

test('pulses closer than the minimum ON gap coalesce; pulses at the gap stay apart', () => {
  // Two sweeps: A-0-0 is ON [0, 100] then [200, 300] (200 ms apart); A-0-3 is [0, 100] then [350, 450].
  const payload = buildPayload(plan(sweep(0), sweep(200, 'colByCol', 'right')), venue);
  validatePayload(payload);
  assert.deepEqual(flat(payload.seats['A-0-0']), ['on@0', 'off@300']);
  assert.deepEqual(flat(payload.seats['A-0-3']), ['on@0', 'off@100', 'on@350', 'off@450']);

  assert.deepEqual(flat(mergePulses([[0, 10], [MIN_ON_GAP_MS - 1, 400]])), ['on@0', 'off@400']);
  assert.deepEqual(flat(mergePulses([[0, 10], [MIN_ON_GAP_MS, 400]])), ['on@0', 'off@10', `on@${MIN_ON_GAP_MS}`, 'off@400']);
  // A chain of close pulses collapses into one, and a contained pulse does not shorten the outer one.
  assert.deepEqual(flat(mergePulses([[300, 320], [0, 500], [100, 120]])), ['on@0', 'off@500']);
});

test('overlapping or touching pulses union even when their ON times are at least the gap apart', () => {
  // Long sweeps overlap: [0, 1800] and [900, 2700] start 900 ms apart but share [900, 1800].
  assert.deepEqual(flat(mergePulses([[0, 1800], [900, 2700]])), ['on@0', 'off@2700']);
  // Touching at 1000 ms is one continuous ON.
  assert.deepEqual(flat(mergePulses([[0, 1000], [1000, 1500]])), ['on@0', 'off@1500']);
  // A gap of 1 ms after the OFF keeps them apart (ONs are 1001 ms apart).
  assert.deepEqual(flat(mergePulses([[0, 1000], [1001, 1500]])), ['on@0', 'off@1000', 'on@1001', 'off@1500']);
});

test('sections missing from the layout are excluded from the show', () => {
  const extra = { ...venue, sections: { ...venue.sections, P: { label: 'Extra', rows: 4, cols: 5 } } };
  const payload = buildPayload(plan(sweep(0), ripple(1000)), extra);
  validatePayload(payload);
  assert.deepEqual(Object.keys(payload.sections).sort(), Object.keys(example.layout).sort());
  assert.equal(Object.keys(payload.seats).some(code => code.startsWith('P-')), false);

  // A layout of only the extra section drives just that section, sweeps included.
  const only = buildPayload({ ...plan(sweep(0)), layout: { P: { row: 0, col: 0 } } }, extra);
  validatePayload(only);
  assert.deepEqual(Object.keys(only.sections), ['P']);
  assert.equal(Object.keys(only.seats).length, 20);

  assert.throws(() => buildPayload({ ...plan(sweep(0)), layout: { Z: { row: 0, col: 0 } } }, venue), /unknown section "Z"/);
});
