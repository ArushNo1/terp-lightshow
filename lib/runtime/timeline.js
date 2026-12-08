import { parseSeatcode, seatcode } from './seatcode.js';

const assertV2 = payload => {
  if (payload?.version !== 2 || !payload.seats || typeof payload.seats !== 'object') throw new Error('Payload must be version 2.');
};

/**
 * Where a phone's events come from (#83). `seat` is a seatcode string, `{ section, row, col }`,
 * `{ section }` (a section but no seat), or null/undefined (no section).
 * Returns `{ events, source }`:
 * - `'seat'`: the seat is a cell of a section in the payload; its events, or `[]` when the payload
 *   leaves that cell dark (a missing seat stays OFF; fallbacks never override a pattern's darkness);
 * - `'section'`: a section in the payload but no usable seat (none given, or outside the grid);
 *   the section's `fallback`;
 * - `'default'`: no section, a section this show does not include, or a section without a
 *   `fallback`; the payload's global `fallback`;
 * - `'none'`: no fallback applies; events are `[]`. The phone can show a clear
 *   "not in a seated section" state here.
 * Throws only when `payload` is not a v2 show payload.
 */
export function resolveTimeline(payload, seat) {
  assertV2(payload);
  let section;
  let row;
  let col;
  if (typeof seat === 'string') {
    try {
      ({ section, row, col } = parseSeatcode(seat));
    } catch {
      section = undefined;
    }
  } else if (seat && typeof seat === 'object') {
    ({ section, row, col } = seat);
  }

  const sections = payload.sections ?? {};
  if (typeof section === 'string' && Object.hasOwn(sections, section)) {
    const grid = sections[section];
    if (Number.isSafeInteger(row) && Number.isSafeInteger(col) && row >= 0 && col >= 0 && row < grid.rows && col < grid.cols) {
      const code = seatcode(section, row, col);
      return { events: Object.hasOwn(payload.seats, code) ? payload.seats[code] : [], source: 'seat' };
    }
    if (grid.fallback) return { events: grid.fallback, source: 'section' };
  }
  if (payload.fallback) return { events: payload.fallback, source: 'default' };
  return { events: [], source: 'none' };
}

/**
 * The one place the phone, simulator and playback read a phone's events out of a payload.
 * `seat` is as in `resolveTimeline`. Returns the seat's ordered `{ time, action }` events; the
 * section fallback or global default only when the seat lookup fails (#83); else `[]` (OFF).
 * Throws only when `payload` is not a v2 show payload.
 */
export function getTimeline(payload, seat) {
  return resolveTimeline(payload, seat).events;
}
