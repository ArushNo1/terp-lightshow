import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildPayload } from '../lib/compiler/build-show.mjs';

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const venue = readJson('../shows/venue.json');
const { presets } = readJson('../shows/presets.json');

// shows/presets.json seeds the coordinator API (python -m backend.seed); every default must compile
// on the demo room as a 30 s show, so a coordinator can publish one without editing it.
test('every default preset compiles to a valid payload on the 5x5 demo room', () => {
  assert.deepEqual(presets.map(({ name }) => name), ['Row sweep', 'Column sweep', 'Ripple', 'Snake', 'Strobe', 'Morse']);
  for (const { name, steps } of presets) {
    const payload = buildPayload({
      showId: 'preset-check', startUtc: '2027-05-01T18:00:00Z', endUtc: '2027-05-01T18:00:30Z',
      layout: { P: { row: 0, col: 0 } }, steps,
    }, venue);
    assert.equal(Object.keys(payload.seats).length, 25, `${name} lights every seat`);
  }
});
