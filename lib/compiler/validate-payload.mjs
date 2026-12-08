// CLI: node lib/compiler/validate-payload.mjs <payload.json> [...]. The rules live in check-payload.mjs.
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validatePayload } from './check-payload.mjs';

export { MIN_ON_GAP_MS, validatePayload } from './check-payload.mjs';

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const paths = process.argv.slice(2);
  if (paths.length === 0) {
    console.error('Usage: node lib/compiler/validate-payload.mjs <payload.json> [...]');
    process.exitCode = 1;
  }

  for (const path of paths) {
    try {
      validatePayload(JSON.parse(readFileSync(path, 'utf8')));
      console.log(`Valid payload: ${path}`);
    } catch (error) {
      console.error(`${path}: ${error.message}`);
      process.exitCode = 1;
    }
  }
}
