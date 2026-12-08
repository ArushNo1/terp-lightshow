// Pure helpers for the frames paint editor: the shared grid, frame operations and the cells the
// compiler bridges under the 334 ms rule. No React; test/frames-editor-model.test.mjs runs them.
import { MIN_ON_GAP_MS } from "../../../lib/compiler/check-payload.mjs";
import { frames as generateFrames } from "../../../lib/patterns/frames.js";
import { sharedGridOffset } from "../../../lib/patterns/grid.js";
import { seatcode } from "../../../lib/runtime/seatcode.js";

/** The shared layout grid as lib/patterns/frames.js computes it. `owner(r, c)` is the seat's section cell or null for a gap. */
export function sharedGrid({ sections = {}, layout } = {}) {
  const owners = new Map();
  let rows = 0;
  let cols = 0;
  for (const [section, grid] of Object.entries(sections)) {
    const offset = layout ? sharedGridOffset({ sections, layout }, section) : { row: 0, col: 0 };
    rows = Math.max(rows, offset.row + grid.rows);
    cols = Math.max(cols, offset.col + grid.cols);
    for (let row = 0; row < grid.rows; row += 1) {
      for (let col = 0; col < grid.cols; col += 1) {
        const key = `${offset.row + row},${offset.col + col}`;
        if (!owners.has(key)) owners.set(key, { section, row, col });
      }
    }
  }
  return { rows, cols, owner: (r, c) => owners.get(`${r},${c}`) ?? null };
}

export const blankFrame = ({ rows, cols }) => Array.from({ length: rows }, () => ".".repeat(cols));

/** A new frame with cell (r, c) lit or dark. */
export function setCell(frame, r, c, lit) {
  if (frame[r]?.[c] === undefined || (frame[r][c] === "#") === lit) return frame;
  return frame.map((line, i) => (i === r ? line.slice(0, c) + (lit ? "#" : ".") + line.slice(c + 1) : line));
}

export const isLit = (frame, r, c) => frame[r]?.[c] === "#";

const without = (list, index) => list.filter((_, i) => i !== index);

/** Operations on a frame list. Each returns `{ frames, index }`: the new list and the frame to select. */
export const framesOps = {
  add: (list, index, grid) => ({ frames: list.toSpliced(index + 1, 0, blankFrame(grid)), index: index + 1 }),
  duplicate: (list, index) => ({ frames: list.toSpliced(index + 1, 0, [...list[index]]), index: index + 1 }),
  remove: (list, index) =>
    list.length <= 1 ? { frames: list, index } : { frames: without(list, index), index: Math.min(index, list.length - 2) },
  move: (list, index, delta) => {
    const to = index + delta;
    if (to < 0 || to >= list.length) return { frames: list, index };
    const next = [...list];
    [next[index], next[to]] = [next[to], next[index]];
    return { frames: next, index: to };
  },
  clear: (list, index, grid) => ({ frames: list.map((f, i) => (i === index ? blankFrame(grid) : f)), index }),
  // Only seats inside a section flip; gap cells stay dark.
  invert: (list, index, grid) => ({
    frames: list.map((frame, i) =>
      i !== index
        ? frame
        : frame.map((line, r) =>
            [...line].map((ch, c) => (grid.owner(r, c) ? (ch === "#" ? "." : "#") : ".")).join(""),
          ),
    ),
    index,
  }),
};

/**
 * Cells the compiler keeps lit instead of blinking: a pulse that starts after the previous merged
 * pulse went off but under MIN_ON_GAP_MS after it came on (see mergePulses). Keyed by the frame in
 * which that ON occurs; cells are "r,c" on the shared grid.
 */
export function bridgedCells(step, session) {
  const result = { frames: new Map() };
  try {
    const { frameMs, loops, frames: pictures } = step.params;
    const seats = generateFrames({
      venue: { sections: session.sections, layout: session.layout },
      startMs: step.offsetMs,
      frameMs,
      loops,
      frames: pictures,
    });
    const grid = sharedGrid(session);
    const cellOf = new Map();
    for (let r = 0; r < grid.rows; r += 1) {
      for (let c = 0; c < grid.cols; c += 1) {
        const o = grid.owner(r, c);
        if (o) cellOf.set(seatcode(o.section, o.row, o.col), `${r},${c}`);
      }
    }
    for (const [code, events] of Object.entries(seats)) {
      const pulses = [];
      for (let i = 0; i + 1 < events.length; i += 2) pulses.push([events[i].time, events[i + 1].time]);
      pulses.sort((a, b) => a[0] - b[0]);
      let last;
      for (const [on, off] of pulses) {
        if (last && on <= last[1]) last[1] = Math.max(last[1], off);
        else if (last && on - last[0] < MIN_ON_GAP_MS) {
          const index = Math.floor((on - step.offsetMs) / frameMs) % pictures.length;
          if (!result.frames.has(index)) result.frames.set(index, new Set());
          result.frames.get(index).add(cellOf.get(code));
          last[1] = Math.max(last[1], off);
        } else {
          last = [on, off];
        }
      }
    }
  } catch {
    return { frames: new Map() };
  }
  return result;
}
