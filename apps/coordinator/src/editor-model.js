// Pure helpers for the ShowEditor timeline and step list: drag snapping, step summaries and which
// steps are expanded. No React; test/coordinator-timeline.test.mjs runs them in Node.

/** Offset after a drag or key move: snapped to 100 ms (10 ms with `fine`), never below 0. */
export function snapOffset(ms, fine = false) {
  const grid = fine ? 10 : 100;
  return Math.max(0, Math.round(ms / grid) * grid);
}

const sec = (ms) => (ms / 1000).toFixed(1);
/** One-line summary of a collapsed step, e.g. "Step 2 · Ripple · starts 3.5 s · lasts 4.0 s". */
export const stepSummary = (index, name, offsetMs, spanMs) =>
  `Step ${index + 1} · ${name} · starts ${sec(offsetMs)} s · lasts ${sec(spanMs)} s`;

// View state: which step is selected and which are expanded (indices into the step list).
/** All expanded for 1-2 steps, otherwise only the selected one. */
export const initialView = (count, selected = 0) => ({
  selected,
  expanded: count <= 2 ? Array.from({ length: count }, (_, i) => i) : [selected],
});
const withOpen = (expanded, i) => (expanded.includes(i) ? expanded : [...expanded, i]);
export const viewSelect = (view, i) => ({ selected: i, expanded: withOpen(view.expanded, i) });
export const viewToggle = (view, i) => ({
  ...view,
  expanded: view.expanded.includes(i) ? view.expanded.filter((e) => e !== i) : [...view.expanded, i],
});
/** A step was appended at `count - 1`: select and expand it. */
export const viewAfterAdd = (view, count) => viewSelect(view, count - 1);
/** Step `index` was removed (`count` steps remain). */
export function viewAfterRemove(view, index, count) {
  const shift = (i) => (i > index ? i - 1 : i);
  const selected = Math.min(count - 1, view.selected === index ? Math.max(0, index - 1) : shift(view.selected));
  return { selected, expanded: withOpen(view.expanded.filter((i) => i !== index).map(shift), selected) };
}
/** Steps `index` and `index + delta` swapped places. */
export function viewAfterMove(view, index, delta) {
  const swap = (i) => (i === index ? index + delta : i === index + delta ? index : i);
  return { selected: swap(view.selected), expanded: view.expanded.map(swap) };
}
/** The solo index after the same removal or move, or null if that step is gone. */
export const soloAfterRemove = (solo, index) => (solo === null || solo === index ? null : solo > index ? solo - 1 : solo);
export const soloAfterMove = (solo, index, delta) =>
  solo === index ? index + delta : solo === index + delta ? index : solo;
