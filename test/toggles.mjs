import assert from 'node:assert/strict';
import { parseSeatcode } from '../src/lib/payloadV2.js';

/**
 * Convert a v2 `{ sections, seats }` body back to the old per-section toggle form,
 * `{ [section]: { rows, cols, cells: { 'row,col': [on, off, ...] } } }`, checking alternation.
 */
export function toToggles({ sections, seats }) {
  const result = Object.fromEntries(Object.entries(sections).map(([code, { rows, cols }]) =>
    [code, { rows, cols, cells: {} }]));
  for (const [code, events] of Object.entries(seats)) {
    const { section, row, col } = parseSeatcode(code);
    events.forEach(({ action }, index) => assert.equal(action, index % 2 === 0 ? 'on' : 'off'));
    result[section].cells[`${row},${col}`] = events.map(({ time }) => time);
  }
  return result;
}

/** Wrap generator output in a v2 payload using the sample show's header. */
export function asPayload(body) {
  return {
    version: 2, showId: 'sample-show',
    startUtc: '2026-01-01T00:00:00.000Z', endUtc: '2026-01-01T01:00:00.000Z',
    ...body,
  };
}

// Shared venue for the equivalence tests: two sections offset on the shared grid.
export const TWO_SECTIONS = {
  sections: { A: { rows: 2, cols: 3 }, B: { rows: 3, cols: 2 } },
  layout: { A: { row: 0, col: 0 }, B: { row: 1, col: 3 } },
};
