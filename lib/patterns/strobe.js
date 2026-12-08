import { MIN_ON_GAP_MS } from '../compiler/check-payload.mjs';
import { seatcode } from '../runtime/seatcode.js';
import { pulse } from './grid.js';

// Every seat flashes together: one pulse each periodMs from startMs until durationMs has elapsed.
export function strobe({ venue, startMs, periodMs, onMs, durationMs }) {
  if (!Number.isSafeInteger(startMs) || startMs < 0 ||
      !Number.isSafeInteger(periodMs) || periodMs < MIN_ON_GAP_MS ||
      !Number.isSafeInteger(onMs) || onMs < 1 || onMs >= periodMs ||
      !Number.isSafeInteger(durationMs) || durationMs < 1) {
    throw new RangeError(`startMs must be nonnegative, periodMs at least ${MIN_ON_GAP_MS}, onMs from 1 to below periodMs, and durationMs positive integer milliseconds`);
  }
  const end = startMs + durationMs;
  if (!Number.isSafeInteger(end + onMs)) throw new RangeError('strobe ends outside the safe integer range');

  const events = [];
  for (let on = startMs; on < end; on += periodMs) {
    const off = Math.min(on + onMs, end);
    if (off > on) events.push(...pulse(on, off));
  }

  const seats = {};
  for (const [code, { rows, cols }] of Object.entries(venue.sections)) {
    if (!Number.isSafeInteger(rows) || rows < 1 || !Number.isSafeInteger(cols) || cols < 1) {
      throw new RangeError(`section ${code} must have positive integer grid dimensions`);
    }
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        seats[seatcode(code, row, col)] = events.map(event => ({ ...event }));
      }
    }
  }
  return seats;
}
