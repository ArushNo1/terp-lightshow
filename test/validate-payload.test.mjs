import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const script = new URL('../lib/compiler/validate-payload.mjs', import.meta.url);
const sample = new URL('../fixtures/sample-show.json', import.meta.url);

function runValidator(path) {
  return spawnSync(process.execPath, [script.pathname, path], { encoding: 'utf8' });
}

test('accepts the checked-in sample', () => {
  const result = runValidator(sample.pathname);
  assert.equal(result.status, 0, result.stderr);
});

test('rejects a v1 payload', (context) => {
  const directory = mkdtempSync(join(tmpdir(), 'terp-payload-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, 'v1.json');
  writeFileSync(path, JSON.stringify({ version: 1, showId: 'old', startUtc: '2026-12-09T23:30:00Z',
    endUtc: '2026-12-09T23:30:10Z', sections: { A: { rows: 1, cols: 1, cells: {} } } }));
  const result = runValidator(path);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /unsupported payload version 1: expected 2/);
});
