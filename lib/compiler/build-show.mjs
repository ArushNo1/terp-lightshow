// CLI: compile a show plan to shows/payloads/<id>.json. The compiler itself is compile.mjs.
import { linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPayload } from './compile.mjs';

export { buildPayload, mergePulses } from './compile.mjs';

const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const isShowId = value => typeof value === 'string' && value.length > 0 && !/[^a-zA-Z0-9_-]/.test(value);

function writePayload(payload, immutable) {
  const directory = join('shows', 'payloads');
  const output = join(directory, `${payload.showId}.json`);
  const contents = JSON.stringify(payload) + '\n';
  mkdirSync(directory, { recursive: true });
  const temporaryDirectory = mkdtempSync(join(directory, '.build-'));
  try {
    const temporary = join(temporaryDirectory, 'payload.json');
    writeFileSync(temporary, contents);
    if (!immutable) {
      renameSync(temporary, output);
    } else {
      try {
        // Create the destination atomically without replacing an existing show.
        linkSync(temporary, output);
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        if (readFileSync(output, 'utf8') !== contents) {
          throw new Error(`${output} already exists with different content. Use a new show ID.`);
        }
        console.log(`Already published locally: ${output}`);
        return;
      }
    }
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
  console.log(`Built ${output}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const args = process.argv.slice(2);
    const publishing = args[0] === '--publish';
    const showId = args[1];
    if (publishing) {
      if (args.length !== 2 || !isShowId(showId)) {
        throw new Error('Usage: npm run publish:show -- <id> (letters, digits, hyphens or underscores)');
      }
    } else if (args.length !== 1) {
      throw new Error('Usage: node lib/compiler/build-show.mjs <show.plan.json>');
    }

    const planPath = publishing ? join('shows', 'plans', `${showId}.plan.json`) : args[0];
    const plan = readJson(planPath);
    if (publishing && plan?.showId !== showId) {
      throw new Error(`showId in ${planPath} must match ${showId}`);
    }
    writePayload(buildPayload(plan, readJson('shows/venue.json')), publishing);
  } catch (error) {
    console.error(`Cannot build show: ${error.message}`);
    process.exitCode = 1;
  }
}
