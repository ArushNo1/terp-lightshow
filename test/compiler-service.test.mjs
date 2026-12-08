import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createApp } from '../compiler/app.mjs';
import { buildPayload } from '../lib/compiler/compile.mjs';

const venue = JSON.parse(readFileSync(new URL('../shows/venue.json', import.meta.url), 'utf8'));
const room = { sections: { P: venue.sections.P } };
const plan = (steps) => ({
  showId: 'svc', startUtc: '2027-05-01T18:00:00Z', endUtc: '2027-05-01T18:00:20Z',
  layout: { P: { row: 0, col: 0 } }, steps,
});
const rowSweep = { pattern: 'rowByRow', offsetMs: 0, params: { direction: 'down', stepMs: 800, onMs: 400 } };

async function withServer(fn) {
  const server = createApp(buildPayload).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/compile`;
  try {
    await fn((body, raw) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: raw ?? JSON.stringify(body) }));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

test('compile service returns the same payload as the compiler for a row sweep on the 5x5 room', async () => {
  await withServer(async (post) => {
    const response = await post({ plan: plan([rowSweep]), venue: room });
    assert.equal(response.status, 200);
    const { payload } = await response.json();
    assert.equal(Object.keys(payload.seats).length, 25);
    assert.deepEqual(payload, buildPayload(plan([rowSweep]), room));
  });
});

test('plans the compiler rejects are 422 invalid_plan', async () => {
  await withServer(async (post) => {
    // Unknown pattern (plan schema), a section the venue lacks (compiler), and events past the show
    // end (payload validator). Close pulses never reach the flash check: the merge coalesces them by
    // construction (docs/DESIGN.md, Show plan), so the validator is the backstop, not a plan error.
    for (const body of [
      { plan: plan([{ ...rowSweep, pattern: 'spiral' }]), venue: room },
      { plan: { ...plan([rowSweep]), layout: { Z: { row: 0, col: 0 } } }, venue: room },
      { plan: { ...plan([rowSweep]), endUtc: '2027-05-01T18:00:01Z' }, venue: room },
    ]) {
      const response = await post(body);
      assert.equal(response.status, 422);
      const error = await response.json();
      assert.equal(error.code, 'invalid_plan');
      assert.ok(error.message.length > 0);
    }
  });
});

test('malformed requests are 422 invalid_request', async () => {
  await withServer(async (post) => {
    for (const [body, raw] of [[{ plan: plan([rowSweep]) }], [{ venue: room }], [null, '{']]) {
      const response = await post(body, raw);
      assert.equal(response.status, 422);
      assert.equal((await response.json()).code, 'invalid_request');
    }
  });
});
