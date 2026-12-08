import assert from 'node:assert/strict';
import test from 'node:test';
import { blankFrame, bridgedCells, framesOps, setCell, sharedGrid } from '../apps/coordinator/src/frames-model.js';
import { compile, defaultStep, toDraft, withEnd } from '../apps/coordinator/src/model.js';

const single = { sections: { P: { label: 'P', rows: 5, cols: 5 } }, layout: { P: { row: 0, col: 0 } }, leadTimeS: 15 };
const multi = {
  sections: { A: { label: 'A', rows: 2, cols: 2 }, B: { label: 'B', rows: 3, cols: 2 } },
  layout: { A: { row: 0, col: 0 }, B: { row: 0, col: 3 } },
  leadTimeS: 15,
};
const step = (frames, frameMs, loops = 1, session = single) => ({
  pattern: 'frames', offsetMs: 1000, params: { frameMs, loops, frames },
});
const lit = '#....';
const dark = '.....';
const row = (first) => [first, dark, dark, dark, dark];

test('sharedGrid covers one section and leaves gaps between placed sections', () => {
  const one = sharedGrid(single);
  assert.deepEqual([one.rows, one.cols], [5, 5]);
  assert.deepEqual(one.owner(2, 3), { section: 'P', row: 2, col: 3 });
  const two = sharedGrid(multi);
  assert.deepEqual([two.rows, two.cols], [3, 5]);
  assert.equal(two.owner(0, 2), null);
  assert.equal(two.owner(2, 0), null);
  assert.deepEqual(two.owner(1, 4), { section: 'B', row: 1, col: 1 });
});

test('blankFrame and setCell return new frames', () => {
  const blank = blankFrame(sharedGrid(single));
  assert.equal(blank.length, 5);
  assert.ok(blank.every((line) => line === '.....'));
  const painted = setCell(blank, 1, 2, true);
  assert.equal(painted[1], '..#..');
  assert.equal(blank[1], '.....');
  assert.notEqual(painted, blank);
  assert.equal(setCell(painted, 1, 2, false)[1], '.....');
  assert.equal(setCell(painted, 1, 2, true), painted);
});

test('frame operations', () => {
  const grid = sharedGrid(single);
  const a = setCell(blankFrame(grid), 0, 0, true);
  const b = setCell(blankFrame(grid), 4, 4, true);
  let r = framesOps.add([a, b], 0, grid);
  assert.deepEqual([r.frames.length, r.index, r.frames[1]], [3, 1, blankFrame(grid)]);
  assert.equal(r.frames[2], b);
  r = framesOps.duplicate([a, b], 0);
  assert.deepEqual([r.frames.length, r.index, r.frames[1]], [3, 1, a]);
  assert.notEqual(r.frames[1], a);
  r = framesOps.remove([a, b], 1);
  assert.deepEqual([r.frames, r.index], [[a], 0]);
  assert.equal(framesOps.remove([a], 0).frames.length, 1);
  r = framesOps.move([a, b], 0, 1);
  assert.deepEqual([r.frames, r.index], [[b, a], 1]);
  assert.deepEqual(framesOps.move([a, b], 0, -1).frames, [a, b]);
  r = framesOps.clear([a, b], 0, grid);
  assert.deepEqual(r.frames, [blankFrame(grid), b]);
});

test('invert flips seats inside sections and leaves gaps dark', () => {
  const grid = sharedGrid(multi);
  const { frames } = framesOps.invert([blankFrame(grid)], 0, grid);
  assert.deepEqual(frames[0], ['##.##', '##.##', '...##']);
  assert.deepEqual(framesOps.invert(frames, 0, grid).frames[0], blankFrame(grid));
});

test('a frames step defaults to one blank frame sized to the grid and compiles', () => {
  const s = defaultStep('frames', 500, multi.sections, multi.layout);
  assert.equal(s.offsetMs, 500);
  assert.equal(s.params.frameMs, 500);
  assert.equal(s.params.loops, 1);
  assert.deepEqual(s.params.frames, [['.....', '.....', '.....']]);
  const d = withEnd({ ...toDraft(null, Date.parse('2026-12-09T23:00:00Z')), name: 'x', steps: [s] }, multi);
  assert.equal(compile(d, multi).error, undefined);
  assert.equal(defaultStep('frames', 0, single.sections, single.layout).params.frames[0].length, 5);
});

test('bridgedCells: slow frames have none', () => {
  assert.equal(bridgedCells(step([row(lit), row(dark), row(lit)], 500), single).frames.size, 0);
});

test('bridgedCells flags a lit-dark-lit blink under 334 ms and keys it to the frame', () => {
  const s = step([row(lit), row(dark), row(lit), row(dark)], 100);
  const { frames } = bridgedCells(s, single);
  assert.deepEqual([...frames.keys()], [2]);
  assert.deepEqual([...frames.get(2)], ['0,0']);
  assert.equal(bridgedCells(step([row(lit), row(dark), row(lit)], 100), single).frames.get(2).has('0,0'), true);
});

test('bridgedCells ignores consecutive lit frames and the touching loop seam', () => {
  assert.equal(bridgedCells(step([row(lit), row(lit), row(dark)], 100), single).frames.size, 0);
  assert.equal(bridgedCells(step([row(lit), row(dark), row(lit)], 100, 2), single).frames.has(0), false);
  assert.equal(bridgedCells(step([row(lit), row(lit)], 100, 3), single).frames.size, 0);
});

test('bridgedCells is empty when the generator rejects the step', () => {
  assert.equal(bridgedCells(step([['#']], 100), single).frames.size, 0);
});
