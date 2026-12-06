// Offsets place each section's top-left seat on a shared grid, so rows sweep across sections together.
export function rowByRow({ venue, direction, stepMs, onMs, startMs }) {
  if (direction !== 'down' && direction !== 'up') {
    throw new RangeError('direction must be "down" or "up"');
  }
  if (!Number.isSafeInteger(stepMs) || stepMs < 0 || !Number.isSafeInteger(onMs) || onMs < 1 ||
      !Number.isSafeInteger(startMs) || startMs < 0) {
    throw new RangeError('stepMs and startMs must be nonnegative integers and onMs a positive integer');
  }

  const sections = Object.entries(venue?.sections ?? {});
  if (sections.length === 0) throw new RangeError('venue must have at least one section');
  let firstRow = Infinity;
  let lastRow = -Infinity;
  for (const [code, { rows, cols }] of sections) {
    const offset = venue.layout?.[code];
    if (!Number.isSafeInteger(rows) || rows < 1 || !Number.isSafeInteger(cols) || cols < 1) {
      throw new RangeError(`section ${code} must have positive integer grid dimensions`);
    }
    if (!Number.isSafeInteger(offset?.row) || !Number.isSafeInteger(offset?.col) ||
        !Number.isSafeInteger(offset.row + (rows - 1)) || !Number.isSafeInteger(offset.col + (cols - 1))) {
      throw new RangeError(`section ${code} must have a valid shared-grid offset`);
    }
    firstRow = Math.min(firstRow, offset.row);
    lastRow = Math.max(lastRow, offset.row + rows - 1);
  }
  if (!Number.isSafeInteger(startMs + (lastRow - firstRow) * stepMs + onMs)) {
    throw new RangeError('sweep must end at a safe integer time');
  }

  return Object.fromEntries(sections.map(([code, { rows, cols }]) => {
    const offset = venue.layout[code];
    const cells = {};
    for (let row = 0; row < rows; row += 1) {
      const globalRow = offset.row + row;
      const step = direction === 'down' ? globalRow - firstRow : lastRow - globalRow;
      const on = startMs + step * stepMs;
      for (let col = 0; col < cols; col += 1) cells[`${row},${col}`] = [on, on + onMs];
    }
    return [code, { rows, cols, cells }];
  }));
}
