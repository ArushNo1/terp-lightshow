# Snake pattern

`snake({ venue, startMs, durationMs, length, stepMs, path, loops })` from `src/patterns/snake.js` returns the `{ sections, seats }` body of a [v2 show payload](payload-schema.md): `sections` maps each code to `{ rows, cols }`, and `seats` maps each reached seat's seatcode (`<section>-<row>-<col>`) to its alternating `{ time, action }` events. Like the [ripple](ripple.md), it places every section on a shared grid: pass `venue.sections` with the seat grids and `venue.layout` with each section's top-left `{ row, col }` offset. The snake walks that shared grid, so it moves from one section into the next. Two sections that cover the same shared-grid cell are rejected.

## Path

`snakePath(venue, path)` lists every seat in the order the head visits it, sorted by shared-grid row.

- `serpentine` (default): even shared-grid rows run left to right, odd rows right to left, so the head never jumps across the venue.
- `row-major`: every row runs left to right, and the head jumps back to the left edge at each new row.

## Timing

The head enters path seat `i` of pass `p` at `startMs + (p * seats + i) * stepMs`. Each seat stays ON for `length * stepMs`, so `length` seats are lit at once: the head and the `length - 1` seats behind it. `loops` is the number of passes. With `loops: 1` the snake stops at the end of the path and its tail fades out. With more passes it wraps from the last seat back to the first. `durationMs` ends the pattern early: OFF times are clipped at `startMs + durationMs` and seats the head has not reached are left out. `startMs`, `durationMs`, `length`, `stepMs` and `loops` are integers; `startMs` may be zero and the rest must be positive.

## Flash cap

One pass lights each seat once. A looping snake brings each seat back every `seats * stepMs` ms.

- If the snake is at least as long as the path (`length >= seats`), a seat is still lit when the head returns. The passes merge into one steady ON pulse.
- Otherwise, if a pass takes less than 334 ms, the generator throws a `RangeError` naming the seat, the revisit gap and the pass time. Slow the snake (`stepMs`) or use fewer passes rather than exceeding 3 flashes per second.

Validate the finished payload after combining patterns, because the cap applies to the whole timeline of each phone.

## Frames

The tiny fixture (`examples/tiny.json`, one 3x3 section) with `startMs: 1000`, `stepMs: 100`, `length: 2` and the default serpentine path. `H` is the head, `o` is the lit tail and `.` is dark. Each frame is one step; the `test/snake.test.mjs` serpentine test checks these head positions.

```
t=1000   t=1100   t=1200   t=1300   t=1400
H . .    o H .    . o H    . . o    . . .
. . .    . . .    . . .    . . H    . H o
. . .    . . .    . . .    . . .    . . .

t=1500   t=1600   t=1700   t=1800   t=1900
. . .    . . .    . . .    . . .    . . .
H o .    o . .    . . .    . . .    . . .
. . .    H . .    o H .    . o H    . . o
```

At `t=2000` every seat is dark. Each seat is ON from `on` to `on + 200`, for example `101-0-0` is ON at 1000 and OFF at 1200, and `101-2-2` is ON at 1800 and OFF at 2000.
