#!/usr/bin/env node
// Zero-dependency lint: every JS file must parse (node --check) and every
// JSON file must be valid JSON. Exits nonzero and lists each failure.
// Replace or extend with ESLint once app code lands.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const skipDirs = new Set(['.git', 'node_modules', 'coverage', 'build', 'dist', '.next', 'out']);
const jsExts = new Set(['.js', '.mjs', '.cjs']);

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!skipDirs.has(entry.name)) yield* walk(join(dir, entry.name));
    } else if (entry.isFile()) {
      yield join(dir, entry.name);
    }
  }
}

const failures = [];
let checked = 0;

for (const file of walk(root)) {
  const ext = extname(file);
  const rel = relative(root, file);
  if (jsExts.has(ext)) {
    checked++;
    try {
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    } catch (err) {
      failures.push(`${rel}: ${String(err.stderr || err.message).trim()}`);
    }
  } else if (ext === '.json') {
    checked++;
    try {
      JSON.parse(readFileSync(file, 'utf8'));
    } catch (err) {
      failures.push(`${rel}: invalid JSON: ${err.message}`);
    }
  }
}

if (failures.length) {
  console.error(`lint: ${failures.length} of ${checked} files failed`);
  for (const f of failures) console.error(`- ${f}`);
  process.exit(1);
}
console.log(`lint: ${checked} files ok`);
