import { eventsFromToggles, seatcode } from '../lib/payloadV2.js';

// Offsets place each section's top-left seat on a shared grid.
export function ripple({ venue, originSection, originRow, originCol, speed, ringWidth, startMs, durationMs }) {
  if (![speed, ringWidth].every(value => Number.isFinite(value) && value > 0)) {
    throw new RangeError('speed and ringWidth must be finite positive numbers');
  }
  const endMs = startMs + durationMs;
  if (!Number.isSafeInteger(startMs) || startMs < 0 ||
      !Number.isSafeInteger(durationMs) || durationMs < 1 || !Number.isSafeInteger(endMs)) {
    throw new RangeError('startMs and durationMs must describe a nonnegative integer time window');
  }

  const origin = Object.hasOwn(venue.sections, originSection) && venue.sections[originSection];
  if (!origin || !Number.isSafeInteger(originRow) || !Number.isSafeInteger(originCol) ||
      originRow < 0 || originRow >= origin.rows || originCol < 0 || originCol >= origin.cols) {
    throw new RangeError('origin must be a seat in the venue');
  }

  const sections = Object.entries(venue.sections);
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

  const originOffset = venue.layout[originSection];
  const globalOriginRow = originOffset.row + originRow;
  const globalOriginCol = originOffset.col + originCol;

  // v2 `{ sections, seats }` body; seats the ring never reaches get no events.
  const seats = {};
  for (const [code, { rows, cols }] of sections) {
    const offset = venue.layout[code];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const distance = Math.hypot(offset.row + row - globalOriginRow, offset.col + col - globalOriginCol);
        const onDelay = Math.ceil(distance / speed);
        if (onDelay >= durationMs) continue;

        const offDelay = Math.min(durationMs, Math.max(onDelay + 1, Math.ceil((distance + ringWidth) / speed)));
        seats[seatcode(code, row, col)] = eventsFromToggles([startMs + onDelay, startMs + offDelay]);
      }
    }
  }
  return { sections: Object.fromEntries(sections.map(([code, { rows, cols }]) => [code, { rows, cols }])), seats };
}
