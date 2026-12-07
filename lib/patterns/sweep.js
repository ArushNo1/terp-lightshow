import { seatcode } from '../runtime/payloadV2.js';
import { pulse } from './grid.js';

export function sweep({ venue, stepMs, onMs, startMs }, { byColumn, reverse }) {
  if (!Number.isSafeInteger(startMs) || startMs < 0 ||
      !Number.isSafeInteger(stepMs) || stepMs < 1 ||
      !Number.isSafeInteger(onMs) || onMs < 1) {
    throw new RangeError('startMs must be nonnegative and stepMs and onMs must be positive integer milliseconds');
  }

  const seats = {};
  for (const [code, { rows, cols }] of Object.entries(venue.sections)) {
    if (!Number.isSafeInteger(rows) || rows < 1 || !Number.isSafeInteger(cols) || cols < 1) {
      throw new RangeError(`section ${code} must have positive integer grid dimensions`);
    }
    const steps = byColumn ? cols : rows;
    if (!Number.isSafeInteger(startMs + (steps - 1) * stepMs + onMs)) {
      throw new RangeError(`section ${code} sweep ends outside the safe integer range`);
    }

    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const index = byColumn ? col : row;
        const step = reverse ? steps - 1 - index : index;
        const on = startMs + step * stepMs;
        seats[seatcode(code, row, col)] = pulse(on, on + onMs);
      }
    }
  }
  return seats;
}
