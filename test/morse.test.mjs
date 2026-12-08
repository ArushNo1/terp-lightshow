import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildPayload } from '../lib/compiler/build-show.mjs';
import { validatePayload } from '../lib/compiler/validate-payload.mjs';
import { morse, morsePulses } from '../lib/patterns/morse.js';

const venue = { sections: { A: { rows: 2, cols: 2 }, B: { rows: 1, cols: 3 } } };
const times = events => events.map(({ time }) => time);

test('morsePulses applies the dot, dash and gap lengths', () => {
  assert.deepEqual(morsePulses('SOS'), [[1, 1], [1, 1], [1, 3], [3, 1], [3, 1], [3, 3], [1, 1], [1, 1], [1, 0]]);
  assert.deepEqual(morsePulses('  e   t '), [[1, 7], [3, 0]]);
  assert.deepEqual(morsePulses('a1'), morsePulses('A1'));
  assert.deepEqual(morsePulses('1'), [[1, 1], [3, 1], [3, 1], [3, 1], [3, 0]]);
});

test('morse gives every seat the same timeline, with a word gap between loops', () => {
  const seats = morse({ venue, startMs: 1000, text: 'ET', unitMs: 200, loops: 2 });
  assert.equal(Object.keys(seats).length, 7);
  // E: 0-1u, word-less letter gap 3u -> T: 4-7u; loop gap 7u -> next loop starts at 14u.
  for (const events of Object.values(seats)) {
    assert.deepEqual(times(events), [1000, 1200, 1800, 2400, 3800, 4000, 4600, 5200]);
  }
});

test('morse rejects bad parameters', () => {
  const ok = { venue, startMs: 0, text: 'SOS', unitMs: 167 };
  morse(ok);
  assert.throws(() => morse({ ...ok, text: 'A-B' }), /"-"/);
  for (const bad of [{ text: '   ' }, { text: '' }, { text: 5 }, { unitMs: 166 }, { unitMs: 200.5 }, { loops: 0 }, { startMs: -1 }]) {
    assert.throws(() => morse({ ...ok, ...bad }), RangeError);
  }
});

test('a morse plan at the minimum unit compiles and validates', () => {
  const example = JSON.parse(readFileSync(new URL('../shows/plans/example.plan.json', import.meta.url), 'utf8'));
  const venueJson = JSON.parse(readFileSync(new URL('../shows/venue.json', import.meta.url), 'utf8'));
  const plan = { ...example, steps: [{ pattern: 'morse', offsetMs: 0, params: { text: 'sos 7', unitMs: 167, loops: 1 } }] };
  validatePayload(buildPayload(plan, venueJson));
});
