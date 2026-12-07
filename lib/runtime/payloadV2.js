/** Payload v2 helpers: seatcodes. See the "Show payload" section of docs/DESIGN.md. */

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
