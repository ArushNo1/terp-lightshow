/** Map a normalized rectangle tap to a zero-based seat. See docs/seat-model.md. */
export function tapToSeat(section, x, y) {
  if (!section || !Number.isSafeInteger(section.rows) || section.rows < 1 ||
      !Number.isSafeInteger(section.cols) || section.cols < 1) {
    throw new TypeError('section.rows and section.cols must be positive safe integers');
  }
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) {
    throw new RangeError('x and y must be finite numbers in [0, 1]');
  }
  return {
    row: Math.max(0, Math.min(section.rows - 1, Math.floor(y * section.rows))),
    col: Math.max(0, Math.min(section.cols - 1, Math.floor(x * section.cols))),
  };
}
