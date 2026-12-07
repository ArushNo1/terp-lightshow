import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createShowPlan, venueTimeToUtc } from '../apps/plan-editor/plan.js';

const schedule = { name: 'Physics demo!', start: '2026-07-10T14:00', end: '2026-07-10T14:01' };

test('uses Eastern daylight and standard time regardless of the device timezone', () => {
  assert.equal(venueTimeToUtc(schedule.start), '2026-07-10T18:00:00.000Z');
  assert.equal(venueTimeToUtc('2026-12-10T14:00'), '2026-12-10T19:00:00.000Z');
});

test('rejects skipped and repeated times at daylight saving transitions', () => {
  assert.throws(() => venueTimeToUtc('2026-03-08T02:30'), /skipped/);
  assert.throws(() => venueTimeToUtc('2026-11-01T01:30'), /occurs twice/);
});

test('rejects invalid dates and end times at or before the start', () => {
  assert.throws(() => venueTimeToUtc('2026-02-30T12:00'), /valid date/);
  for (const end of ['2026-07-10T13:59', schedule.start]) {
    assert.throws(() => createShowPlan({ ...schedule, end }), /End time must be after start/);
  }
});

test('the scheduling form model exports a plan that the compiler accepts', context => {
  const cwd = mkdtempSync(join(tmpdir(), 'terp-schedule-'));
  context.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'shows'));
  copyFileSync(new URL('../shows/venue.json', import.meta.url), join(cwd, 'shows', 'venue.json'));
  const plan = createShowPlan(schedule);
  assert.equal(plan.showId, 'physics-demo');
  writeFileSync(join(cwd, 'physics-demo.plan.json'), JSON.stringify(plan));
  const compiler = fileURLToPath(new URL('../lib/compiler/build-show.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [compiler, 'physics-demo.plan.json'], { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Built shows\/payloads\/physics-demo.json/);
});

test('exports all three patterns in editor order and compiles the resulting plan', context => {
  const cwd = mkdtempSync(join(tmpdir(), 'terp-patterns-'));
  context.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'shows'));
  copyFileSync(new URL('../shows/venue.json', import.meta.url), join(cwd, 'shows', 'venue.json'));
  const { steps, layout } = JSON.parse(readFileSync(new URL('../shows/plans/example.plan.json', import.meta.url), 'utf8'));
  const reordered = [steps[2], steps[0], steps[1]];
  const plan = createShowPlan(schedule, { steps: reordered, layout });
  assert.deepEqual(plan.steps.map(step => step.pattern), ['ripple', 'rowByRow', 'colByCol']);
  assert.deepEqual(plan.layout, layout);
  writeFileSync(join(cwd, 'physics-demo.plan.json'), JSON.stringify(plan));
  const compiler = fileURLToPath(new URL('../lib/compiler/build-show.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [compiler, 'physics-demo.plan.json'], { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('a plan requires a remaining pattern with an offset within the show', () => {
  assert.throws(() => createShowPlan(schedule, { steps: [] }), /at least one pattern/);
  assert.throws(
    () => createShowPlan(schedule, { steps: [{ pattern: 'rowByRow', offsetMs: 60000 }] }),
    /start within the show/,
  );
});
