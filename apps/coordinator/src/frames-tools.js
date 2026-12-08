// Pure drawing tools for the frames paint editor: a 3x5 pixel font, frame transforms, motion
// generation and an undo history. No React; test/frames-tools.test.mjs runs them. Every function
// returns frames of exactly the grid size with gap cells (grid.owner === null) dark, which is what
// the compiler requires.
export const MAX_FRAMES = 200;
export const GLYPH_ROWS = 5;
export const GLYPH_COLS = 3;

const G = (...rows) => rows;
const FONT = {
  A: G(".#.", "#.#", "###", "#.#", "#.#"),
  B: G("##.", "#.#", "##.", "#.#", "##."),
  C: G(".##", "#..", "#..", "#..", ".##"),
  D: G("##.", "#.#", "#.#", "#.#", "##."),
  E: G("###", "#..", "##.", "#..", "###"),
  F: G("###", "#..", "##.", "#..", "#.."),
  G: G(".##", "#..", "#.#", "#.#", ".##"),
  H: G("#.#", "#.#", "###", "#.#", "#.#"),
  I: G("###", ".#.", ".#.", ".#.", "###"),
  J: G("..#", "..#", "..#", "#.#", ".#."),
  K: G("#.#", "#.#", "##.", "#.#", "#.#"),
  L: G("#..", "#..", "#..", "#..", "###"),
  M: G("#.#", "###", "###", "#.#", "#.#"),
  N: G("##.", "#.#", "#.#", "#.#", "#.#"),
  O: G(".#.", "#.#", "#.#", "#.#", ".#."),
  P: G("##.", "#.#", "##.", "#..", "#.."),
  Q: G(".#.", "#.#", "#.#", "###", ".##"),
  R: G("##.", "#.#", "##.", "#.#", "#.#"),
  S: G(".##", "#..", ".#.", "..#", "##."),
  T: G("###", ".#.", ".#.", ".#.", ".#."),
  U: G("#.#", "#.#", "#.#", "#.#", "###"),
  V: G("#.#", "#.#", "#.#", "#.#", ".#."),
  W: G("#.#", "#.#", "###", "###", "#.#"),
  X: G("#.#", "#.#", ".#.", "#.#", "#.#"),
  Y: G("#.#", "#.#", ".#.", ".#.", ".#."),
  Z: G("###", "..#", ".#.", "#..", "###"),
  0: G("###", "#.#", "#.#", "#.#", "###"),
  1: G(".#.", "##.", ".#.", ".#.", "###"),
  2: G("##.", "..#", ".#.", "#..", "###"),
  3: G("##.", "..#", ".#.", "..#", "##."),
  4: G("#.#", "#.#", "###", "..#", "..#"),
  5: G("###", "#..", "##.", "..#", "##."),
  6: G(".##", "#..", "###", "#.#", "###"),
  7: G("###", "..#", ".#.", ".#.", ".#."),
  8: G("###", "#.#", "###", "#.#", "###"),
  9: G("###", "#.#", "###", "..#", "##."),
  " ": G("...", "...", "...", "...", "..."),
  "!": G(".#.", ".#.", ".#.", "...", ".#."),
  ".": G("...", "...", "...", "...", ".#."),
  "-": G("...", "...", "###", "...", "..."),
  "?": G("##.", "..#", ".#.", "...", ".#."),
  "'": G(".#.", ".#.", "...", "...", "..."),
};

/** The characters the font can draw, for display ("A-Z 0-9 space ! . - ? '"). */
export const FONT_CHARS = Object.keys(FONT).join("");
export const FONT_HELP = "A-Z, 0-9, space, ! . - ? '";

/** The text as a bitmap: 5 strings of '#'/'.', glyphs 3 wide with one blank column between them. */
export function renderText(text) {
  const chars = [...String(text).toUpperCase()];
  const bad = chars.filter((ch) => !FONT[ch]);
  if (bad.length) {
    throw new RangeError(`Unsupported character ${[...new Set(bad)].map((ch) => `"${ch}"`).join(", ")}. Allowed: ${FONT_HELP}`);
  }
  return Array.from({ length: GLYPH_ROWS }, (_, r) => chars.map((ch) => FONT[ch][r]).join("."));
}

/** Frame whose cell (r, c) is `pick(r, c)` ('#' or falsy), with gap cells forced dark. */
function build(grid, pick) {
  return Array.from({ length: grid.rows }, (_, r) =>
    Array.from({ length: grid.cols }, (_, c) => (grid.owner(r, c) && pick(r, c) === "#" ? "#" : ".")).join(""),
  );
}

/** Frame with the 5-row bitmap placed with its top-left at (top, left); parts outside the grid are clipped. */
const place = (bitmap, grid, top, left) => build(grid, (r, c) => bitmap[r - top]?.[c - left]);

/**
 * Frames that show `text`. "scroll" (default): enters at the right edge and moves left one column
 * per frame until it is gone, bitmapWidth + grid.cols frames. "static": one centred frame.
 */
export function textFrames(text, grid, { mode = "scroll" } = {}) {
  if (!String(text).length) throw new RangeError("Type some text first");
  if (grid.rows < GLYPH_ROWS) throw new RangeError(`Text needs at least ${GLYPH_ROWS} rows; this layout has ${grid.rows}`);
  const bitmap = renderText(text);
  const width = bitmap[0].length;
  const top = Math.floor((grid.rows - GLYPH_ROWS) / 2);
  if (mode === "static") {
    if (width > grid.cols) throw new RangeError(`Text is ${width} columns wide but the grid has ${grid.cols}; use scroll`);
    return [place(bitmap, grid, top, Math.floor((grid.cols - width) / 2))];
  }
  if (mode !== "scroll") throw new RangeError(`Unknown text mode "${mode}"`);
  return Array.from({ length: width + grid.cols }, (_, k) => place(bitmap, grid, top, grid.cols - 1 - k));
}

const mod = (n, m) => ((n % m) + m) % m;

/** Frame moved dr rows down and dc columns right. wrap: around the shared grid; otherwise cells pushed off are lost. */
export function shift(frame, grid, dr, dc, { wrap = false } = {}) {
  return build(grid, (r, c) => {
    const sr = r - dr;
    const sc = c - dc;
    if (wrap) return frame[mod(sr, grid.rows)]?.[mod(sc, grid.cols)];
    return sr < 0 || sc < 0 || sr >= grid.rows || sc >= grid.cols ? "." : frame[sr]?.[sc];
  });
}

export const flipH = (frame, grid) => build(grid, (r, c) => frame[r]?.[grid.cols - 1 - c]);
export const flipV = (frame, grid) => build(grid, (r, c) => frame[grid.rows - 1 - r]?.[c]);

const DIRECTIONS = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] };

/** Default step count: one full pass over the grid in that direction. */
export const defaultSteps = (direction, grid) => (direction === "up" || direction === "down" ? grid.rows : grid.cols);

/** `steps` frames; frame k is the source shifted k + 1 cells in `direction`. */
export function motionFrames(frame, grid, { direction, steps, wrap = false } = {}) {
  const delta = DIRECTIONS[direction];
  if (!delta) throw new RangeError(`Direction must be one of ${Object.keys(DIRECTIONS).join(", ")}`);
  const count = steps ?? defaultSteps(direction, grid);
  if (!Number.isInteger(count) || count < 1) throw new RangeError("Steps must be a whole number of at least 1");
  return Array.from({ length: count }, (_, k) => shift(frame, grid, delta[0] * (k + 1), delta[1] * (k + 1), { wrap }));
}

/** `fn` applied to the frame at `index` (scope "one") or to every frame (scope "all"). */
export const applyTo = (frames, index, scope, fn) => frames.map((f, i) => (scope === "all" || i === index ? fn(f) : f));


// Undo history over whole frame lists. Frame lists are replaced, never mutated, so entries are shared.
export const HISTORY_CAP = 100;

export const sameFrames = (a, b) =>
  a === b || (a.length === b.length && a.every((f, i) => f === b[i] || (f.length === b[i].length && f.every((line, r) => line === b[i][r]))));

export const createHistory = (initial) => ({ past: [], present: initial, future: [] });
export function push(history, frames) {
  if (sameFrames(history.present, frames)) return history;
  return { past: [...history.past, history.present].slice(-HISTORY_CAP), present: frames, future: [] };
}
export const canUndo = (history) => history.past.length > 0;
export const canRedo = (history) => history.future.length > 0;
export const undo = (history) =>
  canUndo(history)
    ? { past: history.past.slice(0, -1), present: history.past.at(-1), future: [history.present, ...history.future] }
    : history;
export const redo = (history) =>
  canRedo(history)
    ? { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1) }
    : history;
