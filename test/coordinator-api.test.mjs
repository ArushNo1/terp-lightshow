import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError, createApi, describe } from '../apps/coordinator/src/api.js';

function fakeFetch(responses) {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url, ...options });
    const [status, body] = responses.shift();
    return { status, ok: status < 400, json: async () => body };
  };
  return { fetch, calls };
}

test('requests carry the bearer token and JSON bodies', async () => {
  const { fetch, calls } = fakeFetch([[201, { id: 's1' }], [200, []], [204, null]]);
  const api = createApi({ fetch, getToken: () => 'secret' });
  assert.deepEqual(await api.createSession({ name: 'Demo' }), { id: 's1' });
  await api.shows('s1');
  assert.equal(await api.deleteShow('x'), null);
  assert.deepEqual(calls.map(({ url, method }) => [method, url]), [
    ['POST', '/api/sessions'], ['GET', '/api/sessions/s1/shows'], ['DELETE', '/api/shows/x'],
  ]);
  assert.equal(calls[0].headers.Authorization, 'Bearer secret');
  assert.equal(calls[0].headers['Content-Type'], 'application/json');
  assert.equal(calls[0].body, '{"name":"Demo"}');
  assert.equal(calls[1].body, undefined);
});

test('API errors become ApiError with the code and a readable message', async () => {
  const { fetch } = fakeFetch([[409, { code: 'overlap', message: "overlaps 'Finale'" }], [422, { code: 'invalid_plan', message: 'step 1: bad' }]]);
  const api = createApi({ fetch, getToken: () => 't' });
  const overlap = await api.publish('a').catch(error => error);
  assert.ok(overlap instanceof ApiError);
  assert.equal(overlap.status, 409);
  assert.equal(describe(overlap), "This show overlaps a published show. (overlaps 'Finale')");
  const invalid = await api.preview('a').catch(error => error);
  assert.equal(describe(invalid), 'step 1: bad');
  assert.equal(describe(new ApiError(409, 'cutoff_passed')), 'The publish cutoff for this show has passed. Duplicate it with a later start.');
  assert.equal(describe(new TypeError('fetch failed')), 'The coordinator API could not be reached.');
});

test('unpublish posts to the show unpublish path and returns the draft', async () => {
  const { fetch, calls } = fakeFetch([[200, { id: 'x', state: 'draft' }]]);
  const api = createApi({ fetch, getToken: () => 't' });
  assert.deepEqual(await api.unpublish('x'), { id: 'x', state: 'draft' });
  assert.deepEqual([calls[0].method, calls[0].url], ['POST', '/api/shows/x/unpublish']);
  assert.match(describe(new ApiError(409, 'published_locked')), /Unpublish/);
});
