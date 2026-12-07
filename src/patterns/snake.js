import { eventsFromToggles, seatcode } from '../lib/payloadV2.js';

// Snake pattern: a lit segment walks one seat per step along a path through the
// shared grid used by ripple.js, so it crosses section boundaries.
export const MIN_ON_GAP_MS = 334;
const PATHS = new Set(['serpentine', 'row-major']);

// Every seat in the venue, ordered along the path on the shared grid.
// Serpentine runs even shared-grid rows left to right and odd rows right to left.
export function snakePath(venue, path = 'serpentine') {
  if (!PATHS.has(path)) throw new RangeError('path must be "serpentine" or "row-major"');

  const seats = [];
  const taken = new Set();
  for (const [code, { rows, cols }] of Object.entries(venue.sections)) {
    const offset = venue.layout?.[code];
    if (!Number.isSafeInteger(rows) || rows < 1 || !Number.isSafeInteger(cols) || cols < 1) {
      throw new RangeError(`section ${code} must have positive integer grid dimensions`);
    }
    if (!Number.isSafeInteger(offset?.row) || !Number.isSafeInteger(offset?.col) ||
        !Number.isSafeInteger(offset.row + (rows - 1)) || !Number.isSafeInteger(offset.col + (cols - 1))) {
      throw new RangeError(`section ${code} must have a valid shared-grid offset`);
    }
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const globalRow = offset.row + row, globalCol = offset.col + col;
        const key = `${globalRow},${globalCol}`;
        if (taken.has(key)) throw new RangeError(`section ${code} overlaps another section at shared-grid cell ${key}`);
        taken.add(key);
        seats.push({ section: code, row, col, globalRow, globalCol });
      }
    }
  }

  return seats.sort((a, b) => {
    if (a.globalRow !== b.globalRow) return a.globalRow - b.globalRow;
    const reversed = path === 'serpentine' && a.globalRow % 2 !== 0;
    return reversed ? b.globalCol - a.globalCol : a.globalCol - b.globalCol;
  });
}

export function snake({ venue, startMs, durationMs, length, stepMs, path = 'serpentine', loops = 1 }) {
  const endMs = startMs + durationMs;
  if (!Number.isSafeInteger(startMs) || startMs < 0 ||
      !Number.isSafeInteger(durationMs) || durationMs < 1 || !Number.isSafeInteger(endMs)) {
    throw new RangeError('startMs and durationMs must describe a nonnegative integer time window');
  }
  if (![length, stepMs, loops].every(value => Number.isSafeInteger(value) && value >= 1)) {
    throw new RangeError('length, stepMs and loops must be positive integers');
  }

  const order = snakePath(venue, path);
  const periodMs = order.length * stepMs;
  const onMs = length * stepMs;
  const sections = Object.fromEntries(Object.entries(venue.sections).map(([code, { rows, cols }]) => [code, { rows, cols }]));
  const seats = {};

  order.forEach((seat, index) => {
    const timeline = [];
    for (let loop = 0; loop < loops; loop += 1) {
      const on = startMs + loop * periodMs + index * stepMs;
      if (on >= endMs) break;
      const off = Math.min(on + onMs, endMs);
      // A later pass that starts while the seat is still lit extends the same pulse.
      if (timeline.length && on <= timeline[timeline.length - 1]) {
        timeline[timeline.length - 1] = off;
        continue;
      }
      if (timeline.length && on - timeline[timeline.length - 2] < MIN_ON_GAP_MS) {
        throw new RangeError(
          `snake revisits ${seat.section} ${seat.row},${seat.col} ${on - timeline[timeline.length - 2]} ms after its last ON; ` +
          `each pass takes ${periodMs} ms (${order.length} seats x ${stepMs} ms) and ON transitions must be at least ${MIN_ON_GAP_MS} ms apart`);
      }
      timeline.push(on, off);
    }
    if (timeline.length) seats[seatcode(seat.section, seat.row, seat.col)] = eventsFromToggles(timeline);
  });

  // v2 `{ sections, seats }` body, seats listed in path order.
  return { sections, seats };
}
