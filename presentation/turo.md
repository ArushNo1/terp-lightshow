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
