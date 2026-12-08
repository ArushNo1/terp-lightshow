import assert from 'node:assert/strict';
import test from 'node:test';
import { blankFrame, sharedGrid } from '../apps/coordinator/src/frames-model.js';
import {
  HISTORY_CAP, MAX_FRAMES, applyTo, canRedo, canUndo, createHistory, defaultSteps, flipH, flipV, motionFrames, push, redo,
  renderText, sameFrames, shift, textFrames, undo,
} from '../apps/coordinator/src/frames-tools.js';
import { compile, defaultStep, toDraft, withEnd } from '../apps/coordinator/src/model.js';

const single = { sections: { P: { label: 'P', rows: 5, cols: 5 } }, layout: { P: { row: 0, col: 0 } }, leadTimeS: 15 };
const gapped = {
  sections: { A: { label: 'A', rows: 3, cols: 6 }, B: { label: 'B', rows: 3, cols: 3 } },
  layout: { A: { row: 0, col: 0 }, B: { row: 2, col: 6 } },
  leadTimeS: 15,
};
const grid5 = sharedGrid(single);
const gridGap = sharedGrid(gapped);

const wellFormed = (frames, grid) => {
  for (const f of frames) {
    assert.equal(f.length, grid.rows);
    f.forEach((line, r) => {
      assert.equal(line.length, grid.cols);
      [...line].forEach((ch, c) => {
        assert.match(ch, /^[#.]$/);
        if (ch === '#') assert.ok(grid.owner(r, c), `lit gap cell ${r},${c}`);
      });
    });
  }
};
const compiles = (frames, session) => {
  const s = { ...defaultStep('frames', 0, session.sections, session.layout), offsetMs: 1000 };
  s.params = { ...s.params, frameMs: 400, frames };
  const draft = withEnd({ ...toDraft(null, Date.parse('2026-12-09T23:00:00Z')), name: 'x', steps: [s] }, session);
  assert.equal(compile(draft, session).error, undefined);
};

test('renderText draws UMD in a 3x5 font with one blank column between glyphs', () => {
  assert.deepEqual(renderText('UMD'), ['#.#.#.#.##.', '#.#.###.#.#', '#.#.###.#.#', '#.#.#.#.#.#', '###.#.#.##.']);
  assert.deepEqual(renderText('umd'), renderText('UMD'));
  assert.deepEqual(renderText('I'), ['###', '.#.', '.#.', '.#.', '###']);
  assert.equal(renderText('A B')[0].length, 11);
  for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 !.-?\'') {
    const bitmap = renderText(ch);
    assert.equal(bitmap.length, 5);
    assert.ok(bitmap.every((line) => line.length === 3));
  }
});

test('renderText rejects unknown characters and lists the allowed ones', () => {
  assert.throws(() => renderText('a@b'), /Unsupported character "@".*A-Z, 0-9/);
});

test('textFrames scroll: width + cols frames from the right edge to blank', () => {
  const frames = textFrames('UMD', grid5);
  assert.equal(frames.length, 11 + 5);
  wellFormed(frames, grid5);
  assert.deepEqual(frames[0], ['....#', '....#', '....#', '....#', '....#']);
  assert.deepEqual(frames[1], ['...#.', '...#.', '...#.', '...#.', '...##']);
  assert.deepEqual(frames.at(-1), blankFrame(grid5));
  assert.deepEqual(frames.at(-2), ['.....', '#....', '#....', '#....', '.....']);
  assert.deepEqual(textFrames('UMD', grid5, { mode: 'scroll' }), frames);
});

test('textFrames static centres the text and rejects text wider than the grid', () => {
  assert.deepEqual(textFrames('I', grid5, { mode: 'static' }), [['.###.', '..#..', '..#..', '..#..', '.###.']]);
  assert.deepEqual(textFrames('I', sharedGrid({ sections: { P: { rows: 7, cols: 6 } }, layout: { P: { row: 0, col: 0 } } }), { mode: 'static' })[0],
    ['......', '.###..', '..#...', '..#...', '..#...', '.###..', '......']);
  assert.throws(() => textFrames('UMD', grid5, { mode: 'static' }), /11 columns wide/);
  assert.throws(() => textFrames('', grid5), /Type some text/);
});

test('textFrames needs at least 5 rows', () => {
  const short = sharedGrid({ sections: { P: { rows: 4, cols: 9 } }, layout: { P: { row: 0, col: 0 } } });
  assert.throws(() => textFrames('A', short), /needs at least 5 rows/);
});

test('textFrames never lights a gap cell on a layout with gaps', () => {
  assert.equal(gridGap.owner(0, 7), null);
  assert.ok(gridGap.owner(2, 7));
  for (const [mode, text] of [['scroll', 'HI 5'], ['static', 'HI']]) {
    const frames = textFrames(text, gridGap, { mode });
    wellFormed(frames, gridGap);
    assert.ok(frames.some((f) => f.some((line) => line.includes('#'))));
  }
  // The B section is 3 rows at grid rows 2-4, so text row 0 sits above it and must be masked out.
  const all = textFrames('HI 5', gridGap);
  assert.ok(all.every((f) => !f[0].slice(6).includes('#')));
});

test('shift clips or wraps and is masked', () => {
  const f = ['#....', '.....', '.....', '.....', '....#'];
  assert.deepEqual(shift(f, grid5, 0, 1), ['.#...', '.....', '.....', '.....', '.....']);
  assert.deepEqual(shift(f, grid5, 0, 1, { wrap: true }), ['.#...', '.....', '.....', '.....', '#....']);
  assert.deepEqual(shift(f, grid5, -1, 0), ['.....', '.....', '.....', '....#', '.....']);
  assert.deepEqual(shift(f, grid5, -1, 0, { wrap: true }), ['.....', '.....', '.....', '....#', '#....']);
  assert.deepEqual(shift(f, grid5, 5, 5, { wrap: true }), f);
  assert.deepEqual(shift(f, grid5, 0, 0), f);
  const lit = Array.from({ length: gridGap.rows }, () => '#'.repeat(gridGap.cols));
  for (const wrap of [false, true]) wellFormed([shift(lit, gridGap, 1, 2, { wrap }), shift(lit, gridGap, -1, -3, { wrap })], gridGap);
});

test('flipH and flipV mirror the frame and mask gaps', () => {
  const f = ['##...', '.#...', '.....', '.....', '....#'];
  assert.deepEqual(flipH(f, grid5), ['...##', '...#.', '.....', '.....', '#....']);
  assert.deepEqual(flipV(f, grid5), ['....#', '.....', '.....', '.#...', '##...']);
  assert.deepEqual(flipH(flipH(f, grid5), grid5), f);
  const lit = Array.from({ length: gridGap.rows }, () => '#'.repeat(gridGap.cols));
  wellFormed([flipH(lit, gridGap), flipV(lit, gridGap)], gridGap);
});

test('motionFrames: frame k is the source shifted k + 1; default steps cover the grid', () => {
  const f = ['#....', '.....', '.....', '.....', '.....'];
  const right = motionFrames(f, grid5, { direction: 'right' });
  assert.equal(right.length, 5);
  assert.deepEqual(right.map((fr) => fr[0]), ['.#...', '..#..', '...#.', '....#', '.....']);
  assert.deepEqual(motionFrames(f, grid5, { direction: 'right', steps: 5, wrap: true }).at(-1), f);
  assert.deepEqual(motionFrames(f, grid5, { direction: 'down', steps: 2 }).map((fr) => fr.findIndex((l) => l.includes('#'))), [1, 2]);
  assert.deepEqual(motionFrames(['.....', '.....', '.....', '.....', '#....'], grid5, { direction: 'up', steps: 1 })[0][3], '#....');
  assert.deepEqual(motionFrames(['....#', '.....', '.....', '.....', '.....'], grid5, { direction: 'left', steps: 1 })[0][0], '...#.');
  assert.equal(defaultSteps('up', gridGap), 5);
  assert.equal(motionFrames(f, gridGap, { direction: 'left' }).length, 9);
  assert.throws(() => motionFrames(f, grid5, { direction: 'sideways' }), /Direction/);
  assert.throws(() => motionFrames(f, grid5, { direction: 'left', steps: 0 }), /Steps/);
  wellFormed(motionFrames(Array.from({ length: 5 }, () => '#'.repeat(9)).slice(0, gridGap.rows), gridGap, { direction: 'right', wrap: true }), gridGap);
});

test('applyTo applies a function to one frame or all of them', () => {
  const list = [['a'], ['b'], ['c']];
  const up = (f) => f.map((s) => s.toUpperCase());
  assert.deepEqual(applyTo(list, 1, 'one', up), [['a'], ['B'], ['c']]);
  assert.deepEqual(applyTo(list, 1, 'all', up), [['A'], ['B'], ['C']]);
});

test('generated frames compile', () => {
  compiles(textFrames('UMD', grid5), single);
  compiles(textFrames('HI 5', gridGap), gapped);
  compiles(motionFrames(['#....', '.....', '.....', '.....', '.....'], grid5, { direction: 'right', wrap: true }), single);
  assert.ok(textFrames('UMD', grid5).length <= MAX_FRAMES);
});

test('history: push, undo, redo, no-op on equal, redo cleared by push', () => {
  const a = [['a']];
  const b = [['b']];
  const c = [['c']];
  let h = createHistory(a);
  assert.deepEqual([canUndo(h), canRedo(h)], [false, false]);
  assert.equal(push(h, [['a']]), h);
  assert.equal(undo(h), h);
  assert.equal(redo(h), h);
  h = push(push(h, b), c);
  assert.deepEqual([h.present, canUndo(h), canRedo(h)], [c, true, false]);
  h = undo(h);
  assert.equal(h.present, b);
  assert.equal(canRedo(h), true);
  h = undo(h);
  assert.equal(h.present, a);
  assert.equal(canUndo(h), false);
  h = redo(redo(h));
  assert.equal(h.present, c);
  h = push(undo(h), [['d']]);
  assert.deepEqual([h.present, canRedo(h)], [[['d']], false]);
  assert.equal(sameFrames([['a', 'b']], [['a', 'b']]), true);
  assert.equal(sameFrames([['a']], [['a'], ['a']]), false);
});

test('history keeps at most 100 undo steps', () => {
  let h = createHistory([['0']]);
  for (let i = 1; i <= 150; i += 1) h = push(h, [[String(i)]]);
  assert.equal(h.past.length, HISTORY_CAP);
  for (let i = 0; i < 200; i += 1) h = undo(h);
  assert.deepEqual(h.present, [['50']]);
  assert.equal(h.future.length, 100);
});
