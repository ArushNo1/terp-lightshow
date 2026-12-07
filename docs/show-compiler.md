# Compile a show

Run from the repository root with Node.js and npm installed.

```sh
npm ci
node lib/compiler/build-show.mjs shows/plans/example.plan.json
node lib/compiler/validate-payload.mjs shows/payloads/example.json
```

Edit a copy of [the example plan](../shows/plans/example.plan.json) to build another show. Its `showId` becomes the filename under `shows/payloads/` and may contain letters, digits, hyphens, and underscores. `startUtc` and `endUtc` are UTC timestamps. Every step has a `pattern`, an `offsetMs` measured from show start, and a `params` object.

- `rowByRow` takes `direction` (`up` or `down`), `stepMs`, and `onMs`.
- `colByCol` takes `direction` (`left` or `right`), `stepMs`, and `onMs`.
- `ripple` takes `originSection`, `originRow`, `originCol`, `speed`, `ringWidth`, and `durationMs`. Provide a top-level `layout` with shared-grid offsets for every section in `shows/venue.json`. See [ripple timing and layout](ripple.md).

The compiler merges steps using OR per seat. The light stays on whenever any step requests ON. Overlapping or touching pulses become one continuous pulse, independent of step order. For example, `[100, 200]` and `[180, 250]` become `[100, 250]`. A gap keeps the pulses separate.

The compiler validates the merged payload before publishing the file. Invalid plans exit with a readable error and leave any existing payload in place. Use the [publish command](publishing.md) when preparing a show for static hosting. It protects existing payloads from replacement.

## Schedule a show in the browser

Run `sh scripts/build-site.sh`, then serve `_site` with `python3 -m http.server 8000 --directory _site` and open `http://localhost:8000/coord/`. The scheduling form uses Eastern Time (America/New_York) regardless of the computer's timezone. Choose a different time if the clock change skips or repeats the selected minute. The end must follow the start.

The form starts with a downward row sweep. Add row sweeps, column sweeps, or ripples, then edit their parameters and offsets. Use Move up, Move down, and Remove to organize the plan. The JSON preview follows the list order. Each offset controls when its pattern starts, and overlapping pulses still merge using OR. Ripple steps include the demo layout from the example plan. Save the downloaded `<showId>.plan.json` under `shows/` and pass its path to `lib/compiler/build-show.mjs` to validate the finished show.

The page has no authentication. Anyone with the URL can open the form and download a local plan. It is kept out of the fan navigation and makes no requests to a server to save or publish shows.
