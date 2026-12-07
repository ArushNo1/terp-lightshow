/**
 * The one module that builds and parses seatcodes (`<section>-<row>-<col>`, zero-based row and col).
 * The compiler, patterns, validator, simulator and phone import it; nothing else formats seat keys.
 * `venue` below is anything with a `sections` map of `{ rows, cols }`: `shows/venue.json` or a payload.
 * See the "Seat model" and "Show payload" sections of docs/DESIGN.md.
 */
import { tapToSeat } from './seat.js';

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

/** Every seatcode of `venue`, in section key order, then row-major. */
export function seatcodes(venue) {
  const codes = [];
  for (const [section, { rows, cols }] of Object.entries(venue.sections)) {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) codes.push(seatcode(section, row, col));
    }
  }
  return codes;
}

/** The seatcode for a normalized tap (x, y in [0, 1]) on section `section` of `venue`, via tapToSeat. */
export function tapToSeatcode(venue, section, x, y) {
  if (!Object.hasOwn(venue.sections, section)) throw new RangeError(`unknown section ${JSON.stringify(section)}`);
  const { row, col } = tapToSeat(venue.sections[section], x, y);
  return seatcode(section, row, col);
}
