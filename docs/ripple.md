# Ripple pattern

`ripple(options)` from `lib/patterns/ripple.js` returns the `sections` value for a show payload. Pass `venue.sections` with the venue's seat grids and supply a separate `venue.layout` mapping each section code to its top-left `{ row, col }` offset on a shared grid. For example, if section A starts at `{ row: 0, col: 0 }` and has two columns, placing B at `{ row: 0, col: 2 }` puts B directly beside A. Offsets describe the pattern layout and can be supplied alongside the existing venue fixture.

Set `originSection`, `originRow`, and `originCol` to the starting seat. Distance is straight-line distance across the shared grid, `speed` is grid cells per millisecond, and `ringWidth` is in grid cells. A seat turns on when the front of the ring reaches it and turns off when the back passes. Times round up to whole milliseconds, with at least one millisecond between ON and OFF.

`startMs` is measured from show start. `durationMs` limits how long the ripple runs. The function clips OFF times at the pattern end and omits seats the ring has yet to reach. Schedule the pattern end before the payload's show end. A single ripple produces one pulse per reached seat. Validate the final payload after combining patterns because a phone's flash limit applies to its whole timeline.
