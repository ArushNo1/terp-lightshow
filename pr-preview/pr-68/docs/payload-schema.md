# Show payload v1

The website downloads one immutable JSON file before playback. See `../schema/show.schema.json` and `../examples/sample-show.json` (two sections, each 4 × 6 seats).

- `version`: format version, exactly `1`.
- `showId`: nonempty identifier, e.g. `"sample-show"`.
- `startUtc`: UTC show start, e.g. `"2026-12-09T23:30:00Z"`.
- `endUtc`: UTC show end, e.g. `"2026-12-09T23:30:10Z"`; must be later than start.
- `sections`: object keyed by section code, e.g. `"109"`.
- `rows` and `cols`: positive grid dimensions, e.g. `4` and `6`.
- `cells`: map of zero-based `"row,col"` keys, e.g. `"0,0": [1000,1200]`. Coordinates must be within the section grid. Missing cells mean no light.

Every phone starts OFF. The first timestamp turns ON, the next OFF, alternating thereafter. Times are nonnegative integer milliseconds from start, strictly increasing and before show end. An empty array stays OFF. Arrays must have even length so playback ends OFF. Consecutive ON transitions must be at least 334 ms apart; playback must also clamp actual ON commands to that spacing. A photosensitivity warning is required before joining.

JSON Schema draft 2020-12 checks structure, types, timestamp syntax (when format assertion is enabled), and unique timestamps. Standard JSON Schema cannot compare neighboring values, enforce even array length, compare dates or coordinates to grid dimensions, or enforce flash rate; these require semantic validation (#9) and defensive playback checks (#20). Do not treat structural validation alone as safety approval.

The full stadium payload target is under 500 KB; the small fixture does not establish full stadium sizing.

## Validate a payload

Run these commands from the repository root with Node.js and npm installed.

```sh
npm ci
npm run validate
node scripts/validate-payload.mjs path/to/show.json
```

`npm run validate` checks the sample payload. The CLI checks each supplied file against the schema and the timeline rules above, including at most three ON transitions in any rolling one-second window. It exits with status 1 if any file fails.
