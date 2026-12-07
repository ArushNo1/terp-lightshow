import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getTimeline } from '../lib/runtime/timeline.js';
import { createSimulator } from '../apps/sim/model.js';

const load = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const tiny = load('fixtures/tiny.json');

test('getTimeline returns a seat\'s events by seatcode or by section, row and col', () => {
  const expected = [{ time: 2000, action: 'on' }, { time: 2300, action: 'off' }, { time: 5000, action: 'on' }, { time: 5500, action: 'off' }];
  assert.deepEqual(getTimeline(tiny, '101-1-1'), expected);
  assert.deepEqual(getTimeline(tiny, { section: '101', row: 1, col: 1 }), expected);
});

test('getTimeline returns an empty timeline for a missing seat and rejects non-v2 payloads', () => {
  assert.deepEqual(getTimeline(tiny, '101-9-9'), []);
  assert.deepEqual(getTimeline(tiny, 'ZZ-0-0'), []);
  assert.deepEqual(getTimeline(tiny, '__proto__'), []);
  assert.throws(() => getTimeline({ version: 1, sections: {} }, '101-0-0'), /version 2/);
  assert.throws(() => getTimeline(null, '101-0-0'), /version 2/);
});

test('the simulator plays the migrated shows/payloads/example.json', () => {
  const payload = load('shows/payloads/example.json');
  const sim = createSimulator(payload);
  assert.equal(sim.layout.seats.length, 1152);
  sim.seek(50);
  assert.ok(sim.onSeats().includes('A:0,0'));
  sim.seek(sim.durationMs);
  assert.deepEqual(sim.onSeats(), []);
});
