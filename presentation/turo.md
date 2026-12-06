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
- Type: decision, split, debt
- What: Chose React for the fan-facing shell and guided the design toward the four-page hand-drawn mockup: welcome, stadium, seat selection, and show. The shell uses placeholder controls while show and backend integration remain separate work.
- Why / alternatives weighed: A local Vite preview lets the team review the flow before connecting real venue data or show playback. Relative build paths preserve the existing static hosting and preview setup.
- Human vs AI: Turo supplied the sketches and corrected the visual direction; the agent implemented the preview and build integration. Human review and cross-model audit are pending.
- Evidence / how measured: Issue #16; `npm run dev`, `npm run build`.
