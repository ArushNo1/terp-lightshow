# Turo: presentation material

**Role:** frontend and fullstack. Owns the React UI and the FastAPI side with Arush.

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
- How did you structure the React app (seat map, section code entry, QR landing)?
- How did you design the FastAPI endpoints for the payload, and what did you keep out?
- How did you keep the UI cool and clear without over-building?
- What did the agent write that you rewrote or rejected, and why?

## Raw

(empty, add entries here)

Update (2026-12-06):
- Type: decision
- What: Planned the coordinator API, publication cutoff, database and per-seat delivery for the Toll Physics classroom demo.
- Why / alternatives weighed: Publishing immutable timelines lets a phone disconnect before its scheduled start. Seat check-ins estimate coverage without accounts.
- Human vs AI: Turo specified the demo flow and timing. The assistant drafted the HTTP and storage contracts.
- Evidence / how measured: See `docs/coordinator-api.md` for the payload examples and classroom walkthrough. Cross-model audit: pending.

Update (2026-12-07):
- Type: decision
- What: Added the fan mockup at `/apps/mockup/` in the shared Vite static build and linked it from the app catalog. Added the Vercel trailing-slash redirect so the browser resolves the relative bundle URLs.
- Why / alternatives weighed: Using the existing site service lets the fan mockup and future `/api/*` calls share the Vercel origin. Relative bundles work beneath path-prefixed previews.
- Human vs AI: Turo chose the source mockup and route. The assistant integrated the build and checked both seat selection paths in Chrome.
- Evidence / how measured: Comparing the feature branch with main at `6ef8f26`, `npm run build:site` reported 59 files before and 62 after. `npm test` passed all 154 tests on both. Cross-model audit: pending.

Update (2026-12-07):
- Type: decision
- What: Loaded a complete mock game in the phone app and derived the classroom seating chart from the venue dimensions. The site index opens the mockup at `/app/mockup/`.
- Why / alternatives weighed: A single fixture gives the phone a full game to work from while the classroom demo proves the section and seat selection flow.
- Human vs AI: Turo specified the game data and selection flow. The assistant implemented the fixture, routing and UI.
- Evidence / how measured: Verified 42 seat buttons and seat confirmation in Chrome. The existing payload validator accepted both embedded shows. `npm run build:mockup` reported gzip sizes of 70.04 kB JS and 1.72 kB CSS before the change and 69.39 kB JS and 0.90 kB CSS after it. Cross-model audit: pending.

Update (2026-12-07):
- Type: decision
- What: Moved the mock game to root-level `data/game.json`. Both Vite apps request the same JSON URL. The coordinator reads the schedule and venue on a fresh session or reset, and continues to save edits in browser storage.
- Why / alternatives weighed: One shared fixture lets the coordinator and phone exercise the same game and venue before adding a writable service.
- Human vs AI: Turo chose the shared data folder and requested that both apps load from it. The assistant wired the development and static builds and added a regression check for the coordinator import.
- Evidence / how measured: `npm test` counted 156 tests before the change and 157 after. Both Vite development servers returned the same fixture as the static build. Cross-model audit: pending.
