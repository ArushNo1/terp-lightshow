import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

import { parseSeatcode } from '../runtime/payloadV2.js';

const readSchema = (name) => JSON.parse(readFileSync(new URL(`../../schema/${name}`, import.meta.url), 'utf8'));
const ajv = new Ajv2020();
addFormats(ajv);
const validateStructure = ajv.compile(readSchema('show.schema.json'));
const validateStructureV2 = ajv.compile(readSchema('payload-v2.schema.json'));

/** Validate a payload, dispatching on `version`. Throws an Error naming the first violation. */
export function validatePayload(payload) {
  const version = payload?.version;
  if (version === 1) return validatePayloadV1(payload);
  if (version === 2) return validatePayloadV2(payload);
  throw new Error(`unsupported payload version ${JSON.stringify(version)}: expected 1 or 2`);
}

function showDuration(payload) {
  const duration = Date.parse(payload.endUtc) - Date.parse(payload.startUtc);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error('endUtc must be later than startUtc');
  }
  return duration;
}

function validatePayloadV2(payload) {
  if (!validateStructureV2(payload)) {
    throw new Error(ajv.errorsText(validateStructureV2.errors, { dataVar: 'payload' }));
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

    // Window check first: with the 334 ms gap rule alone a fourth ON can never land within 1000 ms,
    // so checking it first keeps both rules independently observable.
    const onTimes = events.filter(({ action }) => action === 'on').map(({ time }) => time);
    for (let index = 3; index < onTimes.length; index += 1) {
      if (onTimes[index] - onTimes[index - 3] < 1000) {
        throw new Error(`${location} at ${onTimes[index]} ms: more than 3 flashes in one second`);
      }
    }
    for (let index = 1; index < onTimes.length; index += 1) {
      if (onTimes[index] - onTimes[index - 1] < 334) {
        throw new Error(`${location} at ${onTimes[index]} ms: ON transitions must be at least 334 ms apart`);
      }
    }
  }
}

function validatePayloadV1(payload) {
  if (!validateStructure(payload)) {
    throw new Error(ajv.errorsText(validateStructure.errors, { dataVar: 'payload' }));
  }

  const duration = showDuration(payload);

  for (const [sectionCode, { rows, cols, cells }] of Object.entries(payload.sections)) {
    for (const [cell, timeline] of Object.entries(cells)) {
      const [row, col] = cell.split(',').map(Number);
      const location = `section ${sectionCode}, cell ${cell}`;
      if (row >= rows || col >= cols) {
        throw new Error(`${location}: outside the section grid`);
      }

      for (const [index, time] of timeline.entries()) {
        const at = `${location} at ${time} ms`;
        if (index > 0 && time <= timeline[index - 1]) {
          throw new Error(`${at}: toggle times must be strictly increasing`);
        }
        if (time >= duration) {
          throw new Error(`${at}: toggle must occur before show end`);
        }
      }

      if (timeline.length % 2 !== 0) {
        throw new Error(`${location} at ${timeline.at(-1)} ms: timeline must end OFF`);
      }

      // Every other toggle is ON. Four ON transitions less than a second apart violate the cap.
      for (let index = 6; index < timeline.length; index += 2) {
        const time = timeline[index];
        if (time - timeline[index - 6] < 1000) {
          throw new Error(`${location} at ${time} ms: more than 3 flashes in one second`);
        }
      }
      for (let index = 2; index < timeline.length; index += 2) {
        const time = timeline[index];
        if (time - timeline[index - 2] < 334) {
          throw new Error(`${location} at ${time} ms: ON transitions must be at least 334 ms apart`);
        }
      }
    }
  }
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
