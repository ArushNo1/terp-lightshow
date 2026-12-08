import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

import { parseSeatcode } from '../runtime/seatcode.js';

// The one flash rule: ON transitions at least 334 ms apart caps each phone at 3 flashes per second.
export const MIN_ON_GAP_MS = 334;

const readSchema = (name) => JSON.parse(readFileSync(new URL(`../../schema/${name}`, import.meta.url), 'utf8'));
const ajv = new Ajv2020();
addFormats(ajv);
const validateStructure = ajv.compile(readSchema('payload-v2.schema.json'));

function showDuration(payload) {
  const duration = Date.parse(payload.endUtc) - Date.parse(payload.startUtc);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error('endUtc must be later than startUtc');
  }
  return duration;
}

// Ordering, alternation, final OFF, show duration and ON spacing for one timeline. Seat, section
// fallback and global default timelines all go through this same check (#83).
function checkTimeline(location, events, duration) {
  for (const [index, { time, action }] of events.entries()) {
    const at = `${location} at ${time} ms`;
    if (index > 0 && time <= events[index - 1].time) {
      throw new Error(`${at}: event times must be strictly increasing`);
    }
    if (time >= duration) {
      throw new Error(`${at}: event must occur before show end`);
    }
    const expected = index % 2 === 0 ? 'on' : 'off';
    if (action !== expected) {
      throw new Error(index === 0
        ? `${at}: first action must be on`
        : `${at}: actions must alternate, got ${action} twice in a row`);
    }
  }

  if (events.length > 0 && events.at(-1).action !== 'off') {
    throw new Error(`${location} at ${events.at(-1).time} ms: last action must be off`);
  }

  const onTimes = events.filter(({ action }) => action === 'on').map(({ time }) => time);
  for (let index = 1; index < onTimes.length; index += 1) {
    if (onTimes[index] - onTimes[index - 1] < MIN_ON_GAP_MS) {
      throw new Error(`${location} at ${onTimes[index]} ms: ON transitions must be at least ${MIN_ON_GAP_MS} ms apart`);
    }
  }
}

/** Validate a v2 payload. Throws an Error naming the first violation. */
export function validatePayload(payload) {
  const version = payload?.version;
  if (version !== 2) throw new Error(`unsupported payload version ${JSON.stringify(version)}: expected 2`);
  if (!validateStructure(payload)) {
    throw new Error(ajv.errorsText(validateStructure.errors, { dataVar: 'payload' }));
  }
  const duration = showDuration(payload);

  for (const [code, events] of Object.entries(payload.seats)) {
    const location = `seat ${code}`;
    const { section, row, col } = parseSeatcode(code);
    if (!Object.hasOwn(payload.sections, section)) {
      throw new Error(`${location}: unknown section ${JSON.stringify(section)}`);
    }
    const { rows, cols } = payload.sections[section];
    if (row >= rows || col >= cols) {
      throw new Error(`${location}: outside the section grid`);
    }
    checkTimeline(location, events, duration);
  }

  for (const [section, { fallback }] of Object.entries(payload.sections)) {
    if (fallback) checkTimeline(`section ${section} fallback`, fallback, duration);
  }
  if (payload.fallback) checkTimeline('global fallback', payload.fallback, duration);
}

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
