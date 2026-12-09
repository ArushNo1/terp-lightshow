# Terp Light Show: Design

Source of truth for what we're building. When this doc and an issue disagree, fix the issue. Original whiteboards: [user flow and architecture](images/whiteboard-flow-architecture.jpeg), [deliverables and owners](images/whiteboard-deploy-user-coord.jpeg).

## The idea

Every phone in a stadium section becomes one pixel of a light show. An event coordinator schedules shows and picks patterns; fans' phones flash on and off in sync to draw ripples and sweeps across the stands.

## Core design decisions

1. **Download once, play local** ([D1](#d1-download-once-play-local)). The player downloads one whole-show JSON payload before the show and plays it from memory against the published UTC start and end times.
2. **Pre-scheduled shows** ([D2](#d2-pre-scheduled-shows)). Activating a game opens the session. Publishing commits a schedule, which a coordinator can still unpublish at any time. The cutoff for adding or editing a show is two minutes before start, shortened to 15 seconds for the classroom.
3. **Coordinator API on MongoDB** ([D3](#d3-static-site-plus-a-fastapi-coordinator-api-on-mongodb), [D10](#d10-one-compiler-cli-browser-and-a-private-compile-service)). Vercel deploys three services: `site` (the static build of `scripts/build-site.sh`), `api` (FastAPI in `backend/`, public at `/api/*`, data in MongoDB) and `compiler` (a private Node service that runs `lib/compiler`). The coordinator creates sessions, edits and publishes shows through the API; fans fetch the schedule and an immutable, CDN-cached payload before the show. Once downloaded, playback works through an API or network outage. The file-based compiler CLI remains for checked-in shows.
4. **One QR for everyone** ([D4](#d4-one-qr-for-everyone), [D5](#d5-seat-tap-grid-with-fallback)). A single QR code for the whole venue. The fan tells the site where they sit; the site does the rest.
5. **Also recorded:** payload v2 events ([D6](#d6-payload-v2-explicit-per-seatcode-events)), torch with screen fallback ([D7](#d7-torch-with-screen-flash-fallback)), the 3 flashes per second validator cap ([D8](#d8-3-flashes-per-second-enforced-only-by-the-validator)) and the clock offset ([D9](#d9-clock-offset-from-a-multi-sample-time-endpoint)).

## Decisions

One entry per core decision. Evidence is a file, test, command or merged PR in this repo, or the open issue that will produce the measurement. No number appears here without the command or file that produces it.

### D1. Download once, play local

- **Choice:** each phone downloads the show once and schedules every toggle against its own clock, offset from `startUtc` (`lib/runtime/playback.js`).
- **Alternatives:** a realtime push channel (WebSocket or server-sent events) driving each flash; polling a server for the current frame.
- **Evidence:** the engine needs no network after load: `node --test test/playback.test.mjs`. The static-hosting path is merged in #51 and #119. Joining is one request (#181): the first schedule load is `?inline=1`, which carries the payloads (see Coordinator API). Measured with a stubbed API in a browser, the join path went from 1 schedule + 2 payload requests (two shows) to 1 schedule + 0 payload requests, plus 8 `/api/time` samples either way; one-show demo session schedule response 394 B raw / 272 B gzip became 16257 B raw / 1149 B gzip inlined, and a one-show `example.json` session 394 B / 270 B became 208463 B / 12433 B. Offline behavior on real phones is measured in #33.
- **Weakness:** a phone that never loads the payload, or whose clock is far off, is dark or out of step. Clock drift is the only sync source (D9).

### D2. Pre-scheduled shows

- **Choice:** a show is committed to a fixed schedule before fans download it; the edit cutoff is two minutes before start (15 seconds in the classroom). Publishing commits the schedule, but a coordinator can unpublish any time, even mid-show, to fix a mistake (#157).
- **Alternatives:** a live "go" button that triggers all phones; an operator editing patterns during the show.
- **Evidence:** the plan-to-payload flow is `npm run publish:show` (#94, #103); scheduling tests are in `test/coordinator-schedule.test.mjs`. The API enforces the cutoff on create, edit and publish (not on unpublish or on deleting a draft) (#108, [Coordinator API](#coordinator-api)).
- **Weakness:** no last-second changes; a late reschedule needs fans to refetch. The cutoff values are decisions, not measurements; show-day behavior is checked in #90. Unpublish reaches phones only at their next schedule refresh (at most 20 s plus the 5 s cache); a phone that is offline then keeps playing the show it already downloaded. The same holds across reloads: a phone that stays offline reloads from its saved schedule and keeps a show unpublished in the meantime until its next successful refresh (#19).

### D3. Static site plus a FastAPI coordinator API on MongoDB

- **Choice:** Vercel hosts `site` (static, from `scripts/build-site.sh`), `api` (FastAPI, `backend/`) and `compiler` (private Node, `compiler/`) per `vercel.json` (#119, #128). Coordinator state and published payloads live in MongoDB (Atlas free tier; any MongoDB reachable through `MONGODB_URI`). Fans download a published payload once from `GET /api/shows/{id}/payload`, which is immutable and sent with long-lived CDN cache headers, so the API is in the pre-show download path but never in the show-time path. Contract: [Coordinator API](#coordinator-api).
- **Alternatives:** payloads in Vercel Blob with metadata in MongoDB (truly static payloads, but a second store and token); MongoDB for drafts with payloads still committed to git (no live publishing: every show needs a commit and redeploy, which the 15 s classroom cutoff cannot accommodate); a file or SQLite store (Vercel functions have no persistent disk); GitHub Pages plus a separate API host (dropped in #123); Cloudflare (#58).
- **Evidence:** backend tests run against mongomock: `python -m unittest discover -s backend -t .` (#105 onward). `npm run build:site` produces the static output.
- **Weakness:** a fan who opens the site while the API is down cannot fetch a schedule or payload; a phone that already downloaded keeps playing. Atlas free tier limits (512 MB, shared CPU) and load on `/api/*` are unmeasured (#90).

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

### D9. Clock offset from a multi-sample time endpoint

- **Choice:** at load, the fan app takes 8 sequential samples of `GET /api/time` (`{ serverMs }`, no auth, `Cache-Control: no-store`), discards the first, times each round trip on `performance.now()` and keeps the smallest-rtt sample: offset = serverMs - (wall at send + rtt/2), so the error is bounded by rtt/2 (`syncClock` in `lib/runtime/clock.js`, `lib/runtime/playbackClock.js`; #15, #21, #70, #75, #173). Fallbacks: the HTTP `Date` header read (1 s resolution, the old D9), then offset zero; the whole check times out after 3 s. `info()` exposes offset, rtt and method. The clock re-syncs every 5 minutes but skips while a playback is running; playback freezes its offset at `start()`. Pages without `/api` (the static phone page) keep the Date-header path. `USE_TIME_OFFSET` in `lib/runtime/config.js` controls it. `?sync-test` on the fan app flashes the light on every corrected-UTC second for filming phones side by side.
- **Alternatives:** a single Date-header read (about 1 s error, the previous choice, measured ~1000 ms cross-phone spread in the harness); reading the second edge of the Date header by polling (many requests for about rtt/2 precision, no better than the endpoint); trusting the phone clock only (seconds of skew).
- **Evidence:** `node --test test/syncClock.test.mjs test/clock.test.mjs test/playbackClock.test.mjs test/fake-phones.test.mjs` and `backend/test_time.py`. In the fake-phone harness with per-request asymmetric jitter of 20 to 80 ms each way, cross-phone spread is at most 60 ms (37 to 47 ms measured); at 20 to 150 ms each way it is about 100 ms, against about 1000 ms for the Date header alone. Real-phone spread (slo-mo video of 4+ phones) is still to be measured.
- **Weakness:** the `Date` header has one-second resolution and one sample includes network latency. Accuracy on real phones is unmeasured.

### D10. One compiler: CLI, browser and a private compile service

- **Choice:** a show plan compiles through the pattern generators into one validated payload. The same JavaScript module runs in three places: the CLI (`npm run publish:show`, `shows/plans/` to `shows/payloads/`; #94, #103), the coordinator browser bundle (instant preview while editing), and the private `compiler` service, which `api` calls over a Vercel service binding (`COMPILER_URL`) to compile and validate on preview and publish. Overlapping pulses merge per seat and the result is validated before it is stored or written.
- **Alternatives:** call `node` as a subprocess from FastAPI (Vercel's Python runtime has no Node); port the compiler and validator to Python (two implementations of the flash check, against D8); trust a payload compiled in the browser (an API client could store an unvalidated payload); compute patterns on the phone at show time.
- **Evidence:** `node --test test/build-show.test.mjs test/ripple.test.mjs test/rowByRow.test.mjs test/colByCol.test.mjs test/snake.test.mjs`. Payload size for a full show is measured in #80.
- **Weakness:** publishing depends on two services being up (`api` and `compiler`); the browser preview and the stored payload come from the same code but separate runs.

## Release stages

- **v0, one phone blinks (#78):** one static host, one hardcoded payload, one phone. Open the URL, tap Join, and the phone plays the sample show (#79). Reuses the finished playback, torch and screen-flash code. No seat tap, compiler, coordinator UI or audio.
- **v1, the full classroom:** the whole pipeline running in a Physics building room (#81): seat tap, compiler, publish, coordinator UI, an authored show (#86) and the snake pattern (#85). Classroom shows are flashlight only.
- **v2:** extras (#5) including the Maryland flag and color screen mode (#67), plus shared pattern management across coordinators (#91).

Each stage is the parent of the one before it in the issue tree (v1 is the parent of v0, v2 of v1), matching the existing #5 and #1 convention.

## Fan flow (user side)

The fan app at `/app/mockup/` opens with `?session=<id>` from the event QR code and loads `GET /api/sessions/{id}/schedule`: the session name, its section grids and the published shows that have not ended. Selecting a section opens a grid of individual seats, and choosing a seat confirms its row and column in the browser. `apps/phone/` stays a device-test page for one payload and one seat.

1. Scan the QR code, land on the mobile site.
2. Enter the section code printed on the ticket/signage.
3. Seat tap: the site shows a rectangle representing the section; the fan taps roughly where their seat is. That point maps to a (row, col) estimate in the section's grid. This is what lets ripples originate from the right place instead of flashing a whole section as one blob.
4. Confirming the seat opens the final button page. The fan taps it to enable the light (camera permission needs a tap) and the app resolves the seat's timeline (`resolveTimeline`, with fallbacks). Payloads do not wait for the tap, and joining is one request: the first schedule load is `?inline=1`, so the upcoming shows' payloads arrive with it and go straight into the payload store (no per-show GET). Refreshes every 20 s are metadata-only; a show that first appears in a refresh, or one whose payload did not fit the inline budget, is downloaded once through its `payloadUrl`, and failures retry on the next refresh.
5. Waiting screen with a countdown to the show start, then playback, then an ended screen. Downloaded payloads and the last schedule persist across reloads (#19, `lib/runtime/offlineStore.js`): each payload goes into the Cache API (`terp-payloads`, keyed by its `payloadUrl`, never stale because the URL carries the per-publish version) and each successful schedule load into `localStorage` `terp-schedule-<session>` as `{ savedAt, schedule }` without inline payloads. On load, the network schedule always wins; only when that request fails does the app start from the saved schedule and show "Offline: showing the last schedule" until a 20 s refresh succeeds. Payloads are read from the store before any GET, so a reload during an API outage still reaches the countdown and plays. Each successful (network) refresh prunes stored payloads whose show ended or whose `payloadUrl` left the schedule, so a republished show's new payload is fetched and the old one deleted. Without Cache API or `localStorage` (or when they throw) the app runs as before with no persistence. Opening the page with no connection at all needs a service worker and is out of scope. Phones cache payloads and players by `payloadUrl` and stop any show that leaves the schedule or returns at a new `payloadUrl` (unpublished or republished), so the light goes dark within one schedule refresh.

## Coordinator flow (event coord side)

The React coordinator (`apps/coordinator/`, at `/apps/coordinator/`) works against the [Coordinator API](#coordinator-api): a sidebar with the event name and two pages, Shows (the session's shows and templates, or a create-event prompt when empty) and Settings (create and activate a session); a show editor opened from a show, with an Event › Show breadcrumb back to Shows, that composes plan steps and previews them; and publishing and unpublishing. The hierarchy is Event › Show › Step. The UI calls presets "templates"; the API, routes and stored data keep `presets`. One header button opens a full-page event QR code that links fans to the session. There is no activity feed and no seat check-in tracking: at stadium scale the system does not count or track individual phones. Screen color is a v2 feature (#67); shows are flashlight only.

- Owns the **pattern library** (`lib/patterns/`): ripples, row-by-row sweeps, column-by-column sweeps, the snake, strobe, morse and the `frames` flipbook (see Show plan). The compiler's pattern table lists all of them. The ripple generator (`lib/patterns/ripple.js`) uses section offsets on a shared grid to produce one pulse per reached seat. The row and column sweeps light successive rows or columns in each section. The snake walks a lit segment along a serpentine path through the shared grid.

- **Composes** a show in the ShowEditor as ordered plan steps (`pattern`, `offsetMs`, `params`, see Show plan), the same shape the compiler reads; the separate `/apps/plan-editor/` form folds into it (#130). A timeline (#165, `Timeline.jsx`) shows one lane per step, each block spanning that step compiled alone (`stepSpanMs`); dragging a block sets `offsetMs` (100 ms snap, 10 ms with Alt). The editor shows and accepts every time in seconds but stores integer milliseconds, so the plan format is unchanged. Steps collapse to a one-line summary, and a ripple's origin is set by clicking a seat. Times are entered and shown in the browser's time zone and sent to the API as UTC (`startUtc`/`endUtc`); the publish review repeats the start in UTC to cross-check. Start quick picks (#171) offer the four shortest of +1, 2, 3, 5, 10 and 30 minutes that clear the session's `leadTimeS` plus 5 s, "After last show" while another show is still to come, and a typed offset (`90s`, `5m`, `1h30m`); each writes an absolute start once rather than sliding with the clock.
- **Previews** by compiling in the browser with the shared compiler module and playing the result through the simulator model (`apps/sim/model.js`, #30): one `createPlayback` per seat on a fake clock, so play, pause and scrub are deterministic. Validation errors, including the flash check, show live while editing (a missing show name waits for the first save attempt). Edits keep the preview position, the timeline ruler scrubs it, and "Preview this step" compiles one step alone at its own timing.
- **End time** is computed by the editor: start plus the last OFF across all steps plus 1 s, rounded up to a whole second; it is read-only. Published shows have an Unpublish button (`POST /api/shows/{id}/unpublish`) that returns them to draft, after which they can be edited (before the cutoff), deleted or republished.
- **Publishes** through `POST /api/shows/{id}/publish`: the API compiles the stored draft with the `compiler` service, validates it, stores the immutable payload and adds the show to the session schedule.
- Checked-in shows still compile with `npm run publish:show -- <id>` (`shows/plans/<id>.plan.json` to `shows/payloads/<id>.json`).

## Coordinator API

FastAPI in `backend/`, public at `/api/*` (decision #3, #91, #105–#110, #112). JSON in and out; every error is `{"code": "<reason>"}` (plus `message` for validation errors) with the status below.

**Storage (MongoDB, database `MONGODB_DB`, default `terp_lightshow`):**

| Collection | Document |
|---|---|
| `presets` | `{_id, name, steps, createdAt, updatedAt}`: a reusable list of plan steps |
| `sessions` | `{_id, name, sections, layout, leadTimeS, state, createdAt, activatedAt}`: `sections` and `layout` are snapshotted from `shows/venue.json` at creation; `state` is `draft` or `active`; `leadTimeS` is 15 (classroom) or 120 |
| `shows` | `{_id, sessionId, name, startUtc, endUtc, steps, state, createdAt, updatedAt, publishedAt, payloadVersion}`: `state` is `draft` or `published`; `payloadVersion` is a fresh id per publish, null on drafts |
| `payloads` | `{_id: showId, payload}`: written at publish, deleted on unpublish, never updated |

A show's payload `showId` is its `_id`. Preview and publish build the plan `{showId, startUtc, endUtc, layout, steps}` from the show and its session and send it with `{sections}` to the compiler. The venue itself stays in `shows/venue.json`; it is not edited at runtime.

**Endpoints.** Public (fan app, no token):

- `GET /api/venues`: demo sections.
- `GET /api/sessions/{id}/schedule`: `{session: {id, name, state}, sections, shows: [{id, name, startUtc, endUtc, payloadUrl}]}`, where `payloadUrl` is `/api/shows/{id}/payload?v=<payloadVersion>` so the immutable CDN and browser cache never serves a stale payload after a republish; published shows that have not ended, by start. `Cache-Control: public, s-maxage=5`. With `?inline=1` each show also carries `payload`, the stored payload v2 (the same body `/api/shows/{id}/payload` serves), read with one `find` on `payloads` for all listed shows; `payloadUrl` stays on every show. Size guard: shows are inlined in start order while the running total of compact payload JSON stays within `INLINE_BUDGET_BYTES` (256 KB); the first show that would exceed it and every later one carry only `payloadUrl`, which keeps order and the rule simple. One `example.json` show (208034 raw bytes) fits; a long event with many large shows falls back to per-show downloads for the tail instead of an unbounded join response. Without `inline` the response has no `payload` key. Both forms keep the same cache header; `inline` is part of the URL, so the CDN caches them separately. The fan app uses `?inline=1` only for its first load (#181).
- `GET /api/shows/{id}/payload`: the stored payload v2. `Cache-Control: public, max-age=31536000, immutable`. 404 until published and after unpublish; the `v` query is ignored.

Coordinator (header `Authorization: Bearer <COORDINATOR_TOKEN>`; missing or wrong is 401 `unauthorized`):

- `GET`, `POST /api/presets`; `PATCH`, `DELETE /api/presets/{id}`. Shows copy a preset's steps; later preset edits do not change existing shows.
- `GET`, `POST /api/sessions` (name, section codes, `leadTimeS`; sections sit left to right on one shared grid; the response's `joinUrl` is `/app/mockup/?session=<id>`); `GET /api/sessions/{id}`; `POST /api/sessions/{id}/activate` (repeat returns the active session).
- `GET`, `POST /api/sessions/{id}/shows`; `PATCH`, `DELETE /api/shows/{id}` (drafts only; unpublish first).
- `POST /api/shows/{id}/preview`: `{payload}`, compiled but not stored.
- `POST /api/shows/{id}/publish`: the published show. Publishing again returns the same show.
- `POST /api/shows/{id}/unpublish`: back to `draft` (clears `publishedAt` and `payloadVersion`, deletes the stored payload, so the show leaves the schedule). Allowed any time, even mid-show; a draft is returned unchanged.

**Rules.** Creating, editing or publishing a show is allowed only while server UTC is at or before `startUtc - leadTimeS`; an edit checks both the stored and the proposed start (409 `cutoff_passed`). Publishing needs an active session (409 `session_inactive`) and no time overlap with another published show in the session (409 `overlap`). Deleting a draft and unpublishing have no cutoff. Published shows cannot be edited or deleted until unpublished (409 `published_locked`). Bad fields or `endUtc <= startUtc` are 422 `invalid_show` (`invalid_preset`, `invalid_session` for those bodies; a body that is not JSON is `invalid_request`); a plan the compiler rejects, including the flash check, is 422 `invalid_plan`. Unknown ids are 404 `not_found`; an unreachable compiler is 502 `compiler_unavailable`; a server without `COORDINATOR_TOKEN` rejects coordinator calls with 503 `token_not_configured`, and one without `MONGODB_URI` answers 503 `database_not_configured`.

**Compiler service** (`compiler/`, private, no public route): `POST /compile` with `{plan, venue: {sections}}` returns `{payload}` or 422 `{code: "invalid_plan", message}`. `api` reaches it through the Vercel binding that injects `COMPILER_URL`.

**Not stored:** which phones joined or where they sit. Fans only read.

**Environment variables:** `MONGODB_URI`, `MONGODB_DB` (optional), `COORDINATOR_TOKEN` (`api`); `COMPILER_URL` (injected on Vercel, set by hand locally). `python -m backend.seed` adds the default presets (`shows/presets.json`) to an empty database.

## Show payload

One immutable JSON file per show (payload version 2, #80) uses `version`, `showId`, `startUtc`, `endUtc`, `sections`, `seats` and an optional global `fallback`. Each section has `rows`, `cols` and an optional `fallback` (#83, below). `seats` maps a seatcode `<section>-<row>-<col>` (zero-based row and col, built and parsed only by `seatcode()` / `parseSeatcode()` in `lib/runtime/seatcode.js`, see Seat model) to an ordered list of events `{ "time": ms from show start, "action": "on" | "off" }`. Times strictly increase, actions alternate starting with `on`, and the last action is `off`. A seat missing from `seats` stays OFF.

The structural schema is `schema/payload-v2.schema.json` and a two-section fixture in `fixtures/sample-show.json`. `lib/compiler/validate-payload.mjs` enforces ordering, alternation, the final OFF, valid coordinates, duration, and ON spacing beyond the structural schema. Version 1 payloads (per-cell toggle arrays) are no longer accepted.

**Payload v2 (#80):** the compiler (`lib/compiler/build-show.mjs`) emits v2: patterns return a flat `{ [seatcode]: events }` map (each pulse is an `on`/`off` pair), and the compiler merges overlapping pulses per seat and validates before writing. The compiler's pattern table is ripple, rowByRow, colByCol, snake, strobe, morse and frames (strobe and morse light every seat repeatedly, for single-phone device tests; frames draws a painted flipbook). The phone app, simulator and `lib/runtime/playback.js` read a seat's events through `getTimeline(payload, seat)` in `lib/runtime/timeline.js`; `shows/payloads/` and `fixtures/` are v2. Tradeoff: explicit actions make the file larger than bare timestamps; the example full-venue show went from 42074 to 206760 raw bytes (12842 gzip), still under the 500 KB target.

**Phones without usable seat data (#83):** each section may carry an optional `fallback` timeline (`sections.<code>.fallback`) and the payload an optional global default (top-level `fallback`), both in the seat event format. `resolveTimeline(payload, seat)` in `lib/runtime/timeline.js` returns `{ events, source }`: the seat's events (`source: 'seat'`) when `seat` is a cell of a section in the payload, else the section `fallback` (`'section'`) when the section is in the payload but the seat is missing or off the grid, else the global `fallback` (`'default'`), else `[]` (`'none'`, for a clear "not in a seated section" state). `seat` may be a seatcode, `{ section, row, col }`, `{ section }` or null. A cell inside the grid that the show leaves dark stays OFF; fallbacks never override a pattern's darkness. `getTimeline` returns `resolveTimeline(...).events`. The validator holds both kinds of fallback to the same structural and 334 ms ON-spacing checks as seat timelines. Gap filling is **nearest-cell**: the compiler copies the nonempty timeline of the cell nearest the section centre (ties row-major) as the section fallback, and of the cell nearest the centre of the shared `layout` grid as the global default (without a layout, the first section fallback); a section with no lit cell gets no fallback. Rejected: a section-wide pattern (the union of every cell's pulses), which turns a sweep or ripple into one long ON per section and loses the pulse shape, and needs re-merging to stay under the flash cap, whereas a copied cell timeline already passed it. Tradeoff: an unlocated phone lights with its section centre, off by up to half a section; the fallbacks took `shows/payloads/example.json` from 206760 to 208034 raw bytes (12842 to 12986 gzip). Sweeps and ripples tolerate this; bitmap patterns (#67) do not (a centre cell's pixel is wrong for the rest of the section), so #67 must decide whether a bitmap show omits fallbacks. The plan's `fallback` field stays reserved. Phone-side use (no-seat and no-section states in the seat picker) follows #18.

## Show plan

The compiler input (#84), validated by `schema/plan.schema.json` before compiling; `shows/plans/example.plan.json` is the reference. The compiler's field names win over the issue's wording: `pattern` (not `type`) and `offsetMs` (not `startMs`).

- `showId`: letters, digits, hyphens, underscores. `startUtc`, `endUtc`: RFC 3339 date-times; the show lasts `endUtc - startUtc`.
- `layout` (optional): section code to `{ row, col }`, the section's top-left on the shared grid used by ripple and snake. It also declares the participating sections: venue sections missing from `layout` are excluded from the show (no events, absent from the payload's `sections`), and naming a section the venue lacks is an error. Without `layout`, every venue section takes part.
- `steps`: ordered, nonempty. Each is `{ pattern, offsetMs, params }` with `pattern` one of `ripple`, `rowByRow`, `colByCol`, `snake`, `strobe`, `morse`, `frames`, `offsetMs` an integer >= 0 (ms from show start), and `params` exactly the fields that pattern accepts (the schema lists them; unknown fields are rejected).
- `fallback` (optional): reserved object; the compiler ignores it and builds payload fallbacks for every show (#83, see Show payload).

**Custom frames pattern (#162).** `frames` params: `frameMs` (positive int), `loops` (positive int, default 1) and `frames`, 1 to 200 frames. A frame is an array of row strings over the shared layout grid (rows = max section offset row + rows, columns likewise, origin 0,0), `#` lit and `.` dark, with exactly that many rows and columns. Without a `layout` it is allowed only for a single-section show. A `#` in a cell no section covers, or a frame of the wrong size or with another character, is a compile error naming the frame and row. Frame `i` of loop `L` starts at `offsetMs + (L * frames.length + i) * frameMs`. A cell lit for a run of consecutive frames emits one pulse; each loop emits its own runs and never-lit cells emit nothing. The existing merge joins pulses that touch across the loop seam and bridges blinks under 334 ms, so the pattern adds no flash logic. Decision: a flipbook of frames, rejecting keyframes with tweening (harder to keep under the 334 ms rule, bigger editor) and live recording (imprecise to edit afterwards). Frames are stored inline in step params and reused through presets rather than a separate Mongo pattern collection: no new endpoints, and published shows stay frozen. The payload, phone runtime and validator are unchanged. The ShowEditor lists `frames` as "Custom frames" and edits it with a paint editor (#163, `apps/coordinator/src/FramesEditor.jsx`; pure logic in `frames-model.js`): drag to paint (dragging from a lit cell erases), a frame strip with add, duplicate, delete and reorder, an onion skin of the previous frame and a small in-editor playback. Drawing tools (#164, pure logic in `frames-tools.js`): text in a 3x5 pixel font (scrolling right to left one column per frame, or static), shift (wrap or clip), flip, invert and clear on one frame or all, a "move" that appends frames each shifting the current drawing one more cell, and undo/redo where a whole stroke is one entry. Every tool masks its output to section cells, so it can never produce a frame the compiler rejects, and refuses to pass the 200-frame cap. A new step is one blank frame sized to the session grid. Seats the compiler bridges under the 334 ms rule are outlined for the coordinator only, by re-running the frames generator and the mergePulses scan (`bridgedCells`); nothing is shown to fans and the payload is unchanged. `shows/plans/frames-demo.plan.json` draws an M and an outline, played in `apps/sim/` with `?payload=/shows/payloads/frames-demo.json`.

**Merge rule.** Each step yields `[on, off]` pulses per seatcode. Overlapping or touching pulses on a seat combine as OR (the union of ON intervals), independent of step order. Alternatives rejected: override or last-writer-wins would let a later step erase an earlier step's light, so reordering steps would change the show; dropping the later pulse loses content silently.

**Normalization.** After sorting by ON time, a pulse whose ON is less than `MIN_ON_GAP_MS` (334 ms) after the previous merged pulse's ON is coalesced into it, bridging the gap so the seat stays lit. Output alternates on/off by construction and no two ON transitions are closer than the validator allows, so overlap can never fail the flash check. Tradeoff: a seat may stay lit slightly longer than either step asked, but nothing disappears and no extra flash is added. The validator remains the single flash check.

Worked example: sweep 1 is `rowByRow` down, `offsetMs` 0, `stepMs` 50, `onMs` 100; sweep 2 is `colByCol` right, `offsetMs` 200, same timing.

| Seat | Sweep 1 | Sweep 2 | Merged events |
|---|---|---|---|
| A-0-0 | on 0, off 100 | on 200, off 300 | on 0, off 300 (200 ms apart, coalesced) |
| A-0-3 | on 0, off 100 | on 350, off 450 | on 0, off 100, on 350, off 450 (350 ms apart, kept) |

## Seat model

A section is modeled as a rectangle divided into a rows x cols grid (#7). `shows/venue.json` stores section codes, display labels, rectangle aspect ratios, and grid dimensions, validated by the adjacent schema. `lib/runtime/seat.js` maps normalized taps to zero-based cells with the origin at top-left and inclusive bottom/right outer edges. The fan's rectangle tap maps to a grid cell, and patterns address cells: ripples radiate from an origin cell, row/col sweeps walk the grid. The grid is the **audience view**: what a viewer facing the section from the field sees, so row 0 is the back (highest) row and col 0 is on the viewer's left. A frame drawn upright in the coordinator therefore reads upright in the stands, and every coordinator grid (seat maps, origin picker, frames editor) draws the front of the room at the bottom. A fan in the section faces the other way, so the fan seat picker draws the grid turned 180 degrees with the front at the top, and its "Row N, seat M" labels count from the front row and the fan's left; `fanView(section, row, col)` in `lib/runtime/seat.js` converts between the two and is its own inverse. Payloads, seatcodes and the compiler are unchanged. `rowByRow` `down` therefore sweeps back to front. Rejected: flipping only rows (text would read mirrored, since the viewer's left is the fan's right) and flipping inside the frames generator (the coordinator's other grids would disagree with the editor).

**Seatcodes (#82):** `lib/runtime/seatcode.js` is the only module that formats or parses a seatcode. It exports `seatcode(section, row, col)`, `parseSeatcode(code)`, `seatcodes(venue)` (every seatcode, section order then row-major) and `tapToSeatcode(venue, section, x, y)` (via `tapToSeat`). `venue` is any object with a `sections` map of `{ rows, cols }`, so the same calls work on `shows/venue.json` and on a payload. The compiler rejects any pattern output not in `seatcodes()` of the participating sections; patterns, the validator, the simulator (seat ids are seatcodes) and the phone lookup import the module. `test/seatcode.test.mjs` checks tap to seatcode to cell for every venue cell, and that every compiled seatcode of every plan in `shows/plans/` is reachable by a tap and every tap resolves. It lives in `lib/runtime/` because the browser loads it as a plain ES module from the mirrored `lib/` tree, and Node imports the same file. Rejected: keeping the helpers in `payloadV2.js`, which tied the seat identity to one payload version and left enumeration and tap conversion to each caller.

## Timing and clock sync

Playback schedules each on/off toggle against the phone's local clock, offset from the payload's UTC start time. Phone UTC clocks can be seconds off, so at load the fan app measures its offset against the server (D9): a multi-sample `GET /api/time` (8 samples, first discarded, smallest round trip wins, error about rtt/2), falling back to the HTTP `Date` header and then to zero. `createPlaybackClock()` fixes the session offset after at most three seconds and supplies it to playback; disabled, failed or timed-out checks use zero. The phone app uses the same corrected UTC for playback, expiry and completion. The clock re-syncs every 5 minutes but never while a playback is running, so D3 holds: sync traffic happens before shows, never during one. `/api/time` is a plain endpoint on the coordinator API and is not in the show-time path.

The browser engine in `lib/runtime/playback.js` anchors corrected UTC to a monotonic clock, re-reading the wall clock and offset every tick until the show's first millisecond (so a resync, or a monotonic clock that paused or drifted while waiting, is picked up) and freezing the anchor from then on, rechecks every 10 ms, skips elapsed toggles, and serializes device commands.

**Fake-phone harness (#140):** `scripts/fake-phones.mjs` runs a payload across N headless phones on one virtual clock, each through the real seatcode, clock-check, playback and light modules with its own skew, drift and per-request asymmetric latency jitter (`jitterMs`), with a simulated `/api/time` when `timeSync` is on. `test/fake-phones.test.mjs` asserts every located phone fires every event and ON spacing holds; with time sync and 20 to 80 ms jitter each way the cross-phone spread is at most 60 ms, and the Date-header-only path stays under 1320 ms (the 1 s header resolution bounds it; about 1000 ms measured). Unlocated phones stay dark; the harness's `locate` option is where #83's fallback plugs in.

## The light: torch and fallback

- **Browser torch:** the website controls the LED where the camera/browser exposes torch support (#22). Rishi’s prototype is a browser test page tested on iPhone; its shared-payload integration lives in `apps/phone/` (#24). No native app installation is required.
- **Web torch layer** where the browser exposes torch control (#22). `lib/runtime/torch.js` supplies `isSupported()`, `start()`, `set(on)`, and `stop()`, detects the live camera capability after permission, and releases capture when stopped or hidden.
- **Fallback everywhere else:** `lib/runtime/screenFlash.js` supplies white/black viewport output, a brightness prompt, optional Screen Wake Lock, and cleanup on Stop or page hiding (#23). `lib/runtime/light.js` selects it after camera setup if torch control is unavailable. Brightness is set manually; Wake Lock depends on browser/OS support. The phone app also falls back on camera permission denial and stops output when the show ends or the screen closes. The fallback is never silent (#175): `light.fallbackReason` keeps the torch error code (`PERMISSION_DENIED`, `UNSUPPORTED`, `INSECURE_CONTEXT`, `CAMERA_UNAVAILABLE`), and `lib/runtime/lightHelp.js` maps it plus the browser (iOS Safari, iOS Chrome/Firefox, Android Chrome/Samsung, in-app webviews detected by user agent or a missing `getUserMedia`) to a plain-language reason and fix steps. The screen overlay covers the page, so `createScreenFlash({ panel })` shows that help on the overlay itself, with a "Try flashlight again" button that re-runs camera setup from the tap. The show keeps playing on the screen in the meantime; Safari's per-site auto-deny rejects the camera with no prompt, which is the case this targets. The fan app starts the light before awaiting the clock check so the camera request stays inside the tap.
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
