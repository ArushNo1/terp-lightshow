# Row sweep

`rowByRow({ venue, direction, stepMs, onMs, startMs })` from `src/patterns/rowByRow.js` returns the `{ sections, seats }` body of a [v2 show payload](payload-schema.md): `sections` maps each code to `{ rows, cols }`, and `seats` gives every seat, keyed by seatcode `<section>-<row>-<col>`, one ON event and one OFF event. Pass a venue with seat grids in `venue.sections`, such as `data/venue.json`.

Each section starts at `startMs`, measured from show start. Use `down` to start at row zero or `up` to start at the last row in each section. Every seat in a row turns on together for `onMs` milliseconds, and each successive row starts `stepMs` milliseconds later. Both intervals must be positive integers. Rows can overlap when `onMs` exceeds `stepMs`; each seat still receives one pulse.

For example, a downward sweep with `startMs: 1000`, `stepMs: 200`, and `onMs: 100` gives row zero ON at 1000 and OFF at 1100 (`"A-0-0": [{ "time": 1000, "action": "on" }, { "time": 1100, "action": "off" }]`) and row one ON at 1200 and OFF at 1300. Schedule the final OFF before show end and validate the finished payload, especially when combining patterns.

## Column sweep

`colByCol({ venue, direction, stepMs, onMs, startMs })` from `src/patterns/colByCol.js` uses the same timing and payload format across columns. Use `right` to start at column zero or `left` to start at the last column in each section. All seats in a column share their ON and OFF times.
