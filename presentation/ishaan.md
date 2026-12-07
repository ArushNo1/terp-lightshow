# Ishaan: presentation material

**Role:** patterns. Owns the light patterns that become the section -> on/off timelines. Needs help, so log what you asked for and what you learned.

Read ../README.md first. Append only. New entries go under `## Raw` as `Update (YYYY-MM-DD):`. Numbers only from real output.

## Prompts to get you logging

Answer these as they come up, in your own words. One or two concrete sentences each is fine.

- What design decision did you make, why, and what alternatives did you weigh?
- Which bootcamp concept did you apply, and where?
- What did you delegate to AI, and what did you deliberately keep human? Why?
- What review or audit did you run (including a second agent or model reviewing the first)? What did it catch?
- What tech debt did you catch or stop? What would it have cost later?
- What pitfall or hard bug did you hit, and how did you root-cause it?
- What is the most impressive thing you built, and how does it look in the demo?
- What did you measure (before and after)? What command produced the number?
- How do you describe a pattern so it compiles to a section timeline?
- What did you learn about pattern design that looked best on the simulator?
- Where did you get stuck, and who or what helped? (Asking for help is worth presenting.)
- Which pattern is the best demo moment?

## Raw

Update (2026-12-04): Set up the repo in VS Code and ran npm test. Result: 1 test, 1 pass, 0 fail, about 35 ms.

(empty, add entries here)

Update (2026-12-05):
- Type: split, metric
- What: Added the Node payload validator for #9. It checks schema and seat timelines, including whether any four ON transitions fall inside a rolling second.
- Why / alternatives weighed: Clock-second buckets miss bursts across a boundary. The validator compares each ON timestamp with the third preceding ON timestamp and also enforces the documented 334 ms spacing.
- Human vs AI: Ishaan chose the issue order and confirmed how to preserve the setup note. The implementation and automated checks were delegated.
- Evidence / how measured: `npm test` increased from 46 passing tests to 53. `npm run validate` accepted the sample payload. Human review and cross-model audit: pending.

Update (2026-12-05):
- Type: decision, metric
- What: Added the ripple generator for #10. It turns each section's local seat coordinates into shared-grid coordinates and produces one timed pulse per reached seat.
- Why / alternatives weighed: Section offsets let the same wave cross section edges. Timing the sections independently would restart the wave at each boundary.
- Human vs AI: Ishaan reviewed how the validator fits the pattern workflow. The ripple implementation and checks were delegated.
- Evidence / how measured: `npm test` increased from 46 passing tests to 50 on the ripple branch. The #9 CLI accepted the generated two-section payload. Human review and cross-model audit: pending.

Update (2026-12-06):
- Type: decision, metric
- What: Implemented #11 for Arush. The generator schedules one pulse per seat, with every seat in the same row sharing its ON and OFF times.
- Why / alternatives weighed: Each section starts at the same time and counts rows in its own grid. This supports sections of different heights and both sweep directions.
- Human vs AI: Ishaan confirmed proceeding under Arush's ownership. Implementation and automated checks were delegated.
- Evidence / how measured: `npm test` increased from 85 passing tests to 89, including a generated payload checked by the validator. Human review and cross-model audit: pending.

Update (2026-12-06):
- Type: decision, metric
- What: Added the column sweep for #12. Each column shares one ON/OFF pair and the sweep runs in either direction.
- Why / alternatives weighed: Row and column sweeps use the same timing rules and payload format, so both now use the same timing code.
- Evidence / how measured: `npm test` increased from 92 passing tests to 96. The suite checks both directions and runs the generated column payload through the validator. Human review and cross-model audit: pending.

Update (2026-12-06):
- Type: decision, metric
- What: Added the compiler for #13. It reads a show plan and venue grid, runs the three generators, and validates the combined timelines before writing the static payload.
- Why / alternatives weighed: Overlapping or touching pulses merge using OR, so a seat stays on while any active step requests it. Invalid builds preserve an existing published file.
- Evidence / how measured: `npm test` increased from 96 passing tests to 100. The generated example measured 42,074 bytes with `wc -c public/shows/example.json` and passed the validator. Human review and cross-model audit: pending.

Update (2026-12-06):
- Type: decision, metric
- What: Added the file-based scheduling form for #27. It converts venue-local times to UTC and downloads a show plan.
- Why / alternatives weighed: The compiler requires at least one step, so the schedule exports a default row sweep until the pattern editor is available. The form asks for a different time when a daylight saving transition makes the selected minute nonexistent or ambiguous.
- Evidence / how measured: `npm test` increased from 140 passing tests to 144, including a compiler run on an exported plan. Human review and cross-model audit: pending.

Update (2026-12-06):
- Type: decision, metric
- What: Extended the #27 scheduling form for #28 with editable row sweep, column sweep, and ripple steps, plus a live preview of the JSON that downloads.
- Why / alternatives weighed: Reused the compiler example for pattern defaults and the demo ripple layout. List order controls the exported JSON, while each step's offset controls when it runs.
- Evidence / how measured: `npm test` increased from 144 to 146 passing tests. A Chrome walkthrough added, edited, moved, and removed steps, then compiled the downloaded plan. Human review and cross-model audit: pending.

Update (2026-12-07):
- Type: decision, metric
- What: Added the static show publishing command for #14. It compiles and validates a plan, then prepares the payload for the existing Pages deployment.
- Why / alternatives weighed: An atomic write protects existing show IDs, so phones can cache published files and a revised show can use a fresh URL.
- Human vs AI: Ishaan confirmed proceeding under Arush and Turo's ownership. Implementation and verification were delegated.
- Evidence / how measured: `npm test` increased from 146 passing tests to 148. The sample payload measured 42,074 bytes with `wc -c public/shows/example.json`. Human review and cross-model audit: pending.

Update (2026-12-07):
- Type: decision, metric
- What: Set up a local FastAPI service and implemented Turo's `GET /api/venues` endpoint using the compiler's existing venue fixture.
- Why / alternatives weighed: The read-only route gives the coordinator UI a first integration point. It uses the shared JSON fixture so the first response does not require a database.
- Evidence / how measured: `python -m unittest backend.test_venues` passed one API test. A live loopback request returned all six demo sections. All 148 JavaScript tests passed. Human review and cross-model audit: pending.
