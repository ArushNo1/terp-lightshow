import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compile, defaultStep, fieldMinInput, fieldToInput, inputToField, msToSec, secToMs, soloDraft, stepFields, stepSpanMs,
  timelineTicks, toDraft, validateDraft,
} from '../apps/coordinator/src/model.js';
import {
  initialView, snapOffset, soloAfterMove, soloAfterRemove, stepSummary, viewAfterAdd, viewAfterMove, viewAfterRemove,
  viewSelect, viewToggle,
} from '../apps/coordinator/src/editor-model.js';

const session = {
  id: 'abc', name: 'Demo', state: 'active', leadTimeS: 15,
  sections: { P: { label: 'Physics Demo Room (5x5)', rows: 5, cols: 5 } },
  layout: { P: { row: 0, col: 0 } },
};
const now = Date.parse('2026-12-09T23:00:00Z');

test('stepSpanMs is the step alone: last OFF minus its offset', () => {
  const sweep = defaultStep('rowByRow', 3000, session.sections);
  const { stepMs, onMs } = sweep.params;
  assert.equal(stepSpanMs(sweep, session), (session.sections.P.rows - 1) * stepMs + onMs);
  assert.equal(stepSpanMs({ ...sweep, offsetMs: 0 }, session), stepSpanMs(sweep, session), 'independent of the offset');
  assert.ok(stepSpanMs(defaultStep('ripple', 1000, session.sections), session) > 0);
  const frames = defaultStep('frames', 2000, session.sections, session.layout);
  frames.params.frames[0] = ['#....', '.....', '.....', '.....', '.....'];
  assert.ok(stepSpanMs(frames, session) > 0);
  const bad = defaultStep('strobe', 0, session.sections);
  bad.params.periodMs = 100;
  assert.equal(stepSpanMs(bad, session), 0);
  assert.equal(stepSpanMs(defaultStep('frames', 0, session.sections, session.layout), session), 0, 'no events');
});

test('stepSpanMs is memoized per step object', () => {
  const step = defaultStep('colByCol', 0, session.sections);
  assert.equal(stepSpanMs(step, session), stepSpanMs(step, session));
});

test('timelineTicks spaces ticks for short and long shows', () => {
  const short = timelineTicks(5000);
  assert.deepEqual(short.map((t) => t.ms), [0, 1000, 2000, 3000, 4000, 5000]);
  assert.equal(short[1].label, '1s');
  const thirty = timelineTicks(30000);
  assert.deepEqual(thirty.map((t) => t.ms / 1000), [0, 5, 10, 15, 20, 25, 30]);
  const long = timelineTicks(10 * 60000);
  assert.equal(long.at(-1).label, '10:00');
  assert.ok(long.length <= 13);
  assert.ok(timelineTicks(1000).length >= 2);
});

test('seconds and ms convert without float noise', () => {
  assert.equal(secToMs(0.334), 334);
  assert.equal(secToMs(1.1), 1100);
  assert.equal(secToMs('0.167'), 167);
  assert.equal(secToMs(0.0005 * 2), 1);
  assert.equal(msToSec(1100), 1.1);
  assert.equal(msToSec(334), 0.334);
  for (let ms = 0; ms < 20000; ms += 7) assert.equal(secToMs(msToSec(ms)), ms);
});

test('time fields show seconds, store integer ms, and keep their minimum in ms terms', () => {
  const periodMs = stepFields.strobe.find((f) => f.key === 'periodMs');
  assert.equal(fieldMinInput(periodMs), 0.334);
  assert.equal(inputToField(periodMs, '0.334'), 334);
  assert.equal(fieldToInput(periodMs, 334), 0.334);
  const frameMs = stepFields.frames.find((f) => f.key === 'frameMs');
  assert.equal(inputToField(frameMs, '0.25'), 250);
  const speed = stepFields.ripple.find((f) => f.key === 'speed');
  assert.equal(fieldToInput(speed, 0.004), 4);
  assert.equal(inputToField(speed, '4'), 0.004);
  for (const fields of Object.values(stepFields))
    for (const f of fields.filter((f) => /\(ms\)/.test(f.label))) assert.fail(`${f.key} still shown in ms`);
  for (const f of Object.values(stepFields).flat().filter((f) => f.key.endsWith('Ms')))
    assert.match(f.label, /\(s\)/, f.key);
});

test('changing a pattern keeps the step start time', () => {
  const next = defaultStep('ripple', 3500, session.sections, session.layout);
  assert.equal(next.offsetMs, 3500);
  assert.equal(defaultStep('frames', 3500, session.sections, session.layout).offsetMs, 3500);
});

test('snapOffset snaps to 100 ms, 10 ms when fine, never below 0', () => {
  assert.equal(snapOffset(1234), 1200);
  assert.equal(snapOffset(1250), 1300);
  assert.equal(snapOffset(1234, true), 1230);
  assert.equal(snapOffset(-400), 0);
  assert.equal(snapOffset(-4, true), 0);
});

test('stepSummary is one line', () => {
  assert.equal(stepSummary(1, 'Ripple', 3500, 4000), 'Step 2 · Ripple · starts 3.5 s · lasts 4.0 s');
});

test('step view: defaults, select, toggle, add, remove, move', () => {
  assert.deepEqual(initialView(1), { selected: 0, expanded: [0] });
  assert.deepEqual(initialView(2), { selected: 0, expanded: [0, 1] });
  assert.deepEqual(initialView(3), { selected: 0, expanded: [0] });
  let view = viewSelect(initialView(4), 2);
  assert.deepEqual(view, { selected: 2, expanded: [0, 2] });
  view = viewToggle(view, 0);
  assert.deepEqual(view.expanded, [2]);
  assert.deepEqual(viewAfterAdd(view, 5), { selected: 4, expanded: [2, 4] });
  assert.deepEqual(viewAfterRemove({ selected: 2, expanded: [1, 2] }, 1, 3), { selected: 1, expanded: [1] });
  assert.deepEqual(viewAfterRemove({ selected: 0, expanded: [0] }, 0, 2), { selected: 0, expanded: [0] });
  assert.deepEqual(viewAfterMove({ selected: 1, expanded: [1, 2] }, 1, 1), { selected: 2, expanded: [2, 1] });
});

test('solo index follows moves and ends when its step is removed', () => {
  assert.equal(soloAfterRemove(null, 0), null);
  assert.equal(soloAfterRemove(2, 2), null);
  assert.equal(soloAfterRemove(2, 0), 1);
  assert.equal(soloAfterRemove(1, 2), 1);
  assert.equal(soloAfterMove(1, 1, 1), 2);
  assert.equal(soloAfterMove(2, 1, 1), 1);
  assert.equal(soloAfterMove(0, 1, 1), 0);
});

test('soloDraft compiles one step with the same timing', () => {
  const steps = [defaultStep('rowByRow', 0, session.sections), defaultStep('colByCol', 4000, session.sections)];
  const draft = { ...toDraft(null, now), name: 'x', steps };
  const solo = soloDraft(draft, 1);
  assert.equal(solo.steps.length, 1);
  assert.equal(solo.start, draft.start);
  assert.equal(solo.steps[0].offsetMs, 4000);
  assert.equal(soloDraft(draft, null), draft);
  assert.equal(soloDraft(draft, 9), draft);
  const times = (d) => Object.values(compile(d, session).payload.seats).flat().map((e) => e.time);
  assert.ok(Math.min(...times(solo)) >= 4000);
});

test('validateDraft can skip the name check until the first save', () => {
  const draft = { ...toDraft(null, now), name: '' };
  assert.ok(validateDraft(draft, session, [], now).includes('Enter a show name.'));
  assert.ok(!validateDraft(draft, session, [], now, { requireName: false }).includes('Enter a show name.'));
  const late = { ...draft, name: 'x', steps: [defaultStep('rowByRow', 10 * 60000, session.sections)] };
  assert.ok(validateDraft(late, session, [], now, { requireName: false }).some((e) => /starts after the show ends/.test(e)));
});
