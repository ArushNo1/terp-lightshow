import assert from 'node:assert/strict';
import test from 'node:test';
import { pageLabel, pages } from '../apps/coordinator/src/pages.js';

test('sidebar pages are Shows and Settings; the editor is a route only', () => {
  assert.deepEqual(pages.filter((p) => p.nav !== false).map((p) => p.label), ['Shows', 'Settings']);
  assert.ok(pages.some((p) => p.id === 'editor'));
});

test('pageLabel names the editor after its show', () => {
  assert.equal(pageLabel('editor', 'Opening sweep'), 'Opening sweep');
  assert.equal(pageLabel('editor', '  '), 'New show');
  assert.equal(pageLabel('editor'), 'New show');
  assert.equal(pageLabel('dashboard'), 'Shows');
});
