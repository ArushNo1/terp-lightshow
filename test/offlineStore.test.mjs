import assert from 'node:assert/strict';
import test from 'node:test';
import { createOfflineStore, scheduleKey } from '../lib/runtime/offlineStore.js';

const NOW = Date.parse('2026-01-01T12:00:00Z');
const iso = ms => new Date(ms).toISOString();
const show = (id, startMin, durMin = 1, query = '') => ({
  id, name: id, startUtc: iso(NOW + startMin * 60000), endUtc: iso(NOW + (startMin + durMin) * 60000), payloadUrl: `/api/shows/${id}/payload${query}`,
});
const sched = shows => ({ session: { id: 's', name: 'S' }, sections: {}, shows });
const abs = path => new URL(path, 'http://localhost/').href;

function fakeCaches() {
  const entries = new Map(); // absolute url -> Response
  const cache = {
    match: async key => entries.get(typeof key === 'string' ? key : key.url)?.clone(),
    put: async (key, response) => void entries.set(typeof key === 'string' ? key : key.url, response),
    delete: async key => entries.delete(typeof key === 'string' ? key : key.url),
    keys: async () => [...entries.keys()].map(url => ({ url })),
  };
  return { entries, open: async () => cache };
}
function fakeStorage() {
  const map = new Map();
  return { map, getItem: k => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}
const make = (over = {}) => {
  const cacheStorage = fakeCaches(), storage = fakeStorage();
  return { cacheStorage, storage, store: createOfflineStore({ cacheStorage, storage, sessionId: 's', now: () => NOW, ...over }) };
};

test('payloads round-trip keyed by payloadUrl; absent is null', async () => {
  const { store, cacheStorage } = make();
  await store.putPayload('/api/shows/a/payload', { showId: 'a' });
  await store.putPayload('/api/shows/b/payload', { showId: 'b' });
  assert.deepEqual(await store.getPayload('/api/shows/a/payload'), { showId: 'a' });
  assert.deepEqual(await store.getPayload('/api/shows/b/payload'), { showId: 'b' });
  assert.equal(await store.getPayload('/api/shows/c/payload'), null);
  assert.deepEqual([...cacheStorage.entries.keys()].sort(), [abs('/api/shows/a/payload'), abs('/api/shows/b/payload')]);
});

test('prune drops ended shows', async () => {
  const { store } = make();
  const shows = [show('old', -10, 1), show('live', 5)];
  for (const s of shows) await store.putPayload(s.payloadUrl, { id: s.id });
  await store.prune(shows, NOW);
  assert.equal(await store.getPayload(shows[0].payloadUrl), null);
  assert.deepEqual(await store.getPayload(shows[1].payloadUrl), { id: 'live' });
});

test('prune drops shows removed from the schedule', async () => {
  const { store } = make();
  await store.putPayload('/api/shows/a/payload', { id: 'a' });
  await store.putPayload('/api/shows/b/payload', { id: 'b' });
  await store.prune([show('a', 5)], NOW);
  assert.deepEqual(await store.getPayload('/api/shows/a/payload'), { id: 'a' });
  assert.equal(await store.getPayload('/api/shows/b/payload'), null);
});

test('a republished payloadUrl replaces the old one', async () => {
  const { store } = make();
  await store.putPayload('/api/shows/a/payload', { v: 1 });
  await store.putPayload('/api/shows/a/payload?v=2', { v: 2 });
  await store.prune([show('a', 5, 1, '?v=2')], NOW);
  assert.equal(await store.getPayload('/api/shows/a/payload'), null);
  assert.deepEqual(await store.getPayload('/api/shows/a/payload?v=2'), { v: 2 });
});

test('initialLoad on success saves the schedule without payloads and stores inlined payloads', async () => {
  const { store, storage } = make();
  const fetched = sched([{ ...show('a', 5), payload: { showId: 'a' } }]);
  const result = await store.initialLoad(async () => fetched);
  assert.equal(result.offline, false);
  assert.deepEqual(result.payloads, { '/api/shows/a/payload': { showId: 'a' } });
  assert.equal('payload' in result.schedule.shows[0], false);
  const saved = JSON.parse(storage.map.get(scheduleKey('s')));
  assert.equal(saved.savedAt, NOW);
  assert.equal('payload' in saved.schedule.shows[0], false);
  assert.deepEqual(await store.getPayload('/api/shows/a/payload'), { showId: 'a' });
});

test('the saved schedule is used only when the fetch fails', async () => {
  const { store } = make();
  const first = sched([show('a', 5)]);
  store.saveSchedule(first);
  const fresh = sched([show('b', 6)]);
  const online = await store.initialLoad(async () => fresh);
  assert.equal(online.offline, false);
  assert.deepEqual(online.schedule, fresh);
  const offline = await store.initialLoad(async () => { throw new Error('down'); });
  assert.equal(offline.offline, true);
  assert.equal(offline.savedAt, NOW);
  assert.deepEqual(offline.schedule, fresh); // the online load above saved it
});

test('a fetch failure with nothing saved rethrows the fetch error', async () => {
  const { store } = make();
  await assert.rejects(store.initialLoad(async () => { throw new Error('down'); }), /down/);
});

test('missing cacheStorage and storage mean no persistence, no throws', async () => {
  const store = createOfflineStore({ sessionId: 's' });
  assert.equal(await store.putPayload('/x', {}), false);
  assert.equal(await store.getPayload('/x'), null);
  assert.deepEqual(await store.prune([], NOW), []);
  assert.equal(store.saveSchedule(sched([])), false);
  assert.equal(store.loadSavedSchedule(), null);
  const result = await store.initialLoad(async () => sched([show('a', 5)]));
  assert.equal(result.offline, false);
  await assert.rejects(store.initialLoad(async () => { throw new Error('down'); }), /down/);
});

test('throwing cacheStorage and storage degrade without throwing', async () => {
  const boom = () => { throw new Error('quota'); };
  const store = createOfflineStore({
    cacheStorage: { open: async () => boom() },
    storage: { getItem: boom, setItem: boom },
    sessionId: 's',
  });
  assert.equal(await store.putPayload('/x', {}), false);
  assert.equal(await store.getPayload('/x'), null);
  assert.deepEqual(await store.prune([], NOW), []);
  assert.equal(store.saveSchedule(sched([])), false);
  assert.equal(store.loadSavedSchedule(), null);
  assert.equal((await store.initialLoad(async () => sched([]))).offline, false);
});

test('corrupt saved schedule is ignored', async () => {
  const { store, storage } = make();
  storage.map.set(scheduleKey('s'), '{nope');
  assert.equal(store.loadSavedSchedule(), null);
  storage.map.set(scheduleKey('s'), JSON.stringify({ savedAt: 1, schedule: {} }));
  assert.equal(store.loadSavedSchedule(), null);
});
