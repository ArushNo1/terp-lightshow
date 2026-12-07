import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { validatePayload } from '../scripts/validate-payload.mjs';

const script = fileURLToPath(new URL('../scripts/build-show.mjs', import.meta.url));
const example = new URL('../shows/example.plan.json', import.meta.url);
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const times = events => events.map(({ time }) => time);

function workspace(context) {
  const cwd = mkdtempSync(join(tmpdir(), 'terp-build-show-'));
  context.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'data'));
  mkdirSync(join(cwd, 'shows'));
  copyFileSync(new URL('../data/venue.json', import.meta.url), join(cwd, 'data', 'venue.json'));
  return {
    output: join(cwd, 'public', 'shows', 'example.json'),
    run(plan, args = ['shows/example.plan.json'], id = 'example') {
      writeFileSync(join(cwd, 'shows', `${id}.plan.json`), JSON.stringify(plan));
      return spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
    },
  };
}

const sweep = (offsetMs, onMs) => ({
  pattern: 'rowByRow', offsetMs, params: { direction: 'down', stepMs: 50, onMs },
});

test('compiles the example using all three patterns', context => {
  const { output, run } = workspace(context);
  const plan = readJson(example);
  const result = run(plan);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Built public\/shows\/example.json/);
  const payload = readJson(output);
  assert.equal(payload.version, 2);
  assert.equal(payload.showId, plan.showId);
  validatePayload(payload);
  assert.deepEqual(times(payload.seats['A-0-0']).slice(0, 4), [0, 100, 2000, 2100]);
  assert.deepEqual(times(payload.seats['A-5-10']).slice(-2), [4000, 4080]);
});

test('merges two overlapping patterns into one valid v2 timeline regardless of step order', context => {
  const { output, run } = workspace(context);
  const result = run({
    ...readJson(example),
    steps: [sweep(700, 100), sweep(150, 60), sweep(210, 30), sweep(100, 100)],
  });
  assert.equal(result.status, 0, result.stderr);
  const payload = readJson(output);
  validatePayload(payload);
  assert.deepEqual(payload.seats['A-0-0'], [
    { time: 100, action: 'on' }, { time: 240, action: 'off' },
    { time: 700, action: 'on' }, { time: 800, action: 'off' },
  ]);
});

test('normalizes pulses that would flash faster than the safety cap into one held pulse', context => {
  const { output, run } = workspace(context);
  const plan = readJson(example);
  // ONs 100 ms apart, then a third pulse 334 ms after the first: only the first two merge.
  const result = run({ ...plan, steps: [sweep(0, 20), sweep(100, 20), sweep(334, 20)] });
  assert.equal(result.status, 0, result.stderr);
  const payload = readJson(output);
  validatePayload(payload);
  assert.deepEqual(times(payload.seats['A-0-0']), [0, 120, 334, 354]);
});

test('reports invalid steps without creating a payload', context => {
  const { output, run } = workspace(context);
  const result = run({ ...readJson(example), steps: [sweep(-1, 100)] });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /step 1: offsetMs must be a nonnegative integer/);
  assert.equal(existsSync(output), false);
});

test('rejects a payload that fails validation and preserves the previous payload', context => {
  const { output, run } = workspace(context);
  const plan = readJson(example);
  assert.equal(run(plan).status, 0);
  const previous = readFileSync(output, 'utf8');
  // The example show lasts 10 seconds, so a step at 10000 ms falls outside it.
  const result = run({ ...plan, steps: [sweep(10000, 20)] });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /seat A-0-0 at 10000 ms: event must occur before show end/);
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
  assert.match(result.stderr, /showId in shows\/example\.plan\.json must match example/);
  assert.equal(existsSync(output), false);
});
