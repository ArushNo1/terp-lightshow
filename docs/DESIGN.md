# Terp Light Show: Design

Source of truth for what we're building. When this doc and an issue disagree, fix the issue. Original whiteboards: [user flow and architecture](images/whiteboard-flow-architecture.jpeg), [deliverables and owners](images/whiteboard-deploy-user-coord.jpeg).

## The idea

Every phone in a stadium section becomes one pixel of a light show. An event coordinator schedules shows and picks patterns; fans' phones flash on and off in sync to draw ripples and sweeps across the stands.

## Core design decisions

1. **Download once, play local.** Today the player consumes one whole-show JSON file. The planned coordinator publisher generates one immutable timeline per seat before fan download. Each phone plays against the published UTC start and end times.
2. **Pre-scheduled shows.** Activating a game opens the session. Publishing commits a fixed schedule. The cutoff for adding or editing a show is two minutes before start, shortened to 15 seconds for the classroom.
3. **Hybrid classroom demo.** Vercel deploys the repo as two services: `site` (the static build of `scripts/build-site.sh`) and `api` (FastAPI in `backend/`, public at `/api/*`). Today the API only lists demo venues (`GET /api/venues`). The proposed service adds the coordinator editor, session activation, publishing and anonymous seat coverage. The static host serves finalized timelines. Once cached, playback works through a service or network outage. The existing file-based compiler and static hosting flow remain available.
4. **One QR for everyone.** A single QR code for the whole venue. The fan tells the site where they sit; the site does the rest.

## Release stages

- **v0, one phone blinks (#78):** one static host, one hardcoded payload, one phone. Open the URL, tap Join, and the phone plays the sample show (#79). Reuses the finished playback, torch and screen-flash code. No seat tap, compiler, coordinator UI or audio.
- **v1, the full classroom:** the whole pipeline running in a Physics building room (#81): seat tap, compiler, publish, coordinator UI, an authored show (#86) and the snake pattern (#85). The proposed classroom editor supports flashlight and screen-color shows.
- **v2:** extras (#5) including the Maryland flag and color screen mode (#67), plus shared pattern management across coordinators (#91).

Each stage is the parent of the one before it in the issue tree (v1 is the parent of v0, v2 of v1), matching the existing #5 and #1 convention.

## Fan flow (user side)

The static fan mockup at `/apps/mockup/` previews stadium section and seat selection with sample data. Its show controls are disabled. The Vercel site serves it on the same origin as `/api/*` for future integration.

1. Scan the QR code, land on the mobile site.
2. Enter the section code printed on the ticket/signage.
3. Seat tap: the site shows a rectangle representing the section; the fan taps roughly where their seat is. That point maps to a (row, col) estimate in the section's grid. This is what lets ripples originate from the right place instead of flashing a whole section as one blob.
4. In the planned classroom flow, confirming the seat opens the final button page. It looks up the next shows and caches the selected seat’s published timelines.
5. Waiting screen with a countdown to the show start, then playback, then an ended screen.

## Coordinator flow (event coord side)

A browser-only React coordinator mockup (`apps/coordinator/`) demonstrates the proposed classroom workflow at `/apps/coordinator/`: an overview with current-show seat check-ins first and presets at the bottom (or a create-show prompt when empty), show editing with UTC times and local publication, and event setup. One header button opens a full-page event QR code; there is no separate schedule or activity feed. Its show-specific check-in counts are browser-local mock data and do not change the proposed API’s event-level coverage contract. It uses local demo state; it does not implement the proposed API, compile phone payloads, change the current payload contract, or deliver shows to participants. Screen color is represented only in the mockup preview; production color delivery remains a v2 feature.

- Owns the **pattern library** (`lib/patterns/`): ripples, row-by-row sweeps, column-by-column sweeps and the snake. The compiler registers `rowByRow`, `colByCol` and `ripple`; the snake generator is not wired into it yet. The ripple generator (`lib/patterns/ripple.js`) uses section offsets on a shared grid to produce one pulse per reached seat. The row and column sweeps light successive rows or columns in each section. The snake walks a lit segment along a serpentine path through the shared grid. The proposed coordinator service also persists venue layouts, game activity and publication records (decision #3).

- Uses the **pattern editor** to compose a show; the show compiler (`lib/compiler/build-show.mjs`) builds the payload from a show plan and the seat model. It merges overlapping pulses per seat and validates the resulting payload before writing it.
- **Previews** a payload in the laptop simulator (`apps/sim/`, #30): every seat is a dot on a shared grid, driven by one `createPlayback` instance per seat on a fake clock so play, pause and scrub are deterministic. Preview only; it sends nothing.
- **Schedules** shows through the file-based form at `/apps/plan-editor/`, which converts Eastern Time to UTC and downloads a show plan. The form edits, reorders, and previews pattern steps in the plan JSON. `npm run publish:show -- <id>` compiles `shows/plans/<id>.plan.json` into `shows/payloads/<id>.json` under a stable show ID. Merging adds the new payload to static hosting alongside earlier shows.

## Show payload

One immutable JSON file per show uses `version`, `showId`, `startUtc`, `endUtc`, and `sections`. Each section has `rows`, `cols`, and a `cells` map keyed by zero-based `"row,col"`. Each cell contains strictly increasing toggle milliseconds from show start, initially OFF, alternating ON/OFF and ending OFF. Missing cells stay OFF.

The structural schema is `schema/show.schema.json` and a two-section fixture in `fixtures/sample-show.json`. Semantic validation must enforce ordering, even toggle count, valid coordinates, duration, and ON spacing beyond the structural schema.

**Planned delivery change:** the publisher partitions the compiled seat map into immutable, individually addressable timelines.

**Payload v2 (#80, in progress):** explicit per-seatcode event lists, `[{ "time": ms, "action": "on" | "off" }, ...]`, keyed by a seatcode from `lib/runtime/payloadV2.js` (`seatcode()` / `parseSeatcode()`, #82). Shipped: `schema/payload-v2.schema.json`, the validator and `lib/runtime/playback.js` accept both v1 and v2, and the compiler emits v2: patterns return a flat `{ [seatcode]: events }` map (each pulse is an `on`/`off` pair), `build-show.mjs` merges overlapping pulses per seat and validates before writing. The compiler's pattern table is ripple, rowByRow, colByCol and snake. Not yet: the phone app and simulator only load v1, and the committed `shows/payloads/` and `fixtures/` are still v1 (slices 4/5 and 5/5). Tradeoff: explicit actions make the file larger than bare timestamps; the example full-venue show went from 42074 to 206760 raw bytes (12842 gzip), still under the 500 KB target.

**Phones without usable seat data (#83):** a missing seat tap, a wrong tap or a section with no data currently leaves the phone dark. The payload will carry a per-section fallback timeline and a global default, so these fans take part in the show. Sweeps and ripples tolerate such gaps; bitmap patterns (#67) do not.

## Seat model

A section is modeled as a rectangle divided into a rows x cols grid (#7). `shows/venue.json` stores section codes, display labels, rectangle aspect ratios, and grid dimensions, validated by the adjacent schema. `lib/runtime/seat.js` maps normalized taps to zero-based cells with the origin at top-left and inclusive bottom/right outer edges. The fan's rectangle tap maps to a grid cell, and patterns address cells: ripples radiate from an origin cell, row/col sweeps walk the grid.

## Timing and clock sync

Playback schedules each on/off toggle against the phone's local clock, offset from the payload's UTC start time. Phone UTC clocks drift only a few seconds at worst, so this is cheap insurance rather than a hard requirement: at load time the site optionally reads the HTTP `Date` header from the static host and applies the offset in playback (#15, #21). `USE_TIME_OFFSET` in `lib/runtime/config.js` defaults on. The app-load `createPlaybackClock()` helper checks once, fixes the session offset after at most two seconds, and supplies it to playback; disabled, failed or timed-out checks use zero. The phone app loads through this helper and uses the same corrected UTC for playback, expiry and completion. No sync traffic during the show.

The browser engine in `lib/runtime/playback.js` anchors corrected UTC to a monotonic clock at start, rechecks every 10 ms, skips elapsed toggles, and serializes device commands.

## The light: torch and fallback

- **Browser torch:** the website controls the LED where the camera/browser exposes torch support (#22). Rishi’s prototype is a browser test page tested on iPhone; its shared-payload integration lives in `apps/phone/` (#24). No native app installation is required.
- **Web torch layer** where the browser exposes torch control (#22). `lib/runtime/torch.js` supplies `isSupported()`, `start()`, `set(on)`, and `stop()`, detects the live camera capability after permission, and releases capture when stopped or hidden.
- **Fallback everywhere else:** `lib/runtime/screenFlash.js` supplies white/black viewport output, a brightness prompt, optional Screen Wake Lock, and cleanup on Stop or page hiding (#23). `lib/runtime/light.js` selects it after camera setup if torch control is unavailable. Brightness is set manually; Wake Lock depends on browser/OS support. The phone app also falls back on camera permission denial and stops output when the show ends or the screen closes.
- The phone app has a test-now mode that rebases only the loaded timeline for device checks; normal scheduled shows keep their payload UTC times.
- A device test matrix on real iPhones and Androids (#33) happens early so the fallback story is known before demo day.

## Safety

The payload validator (`lib/compiler/validate-payload.mjs`) rejects ON transitions less than 334 ms apart, which caps every phone at 3 flashes per second. It runs when the compiler builds a payload and in `npm run validate`; it is the only flash check. CI (#36) runs lint, unit tests, the coordinator build and `npm run validate` on every PR.

## Progress tracker

The issue tree doubles as the progress tracker. There is no separate tree file: each issue's body starts with `Owner:`, `Parent:` and `Depends on:` lines, and the tracker page ([index.html](index.html), #32) reads the issues from the GitHub API and parses those lines. State comes from the issue itself, so the tracker fills in as issues close with no second source of truth to lag.

## Audio

The classroom demo uses light only. Playback location, delivery and synchronization are open decisions for future audio work (#87).

## Demo room

The proposed demo layout for the UMD Toll Physics Building is one rectangle with seven rows and six columns (#81), targeting up to 35 participants. This provisional grid is independent of the real stadium venue (#64).

## v2 (after the demo lands)

v2 has v1 as a child and adds extras: ads/sponsor screens, a disruptive-flash button, chat, chants, the Maryland flag and color screen mode (#67), and the FastAPI pattern store (#91). Not scheduled; owners TBD until there are design notes.

## Team

- **Arush**: final coordinator/orchestrator/plumber; ops (repo, CI, hosting, QR codes); networking/outreach and getting this deployed at a real venue.
- **Rishi**: hardware and everything hardware-adjacent: browser torch control, playback, device testing.
- **Turo**: frontend and fullstack; site, coordinator UI, deploy plumbing (with Arush).
- **Ishaan**: patterns and the coordinator-side pattern tooling (with help from the team).
