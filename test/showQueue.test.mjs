import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCountdown, missingPayloadUrls, queueState, splitInlinePayloads, staleKeys, upcomingShows } from '../lib/runtime/showQueue.js';

const show = (id, start, end) => ({ id, name: id, startUtc: `2026-12-09T23:${start}Z`, endUtc: `2026-12-09T23:${end}Z`, payloadUrl: `/api/shows/${id}/payload` });
const shows = [show('finale', '35:00', '35:30'), show('welcome', '30:00', '30:30')];
const at = (time) => Date.parse(`2026-12-09T23:${time}Z`);

test('upcoming shows are the ones not yet ended, by start', () => {
  assert.deepEqual(upcomingShows(shows, at('00:00')).map(s => s.id), ['welcome', 'finale']);
  assert.deepEqual(upcomingShows(shows, at('30:30')).map(s => s.id), ['finale']);
  assert.deepEqual(upcomingShows(shows, at('35:30')), []);
});

test('queue state moves waiting -> playing -> next show -> idle', () => {
  assert.deepEqual(queueState(shows, at('29:50')), { phase: 'waiting', show: shows[1], msUntilStart: 10000, msUntilEnd: 40000 });
  assert.equal(queueState(shows, at('30:00')).phase, 'playing');
  assert.equal(queueState(shows, at('30:29')).show.id, 'welcome');
  const next = queueState(shows, at('30:30'));
  assert.deepEqual([next.phase, next.show.id, next.msUntilStart], ['waiting', 'finale', 270000]);
  assert.deepEqual(queueState(shows, at('36:00')), { phase: 'idle', show: null, msUntilStart: null, msUntilEnd: null });
  assert.equal(queueState([], at('00:00')).phase, 'idle');
});

test('countdowns round up to whole seconds', () => {
  assert.equal(formatCountdown(9001), '0:10');
  assert.equal(formatCountdown(247000), '4:07');
  assert.equal(formatCountdown(3909000), '1:05:09');
  assert.equal(formatCountdown(-5), '0:00');
});

test('stale keys are payload URLs that left the schedule or changed', () => {
  const live = [{ payloadUrl: '/p/a?v=2' }, { payloadUrl: '/p/b?v=1' }];
  assert.deepEqual(staleKeys(['/p/a?v=1', '/p/a?v=2', '/p/c?v=1'], live), ['/p/a?v=1', '/p/c?v=1']);
  assert.deepEqual(staleKeys(new Map([['/p/b?v=1', 1]]).keys(), live), []);
  assert.deepEqual(staleKeys(['/p/a?v=2'], []), ['/p/a?v=2']);
});

test('payloads still to fetch skip stored, in-flight and ended shows', () => {
  const all = [...shows, show('old', '00:00', '10:00')];
  const url = id => `/api/shows/${id}/payload`;
  assert.deepEqual(missingPayloadUrls(all, at('20:00'), {}, new Set()), [url('welcome'), url('finale')]);
  assert.deepEqual(missingPayloadUrls(all, at('20:00'), { [url('welcome')]: {} }, new Set([url('finale')])), []);
  assert.deepEqual(missingPayloadUrls(all, at('20:00'), {}, new Set([url('welcome')])), [url('finale')]);
});

test('an inline schedule splits into payload-free shows and a payload store keyed by payloadUrl', () => {
  const inline = { session: { id: 's' }, sections: {}, shows: [{ ...show('a', '10:00', '11:00'), payload: { version: 2 } }, show('b', '12:00', '13:00')] };
  const { schedule, payloads } = splitInlinePayloads(inline);
  assert.deepEqual(payloads, { '/api/shows/a/payload': { version: 2 } });
  assert.ok(schedule.shows.every(s => !('payload' in s)));
  assert.deepEqual(schedule.shows.map(s => s.id), ['a', 'b']);
  assert.equal(schedule.session, inline.session);
  assert.deepEqual(splitInlinePayloads({ shows: [] }).payloads, {});
});
