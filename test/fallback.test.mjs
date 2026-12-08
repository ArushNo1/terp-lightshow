// #83: fallback timelines for phones with a section but no usable seat, or no section at all.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildPayload } from '../lib/compiler/build-show.mjs';
import { validatePayload } from '../lib/compiler/validate-payload.mjs';
import { getTimeline, resolveTimeline } from '../lib/runtime/timeline.js';

const readJson = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const venue = readJson('shows/venue.json');
const sample = () => readJson('fixtures/sample-show.json');
const events = (...pairs) => pairs.map(([time, action]) => ({ time, action }));
const show = { showId: 'fallback-test', startUtc: '2026-12-09T23:30:00Z', endUtc: '2026-12-09T23:30:10Z' };

test('every compiled show gives each section a fallback from the cell nearest its centre, plus a global default', () => {
  for (const id of ['example', 'physics-demo']) {
    const payload = buildPayload(readJson(`shows/plans/${id}.plan.json`), venue);
    assert.deepEqual(readJson(`shows/payloads/${id}.json`), payload, `${id} payload is stale`);
    for (const [section, { rows, cols, fallback }] of Object.entries(payload.sections)) {
      const centre = `${section}-${Math.floor((rows - 1) / 2)}-${Math.floor((cols - 1) / 2)}`;
      assert.deepEqual(fallback, payload.seats[centre], `${id} ${section}`);
      // A phone with a section but no seat plays that valid, nonempty timeline.
      assert.deepEqual(resolveTimeline(payload, { section }), { events: fallback, source: 'section' });
      assert.ok(fallback.length > 0);
    }
    assert.ok(payload.fallback.length > 0, id);
    assert.deepEqual(resolveTimeline(payload, null), { events: payload.fallback, source: 'default' });
  }
});

test('the global default is the cell nearest the centre of the shared layout grid', () => {
  // example.plan.json spans rows 0..31 and cols 0..75 of the shared grid: centre (15.5, 37.5).
  // No section covers rows 10..21 near col 37; the nearest cells are A-9-19 (9, 37), D-0-19
  // (22, 37) and E-0-0 (22, 38), all 6.5 rows and 0.5 cols away. Ties go to the earlier section, A.
  const payload = buildPayload(readJson('shows/plans/example.plan.json'), venue);
  assert.deepEqual(payload.fallback, payload.seats['A-9-19']);
});

test('the compiler takes the nearest lit cell when the centre is dark and omits fallbacks with nothing to copy', () => {
  const plan = {
    ...show,
    layout: { A: { row: 0, col: 0 }, B: { row: 0, col: 40 } },
    steps: [{ pattern: 'ripple', offsetMs: 0, params: { originSection: 'A', originRow: 0, originCol: 0, speed: 1, ringWidth: 1, durationMs: 3 } }],
  };
  const payload = buildPayload(plan, venue);
  // Only cells within distance 2 of the origin light; A's centre (4.5, 9.5) is dark. Of the lit
  // cells, A-0-2 is nearest the centre (8.75 away; A-1-1 is 9.19).
  assert.deepEqual(Object.keys(payload.seats).sort(), ['A-0-0', 'A-0-1', 'A-0-2', 'A-1-0', 'A-1-1', 'A-2-0']);
  assert.deepEqual(payload.sections.A.fallback, payload.seats['A-0-2']);
  assert.equal(Object.hasOwn(payload.sections.B, 'fallback'), false);
  assert.deepEqual(payload.fallback, payload.seats['A-0-2']);
  // B has no fallback of its own, so a phone in B with no seat gets the global default.
  assert.deepEqual(resolveTimeline(payload, { section: 'B' }), { events: payload.fallback, source: 'default' });
});

test('without a layout the global default copies the first section fallback', () => {
  const plan = { ...show, steps: [{ pattern: 'rowByRow', offsetMs: 0, params: { direction: 'down', stepMs: 50, onMs: 100 } }] };
  const payload = buildPayload(plan, venue);
  assert.deepEqual(payload.fallback, payload.sections.A.fallback);
  assert.notEqual(payload.fallback, payload.sections.A.fallback);
  assert.deepEqual(Object.keys(payload.sections), Object.keys(venue.sections));
  for (const grid of Object.values(payload.sections)) assert.ok(grid.fallback.length > 0);
});

test('validator holds section fallbacks and the global default to the same 334 ms ON spacing and structure', () => {
  const tooFast = events([0, 'on'], [1, 'off'], [333, 'on'], [334, 'off']);
  const sectionFast = sample();
  sectionFast.sections['110'].fallback = tooFast;
  assert.throws(() => validatePayload(sectionFast), /section 110 fallback at 333 ms: ON transitions must be at least 334 ms apart/);

  const globalFast = sample();
  globalFast.fallback = tooFast;
  assert.throws(() => validatePayload(globalFast), /global fallback at 333 ms: ON transitions must be at least 334 ms apart/);

  const exactly = sample();
  exactly.fallback = events([0, 'on'], [1, 'off'], [334, 'on'], [335, 'off']);
  assert.doesNotThrow(() => validatePayload(exactly));

  const invalid = [
    [events([0, 'off'], [5, 'on'], [9, 'off']), /global fallback at 0 ms: first action must be on/],
    [events([0, 'on'], [10000, 'off']), /global fallback at 10000 ms: event must occur before show end/],
    [events([500, 'on'], [400, 'off']), /global fallback at 400 ms: event times must be strictly increasing/],
    [events([0, 'on']), /global fallback at 0 ms: last action must be off/],
    [[{ time: 0, action: 'blink' }], /must be equal to one of the allowed values/],
    [{ time: 0 }, /must be array/],
  ];
  for (const [fallback, error] of invalid) {
    assert.throws(() => validatePayload({ ...sample(), fallback }), error);
    const payload = sample();
    payload.sections['109'].fallback = fallback;
    assert.throws(() => validatePayload(payload), new RegExp(error.source.replace('global fallback', 'section 109 fallback')));
  }
});

test('payloads without fallbacks stay valid, and a phone no fallback covers gets the "none" source', () => {
  const payload = sample();
  delete payload.fallback;
  delete payload.sections['109'].fallback;
  assert.doesNotThrow(() => validatePayload(payload));
  // The phone can show a clear "not in a seated section" state for this source.
  for (const seat of [{ section: '109' }, '110-9-9', 'ZZ-0-0', null]) {
    assert.deepEqual(resolveTimeline(payload, seat), { events: [], source: 'none' }, JSON.stringify(seat));
  }
});

test('lookup returns the seat, else the section fallback, else the global default, only when lookup fails', () => {
  const payload = sample();
  const sectionFallback = events([1500, 'on'], [1700, 'off']);
  payload.sections['109'].fallback = sectionFallback;
  payload.fallback = events([3000, 'on'], [3100, 'off']);
  delete payload.seats['109-3-5'];

  const cases = [
    ['109-0-0', payload.seats['109-0-0'], 'seat'],
    [{ section: '109', row: 0, col: 0 }, payload.seats['109-0-0'], 'seat'],
    // A seat inside the grid that the show leaves dark stays OFF: fallbacks never override it.
    ['109-3-5', [], 'seat'],
    [{ section: '109' }, sectionFallback, 'section'],
    ['109-4-0', sectionFallback, 'section'],
    [{ section: '109', row: 0, col: 6 }, sectionFallback, 'section'],
    [{ section: '110' }, payload.fallback, 'default'],
    [{ section: 'ZZ' }, payload.fallback, 'default'],
    ['ZZ-0-0', payload.fallback, 'default'],
    ['not a seatcode', payload.fallback, 'default'],
    ['__proto__', payload.fallback, 'default'],
    [{ section: '__proto__' }, payload.fallback, 'default'],
    [null, payload.fallback, 'default'],
    [undefined, payload.fallback, 'default'],
  ];
  for (const [seat, expected, source] of cases) {
    assert.deepEqual(resolveTimeline(payload, seat), { events: expected, source }, JSON.stringify(seat));
    assert.deepEqual(getTimeline(payload, seat), expected, JSON.stringify(seat));
  }
  assert.throws(() => resolveTimeline({ version: 1 }, null), /version 2/);
});
