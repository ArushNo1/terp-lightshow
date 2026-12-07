# Terp Light Show: Design

Source of truth for what we're building. When this doc and an issue disagree, fix the issue. Original whiteboards: [user flow and architecture](images/whiteboard-flow-architecture.jpeg), [deliverables and owners](images/whiteboard-deploy-user-coord.jpeg).

## The idea

Every phone in a stadium section becomes one pixel of a light show. An event coordinator schedules shows and picks patterns; fans' phones flash on and off in sync to draw ripples and sweeps across the stands.

## Core design decisions

1. **Download once, play local.** The whole show is one small JSON payload, downloaded when the fan joins. During the show there is zero network traffic: playback is driven by the phone's own clock against the payload's UTC start time. Stadium wifi and cell congestion are irrelevant at showtime.
2. **Pre-scheduled shows.** The coordinator schedules shows ahead of time (start/end). Nothing is triggered live, which keeps event-night load near zero.
3. **Static at showtime, FastAPI only for coordinators (hybrid, decided Dec 3).** The fan-facing site and show payloads are static: payloads are generated at publish time and served as static files, with no showtime backend. A coordinator-side FastAPI backend stores and loads patterns shared across coordinators; it is never in the show-time path, so a FastAPI outage cannot affect a published show. Tradeoff: one small service to run in exchange for a shared pattern library instead of passing files around. **Deferred to v2 (#91):** v1 coordinators use the file-based flow (plan files, `scripts/build-show.mjs`, #27 to #29) and pass plan files around. The site is hosted on GitHub Pages (branch-based, so every PR also gets a preview URL), with a planned move to Cloudflare Pages for its larger CDN; payloads live under `public/shows/` and are served as `application/json` (details, cache headers and the no-secrets fallback in [hosting.md](hosting.md)).
4. **One QR for everyone.** A single QR code for the whole venue. The fan tells the site where they sit; the site does the rest.

## Release stages

- **v0, one phone blinks (#78):** one static host, one hardcoded payload, one phone. Open the URL, accept the photosensitivity warning, tap Join, and the phone plays the sample show (#79). Reuses the finished playback, torch, screen-flash and safety code. No seat tap, compiler, coordinator UI or audio.
- **v1, the full classroom:** the whole pipeline running in a Physics building room (#81): seat tap, compiler, publish, coordinator UI, an authored show (#86) and the snake pattern (#85). Phones are torch or screen-flash only.
- **v2:** extras (#5) including the Maryland flag and color screen mode (#67), plus the FastAPI pattern store (#91).

Each stage is the parent of the one before it in the issue tree (v1 is the parent of v0, v2 of v1), matching the existing #5 and #1 convention.

## Fan flow (user side)

1. Scan the QR code, land on the mobile site.
2. Enter the section code printed on the ticket/signage.
3. Seat tap: the site shows a rectangle representing the section; the fan taps roughly where their seat is. That point maps to a (row, col) estimate in the section's grid. This is what lets ripples originate from the right place instead of flashing a whole section as one blob.
4. The site downloads the show payload and caches it. The section code indexes into the payload, and the (row, col) pick the phone's own on/off timeline.
5. Waiting screen with a countdown to the show start, then playback, then an ended screen.
6. Photosensitivity warning is shown before joining a show.

## Coordinator flow (event coord side)

A browser-only React [coordinator mockup](coordinator-mockup.md) demonstrates the proposed classroom workflow at `/coordinator/`: an overview with current-show seat check-ins first and presets at the bottom (or a create-show prompt when empty), show editing with UTC times and local publication, and event setup. One header button opens a full-page event QR code; there is no separate schedule or activity feed. Its show-specific check-in counts are browser-local mock data and do not change the proposed API’s event-level coverage contract. It uses local demo state; it does not implement the proposed API, compile phone payloads, change the current payload contract, or deliver shows to participants. Screen color is represented only in the mockup preview; production color delivery remains a v2 feature.

- Owns the **pattern library**: ripples, row-by-row sweeps, column-by-column sweeps. The [ripple generator](ripple.md) uses section offsets on a shared grid to produce one pulse per reached seat. The [row and column sweeps](row-sweep.md) light successive rows or columns in each section. The [snake](snake.md) walks a lit segment along a serpentine path through the shared grid and rejects loops that would revisit a seat within 334 ms. Only pattern data is stored, in the coordinator-side FastAPI backend (decision #3).
- Uses the **pattern editor** to compose a show; the [show compiler](show-compiler.md) builds the payload from a show plan and the seat model. It merges overlapping pulses per seat and validates the resulting payload before writing it.
- **Previews** a payload in the [laptop simulator](simulator.md) (`src/sim/`, published at `/sim/`, #30): every seat is a dot on a shared grid, driven by one `createPlayback` instance per seat on a fake clock so play, pause and scrub are deterministic. Preview only; it sends nothing and does not replace the phone-side cap.
- **Schedules** shows (start/end) and **publishes**: payloads are built and deployed to static hosting ahead of the event.

## Show payload

One immutable JSON file per show uses `version`, `showId`, `startUtc`, `endUtc`, and `sections`. Each section has `rows`, `cols`, and a `cells` map keyed by zero-based `"row,col"`. Each cell contains strictly increasing toggle milliseconds from show start, initially OFF, alternating ON/OFF and ending OFF. Missing cells stay OFF.

The contract is documented in [payload-schema.md](payload-schema.md), with structural schema in `schema/show.schema.json` and a two-section fixture in `examples/sample-show.json`. Semantic validation must enforce ordering, even toggle count, valid coordinates, duration, and the 3 flashes/sec cap beyond the structural schema.

**Planned change (#80):** the toggle arrays above become explicit per-seatcode event lists, `[{ "time": ms, "action": "on" | "off" }, ...]`, keyed by a seatcode built in one shared module (#82). Tradeoff: explicit actions make the file larger than bare timestamps, so #80 measures size before and after against the 500 KB target. Until #80 merges, the format above is authoritative.

**Phones without usable seat data (#83):** a missing seat tap, a wrong tap or a section with no data currently leaves the phone dark. The payload will carry a per-section fallback timeline and a global default, still subject to the 3 flashes/sec cap, so these fans take part in the show. Sweeps and ripples tolerate such gaps; bitmap patterns (#67) do not.

## Seat model

A section is modeled as a rectangle divided into a rows x cols grid (#7). `data/venue.json` stores section codes, display labels, rectangle aspect ratios, and grid dimensions, validated by the adjacent schema. `src/lib/seat.js` maps normalized taps to zero-based cells with the origin at top-left and inclusive bottom/right outer edges. See [seat-model.md](seat-model.md) for the formulas and boundary rules. The fan's rectangle tap maps to a grid cell, and patterns address cells: ripples radiate from an origin cell, row/col sweeps walk the grid.

## Timing and clock sync

Playback schedules each on/off toggle against the phone's local clock, offset from the payload's UTC start time. Phone UTC clocks drift only a few seconds at worst, so this is cheap insurance rather than a hard requirement: at load time the site optionally reads the HTTP `Date` header from the static host and applies the offset in playback (#15, #21). `USE_TIME_OFFSET` in `src/lib/config.js` defaults on. The app-load `createPlaybackClock()` helper checks once, fixes the session offset after at most two seconds, and supplies it to playback; disabled, failed or timed-out checks use zero. The torch lab loads through this helper and uses the same corrected UTC for playback, expiry and completion. No sync traffic during the show.

The browser engine in `src/lib/playback.js` anchors corrected UTC to a monotonic clock at start, rechecks every 10 ms, skips elapsed toggles, and serializes device commands. See [playback.md](playback.md).

## The light: torch and fallback

- **Browser torch:** the website controls the LED where the camera/browser exposes torch support (#22). Rishi’s prototype is a browser test page tested on iPhone; its shared-payload integration lives in `apps/torch-lab/` (#24). No native app installation is required. See [browser-handoff.md](browser-handoff.md).
- **Web torch layer** where the browser exposes torch control (#22). `src/lib/torch.js` supplies `isSupported()`, `start()`, `set(on)`, and `stop()`, detects the live camera capability after permission, and releases capture when stopped or hidden. See [torch.md](torch.md) for typed errors and device checks.
- **Fallback everywhere else:** `src/lib/screenFlash.js` supplies white/black viewport output, a brightness and photosensitivity acknowledgment, optional Screen Wake Lock, and cleanup on Stop or page hiding (#23). `src/lib/light.js` selects it after camera setup if torch control is unavailable. Brightness is set manually; Wake Lock depends on browser/OS support. See [screen-flash.md](screen-flash.md) for integration and phone verification. The torch lab also falls back on camera permission denial, starts the loaded timeline after screen acknowledgment, and stops output when the show ends or the screen closes.
- A device test matrix on real iPhones and Androids (#33) happens early so the fallback story is known before demo day.

## Safety

- `safetySession.request()` displays a photosensitivity warning once per page session before joining a show; playback start blocks until accepted (#26). See [safety.md](safety.md).
- Hard cap of 3 flashes/second per phone, enforced in the pattern compiler/validator (#9) and clamped again on the phone during playback (#26). The shared runtime guard spaces ON commands by at least 334 ms from completion, including across player restarts; excessive timelines are clamped while malformed timelines are rejected.
- CI (#36) runs lint, unit tests and `npm run validate` on every PR, with the validation script checking the sample payload. Validator tests include an unsafe timeline that spans a clock-second boundary.

## Progress tracker

The issue tree doubles as the progress tracker. There is no separate tree file: each issue's body starts with `Owner:`, `Parent:` and `Depends on:` lines, and the tracker page ([index.html](index.html), #32; React version #45) reads the issues from the GitHub API and parses those lines. State comes from the issue itself, so the tracker fills in as issues close with no second source of truth to lag.

## Audio

Audio is not part of v0 or the phones. Phones stay silent. For a show with music, the venue PA plays the track and the coordinator starts it at `startUtc`; the show is authored against the track using a beat map (#87, v1 stretch). Rejected: playing audio on each phone, which needs autoplay unlocks and adds per-device drift and loudness problems.

## Demo room

The v1 demo runs in a Physics building classroom (#81), added to `data/venue.json` with real row and column counts and a `layout`. It is separate from the real UMD game venue (#64). The room is small, so every phone counts: the show is designed to survive unlocated and late phones (#83, #86).

## v2 (after the demo lands)

v2 has v1 as a child and adds extras: ads/sponsor screens, a disruptive-flash button, chat, chants, the Maryland flag and color screen mode (#67), and the FastAPI pattern store (#91). Not scheduled; owners TBD until there are design notes.

## Team

- **Arush**: final coordinator/orchestrator/plumber; ops (repo, CI, hosting, QR codes); networking/outreach and getting this deployed at a real venue.
- **Rishi**: hardware and everything hardware-adjacent: browser torch control, playback, device testing.
- **Turo**: frontend and fullstack; site, coordinator UI, deploy plumbing (with Arush).
- **Ishaan**: patterns and the coordinator-side pattern tooling (with help from the team).

The manual torch lab includes an explicit test-now mode that rebases only the loaded timeline for device checks; normal scheduled shows retain their payload UTC times.
