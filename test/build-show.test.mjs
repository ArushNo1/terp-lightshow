import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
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

test('compiles the example using all three patterns', context => {
  const { output, run } = workspace(context);
  const plan = readJson(example);
  const result = run(plan);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Built shows\/payloads\/example.json/);
  const payload = readJson(output);
  assert.equal(payload.showId, plan.showId);
  assert.deepEqual(payload.sections.A.cells['0,0'].slice(0, 4), [0, 100, 2000, 2100]);
  assert.deepEqual(payload.sections.A.cells['5,10'].slice(-2), [4000, 4080]);
});

test('merges overlapping and touching pulses regardless of step order', context => {
  const { output, run } = workspace(context);
  const result = run({
    ...readJson(example),
    steps: [sweep(700, 100), sweep(150, 60), sweep(210, 30), sweep(100, 100)],
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readJson(output).sections.A.cells['0,0'], [100, 240, 700, 800]);
});

test('reports invalid steps without creating a payload', context => {
  const { output, run } = workspace(context);
  const result = run({ ...readJson(example), steps: [sweep(-1, 100)] });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /step 1: offsetMs must be a nonnegative integer/);
  assert.equal(existsSync(output), false);
});

test('rejects unsafe merged timelines and preserves the previous payload', context => {
  const { output, run } = workspace(context);
  const plan = readJson(example);
  assert.equal(run(plan).status, 0);
  const previous = readFileSync(output, 'utf8');
  const result = run({ ...plan, steps: [sweep(0, 20), sweep(100, 20)] });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /section A, cell 0,0 at 100 ms: ON transitions must be at least 334 ms apart/);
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
