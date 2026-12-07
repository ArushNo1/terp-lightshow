import { linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { colByCol } from '../patterns/colByCol.js';
import { ripple } from '../patterns/ripple.js';
import { rowByRow } from '../patterns/rowByRow.js';
import { validatePayload } from './validate-payload.mjs';

const patterns = { ripple, rowByRow, colByCol };
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const isShowId = value => typeof value === 'string' && value.length > 0 && !/[^a-zA-Z0-9_-]/.test(value);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function mergePulses(pulses) {
  pulses.sort(([first], [second]) => first - second);
  const timeline = [];
  for (const [on, off] of pulses) {
    if (timeline.length && on <= timeline.at(-1)) {
      timeline[timeline.length - 1] = Math.max(timeline.at(-1), off);
    } else {
      timeline.push(on, off);
    }
  }
  return timeline;
}

function buildPayload(plan, venue) {
  if (!isObject(plan)) throw new Error('expected a show plan object');
  const { showId, startUtc, endUtc, layout, steps } = plan;
  if (!isShowId(showId)) {
    throw new Error('showId must contain only letters, digits, hyphens or underscores');
  }
  if (!Array.isArray(steps) || steps.length === 0) {
    throw new Error('steps must be a nonempty array');
  }

  const sections = Object.fromEntries(Object.entries(venue.sections).map(([code, { rows, cols }]) =>
    [code, { rows, cols, cells: {} }],
  ));

  for (const [index, step] of steps.entries()) {
    try {
      if (!isObject(step) || typeof step.pattern !== 'string' || !Object.hasOwn(patterns, step.pattern)) {
        throw new Error('pattern must be ripple, rowByRow or colByCol');
      }
      if (!isObject(step.params)) throw new Error('params must be an object');
      if (!Number.isSafeInteger(step.offsetMs) || step.offsetMs < 0) {
        throw new Error('offsetMs must be a nonnegative integer');
      }
      const generated = patterns[step.pattern]({ ...step.params, venue: { ...venue, layout }, startMs: step.offsetMs });
      for (const [code, { cells }] of Object.entries(generated)) {
        for (const [cell, pulse] of Object.entries(cells)) {
          (sections[code].cells[cell] ??= []).push(pulse);
        }
      }
    } catch (error) {
      throw new Error(`step ${index + 1}: ${error.message}`, { cause: error });
    }
  }

  for (const { cells } of Object.values(sections)) {
    for (const [cell, pulses] of Object.entries(cells)) cells[cell] = mergePulses(pulses);
  }

  const payload = { version: 1, showId, startUtc, endUtc, sections };
  validatePayload(payload);
  return payload;
}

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
