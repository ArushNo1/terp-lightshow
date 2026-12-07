import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const lint = fileURLToPath(new URL('../scripts/lint.mjs', import.meta.url));

function repo(context, files) {
  const cwd = mkdtempSync(join(tmpdir(), 'terp-lint-'));
  context.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(cwd, name, '..'), { recursive: true });
    writeFileSync(join(cwd, name), text);
  }
  execFileSync('git', ['init', '-q'], { cwd });
  execFileSync('git', ['add', '.'], { cwd });
  return spawnSync(process.execPath, [lint], { cwd, encoding: 'utf8' });
}

test('allowed markdown with working links passes', context => {
  const result = repo(context, { 'README.md': '[design](docs/DESIGN.md)\n', 'docs/DESIGN.md': '# Design\n' });
  assert.equal(result.status, 0, result.stderr);
});

test('markdown outside the allowlist fails', context => {
  const result = repo(context, { 'README.md': '', 'docs/notes.md': '' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /docs\/notes\.md: markdown file not in the allowlist/);
});

test('a broken relative link fails, external and anchor links are ignored', context => {
  const result = repo(context, { 'README.md': '[a](https://example.com) [b](#top) [c](missing.md)\n' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /README\.md: broken link to missing\.md/);
  assert.doesNotMatch(result.stderr, /example\.com|#top/);
});
