import test from 'node:test';
import assert from 'node:assert/strict';
import { getClockOffsetMs } from '../lib/runtime/clock.js';

const SERVER_DATE = 'Sun, 06 Dec 2026 12:00:00 GMT';
const SERVER_MS = Date.parse(SERVER_DATE);

const clockAt = (...times) => () => times.shift();
const respondWith = headers => async () => new Response(null, { headers });

test('header present: offset is server second midpoint minus round-trip midpoint', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return new Response(null, { headers: { Date: SERVER_DATE } });
  };
  // Local clock is 3 s behind the server; request takes 200 ms.
  const local = SERVER_MS - 3000;
  const offset = await getClockOffsetMs('show.json', { fetchImpl, now: clockAt(local - 100, local + 100) });
  assert.equal(offset, 3500);
  assert.deepEqual(calls, [{ url: 'show.json', init: { method: 'HEAD', cache: 'no-store' } }]);
});

test('header missing or unparseable: returns 0', async () => {
  for (const headers of [{}, { Date: 'not a date' }]) {
    const offset = await getClockOffsetMs('show.json', { fetchImpl: respondWith(headers), now: clockAt(0, 10) });
    assert.equal(offset, 0);
  }
});

test('network failure: returns 0 instead of throwing', async () => {
  const rejects = async () => { throw new TypeError('Failed to fetch'); };
  const throwsSync = () => { throw new Error('boom'); };
  for (const fetchImpl of [rejects, throwsSync, null]) {
    const result = getClockOffsetMs('show.json', { fetchImpl, now: clockAt(0, 10) });
    assert.equal(await result, 0);
  }
});
