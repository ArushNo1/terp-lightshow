import { linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { colByCol } from '../src/patterns/colByCol.js';
import { ripple } from '../src/patterns/ripple.js';
import { rowByRow } from '../src/patterns/rowByRow.js';
import { eventsFromToggles } from '../src/lib/payloadV2.js';
import { validatePayload } from './validate-payload.mjs';

const patterns = { ripple, rowByRow, colByCol };
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const isShowId = value => typeof value === 'string' && value.length > 0 && !/[^a-zA-Z0-9_-]/.test(value);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// ON transitions closer than this would exceed the 3 flashes/sec cap (docs/safety.md).
const MIN_ON_GAP_MS = 334;

/** Pair a seat's alternating v2 events into `[on, off]` pulses. */
function pulsesFrom(events) {
  const pulses = [];
  for (let index = 0; index < events.length; index += 2) {
    pulses.push([events[index].time, events[index + 1].time]);
  }
  return pulses;
}

/**
 * OR-merge one seat's pulses into normalized v2 events: alternating, starting ON, ending OFF.
 * A pulse that overlaps or touches the previous one, or starts under MIN_ON_GAP_MS after its ON,
 * extends it instead of flashing again. ONs are then at least 334 ms apart, so any four span
 * more than 1000 ms and no second holds more than 3 flashes.
 */
function mergePulses(pulses) {
  pulses.sort(([first], [second]) => first - second);
  const merged = [];
  for (const [on, off] of pulses) {
    const last = merged.at(-1);
    if (last && (on <= last[1] || on - last[0] < MIN_ON_GAP_MS)) {
      last[1] = Math.max(last[1], off);
    } else {
      merged.push([on, off]);
    }
  }
  return eventsFromToggles(merged.flat());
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
    [code, { rows, cols }],
  ));
  const pulsesBySeat = {};

  for (const [index, step] of steps.entries()) {
    try {
      if (!isObject(step) || typeof step.pattern !== 'string' || !Object.hasOwn(patterns, step.pattern)) {
        throw new Error('pattern must be ripple, rowByRow or colByCol');
      }
      if (!isObject(step.params)) throw new Error('params must be an object');
      if (!Number.isSafeInteger(step.offsetMs) || step.offsetMs < 0) {
        throw new Error('offsetMs must be a nonnegative integer');
      }
      const { seats } = patterns[step.pattern]({ ...step.params, venue: { ...venue, layout }, startMs: step.offsetMs });
      for (const [code, events] of Object.entries(seats)) {
        (pulsesBySeat[code] ??= []).push(...pulsesFrom(events));
      }
    } catch (error) {
      throw new Error(`step ${index + 1}: ${error.message}`, { cause: error });
    }
  }

  const seats = Object.fromEntries(Object.entries(pulsesBySeat).map(([code, pulses]) => [code, mergePulses(pulses)]));
  const payload = { version: 2, showId, startUtc, endUtc, sections, seats };
  validatePayload(payload);
  return payload;
}

function writePayload(payload, immutable) {
  const directory = join('public', 'shows');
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
    throw new Error('Usage: node scripts/build-show.mjs <show.plan.json>');
  }

  const planPath = publishing ? join('shows', `${showId}.plan.json`) : args[0];
  const plan = readJson(planPath);
  if (publishing && plan?.showId !== showId) {
    throw new Error(`showId in ${planPath} must match ${showId}`);
  }
  writePayload(buildPayload(plan, readJson('data/venue.json')), publishing);
} catch (error) {
  console.error(`Cannot build show: ${error.message}`);
  process.exitCode = 1;
}
