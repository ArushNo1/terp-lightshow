import { seatcode } from '../runtime/seatcode.js';
import { pulse, sharedGridOffset } from './grid.js';

export const MAX_FRAMES = 200;

// Flipbook: `frames` are ASCII pictures of the shared layout grid ('#' lit, '.' dark), each shown
// for frameMs. A cell lit for consecutive frames becomes one pulse; each loop emits its own runs
// (the compiler's mergePulses joins touching pulses and bridges gaps under 334 ms).
export function frames({ venue, startMs, frameMs, loops = 1, frames: pictures }) {
  if (!Number.isSafeInteger(startMs) || startMs < 0 ||
      !Number.isSafeInteger(frameMs) || frameMs < 1 ||
      !Number.isSafeInteger(loops) || loops < 1) {
    throw new RangeError('startMs must be nonnegative and frameMs and loops positive integers');
  }
  if (!Array.isArray(pictures) || pictures.length < 1 || pictures.length > MAX_FRAMES) {
    throw new RangeError(`frames must be an array of 1 to ${MAX_FRAMES} frames`);
  }
  const loopMs = pictures.length * frameMs;
  if (!Number.isSafeInteger(loopMs) || !Number.isSafeInteger(startMs + loops * loopMs)) {
    throw new RangeError('frames end outside the safe integer range');
  }

  // Participating sections on the shared grid.
  const codes = Object.keys(venue.sections);
  if (!venue.layout && codes.length !== 1) throw new RangeError('frames needs a layout when the show has more than one section');
  const placed = codes.map(code => {
    const { rows, cols } = venue.sections[code];
    const offset = venue.layout ? sharedGridOffset(venue, code) : { row: 0, col: 0 };
    if (offset.row < 0 || offset.col < 0) throw new RangeError(`section ${code} must have a nonnegative shared-grid offset`);
    return { code, rows, cols, offset };
  });
  const gridRows = Math.max(...placed.map(({ offset, rows }) => offset.row + rows));
  const gridCols = Math.max(...placed.map(({ offset, cols }) => offset.col + cols));

  const owner = new Map();
  for (const { code, rows, cols, offset } of placed) {
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const key = `${offset.row + row},${offset.col + col}`;
        if (owner.has(key)) throw new RangeError(`section ${code} overlaps another section at shared-grid cell ${key}`);
        owner.set(key, seatcode(code, row, col));
      }
    }
  }

  pictures.forEach((picture, index) => {
    const label = `frame ${index + 1}`;
    if (!Array.isArray(picture) || picture.length !== gridRows) {
      throw new RangeError(`${label} must have ${gridRows} rows`);
    }
    picture.forEach((line, row) => {
      if (typeof line !== 'string' || line.length !== gridCols) {
        throw new RangeError(`${label} row ${row + 1} must be a string of ${gridCols} characters`);
      }
      for (let col = 0; col < line.length; col += 1) {
        if (line[col] !== '#' && line[col] !== '.') {
          throw new RangeError(`${label} row ${row + 1} column ${col + 1} must be "#" or "."`);
        }
        if (line[col] === '#' && !owner.has(`${row},${col}`)) {
          throw new RangeError(`${label} lights row ${row + 1} column ${col + 1}, which is outside every section`);
        }
      }
    });
  });

  const seats = {};
  for (const [key, code] of owner) {
    const [row, col] = key.split(',').map(Number);
    const events = [];
    for (let loop = 0; loop < loops; loop += 1) {
      let runStart = -1;
      for (let i = 0; i <= pictures.length; i += 1) {
        const lit = i < pictures.length && pictures[i][row][col] === '#';
        if (lit && runStart < 0) runStart = i;
        if (!lit && runStart >= 0) {
          events.push(...pulse(startMs + (loop * pictures.length + runStart) * frameMs,
                               startMs + (loop * pictures.length + i) * frameMs));
          runStart = -1;
        }
      }
    }
    if (events.length) seats[code] = events;
  }
  return seats;
}
