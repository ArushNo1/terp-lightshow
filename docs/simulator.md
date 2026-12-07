# Laptop simulator

`apps/sim/` previews a show payload on a laptop: every seat of every section is a dot, lit when that seat's phone would be on. It has a Play/Pause button and a scrubber over the show duration. It is a preview only: it never sends data anywhere and does not replace the phone-side flash cap or the fan-facing photosensitivity warning. The dots do flash.

## Open it

Built site (production or a PR preview):

```
sh scripts/build-site.sh
python3 -m http.server -d _site 8000
```

Then open `http://localhost:8000/sim/` and pick a payload file, or load one by URL:

`http://localhost:8000/sim/?payload=../fixtures/ripple-small.json`

From the source tree, serve the repository root (ES modules do not load from `file://`) and open `/apps/sim/`:

```
python3 -m http.server 8000
# http://localhost:8000/apps/sim/?payload=../../fixtures/ripple-small.json
```

`?payload=` is resolved against the page URL and must be same-origin; other origins are refused. A file picked with the file picker is read locally.

## How it works

- `apps/sim/model.js` is pure (no DOM). `layoutSeats(payload)` places sections left to right in payload key order, top-aligned and with no gap, on one shared grid (the layout `fixtures/ripple-small.json` was generated on). Seats with no cell entry stay off.
- `createSimulator(payload)` creates one `createPlayback` instance per seat, each with its own flash guard (as each phone has), all driven by one injected fake clock whose elapsed show time is exactly the simulator time. `advance(ms)` moves time forward in 10 ms ticks (the engine's real tick) only while playing; `pause()` freezes it; `seek(ms)` rebuilds the instances at that time, so a scrub shows the state a phone joining at that moment would compute. `seatsOnAt(payload, ms)` returns the lit seat ids at a time.
- The page passes an already-accepted safety session to the engine; the warning is for fans joining a show, not for this coordinator preview.
- `apps/sim/sim.js` draws the grid on a canvas and calls `advance` once per animation frame (capped at 100 ms after a background tab).

The build copies the modules to `_site/apps/sim/` so `../lib/` imports resolve, and writes `_site/sim/index.html` with a relative `<base href="../apps/sim/">`, which works at the site root and under PR preview paths.

## Tests

`node --test test/sim-model.test.mjs` covers the layout, the ripple fixture lighting seats in increasing distance from its origin, scrubbing forward and backward, a paused clock not advancing, and seats with no cells.
