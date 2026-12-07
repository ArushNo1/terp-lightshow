#!/usr/bin/env node
// Zero-dependency lint. Exits nonzero and lists each failure.
// - Every JS file parses (node --check) and every JSON file is valid JSON.
// - Markdown allowlist: no tracked .md files beyond MARKDOWN_ALLOWED. New rules
//   belong in this script, tests or CI, not in new prose files.
// - Every relative markdown link in tracked .md files points at an existing file.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, extname } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const skipDirs = new Set(['.git', '.claude', 'node_modules', 'coverage', 'build', 'dist', '_site', '.venv']);
const MARKDOWN_ALLOWED = [
  /^README\.md$/, /^AGENTS\.md$/, /^CLAUDE\.md$/, /^docs\/DESIGN\.md$/,
  /^presentation\/[^/]+\.md$/, /^\.github\/pull_request_template\.md$/, /^\.github\/ISSUE_TEMPLATE\/[^/]+\.md$/,
  // One storyboard per show plan: what the audience sees and why.
  /^shows\/plans\/[^/]+\.storyboard\.md$/,
];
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

const markdown = execFileSync('git', ['ls-files', '*.md'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
for (const rel of markdown) {
  checked++;
  if (!MARKDOWN_ALLOWED.some(pattern => pattern.test(rel))) {
    failures.push(`${rel}: markdown file not in the allowlist (scripts/lint.mjs); put rules in lint, tests or CI instead`);
    continue;
  }
  const file = join(root, rel);
  if (!existsSync(file)) continue;
  const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  for (const [, target] of text.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
    if (/^([a-z]+:|#|\/)/i.test(target)) continue;
    const path = decodeURIComponent(target.split('#')[0]);
    if (!existsSync(join(dirname(file), path))) failures.push(`${rel}: broken link to ${target}`);
  }
}

if (failures.length) {
  console.error(`lint: ${failures.length} of ${checked} files failed`);
  for (const f of failures) console.error(`- ${f}`);
  process.exit(1);
}
console.log(`lint: ${checked} files ok`);
