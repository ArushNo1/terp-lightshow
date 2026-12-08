# Terp Light Show: Design

Source of truth for what we're building. When this doc and an issue disagree, fix the issue. Original whiteboards: [user flow and architecture](images/whiteboard-flow-architecture.jpeg), [deliverables and owners](images/whiteboard-deploy-user-coord.jpeg).

## The idea

Every phone in a stadium section becomes one pixel of a light show. An event coordinator schedules shows and picks patterns; fans' phones flash on and off in sync to draw ripples and sweeps across the stands.

## Core design decisions

1. **Download once, play local** ([D1](#d1-download-once-play-local)). Today the player consumes one whole-show JSON file. The planned coordinator publisher generates one immutable timeline per seat before fan download. Each phone plays against the published UTC start and end times.
2. **Pre-scheduled shows** ([D2](#d2-pre-scheduled-shows)). Activating a game opens the session. Publishing commits a fixed schedule. The cutoff for adding or editing a show is two minutes before start, shortened to 15 seconds for the classroom.
3. **Hybrid classroom demo** ([D3](#d3-static-site-on-vercel-plus-a-fastapi-api-service-outside-the-show-time-path), [D10](#d10-file-based-compiler-plan-to-immutable-payload)). Vercel deploys the repo as two services: `site` (the static build of `scripts/build-site.sh`) and `api` (FastAPI in `backend/`, public at `/api/*`). Today the API only lists demo venues (`GET /api/venues`). The proposed service adds the coordinator editor, session activation, publishing and anonymous seat coverage. The static host serves finalized timelines. Once cached, playback works through a service or network outage. The existing file-based compiler and static hosting flow remain available.
4. **One QR for everyone** ([D4](#d4-one-qr-for-everyone), [D5](#d5-seat-tap-grid-with-fallback)). A single QR code for the whole venue. The fan tells the site where they sit; the site does the rest.
5. **Also recorded:** payload v2 events ([D6](#d6-payload-v2-explicit-per-seatcode-events)), torch with screen fallback ([D7](#d7-torch-with-screen-flash-fallback)), the 3 flashes per second validator cap ([D8](#d8-3-flashes-per-second-enforced-only-by-the-validator)) and the optional clock offset ([D9](#d9-optional-date-header-clock-offset)).

## Decisions

One entry per core decision. Evidence is a file, test, command or merged PR in this repo, or the open issue that will produce the measurement. No number appears here without the command or file that produces it.

### D1. Download once, play local

- **Choice:** each phone downloads the show once and schedules every toggle against its own clock, offset from `startUtc` (`lib/runtime/playback.js`).
- **Alternatives:** a realtime push channel (WebSocket or server-sent events) driving each flash; polling a server for the current frame.
- **Evidence:** the engine needs no network after load: `node --test test/playback.test.mjs`. The static-hosting path is merged in #51 and #119. Offline behavior on real phones is measured in #33.
- **Weakness:** a phone that never loads the payload, or whose clock is far off, is dark or out of step. Clock drift is the only sync source (D9).

### D2. Pre-scheduled shows

- **Choice:** a show is committed to a fixed schedule before fans download it; the edit cutoff is two minutes before start (15 seconds in the classroom).
- **Alternatives:** a live "go" button that triggers all phones; an operator editing patterns during the show.
- **Evidence:** the plan-to-payload flow is `npm run publish:show` (#94, #103); scheduling tests are in `test/coordinator-schedule.test.mjs`. The API contract is planned in #97.
- **Weakness:** no last-second changes; a late reschedule needs fans to refetch. The cutoff values are decisions, not measurements; show-day behavior is checked in #90.

### D3. Static site on Vercel plus a FastAPI `api` service outside the show-time path

- **Choice:** Vercel hosts two services, `site` (static, from `scripts/build-site.sh`) and `api` (`backend/`), per `vercel.json` (#119). Show payloads are static files, so the API is not needed during a show.
- **Alternatives:** one backend serving payloads; GitHub Pages plus a separate API host (Pages dropped in #123); Cloudflare (closed as not pursued, #58).
- **Evidence:** `npm run build:site` produces the static output; the API today is `GET /api/venues` (#104). Coordinator storage is undecided in #128 because Vercel functions have no persistent disk.
- **Weakness:** the coordinator API has no storage yet (#128, #91). Load on `/api/*` is unmeasured (#90).

### D4. One QR for everyone

- **Choice:** one QR code for the whole venue; the fan enters a section and taps a seat on the site.
- **Alternatives:** a QR per section or per seat; typing exact seat numbers from the ticket.
- **Evidence:** the coordinator mockup's event QR page (`apps/coordinator/`, #98) and the section codes in `shows/venue.json` (#59). Usability with real fans is not measured; see #90.
- **Weakness:** relies on fans entering the right section code and tapping roughly the right seat; a wrong tap lights the wrong part of the pattern (D5, #83).

### D5. Seat-tap grid with fallback

- **Choice:** a section is a rectangle on a rows x cols grid; the fan's tap maps to a cell (`lib/runtime/seat.js`, `shows/venue.json`, #7, #59). Phones with no usable seat get a per-section or global fallback timeline (#83).
- **Alternatives:** GPS or Bluetooth positioning; typed seat numbers; no position (a whole section as one blob).
- **Evidence:** mapping edge cases are tested: `node --test test/seat.test.mjs`. Fallback payload, compiler, validator and lookup: `node --test test/fallback.test.mjs`; the phone UI for it follows #18.
- **Weakness:** a tap is an estimate, so ripples are approximate. A fallback phone plays its section centre's timeline. Bitmap patterns (#67) cannot tolerate wrong cells.

### D6. Payload v2: explicit per-seatcode events

- **Choice:** `[{ "time": ms, "action": "on" | "off" }, ...]` keyed by seatcode (`schema/payload-v2.schema.json`, `lib/runtime/seatcode.js`; #99, #100, #82). v1 stays valid until the compiler emits v2.
- **Alternatives:** keep v1 bare toggle timestamps (smaller, ON/OFF implied by position); a binary or frame-based format.
- **Evidence:** both versions are accepted: `node --test test/payload-v2.test.mjs`. Size against the 500 KB target is measured in #80.
- **Weakness:** explicit actions make files larger than v1. No size number exists yet; none should be cited until #80 reports it.

### D7. Torch with screen-flash fallback

- **Choice:** drive the LED through the browser camera torch capability where exposed (`lib/runtime/torch.js`, #22); otherwise flash the screen white and black with a brightness prompt and Wake Lock (`lib/runtime/screenFlash.js`, #23). `lib/runtime/light.js` picks one.
- **Alternatives:** a native app (install friction); screen only (dimmer); an audio cue.
- **Evidence:** `node --test test/torch.test.mjs test/screenFlash.test.mjs`; the iPhone prototype was integrated in #54. The iPhone and Android support matrix is measured in #33.
- **Weakness:** browser torch support varies by OS and browser, and screen flash is dimmer. Which phones get the torch is unknown until #33 reports.

### D8. 3 flashes per second, enforced only by the validator

- **Choice:** the payload validator rejects ON transitions under 334 ms apart (`MIN_ON_GAP_MS` in `lib/compiler/check-payload.mjs`, run by the CLI `lib/compiler/validate-payload.mjs`), so a phone turns on at most 3 times per second (1000 / 334). It runs in the compiler and in `npm run validate`. There are no runtime clamps, consent gates or warnings (#118, #122, #127).
- **Alternatives:** also clamp at runtime in playback; a consent modal; coordinator-side minimums. Earlier versions had these (#62) and they were removed so the rule lives in one place.
- **Evidence:** `node --test test/validate-payload.test.mjs test/snake.test.mjs`; CI runs `npm run validate` on every PR (#36, #49).
- **Weakness:** a payload that bypasses the validator is not checked on the phone. The 3 per second figure is a project choice, not derived from a measurement here.

### D9. Optional Date-header clock offset

- **Choice:** at load, read the HTTP `Date` header from the static host once and apply the offset to playback (`lib/runtime/clock.js`, `lib/runtime/playbackClock.js`; #15, #21, #70, #75). `USE_TIME_OFFSET` in `lib/runtime/config.js` controls it; failure or timeout means offset zero.
- **Alternatives:** trust the phone clock only; NTP-style repeated round trips; a dedicated server-timestamp endpoint.
- **Evidence:** `node --test test/clock.test.mjs test/playbackClock.test.mjs`. Real-phone clock error is not measured yet; see #33 and #90.
- **Weakness:** the `Date` header has one-second resolution and one sample includes network latency. Accuracy on real phones is unmeasured.

### D10. File-based compiler: plan to immutable payload

- **Choice:** a show plan (`shows/plans/`) compiles through the pattern generators into one validated payload (`shows/payloads/`) under a stable show ID (`lib/compiler/build-show.mjs`; #94, #103). Overlapping pulses merge per seat and the result is validated before writing.
- **Alternatives:** compute patterns on the phone at show time; hand-author payload JSON; compile on the server per request.
- **Evidence:** `node --test test/build-show.test.mjs test/ripple.test.mjs test/rowByRow.test.mjs test/colByCol.test.mjs test/snake.test.mjs`. Payload size for a full show is measured in #80.
- **Weakness:** the compiler emits only v1 and the snake is not wired in (#80, #85). The React coordinator does not publish through this path yet (#128).

## Release stages

- **v0, one phone blinks (#78):** one static host, one hardcoded payload, one phone. Open the URL, tap Join, and the phone plays the sample show (#79). Reuses the finished playback, torch and screen-flash code. No seat tap, compiler, coordinator UI or audio.
- **v1, the full classroom:** the whole pipeline running in a Physics building room (#81): seat tap, compiler, publish, coordinator UI, an authored show (#86) and the snake pattern (#85). The proposed classroom editor supports flashlight and screen-color shows.
- **v2:** extras (#5) including the Maryland flag and color screen mode (#67), plus shared pattern management across coordinators (#91).

Each stage is the parent of the one before it in the issue tree (v1 is the parent of v0, v2 of v1), matching the existing #5 and #1 convention.

## Fan flow (user side)

The static fan mockup at `/app/mockup/` loads a whole mock game in one request to `/data/game.json`. The static build publishes the fixture from the repository’s `data/game.json`. A game contains a name, UTC start and end times, a venue with named section grids, and show payloads ordered by start time. The classroom fixture has one section. Selecting it opens a grid of individual seats, and choosing a seat confirms its row and column in the browser.

1. Scan the QR code, land on the mobile site.
2. Enter the section code printed on the ticket/signage.
3. Seat tap: the site shows a rectangle representing the section; the fan taps roughly where their seat is. That point maps to a (row, col) estimate in the section's grid. This is what lets ripples originate from the right place instead of flashing a whole section as one blob.
4. In the planned classroom flow, confirming the seat opens the final button page. It looks up the next shows and caches the selected seat’s published timelines.
5. Waiting screen with a countdown to the show start, then playback, then an ended screen.

## Coordinator flow (event coord side)

A browser-only React coordinator mockup (`apps/coordinator/`) demonstrates the proposed classroom workflow at `/apps/coordinator/`: an overview with current-show seat check-ins first and presets at the bottom (or a create-show prompt when empty), show editing with UTC times and local publication, and event setup. One header button opens a full-page event QR code; there is no separate schedule or activity feed. Its show-specific check-in counts are browser-local mock data and do not change the proposed API’s event-level coverage contract. It seeds fresh sessions and demo resets from the shared mock game and stores subsequent edits and check-ins in the browser. The fixture is a read-only source for both apps. Screen color is represented only in the mockup preview; production color delivery remains a v2 feature.

- Owns the **pattern library** (`lib/patterns/`): ripples, row-by-row sweeps, column-by-column sweeps and the snake. The compiler registers `rowByRow`, `colByCol` and `ripple`; the snake generator is not wired into it yet. The ripple generator (`lib/patterns/ripple.js`) uses section offsets on a shared grid to produce one pulse per reached seat. The row and column sweeps light successive rows or columns in each section. The snake walks a lit segment along a serpentine path through the shared grid. The proposed coordinator service also persists venue layouts, game activity and publication records (decision #3).

- Uses the **pattern editor** to compose a show; the show compiler (`lib/compiler/build-show.mjs`) builds the payload from a show plan and the seat model. It merges overlapping pulses per seat and validates the resulting payload before writing it.
- **Previews** a payload in the laptop simulator (`apps/sim/`, #30): every seat is a dot on a shared grid, driven by one `createPlayback` instance per seat on a fake clock so play, pause and scrub are deterministic. Preview only; it sends nothing.
- **Schedules** shows through the file-based form at `/apps/plan-editor/`, which converts Eastern Time to UTC and downloads a show plan. The form edits, reorders, and previews pattern steps in the plan JSON. `npm run publish:show -- <id>` compiles `shows/plans/<id>.plan.json` into `shows/payloads/<id>.json` under a stable show ID. Merging adds the new payload to static hosting alongside earlier shows.

## Show payload

One immutable JSON file per show (payload version 2, #80) uses `version`, `showId`, `startUtc`, `endUtc`, `sections`, `seats` and an optional global `fallback`. Each section has `rows`, `cols` and an optional `fallback` (#83, below). `seats` maps a seatcode `<section>-<row>-<col>` (zero-based row and col, built and parsed only by `seatcode()` / `parseSeatcode()` in `lib/runtime/seatcode.js`, see Seat model) to an ordered list of events `{ "time": ms from show start, "action": "on" | "off" }`. Times strictly increase, actions alternate starting with `on`, and the last action is `off`. A seat missing from `seats` stays OFF.

The structural schema is `schema/payload-v2.schema.json` and a two-section fixture in `fixtures/sample-show.json`. `lib/compiler/validate-payload.mjs` enforces ordering, alternation, the final OFF, valid coordinates, duration, and ON spacing beyond the structural schema. Version 1 payloads (per-cell toggle arrays) are no longer accepted.

**Planned delivery change:** the publisher partitions the compiled seat map into immutable, individually addressable timelines.

**Payload v2 (#80):** the compiler (`lib/compiler/build-show.mjs`) emits v2: patterns return a flat `{ [seatcode]: events }` map (each pulse is an `on`/`off` pair), and the compiler merges overlapping pulses per seat and validates before writing. The compiler's pattern table is ripple, rowByRow, colByCol and snake. The phone app, simulator and `lib/runtime/playback.js` read a seat's events through `getTimeline(payload, seat)` in `lib/runtime/timeline.js`; `shows/payloads/` and `fixtures/` are v2. Tradeoff: explicit actions make the file larger than bare timestamps; the example full-venue show went from 42074 to 206760 raw bytes (12842 gzip), still under the 500 KB target.

**Phones without usable seat data (#83):** each section may carry an optional `fallback` timeline (`sections.<code>.fallback`) and the payload an optional global default (top-level `fallback`), both in the seat event format. `resolveTimeline(payload, seat)` in `lib/runtime/timeline.js` returns `{ events, source }`: the seat's events (`source: 'seat'`) when `seat` is a cell of a section in the payload, else the section `fallback` (`'section'`) when the section is in the payload but the seat is missing or off the grid, else the global `fallback` (`'default'`), else `[]` (`'none'`, for a clear "not in a seated section" state). `seat` may be a seatcode, `{ section, row, col }`, `{ section }` or null. A cell inside the grid that the show leaves dark stays OFF; fallbacks never override a pattern's darkness. `getTimeline` returns `resolveTimeline(...).events`. The validator holds both kinds of fallback to the same structural and 334 ms ON-spacing checks as seat timelines. Gap filling is **nearest-cell**: the compiler copies the nonempty timeline of the cell nearest the section centre (ties row-major) as the section fallback, and of the cell nearest the centre of the shared `layout` grid as the global default (without a layout, the first section fallback); a section with no lit cell gets no fallback. Rejected: a section-wide pattern (the union of every cell's pulses), which turns a sweep or ripple into one long ON per section and loses the pulse shape, and needs re-merging to stay under the flash cap, whereas a copied cell timeline already passed it. Tradeoff: an unlocated phone lights with its section centre, off by up to half a section; the fallbacks took `shows/payloads/example.json` from 206760 to 208034 raw bytes (12842 to 12986 gzip). Sweeps and ripples tolerate this; bitmap patterns (#67) do not (a centre cell's pixel is wrong for the rest of the section), so #67 must decide whether a bitmap show omits fallbacks. The plan's `fallback` field stays reserved. Phone-side use (no-seat and no-section states in the seat picker) follows #18.

## Show plan

The compiler input (#84), validated by `schema/plan.schema.json` before compiling; `shows/plans/example.plan.json` is the reference. The compiler's field names win over the issue's wording: `pattern` (not `type`) and `offsetMs` (not `startMs`).

- `showId`: letters, digits, hyphens, underscores. `startUtc`, `endUtc`: RFC 3339 date-times; the show lasts `endUtc - startUtc`.
- `layout` (optional): section code to `{ row, col }`, the section's top-left on the shared grid used by ripple and snake. It also declares the participating sections: venue sections missing from `layout` are excluded from the show (no events, absent from the payload's `sections`), and naming a section the venue lacks is an error. Without `layout`, every venue section takes part.
- `steps`: ordered, nonempty. Each is `{ pattern, offsetMs, params }` with `pattern` one of `ripple`, `rowByRow`, `colByCol`, `snake`, `offsetMs` an integer >= 0 (ms from show start), and `params` exactly the fields that pattern accepts (the schema lists them; unknown fields are rejected).
- `fallback` (optional): reserved object; the compiler ignores it and builds payload fallbacks for every show (#83, see Show payload).

**Merge rule.** Each step yields `[on, off]` pulses per seatcode. Overlapping or touching pulses on a seat combine as OR (the union of ON intervals), independent of step order. Alternatives rejected: override or last-writer-wins would let a later step erase an earlier step's light, so reordering steps would change the show; dropping the later pulse loses content silently.

**Normalization.** After sorting by ON time, a pulse whose ON is less than `MIN_ON_GAP_MS` (334 ms) after the previous merged pulse's ON is coalesced into it, bridging the gap so the seat stays lit. Output alternates on/off by construction and no two ON transitions are closer than the validator allows, so overlap can never fail the flash check. Tradeoff: a seat may stay lit slightly longer than either step asked, but nothing disappears and no extra flash is added. The validator remains the single flash check.

Worked example: sweep 1 is `rowByRow` down, `offsetMs` 0, `stepMs` 50, `onMs` 100; sweep 2 is `colByCol` right, `offsetMs` 200, same timing.

| Seat | Sweep 1 | Sweep 2 | Merged events |
|---|---|---|---|
| A-0-0 | on 0, off 100 | on 200, off 300 | on 0, off 300 (200 ms apart, coalesced) |
| A-0-3 | on 0, off 100 | on 350, off 450 | on 0, off 100, on 350, off 450 (350 ms apart, kept) |

## Seat model

A section is modeled as a rectangle divided into a rows x cols grid (#7). `shows/venue.json` stores section codes, display labels, rectangle aspect ratios, and grid dimensions, validated by the adjacent schema. `lib/runtime/seat.js` maps normalized taps to zero-based cells with the origin at top-left and inclusive bottom/right outer edges. The fan's rectangle tap maps to a grid cell, and patterns address cells: ripples radiate from an origin cell, row/col sweeps walk the grid.

**Seatcodes (#82):** `lib/runtime/seatcode.js` is the only module that formats or parses a seatcode. It exports `seatcode(section, row, col)`, `parseSeatcode(code)`, `seatcodes(venue)` (every seatcode, section order then row-major) and `tapToSeatcode(venue, section, x, y)` (via `tapToSeat`). `venue` is any object with a `sections` map of `{ rows, cols }`, so the same calls work on `shows/venue.json` and on a payload. The compiler rejects any pattern output not in `seatcodes()` of the participating sections; patterns, the validator, the simulator (seat ids are seatcodes) and the phone lookup import the module. `test/seatcode.test.mjs` checks tap to seatcode to cell for every venue cell, and that every compiled seatcode of every plan in `shows/plans/` is reachable by a tap and every tap resolves. It lives in `lib/runtime/` because the browser loads it as a plain ES module from the mirrored `lib/` tree, and Node imports the same file. Rejected: keeping the helpers in `payloadV2.js`, which tied the seat identity to one payload version and left enumeration and tap conversion to each caller.

## Timing and clock sync

Playback schedules each on/off toggle against the phone's local clock, offset from the payload's UTC start time. Phone UTC clocks drift only a few seconds at worst, so this is cheap insurance rather than a hard requirement: at load time the site optionally reads the HTTP `Date` header from the static host and applies the offset in playback (#15, #21). `USE_TIME_OFFSET` in `lib/runtime/config.js` defaults on. The app-load `createPlaybackClock()` helper checks once, fixes the session offset after at most two seconds, and supplies it to playback; disabled, failed or timed-out checks use zero. The phone app loads through this helper and uses the same corrected UTC for playback, expiry and completion. No sync traffic during the show.

The browser engine in `lib/runtime/playback.js` anchors corrected UTC to a monotonic clock at start, rechecks every 10 ms, skips elapsed toggles, and serializes device commands.

**Fake-phone harness (#140):** `scripts/fake-phones.mjs` runs a payload across N headless phones on one virtual clock, each through the real seatcode, clock-check, playback and light modules with its own skew, drift and `Date`-header latency. `test/fake-phones.test.mjs` asserts every located phone fires every event, ON spacing holds, and cross-phone spread stays under 1260 ms with the offset on (the 1 s header resolution bounds it). Unlocated phones stay dark; the harness's `locate` option is where #83's fallback plugs in.

## The light: torch and fallback

- **Browser torch:** the website controls the LED where the camera/browser exposes torch support (#22). Rishi’s prototype is a browser test page tested on iPhone; its shared-payload integration lives in `apps/phone/` (#24). No native app installation is required.
- **Web torch layer** where the browser exposes torch control (#22). `lib/runtime/torch.js` supplies `isSupported()`, `start()`, `set(on)`, and `stop()`, detects the live camera capability after permission, and releases capture when stopped or hidden.
- **Fallback everywhere else:** `lib/runtime/screenFlash.js` supplies white/black viewport output, a brightness prompt, optional Screen Wake Lock, and cleanup on Stop or page hiding (#23). `lib/runtime/light.js` selects it after camera setup if torch control is unavailable. Brightness is set manually; Wake Lock depends on browser/OS support. The phone app also falls back on camera permission denial and stops output when the show ends or the screen closes.
- The phone app has a test-now mode that rebases only the loaded timeline for device checks; normal scheduled shows keep their payload UTC times.
- A device test matrix on real iPhones and Androids (#33) happens early so the fallback story is known before demo day.

## Safety

The payload validator (`lib/compiler/check-payload.mjs`; CLI `lib/compiler/validate-payload.mjs`) rejects ON transitions less than 334 ms apart, which caps every phone at 3 flashes per second. It runs when the compiler builds a payload and in `npm run validate`; it is the only flash check. CI (#36) runs lint, unit tests, the coordinator build and `npm run validate` on every PR.

## Progress tracker

The issue tree doubles as the progress tracker. There is no separate tree file: each issue's body starts with `Owner:`, `Parent:` and `Depends on:` lines, and the tracker page ([index.html](index.html), #32) reads the issues from the GitHub API and parses those lines. State comes from the issue itself, so the tracker fills in as issues close with no second source of truth to lag.

## Audio

The classroom demo uses light only. Playback location, delivery and synchronization are open decisions for future audio work (#87).

## Demo room

The demo room for the UMD Toll Physics Building is section `P` in `shows/venue.json`: one rectangle of 5 rows by 5 columns (25 seats), the final grid size the team was given for the demo (#81). It is a single block, so its `layout` offset is `{ "row": 0, "col": 0 }` in plans. This provisional grid is independent of the real stadium venue (#64).

## v2 (after the demo lands)

v2 has v1 as a child and adds extras: ads/sponsor screens, a disruptive-flash button, chat, chants, the Maryland flag and color screen mode (#67), and the FastAPI pattern store (#91). Not scheduled; owners TBD until there are design notes.

## Team

- **Arush**: final coordinator/orchestrator/plumber; ops (repo, CI, hosting, QR codes); networking/outreach and getting this deployed at a real venue.
- **Rishi**: hardware and everything hardware-adjacent: browser torch control, playback, device testing.
- **Turo**: frontend and fullstack; site, coordinator UI, deploy plumbing (with Arush).
- **Ishaan**: patterns and the coordinator-side pattern tooling (with help from the team).
