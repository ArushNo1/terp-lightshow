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

/**
 * The grid is the audience view: what someone facing the section from the field sees, row 0 the
 * back (highest) row and col 0 on the viewer's left, so a frame drawn upright reads upright in the
 * stands. A fan in the section faces the other way, so their own view (row 0 the front row, col 0
 * on their left) is the grid turned 180 degrees. Maps one to the other; it is its own inverse.
 */
export function fanView(section, row, col) {
  return { row: section.rows - 1 - row, col: section.cols - 1 - col };
}
