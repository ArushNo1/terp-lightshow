import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
// Fixtures are written as UTC wall times; the model reads input strings in the local zone.
process.env.TZ = 'UTC';
const {
  buildPlan, compile, defaultStep, frozen, joinUrl, litAt, patterns, stepFields, toDraft, toShowBody, validateDraft,
  contentLengthMs, deriveEnd, withEnd, parseLocal,
} = await import('../apps/coordinator/src/model.js');
import { validatePayload } from '../lib/compiler/validate-payload.mjs';

// A session as the API returns it for the 5x5 demo room.
const session = {
  id: 'abc', name: 'Demo', state: 'active', leadTimeS: 15,
  sections: { P: { label: 'Physics Demo Room (5x5)', rows: 5, cols: 5 } },
  layout: { P: { row: 0, col: 0 } },
};
const now = Date.parse('2026-12-09T23:00:00Z');
const draft = (fields = {}) => ({ ...toDraft(null, now), name: 'Opening sweep', ...fields });

test('every pattern has editor fields and a default step that compiles on the session grid', () => {
  for (const { id } of patterns.filter((p) => p.id !== 'frames')) {
    assert.ok(stepFields[id].length > 0, id);
    const result = compile(draft({ steps: [defaultStep(id, 0, session.sections)] }), session);
    assert.equal(result.error, undefined, `${id}: ${result.error}`);
    validatePayload(result.payload);
    assert.equal(Object.keys(result.payload.seats).length, 25, id);
  }
  const ripple = defaultStep('ripple', 0, { Q: { rows: 3, cols: 7 } }).params;
  assert.deepEqual([ripple.originSection, ripple.originRow, ripple.originCol], ['Q', 1, 3]);
});

test('a draft becomes the API body and the same plan the server compiles', () => {
  const d = draft({ id: 'show1', start: '2026-12-09T23:10:00', end: '2026-12-09T23:10:30' });
  assert.deepEqual(toShowBody(d), {
    name: 'Opening sweep', startUtc: '2026-12-09T23:10:00.000Z', endUtc: '2026-12-09T23:10:30.000Z', steps: d.steps,
  });
  assert.deepEqual(buildPlan(d, session), {
    showId: 'show1', startUtc: '2026-12-09T23:10:00.000Z', endUtc: '2026-12-09T23:10:30.000Z',
    layout: session.layout, steps: d.steps,
  });
  const fromApi = toDraft({ id: 'x', name: 'n', startUtc: '2026-12-09T23:10:00.000Z', endUtc: '2026-12-09T23:11:00.000Z', steps: [], state: 'draft' });
  assert.deepEqual([fromApi.start, fromApi.end], ['2026-12-09T23:10:00', '2026-12-09T23:11:00']);
});

test('the downloaded plan compiles with npm run publish:show', context => {
  const cwd = mkdtempSync(join(tmpdir(), 'terp-coordinator-plan-'));
  context.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'shows', 'plans'), { recursive: true });
  copyFileSync(new URL('../shows/venue.json', import.meta.url), join(cwd, 'shows', 'venue.json'));
  const steps = patterns.filter((p) => p.id !== 'frames').map(({ id }, index) => defaultStep(id, index * 9000, session.sections));
  const plan = buildPlan(draft({ id: 'coordinator-plan', end: '2026-12-09T23:12:00', start: '2026-12-09T23:10:00', steps }), session);
  writeFileSync(join(cwd, 'shows', 'plans', 'coordinator-plan.plan.json'), JSON.stringify(plan));
  const cli = fileURLToPath(new URL('../lib/compiler/build-show.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [cli, '--publish', 'coordinator-plan'], { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('compile errors are returned, not thrown', () => {
  const bad = draft({ steps: [{ ...defaultStep('rowByRow'), params: { direction: 'sideways', stepMs: 1, onMs: 1 } }] });
  assert.match(compile(bad, session).error, /invalid plan/);
});

test('litAt follows a seat\'s compiled on/off events', () => {
  const { payload } = compile(draft({ steps: [defaultStep('rowByRow')] }), session);
  // Row sweep down: 800 ms between rows, each lit 400 ms.
  assert.equal(litAt(payload, 'P', 0, 0, 0), true);
  assert.equal(litAt(payload, 'P', 0, 0, 400), false);
  assert.equal(litAt(payload, 'P', 1, 3, 799), false);
  assert.equal(litAt(payload, 'P', 1, 3, 800), true);
  assert.equal(litAt(undefined, 'P', 0, 0, 0), false);
});

test('validation mirrors the API: name, bounds, cutoff, overlap and step offsets', () => {
  assert.deepEqual(validateDraft(draft(), session, [], now), []);
  assert.match(validateDraft(draft({ name: ' ' }), session, [], now).join(), /show name/);
  assert.match(validateDraft(draft({ end: draft().start }), session, [], now).join(), /End time/);
  // 10 s ahead with a 15 s cutoff.
  const soon = draft({ start: '2026-12-09T23:00:10', end: '2026-12-09T23:00:40' });
  assert.match(validateDraft(soon, session, [], now).join(), /cutoff/);
  const published = { id: 'p', name: 'Finale', state: 'published', startUtc: '2026-12-09T23:10:10Z', endUtc: '2026-12-09T23:12:00Z' };
  assert.match(validateDraft(draft(), session, [published], now).join(), /overlaps the published show "Finale"/);
  assert.match(validateDraft(draft({ steps: [defaultStep('rowByRow', 30000)] }), session, [], now).join(), /Step 1 starts after/);
});

test('frozen once published or past the cutoff', () => {
  assert.equal(frozen(draft(), session, now), false);
  assert.equal(frozen(draft({ state: 'published' }), session, now), true);
  assert.equal(frozen(draft({ start: '2026-12-09T23:00:14' }), session, now), true);
});

test('join URL points fans at the session on the fan app', () => {
  const location = { origin: 'https://lights.example', protocol: 'https:', hostname: 'lights.example' };
  assert.equal(joinUrl('abc', location), 'https://lights.example/app/mockup/?session=abc');
  assert.equal(joinUrl('abc', { protocol: 'http:', hostname: '127.0.0.1' }, true), 'http://127.0.0.1:5174/?session=abc');
});

test('end is derived: start + last OFF + 1 s, rounded up to a whole second', () => {
  const start = '2026-12-09T23:10:00';
  const steps = [defaultStep('rowByRow', 0, session.sections)];
  const last = contentLengthMs(steps, session, start);
  assert.ok(last > 0);
  const end = deriveEnd(steps, session, start);
  assert.equal(parseLocal(end) - parseLocal(start), Math.ceil((last + 1000) / 1000) * 1000);
  assert.equal((parseLocal(end) - parseLocal(start)) % 1000, 0);
  // Later step offsets lengthen the show; a later start only shifts it.
  const longer = [...steps, defaultStep('colByCol', 20000, session.sections)];
  assert.ok(parseLocal(deriveEnd(longer, session, start)) > parseLocal(end));
  const shifted = deriveEnd(steps, session, '2026-12-09T23:20:00');
  assert.equal(parseLocal(shifted) - parseLocal('2026-12-09T23:20:00'), parseLocal(end) - parseLocal(start));
  const d = withEnd(draft({ start }), session);
  assert.equal(d.end, end);
  assert.deepEqual(validateDraft(d, session, [], now), []);
});

test('every pattern default step compiles and validates with the derived end', () => {
  for (const { id } of patterns.filter((p) => p.id !== 'frames')) {
    const d = withEnd(draft({ steps: [defaultStep(id, 0, session.sections)] }), session);
    const result = compile(d, session);
    assert.equal(result.error, undefined, `${id}: ${result.error}`);
    validatePayload(result.payload);
  }
});

test('withEnd keeps the last valid end when the steps do not compile', () => {
  const bad = draft({ end: '2026-12-09T23:11:00', steps: [{ pattern: 'nope', offsetMs: 0, params: {} }] });
  assert.equal(withEnd(bad, session).end, '2026-12-09T23:11:00');
});

test('deleting is not tied to the cutoff, editing is', () => {
  const pastCutoff = draft({ start: '2026-12-09T23:00:14' });
  assert.equal(frozen(pastCutoff, session, now), true);
  assert.equal(pastCutoff.state, 'draft'); // the UI offers Delete for any draft
});

test('strobe and morse have editor fields, and the morse message is a text field', () => {
  assert.deepEqual(stepFields.strobe.map((f) => f.key), ['periodMs', 'onMs', 'durationMs']);
  assert.equal(stepFields.strobe[0].min, 334);
  const text = stepFields.morse.find((f) => f.key === 'text');
  assert.equal(text.type, 'text');
  assert.equal(typeof defaultStep('morse').params.text, 'string');
});

test('a frames step compiles, previews and has editor fields', () => {
  assert.deepEqual(stepFields.frames.map((f) => f.key), ['frameMs', 'loops']);
  const step = { pattern: 'frames', offsetMs: 0, params: { frameMs: 500, loops: 2, frames: [['#....', '.#...', '..#..', '...#.', '....#'], ['.....', '.....', '.....', '.....', '.....']] } };
  const d = withEnd(draft({ steps: [step] }), session);
  const result = compile(d, session);
  assert.equal(result.error, undefined);
  validatePayload(result.payload);
  assert.equal(Object.keys(result.payload.seats).length, 5);
  assert.equal(litAt(result.payload, 'P', 0, 0, 100), true);
});
