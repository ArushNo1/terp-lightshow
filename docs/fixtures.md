# Fixture payloads

Small show payloads in `examples/` for development and tests. Each one follows `schema/show.schema.json` and passes `scripts/validate-payload.mjs`. All three run from `2026-12-09T23:30:00Z` to `2026-12-09T23:30:10Z` (a 10 s show). Times in cell timelines are milliseconds from show start; even entries turn the light ON, odd entries turn it OFF.

Check them all (including `sample-show.json`) with:

```
npm run validate:fixtures
```

The script runs `scripts/validate-payload.mjs` on each `examples/*.json` file, so it applies exactly the same rules. It prints each failing file and exits nonzero if any fail. Pass a directory to check a different folder: `node scripts/validate-fixtures.mjs <dir>`. `test/validate-fixtures.test.mjs` runs it under `npm test`.

## `tiny.json`

One section (`101`), 3x3 grid. Rows light top to bottom one second apart (1000, 2000 and 3000 ms, 300 ms each), and the centre seat `1,1` flashes once more at 5000-5500 ms.

## `ripple-small.json`

Generated with `ripple()` from `src/patterns/ripple.js` on two 2x3 sections placed side by side on a shared grid. The fixture is v1: its `sections` value is exactly the function's v2 output converted back to toggle arrays; `test/validate-fixtures.test.mjs` regenerates it and fails if the file drifts.

```js
ripple({
  venue: {
    sections: { A: { rows: 2, cols: 3 }, B: { rows: 2, cols: 3 } },
    layout: { A: { row: 0, col: 0 }, B: { row: 0, col: 3 } },
  },
  originSection: 'A', originRow: 0, originCol: 0,
  speed: 0.002,      // grid cells per ms (one cell every 500 ms)
  ringWidth: 1,      // grid cells
  startMs: 1000,
  durationMs: 4000,
});
```

Payload wrapper: `version: 1`, `showId: "ripple-small"`, plus the start and end times above. The far seat `B 1,2` is clipped to OFF at 5000 ms (pattern end).

## `edge-cases.json`

One section (`E`), 1x3 grid. The schema forbids extra fields, so the cases are labelled here instead of with `_note` fields:

| Cell | Case | Timeline |
| --- | --- | --- |
| `0,0` | Empty timeline: the seat stays dark the whole show. | `[]` |
| `0,1` | Single toggle: one ON/OFF pulse. A timeline must end OFF, so a lone ON time is invalid and the smallest non-empty timeline is one pair. | `[5000, 5200]` |
| `0,2` | Maximum toggle rate: six flashes with ON transitions exactly 334 ms apart (the validator's minimum spacing), so any four ON transitions span 1002 ms and the seat stays at 3 flashes per second. | `[1000, 1100, 1334, 1434, 1668, 1768, 2002, 2102, 2336, 2436, 2670, 2770]` |
