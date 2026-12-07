# Show payload v1

The website downloads one immutable JSON file before playback. See `../schema/show.schema.json` and `../fixtures/sample-show.json` (two sections, each 4 × 6 seats).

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

# Show payload v2

v2 replaces implied alternation with explicit per-seat event lists. See `../schema/payload-v2.schema.json` and `../lib/runtime/payloadV2.js`. v1 stays valid, and the validator accepts both, until a later change removes v1. Any other `version` is rejected.

```json
{ "version": 2, "showId": "sample-show",
  "startUtc": "2026-12-09T23:30:00Z", "endUtc": "2026-12-09T23:30:10Z",
  "sections": { "109": { "rows": 4, "cols": 6 } },
  "seats": { "109-0-0": [ { "time": 1000, "action": "on" }, { "time": 1200, "action": "off" } ] } }
```

- `version`: exactly `2`. `showId`, `startUtc` and `endUtc` are the same as in v1.
- `sections`: object keyed by section code; each has only `rows` and `cols`.
- `seats`: object keyed by seatcode; each value is a list of `{ "time", "action" }` events. Missing seats, and empty lists, stay OFF.

**Seatcode** is `<section>-<row>-<col>`, with zero-based row and col as in `lib/runtime/seat.js`, e.g. `109-0-0`. It is parsed from the right: the last two dash-separated parts are row and col and the rest is the section code, so a section code may contain a dash (`UPPER-2-7-4` is section `UPPER-2`, row 7, col 4). Row and col have no leading zeros. `seatcode(section, row, col)` and `parseSeatcode(code)` in `lib/runtime/payloadV2.js` build and split them; `v1ToV2(payload)` converts a valid v1 payload, dropping empty timelines.

The validator enforces, per seat: the section exists in `sections` and the row and col are inside its grid; times are nonnegative integers, strictly increasing and before show end; actions alternate starting with `on`; the last action is `off`; ON transitions are at least 334 ms apart; and there are no more than 3 ON transitions in any 1000 ms window.

## Payload size, v1 vs v2

Compact JSON (`JSON.stringify` with no indentation), gzip level 6, bytes:

| Fixture | v1 raw | v1 gzip | v2 raw | v2 gzip |
|---|---|---|---|---|
| `fixtures/sample-show.json` | 1051 | 217 | 3489 | 349 |
| `fixtures/ripple-small.json` | 400 | 226 | 978 | 272 |

v2 is about 2.4 to 3.3 times larger raw, and 1.2 to 1.6 times larger gzipped, because each toggle carries its own `time`/`action` keys and each seat repeats its section code. Both fixtures are far under the 500 KB target, but they are small: full-venue sizing still has to be measured on a real compiled show. Reproduce with:

```sh
node -e "import('./lib/runtime/payloadV2.js').then(({ v1ToV2 }) => { const fs = require('fs'), zlib = require('zlib'); for (const f of process.argv.slice(1)) { const p = JSON.parse(fs.readFileSync(f, 'utf8')); for (const [n, o] of [['v1', p], ['v2', v1ToV2(p)]]) { const b = Buffer.from(JSON.stringify(o)); console.log(f, n, b.length, zlib.gzipSync(b, { level: 6 }).length); } } })" fixtures/sample-show.json fixtures/ripple-small.json
```

## Validate a payload

Run these commands from the repository root with Node.js and npm installed.

```sh
npm ci
npm run validate
node lib/compiler/validate-payload.mjs path/to/show.json
```

`npm run validate` checks the sample payload. The CLI reads `version` and checks each supplied file against the matching schema (v1 or v2) and the timeline rules above, including at most three ON transitions in any rolling one-second window. It exits with status 1 if any file fails.
