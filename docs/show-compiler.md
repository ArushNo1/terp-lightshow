# Compile a show

Run from the repository root with Node.js and npm installed.

```sh
npm ci
node scripts/build-show.mjs shows/example.plan.json
node scripts/validate-payload.mjs public/shows/example.json
```

Edit a copy of [the example plan](../shows/example.plan.json) to build another show. Its `showId` becomes the filename under `public/shows/` and may contain letters, digits, hyphens, and underscores. `startUtc` and `endUtc` are UTC timestamps. Every step has a `pattern`, an `offsetMs` measured from show start, and a `params` object.

- `rowByRow` takes `direction` (`up` or `down`), `stepMs`, and `onMs`.
- `colByCol` takes `direction` (`left` or `right`), `stepMs`, and `onMs`.
- `ripple` takes `originSection`, `originRow`, `originCol`, `speed`, `ringWidth`, and `durationMs`. Provide a top-level `layout` with shared-grid offsets for every section in `data/venue.json`. See [ripple timing and layout](ripple.md).

The compiler writes a [v2 payload](payload-schema.md): `sections` holds each section's `{ rows, cols }` and `seats` maps each seatcode (`<section>-<row>-<col>`) to its `{ time, action }` events.

The compiler merges steps using OR per seat. The light stays on whenever any step requests ON. Overlapping or touching pulses become one continuous pulse, independent of step order. For example, pulses 100 to 200 and 180 to 250 become one pulse from 100 to 250. A gap keeps the pulses separate.

To respect the 3 flashes/sec cap, a pulse that would turn ON less than 334 ms after the previous ON is held instead: the light stays on through the gap until the later pulse ends. For example, pulses 0 to 20 and 100 to 120 become one pulse from 0 to 120, while a pulse starting at 334 flashes again. Every merged seat timeline therefore alternates ON and OFF, ends OFF, spaces ONs at least 334 ms apart and has at most 3 ONs in any second.

The compiler validates the merged payload before publishing the file. Invalid plans exit with a readable error and leave any existing payload in place. Use the [publish command](publishing.md) when preparing a show for static hosting. It protects existing payloads from replacement.

## Schedule a show in the browser

Run `sh scripts/build-site.sh`, then serve `_site` with `python3 -m http.server 8000 --directory _site` and open `http://localhost:8000/coord/`. The scheduling form uses Eastern Time (America/New_York) regardless of the computer's timezone. Choose a different time if the clock change skips or repeats the selected minute. The end must follow the start.

The form starts with a downward row sweep. Add row sweeps, column sweeps, or ripples, then edit their parameters and offsets. Use Move up, Move down, and Remove to organize the plan. The JSON preview follows the list order. Each offset controls when its pattern starts, and overlapping pulses still merge using OR. Ripple steps include the demo layout from the example plan. Save the downloaded `<showId>.plan.json` under `shows/` and pass its path to `scripts/build-show.mjs` to validate the finished show.

The page has no authentication. Anyone with the URL can open the form and download a local plan. It is kept out of the fan navigation and makes no requests to a server to save or publish shows.
