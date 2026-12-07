import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

const invalidCases = [
  ['consecutive ON transitions less than 334 ms apart', { '0,0': [0, 1, 333, 334] }, /at 333 ms: ON transitions/],
  ['non-increasing toggles', { '0,0': [0, 500, 400, 600] }, /at 400 ms: toggle times/],
  ['timeline ending ON', { '0,0': [0] }, /at 0 ms: timeline must end OFF/],
  ['toggle at show end', { '0,0': [0, 10000] }, /at 10000 ms: toggle must occur before show end/],
  ['out-of-bounds cell', { '4,0': [] }, /cell 4,0: outside the section grid/],
];

for (const [description, cells, error] of invalidCases) {
  test(`rejects ${description}`, (context) => {
    const directory = mkdtempSync(join(tmpdir(), 'terp-payload-'));
    context.after(() => rmSync(directory, { recursive: true, force: true }));
    // v1-shaped payload: cells with implied ON/OFF alternation.
    const payload = { version: 1, showId: 'v1-invalid', startUtc: '2026-12-09T23:30:00Z', endUtc: '2026-12-09T23:30:10Z',
      sections: { A: { rows: 4, cols: 6, cells: {} } } };
    const [sectionCode, section] = Object.entries(payload.sections)[0];
    section.cells = cells;
    const path = join(directory, 'invalid.json');
    writeFileSync(path, JSON.stringify(payload));
    const result = runValidator(path);
    assert.equal(result.status, 1, result.stderr);
    assert.ok(result.stderr.includes(`section ${sectionCode},`), result.stderr);
    assert.match(result.stderr, error);
  });
}
