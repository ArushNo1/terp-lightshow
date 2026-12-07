// One lit pulse as v2 events.
export const pulse = (on, off) => [{ time: on, action: 'on' }, { time: off, action: 'off' }];

// Patterns return a v2 seat map { [seatcode]: events }, keyed with seatcode() from lib/runtime/payloadV2.js.

// Shared-grid placement check used by patterns that cross section boundaries
// (ripple, snake). Returns the section's offset on the shared grid.
export function sharedGridOffset(venue, code) {
  const { rows, cols } = venue.sections[code];
  const offset = venue.layout?.[code];
  if (!Number.isSafeInteger(rows) || rows < 1 || !Number.isSafeInteger(cols) || cols < 1) {
    throw new RangeError(`section ${code} must have positive integer grid dimensions`);
  }
  if (!Number.isSafeInteger(offset?.row) || !Number.isSafeInteger(offset?.col) ||
      !Number.isSafeInteger(offset.row + (rows - 1)) || !Number.isSafeInteger(offset.col + (cols - 1))) {
    throw new RangeError(`section ${code} must have a valid shared-grid offset`);
  }
  return offset;
}
