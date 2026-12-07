import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildJoinUrl, makeQr } from '../scripts/make-qr.mjs';

test('buildJoinUrl adds show id and rejects non-http URLs', () => {
  assert.equal(buildJoinUrl('https://example.com/', 'game1'), 'https://example.com/?show=game1');
  assert.equal(buildJoinUrl('https://example.com/'), 'https://example.com/');
  assert.throws(() => buildJoinUrl('ftp://example.com'));
  assert.throws(() => buildJoinUrl('not a url'));
});

test('makeQr writes SVG, PNG and a sheet with the instructions', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'qr-'));
  try {
    const { url, files } = await makeQr({ siteUrl: 'https://example.com', showId: 'game1', outDir: dir });
    assert.equal(url, 'https://example.com/?show=game1');
    const svg = await readFile(files.svg, 'utf8');
    assert.match(svg, /<svg[\s\S]*<\/svg>/);
    const png = await readFile(files.png);
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    const sheet = await readFile(files.sheet, 'utf8');
    assert.match(sheet, /example\.com\/\?show=game1/);
    for (const word of ['section code', 'brightness', 'keep this page open']) assert.ok(sheet.includes(word), word);
    assert.ok(sheet.includes('<svg'));
  } finally {
    await rm(dir, { recursive: true });
  }
});
