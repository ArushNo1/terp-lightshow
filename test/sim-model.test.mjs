import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSimulator, layoutSeats, seatsOnAt } from '../apps/sim/model.js';

const load = name => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'));
const ripple = load('ripple-small.json');

test('layout places every seat of every section side by side on one grid', () => {
  const layout = layoutSeats(ripple);
  assert.equal(layout.seats.length, 12);
  assert.equal(layout.width, 6);
  assert.equal(layout.height, 2);
  assert.deepEqual(layout.sections.map(s => [s.code, s.x, s.y]), [['A', 0, 0], ['B', 3, 0]]);
  const b = layout.seats.find(seat => seat.id === 'B-1-2');
  assert.deepEqual([b.x, b.y], [5, 1]);
  assert.deepEqual(b.timeline, [{ time: 3550, action: 'on' }, { time: 4050, action: 'off' }]);
});

test('ripple seats turn on in increasing distance from the origin over time', () => {
  const sim = createSimulator(ripple);
  const firstOn = new Map();
  sim.play();
  while (sim.playing) {
    sim.advance(10);
    for (const id of sim.onSeats()) if (!firstOn.has(id)) firstOn.set(id, sim.time);
  }
  const seats = sim.layout.seats;
  assert.equal(firstOn.size, seats.length, 'every seat lights at least once');
  const origin = seats.find(seat => seat.id === 'A-0-0');
  const ordered = seats
    .map(seat => ({ id: seat.id, distance: Math.hypot(seat.x - origin.x, seat.y - origin.y), at: firstOn.get(seat.id) }))
    .sort((a, b) => a.distance - b.distance);
  for (let i = 1; i < ordered.length; i++) {
    assert.ok(ordered[i].at >= ordered[i - 1].at,
      `${ordered[i].id} (d=${ordered[i].distance}) lit at ${ordered[i].at} before ${ordered[i - 1].id} at ${ordered[i - 1].at}`);
  }
  assert.equal(firstOn.get('A-0-0'), 1000);
  assert.equal(sim.onSeats().length, 0, 'all off at the end');
});

test('scrubbing to a time shows that moment, forward and backward', () => {
  assert.deepEqual(seatsOnAt(ripple, 1200), ['A-0-0']);
  const sim = createSimulator(ripple);
  sim.seek(1600);
  assert.equal(sim.time, 1600);
  assert.deepEqual(sim.onSeats(), ['A-0-1', 'A-1-0']);
  sim.seek(1200);
  assert.deepEqual(sim.onSeats(), ['A-0-0']);
  sim.seek(500);
  assert.deepEqual(sim.onSeats(), []);
  sim.seek(99999);
  assert.equal(sim.time, sim.durationMs);
  assert.deepEqual(sim.onSeats(), []);
});

test('a paused clock does not advance', () => {
  const sim = createSimulator(ripple);
  sim.seek(1200);
  assert.equal(sim.playing, false);
  sim.advance(500);
  assert.equal(sim.time, 1200);
  assert.deepEqual(sim.onSeats(), ['A-0-0']);
  sim.play();
  sim.advance(400);
  assert.equal(sim.time, 1600);
  assert.deepEqual(sim.onSeats(), ['A-0-1', 'A-1-0']);
  sim.pause();
  sim.advance(1000);
  assert.equal(sim.time, 1600);
  assert.deepEqual(sim.onSeats(), ['A-0-1', 'A-1-0']);
});

test('seats with no cell entry stay off and playback stops at the end', () => {
  const sparse = { ...ripple, sections: { A: { rows: 1, cols: 2 } },
    seats: { 'A-0-0': [{ time: 100, action: 'on' }, { time: 200, action: 'off' }] } };
  assert.deepEqual(layoutSeats(sparse).seats.map(seat => [seat.id, seat.timeline]), [['A-0-0', [{ time: 100, action: 'on' }, { time: 200, action: 'off' }]], ['A-0-1', []]]);
  assert.deepEqual(seatsOnAt(sparse, 150), ['A-0-0']);
  const sim = createSimulator(load('edge-cases.json'));
  assert.equal(sim.layout.seats.length, 3);
  sim.play();
  sim.advance(sim.durationMs + 100);
  assert.equal(sim.playing, false);
  assert.equal(sim.time, sim.durationMs);
  assert.deepEqual(sim.onSeats(), []);
});
