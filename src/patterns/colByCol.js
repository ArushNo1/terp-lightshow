// Offsets place each section's top-left seat on a shared grid, so columns sweep across sections together.
const DIRECTIONS = ['right', 'left'];

export function colByCol({ venue, direction, stepMs, onMs, startMs }) {
  if (!DIRECTIONS.includes(direction)) {
    throw new RangeError('direction must be "right" or "left"');
  }
  if (!Number.isSafeInteger(stepMs) || stepMs < 0 || !Number.isSafeInteger(onMs) || onMs < 1) {
    throw new RangeError('stepMs must be a nonnegative integer and onMs a positive integer');
  }
  if (!Number.isSafeInteger(startMs) || startMs < 0) {
    throw new RangeError('startMs must be a nonnegative integer');
  }

  const sections = Object.entries(venue?.sections ?? {});
  if (sections.length === 0) {
    throw new RangeError('venue must have at least one section');
  }
  for (const [code, { rows, cols }] of sections) {
    const offset = venue.layout?.[code];
    if (!Number.isSafeInteger(rows) || rows < 1 || !Number.isSafeInteger(cols) || cols < 1) {
      throw new RangeError(`section ${code} must have positive integer grid dimensions`);
    }
    if (!Number.isSafeInteger(offset?.row) || !Number.isSafeInteger(offset?.col) ||
        !Number.isSafeInteger(offset.row + (rows - 1)) || !Number.isSafeInteger(offset.col + (cols - 1))) {
      throw new RangeError(`section ${code} must have a valid shared-grid offset`);
    }
  }

  const firstCol = Math.min(...sections.map(([code]) => venue.layout[code].col));
  const lastCol = Math.max(...sections.map(([code, { cols }]) => venue.layout[code].col + cols - 1));
  if (!Number.isSafeInteger(startMs + (lastCol - firstCol) * stepMs + onMs)) {
    throw new RangeError('sweep end time must be a safe integer');
  }

  return Object.fromEntries(sections.map(([code, { rows, cols }]) => {
    const offset = venue.layout[code];
    const cells = {};
    for (let col = 0; col < cols; col += 1) {
      const globalCol = offset.col + col;
      const step = direction === 'right' ? globalCol - firstCol : lastCol - globalCol;
      const on = startMs + step * stepMs;
      for (let row = 0; row < rows; row += 1) {
        cells[`${row},${col}`] = [on, on + onMs];
      }
    }
    return [code, { rows, cols, cells }];
  }));
}
