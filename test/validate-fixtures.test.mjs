import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { ripple } from '../lib/patterns/ripple.js';
import { v1ToV2 } from '../lib/runtime/payloadV2.js';

const script = fileURLToPath(new URL('../lib/compiler/validate-fixtures.mjs', import.meta.url));
const examples = fileURLToPath(new URL('../fixtures/', import.meta.url));

function run(...args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

test('every checked-in fixture passes the payload validator', () => {
  const result = run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  for (const name of ['tiny.json', 'ripple-small.json', 'edge-cases.json']) {
    assert.match(result.stdout, new RegExp(`Valid payload: .*${name}`));
  }
});

test('exits nonzero and names the broken fixture', (context) => {
  const dir = mkdtempSync(join(tmpdir(), 'fixtures-'));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  copyFileSync(join(examples, 'tiny.json'), join(dir, 'tiny.json'));
  const broken = JSON.parse(readFileSync(join(examples, 'tiny.json'), 'utf8'));
  broken.sections['101'].cells['0,0'] = [1000];
  writeFileSync(join(dir, 'broken.json'), JSON.stringify(broken));

  const result = run(dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /broken\.json: section 101, cell 0,0 at 1000 ms: timeline must end OFF/);
  assert.match(result.stderr, /FAILED 1 of 2 fixtures/);
  assert.doesNotMatch(result.stderr, /tiny\.json/);
});

test('ripple-small.json matches ripple() with its generating parameters', () => {
  const fixture = JSON.parse(readFileSync(join(examples, 'ripple-small.json'), 'utf8'));
  const venue = {
    sections: { A: { rows: 2, cols: 3 }, B: { rows: 2, cols: 3 } },
    layout: { A: { row: 0, col: 0 }, B: { row: 0, col: 3 } },
  };
  const seats = ripple({
    venue, originSection: 'A', originRow: 0, originCol: 0,
    speed: 0.002, ringWidth: 1, startMs: 1000, durationMs: 4000,
  });
  // The checked-in fixture is still v1 until the fixture migration (#80, 4/5 and 5/5).
  assert.deepEqual(v1ToV2(fixture).seats, seats);
});
