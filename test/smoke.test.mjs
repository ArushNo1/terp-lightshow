// Smoke test so CI has a real test to run before app code lands (#36).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('package.json declares the scripts CI runs', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(typeof pkg.scripts.lint, 'string');
  assert.equal(typeof pkg.scripts.test, 'string');
});
