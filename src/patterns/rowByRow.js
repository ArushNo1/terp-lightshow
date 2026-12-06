export function rowByRow({ venue, direction, stepMs, onMs, startMs }) {
  if (direction !== 'down' && direction !== 'up') {
    throw new RangeError('direction must be down or up');
  }
  if (!Number.isSafeInteger(startMs) || startMs < 0 ||
      !Number.isSafeInteger(stepMs) || stepMs < 1 ||
      !Number.isSafeInteger(onMs) || onMs < 1) {
    throw new RangeError('startMs must be nonnegative and stepMs and onMs must be positive integer milliseconds');
  }

  return Object.fromEntries(Object.entries(venue.sections).map(([code, { rows, cols }]) => {
    if (!Number.isSafeInteger(rows) || rows < 1 || !Number.isSafeInteger(cols) || cols < 1) {
      throw new RangeError(`section ${code} must have positive integer grid dimensions`);
    }
    if (!Number.isSafeInteger(startMs + (rows - 1) * stepMs + onMs)) {
      throw new RangeError(`section ${code} sweep ends outside the safe integer range`);
    }

    const cells = {};
    for (let row = 0; row < rows; row += 1) {
      const step = direction === 'up' ? rows - 1 - row : row;
      const on = startMs + step * stepMs;
      for (let col = 0; col < cols; col += 1) {
        cells[`${row},${col}`] = [on, on + onMs];
      }
    }
    return [code, { rows, cols, cells }];
  }));
}
