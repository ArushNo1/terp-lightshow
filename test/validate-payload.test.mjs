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
  ['four flashes across a clock-second boundary', { '0,0': [500, 501, 800, 801, 1100, 1101, 1400, 1401] }, /cell 0,0 at 1400 ms: more than 3 flashes/],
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
    const payload = JSON.parse(readFileSync(sample, 'utf8'));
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
