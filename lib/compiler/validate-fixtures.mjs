#!/usr/bin/env node
// Validates every fixtures/*.json file by running lib/compiler/validate-payload.mjs
// on it, so the schema and runtime rules live in one place. Pass a directory to
// check a different folder. Exits nonzero and names each file that failed.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const validator = fileURLToPath(new URL('./validate-payload.mjs', import.meta.url));
const dir = resolve(process.argv[2] ?? fileURLToPath(new URL('../../fixtures/', import.meta.url)));

const files = readdirSync(dir).filter(name => name.endsWith('.json')).sort().map(name => join(dir, name));
if (files.length === 0) {
  console.error(`No fixtures found in ${dir}`);
  process.exit(1);
}

const failed = [];
for (const file of files) {
  const result = spawnSync(process.execPath, [validator, file], { stdio: 'inherit' });
  if (result.status !== 0) failed.push(file);
}

if (failed.length > 0) {
  console.error(`FAILED ${failed.length} of ${files.length} fixtures:`);
  for (const file of failed) console.error(`  ${file}`);
  process.exit(1);
}
console.log(`All ${files.length} fixtures valid.`);
