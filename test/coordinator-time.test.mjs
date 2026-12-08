import assert from 'node:assert/strict';
import test from 'node:test';

process.env.TZ = 'America/New_York';
const { parseOffset, localInput, parseLocal, toDraft, toShowBody, buildPlan, startPicks, fromApiUtc, shortTime, zoneName } =
  await import('../apps/coordinator/src/model.js');

const session = (leadTimeS) => ({ leadTimeS, layout: { P: { row: 0, col: 0 } } });

test('parseOffset accepts unit combos and bare minutes', () => {
  assert.equal(parseOffset('90s'), 90000);
  assert.equal(parseOffset('5m'), 300000);
  assert.equal(parseOffset('1h30m'), 5400000);
  assert.equal(parseOffset(' 1H 5m 10S '), 3910000);
  assert.equal(parseOffset('7'), 420000);
});

test('parseOffset rejects empty, zero, negative and junk', () => {
  for (const bad of ['', '   ', '0', '0m', '0h0s', '-5m', 'abc', '5x', '5m5m', 'm5', '1h30', null, undefined])
    assert.equal(parseOffset(bad), null, String(bad));
});

test('localInput and parseLocal round trip in the browser zone', () => {
  const ms = Date.parse('2026-12-09T00:00:00Z');
  assert.equal(localInput(ms), '2026-12-08T19:00:00');
  assert.equal(parseLocal('2026-12-08T19:00:00'), ms);
  assert.equal(parseLocal(localInput(ms + 1234)), ms + 1000);
  assert.ok(Number.isNaN(parseLocal('')));
  assert.ok(Number.isNaN(parseLocal('nope')));
});

test('a local start is stored as the correct UTC instant', () => {
  const draft = { ...toDraft(null, 0, []), name: 'x', start: '2026-12-08T19:00:00', end: '2026-12-08T19:00:30' };
  const body = toShowBody(draft);
  assert.equal(body.startUtc, '2026-12-09T00:00:00.000Z');
  assert.equal(body.endUtc, '2026-12-09T00:00:30.000Z');
  assert.equal(buildPlan(draft, { layout: {} }).startUtc, body.startUtc);
  assert.equal(fromApiUtc(body.startUtc), draft.start);
  // Summer time: UTC-4.
  assert.equal(toShowBody({ ...draft, start: '2026-07-01T19:00:00', end: '2026-07-01T19:00:30' }).startUtc, '2026-07-01T23:00:00.000Z');
});

test('time display uses the browser zone abbreviation', () => {
  assert.equal(zoneName(Date.parse('2026-12-09T00:00:00Z')), 'EST');
  assert.match(shortTime('2026-12-09T00:42:10Z'), /7:42:10 PM EST/);
});

test('startPicks offers the four shortest offsets that clear the lead time', () => {
  const now = Date.parse('2026-12-09T00:00:00Z');
  const strict = startPicks(now, session(120), [], null);
  assert.deepEqual(strict.map((p) => p.label), ['+3m', '+5m', '+10m', '+30m']);
  assert.ok(strict.every((p) => !p.disabled && p.reason === ''));
  assert.equal(strict[1].ms, now + 300000);
  const loose = startPicks(now, session(15), [], null);
  assert.deepEqual(loose.map((p) => p.label), ['+1m', '+2m', '+3m', '+5m']);
  assert.equal(loose[0].ms, now + 60000);
});

test('After last show follows the latest other show', () => {
  const now = Date.parse('2026-12-09T00:00:00Z');
  const shows = [
    { id: 'a', endUtc: '2026-12-09T00:10:00.400Z' },
    { id: 'b', endUtc: '2026-12-09T00:20:00Z' },
    { id: 'me', endUtc: '2026-12-09T05:00:00Z' },
  ];
  const last = startPicks(now, session(120), shows, 'me').find((p) => p.label === 'After last show');
  assert.equal(last.ms, Date.parse('2026-12-09T00:20:05Z'));
  assert.equal(last.disabled, false);
  const early = startPicks(now, session(120), [{ id: 'a', endUtc: '2026-12-09T00:00:30Z' }], null).find((p) => p.label === 'After last show');
  assert.equal(early.disabled, true);
  const ended = startPicks(now, session(120), [{ id: 'a', endUtc: '2026-12-08T23:00:00Z' }], null);
  assert.equal(ended.find((p) => p.label === 'After last show'), undefined);
});
