# Row-by-row sweep pattern

`rowByRow(options)` from `src/patterns/rowByRow.js` returns the `sections` value for a show payload. Pass `venue.sections` with the venue's seat grids and a separate `venue.layout` mapping each section code to its top-left `{ row, col }` offset on a shared grid, the same layout the [ripple pattern](ripple.md) uses. Rows are numbered on that shared grid, so sections placed side by side light the same row together and the sweep flows from one section into the next.

Set `direction` to `"down"` to start with the top shared row or `"up"` to start with the bottom one; any other value throws. Each row turns on `stepMs` after the previous row, stays on for `onMs`, then turns off. `startMs` is when the first row turns on, measured from show start. All three are integer milliseconds: `stepMs` and `startMs` may be 0, `onMs` must be at least 1, so OFF is always at least one millisecond after ON. Bad input throws a `RangeError`.

Every seat gets exactly one ON/OFF pulse, so a single sweep stays within the 3-flashes-per-second cap. The last row turns off at `startMs + (rows - 1) * stepMs + onMs`, where `rows` is the number of shared-grid rows; schedule that before the payload's show end. Validate the final payload after combining patterns because a phone's flash limit applies to its whole timeline.
