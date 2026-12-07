# Coordinator front-end mockup

This React mockup follows `event-coordinator-workflow.pdf` and its linked [coordinator API proposal](https://github.com/ArushNo1/terp-lightshow/blob/docs/coordinator-api-plan/docs/coordinator-api.md) and [product direction](https://github.com/ArushNo1/terp-lightshow/blob/docs/coordinator-api-plan/docs/DESIGN.md). The proposal is a UI reference, not authorization to implement its backend or change the production payload contract.

## Scope

Three pages cover the event overview, show editor, and event setup. The overview starts with seat check-ins for the current show. With no saved show, it asks the coordinator to create one. Preset buttons are the only section below; show history, summary tiles, schedule, and activity are absent. Creating/saving a show returns to its check-ins. Preset buttons start new editable drafts. A running published show takes priority; otherwise the most recently saved show is current. The editor keeps a pattern dropdown, output, direction/color, UTC start/end, and preview visible. Detailed timing, ripple origin, and snake segment controls are under More pattern settings; saved presets remain available. A single header button opens a full-page event QR code, without repeated QR panels or copy/download controls. Back, Escape, and browser navigation return to the workspace; unsaved editor and event setup inputs remain intact. A participant preview explicitly names the next unexpired published show (or the current draft), records check-ins against that show ID, and requires a new check-in when the target changes. Ended shows cannot receive new participant joins. It also explains seat selection, photosensitivity consent, caching the next two shows, staying awake, offline playback, and local Stop. It does not control a phone.

All event data is local to the browser. New and reset sessions start with no shows or check-ins. Older saved shows remain available as the current show; check-ins are stored separately per show. Legacy event-level totals are retained in storage but are not presented as counts for a specific show. Publication is an atomic local state transition, not actual compilation, file delivery, or deployment. QR codes open the participant preview; other devices do not share browser-local event data. No API, database, authentication, physical flashlight output, or coordinator emergency Stop is added.

## Workflow rules

- The proposed classroom is 7 rows by 6 columns, with one event QR and one output per show.
- Events must be activated before publication or joining.
- Classroom cutoff: 15 seconds before start. Standard cutoff: 120 seconds. The exact cutoff is allowed; the next millisecond is locked.
- Published shows are immutable. Drafts lock after their original cutoff; moving their start cannot unlock them. Duplicate to create a new draft.
- Published windows cannot overlap. Adjacent windows are allowed.
- Invalid UTC bounds and unsafe timing block publication. The visual model conservatively requires 334 ms steps, plus 334 ms on and dark for screen color. Production safety still belongs in the compiler and phone guard.
- Failed local publication leaves the show unpublished. The review dialog includes a failure simulation to exercise this case.
- Distinct seat check-ins are counted per show, estimate participation, and never claim current connectivity or readiness.

## Verification

`node --test test/coordinator-model.test.mjs` exercises cutoff boundaries, original-draft locking, immutable publications, overlap rejection, failure atomicity, activation, timing checks, and preset snapshots.

The initial independent cross-model audit completed with findings fixed: saved-draft snapshots, cross-tab synchronization and immutable publication, event-bound reviews, snake segment timing, dark preview completion, and mobile keyboard navigation. The simplification follow-up audit is complete: unsaved forms survive QR presentation, hidden workspace controls are inert, QR exit restores focus, empty-hash navigation returns to the event, and advanced controls stay open while typing. Human review remains pending.

## Run locally

Requires Node.js 22.12 or later. Run `npm ci`, then `npm run dev` (Vite app lives in `apps/coordinator/`) from the repository root and open `http://127.0.0.1:5173/`. Build with `npm run build:coordinator`; serve that build with `npm run preview:coordinator`. The full static build (`sh scripts/build-site.sh`) publishes the mockup at `/coordinator/`, including under PR preview prefixes.
