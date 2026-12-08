import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { validatePayload } from '../lib/compiler/validate-payload.mjs';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../lib/compiler/build-show.mjs', import.meta.url));
const example = new URL('../shows/plans/example.plan.json', import.meta.url);
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));

function workspace(context) {
  const cwd = mkdtempSync(join(tmpdir(), 'terp-build-show-'));
  context.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'shows', 'plans'), { recursive: true });
  copyFileSync(new URL('../shows/venue.json', import.meta.url), join(cwd, 'shows', 'venue.json'));
  return {
    output: join(cwd, 'shows', 'payloads', 'example.json'),
    run(plan, args = ['shows/plans/example.plan.json'], id = 'example') {
      writeFileSync(join(cwd, 'shows', 'plans', `${id}.plan.json`), JSON.stringify(plan));
      return spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
    },
  };
}

const sweep = (offsetMs, onMs) => ({
  pattern: 'rowByRow', offsetMs, params: { direction: 'down', stepMs: 50, onMs },
});

const times = events => events.map(({ time }) => time);
const actions = events => events.map(({ action }) => action);

test('compiles the example using all three patterns into a v2 payload', context => {
  const { output, run } = workspace(context);
  const plan = readJson(example);
  const result = run(plan);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Built shows\/payloads\/example.json/);
  const payload = readJson(output);
  assert.equal(payload.showId, plan.showId);
  assert.equal(payload.version, 2);
  assert.deepEqual(payload.sections.A, { rows: 10, cols: 20, fallback: payload.seats['A-4-9'] });
  assert.deepEqual(times(payload.seats['A-0-0'].slice(0, 4)), [0, 100, 2000, 2100]);
  assert.deepEqual(actions(payload.seats['A-0-0'].slice(0, 4)), ['on', 'off', 'on', 'off']);
  assert.deepEqual(payload.seats['A-5-10'].slice(-2), [{ time: 4000, action: 'on' }, { time: 4080, action: 'off' }]);
  validatePayload(payload);
});

test('a plan with a snake step compiles and validates', context => {
  const { output, run } = workspace(context);
  const plan = {
    ...readJson(example),
    steps: [{ pattern: 'snake', offsetMs: 500, params: { durationMs: 2000, length: 5, stepMs: 2 } }],
  };
  const result = run(plan);
  assert.equal(result.status, 0, result.stderr);
  const payload = readJson(output);
  validatePayload(payload);
  assert.equal(payload.version, 2);
  const venue = readJson(new URL('../shows/venue.json', import.meta.url));
  const total = Object.values(venue.sections).reduce((sum, { rows, cols }) => sum + rows * cols, 0);
  // 2000 ms at 2 ms per seat reaches the first 1000 seats of the path, each lit once.
  assert.equal(Object.keys(payload.seats).length, Math.min(total, 1000));
  assert.deepEqual(payload.seats['A-0-0'], [{ time: 500, action: 'on' }, { time: 510, action: 'off' }]);
  const unknown = run({ ...plan, steps: [{ ...plan.steps[0], pattern: 'spiral' }] });
  assert.match(unknown.stderr, /invalid plan: \/steps\/0\/pattern must be equal to one of the allowed values/);
});

test('merges overlapping and touching pulses regardless of step order', context => {
  const { output, run } = workspace(context);
  const result = run({
    ...readJson(example),
    steps: [sweep(700, 100), sweep(150, 60), sweep(210, 30), sweep(100, 100)],
  });
  assert.equal(result.status, 0, result.stderr);
  const events = readJson(output).seats['A-0-0'];
  assert.deepEqual(times(events), [100, 240, 700, 800]);
  assert.deepEqual(actions(events), ['on', 'off', 'on', 'off']);
});

test('reports invalid steps without creating a payload', context => {
  const { output, run } = workspace(context);
  const result = run({ ...readJson(example), steps: [sweep(-1, 100)] });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /invalid plan: \/steps\/0\/offsetMs must be >= 0/);
  assert.equal(existsSync(output), false);
});

test('rejects an invalid payload and preserves the previous one', context => {
  const { output, run } = workspace(context);
  const plan = readJson(example);
  assert.equal(run(plan).status, 0);
  const previous = readFileSync(output, 'utf8');
  const result = run({ ...plan, steps: [sweep(0, 20), sweep(11000, 20)] });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /seat A-0-0 at 11000 ms: event must occur before show end/);
  assert.equal(readFileSync(output, 'utf8'), previous);
});

test('publishing is idempotent and a new ID leaves the earlier payload intact', context => {
  const { output, run } = workspace(context);
  const plan = readJson(example);
  const original = run(plan, ['--publish', 'example']);
  assert.equal(original.status, 0, original.stderr);
  const bytes = readFileSync(output, 'utf8');

  const retry = run(plan, ['--publish', 'example']);
  assert.equal(retry.status, 0, retry.stderr);
  assert.match(retry.stdout, /Already published locally/);

  const updated = { ...plan, steps: [sweep(0, 100)] };
  const conflict = run(updated, ['--publish', 'example']);
  assert.equal(conflict.status, 1);
  assert.match(conflict.stderr, /already exists with different content/);

  const next = run({ ...updated, showId: 'next' }, ['--publish', 'next'], 'next');
  assert.equal(next.status, 0, next.stderr);
  assert.equal(readJson(join(output, '..', 'next.json')).showId, 'next');
  assert.equal(readFileSync(output, 'utf8'), bytes);
});

test('publishing rejects a plan whose ID differs from its filename', context => {
  const { output, run } = workspace(context);
  const result = run({ ...readJson(example), showId: 'different' }, ['--publish', 'example']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /showId in shows\/plans\/example\.plan\.json must match example/);
  assert.equal(existsSync(output), false);
});
