/** Payload v2 helpers: seatcodes and v1 to v2 conversion. See docs/payload-schema.md. */

const SEATCODE = /^(.+)-(0|[1-9][0-9]*)-(0|[1-9][0-9]*)$/;

/** Build a `<section>-<row>-<col>` seatcode from a section code and zero-based row and col. */
export function seatcode(section, row, col) {
  if (typeof section !== 'string' || section.length === 0) {
    throw new TypeError('section must be a nonempty string');
  }
  if (!Number.isSafeInteger(row) || row < 0 || !Number.isSafeInteger(col) || col < 0) {
    throw new RangeError('row and col must be nonnegative safe integers');
  }
  return `${section}-${row}-${col}`;
}

/**
 * Split a seatcode into `{ section, row, col }`. Parsed from the right: the last two
 * dash-separated parts are row and col, so the section code may itself contain a dash.
 */
export function parseSeatcode(code) {
  const match = typeof code === 'string' ? SEATCODE.exec(code) : null;
  if (!match) {
    throw new SyntaxError(`invalid seatcode: ${JSON.stringify(code)} (expected <section>-<row>-<col>)`);
  }
  return { section: match[1], row: Number(match[2]), col: Number(match[3]) };
}

/** Turn alternating toggle times `[on, off, on, off, ...]` into explicit `{ time, action }` events. */
export function eventsFromToggles(times) {
  return times.map((time, index) => ({ time, action: index % 2 === 0 ? 'on' : 'off' }));
}

/**
 * Convert a valid v1 payload (cells with implied ON/OFF alternation) to v2 explicit
 * per-seat event lists. Empty v1 timelines are dropped: a missing seat stays OFF in both.
 */
export function v1ToV2(payload) {
  if (!payload || payload.version !== 1) {
    throw new TypeError('v1ToV2 expects a version 1 payload');
  }
  const sections = {};
  const seats = {};
  for (const [code, { rows, cols, cells }] of Object.entries(payload.sections)) {
    sections[code] = { rows, cols };
    for (const [cell, timeline] of Object.entries(cells)) {
      if (timeline.length === 0) continue;
      const [row, col] = cell.split(',').map(Number);
      seats[seatcode(code, row, col)] = eventsFromToggles(timeline);
    }
  }
  return {
    version: 2,
    showId: payload.showId,
    startUtc: payload.startUtc,
    endUtc: payload.endUtc,
    sections,
    seats,
  };
}
