# Seat model

`shows/venue.json` contains six fictional sections for development, not a real venue map. Replace their dimensions and labels when venue data is available. Section codes are the unique keys of `sections` (for example `A`), matching the section keys in show payloads. Each value has a display `label`, positive integer `rows` and `cols`, and `shape: {type: "rectangle", aspectRatio: width / height}`. The aspect ratio controls display proportions; it does not determine the grid dimensions.

## Mapping a tap

Render the section rectangle with its configured aspect ratio. Normalize the pointer position relative to that rectangle's content area: `x = (pointerX - left) / width` and `y = (pointerY - top) / height`. Use matching coordinate systems, such as client coordinates and `getBoundingClientRect()`, and exclude borders/padding from the tap area. Coordinates must be finite numbers in `[0, 1]`; handle taps outside the rectangle before calling the function.

```text
       x=0                 x=1
 y=0   +---------+---------+
       | (0, 0)  | (0, 1)  |  row 0
       +---------+---------+
       | (1, 0)  | (1, 1)  |  row 1
 y=1   +---------+---------+
          col 0     col 1
```

Rows increase downward; columns increase rightward. Both are zero-based, matching show payload cell keys `"row,col"`. These are grid estimates, not ticket row numbers.

`row = min(rows - 1, floor(y * rows))`

`col = min(cols - 1, floor(x * cols))`

Internal boundaries belong to the cell below/right. Exactly `x = 1` or `y = 1` selects the last column/row. With an even grid, the exact center selects the lower/right of the central cells.

```js
import { tapToSeat } from '../lib/runtime/seat.js';
const section = { rows: 10, cols: 20 };
const { row, col } = tapToSeat(section, 0.5, 0.5); // row 5, col 10
```

The function throws `TypeError` for missing or invalid grid dimensions and `RangeError` for invalid coordinates. It does not mutate the section or need browser APIs.

## Verification

Run `npm ci`, then `npm test`. `test/seat.test.mjs` validates the fixture against the adjacent `schema/venue.schema.json` using Ajv, rejects malformed venue data, and checks corners, center, outer edges, internal boundaries, single-cell grids and invalid inputs. The schema allows any nonempty set of sections; the fixture test requires the six demo sections requested by #7. Schema validation runs automatically with the unit tests in CI.
