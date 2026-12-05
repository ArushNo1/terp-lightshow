# Rishi: presentation material

**Role:** hardware and torch. Owns the iOS torch app and the screen-flash fallback.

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
- How does the iOS app control the torch, and what are its limits (permissions, latency, battery, heat)?
- How did you make flash timing match the JSON timeline, and how did you test accuracy?
- How did you enforce the 3 flashes/sec cap and the photosensitivity warning?

## Raw

(empty, add entries here)

Update (2026-12-03):
- Type: decision
- What: Defined v1 payload structure and a two-section, 4 × 6-seat fixture for #6. Documented which constraints JSON Schema can enforce and which need semantic validation.
- Why / alternatives weighed: Shared data lets browser playback and pattern generation agree on seats and timing.
- Human vs AI: Rishi selected the website direction; implementation and documentation drafted with coding assistance.
- Evidence / how measured: ajv-cli with ajv-formats accepted examples/sample-show.json using draft 2020-12. Human review and cross-model audit: pending.

Update (2026-12-04):
- Type: decision | audit
- What: Added the shared #22 browser torch controller with typed errors, rear-camera preference, serialized commands, immediate track release, and a manual phone check page.
- Why / alternatives weighed: Detect the live camera capability after permission. Keep the flash cooldown across camera restarts and verify the reported torch setting when available.
- Human vs AI: Rishi selected #22. Implementation was delegated, then independently audited with a different model. Review found a restart cooldown bypass and missing settings readback. Both were fixed and the follow-up audit passed.
- Evidence / how measured: Before change, npm test passed 1 test and npm run lint checked 7 files. After change, npm test passed 16 tests and lint checked 9 files. Chrome exercised supported, unsupported and permission-denied flows with simulated camera hardware. Physical Android/iPhone evidence and human review remain pending.
Update (2026-12-03):
- Type: decision
- What: Added injectable browser playback for #20; serialized torch requests and anchored scheduling to monotonic time.
- Why / alternatives weighed: Recomputing desired state avoids replaying stale toggles after delays; final OFF follows any pending command.
- Human vs AI: Rishi directed website implementation; code and fake-clock checks drafted with coding assistance.
- Evidence / how measured: `node --test tests/playback.test.mjs`: 5 passed, 0 failed. Device measurements, human review and cross-model audit: pending.

Update (2026-12-04):
- Type: decision | audit
- What: Added #7 venue data with six fictional rectangle grids, an adjacent JSON Schema, and pure tapToSeat mapping with zero-based cells and inclusive outer edges.
- Why / alternatives weighed: Section codes are unique map keys matching payload sections. Aspect ratio controls rendering independently of grid size; invalid taps are rejected instead of silently selecting an edge seat.
- Human vs AI: Rishi requested #7; implementation and tests drafted with coding assistance and independently audited using a different model. The audit found signed-zero coordinates could return negative zero; normalization and a regression assertion were added.
- Evidence / how measured: Baseline npm test passed 24 tests. After change npm test passed 29 tests, covering schema rejection, corners, center, edges and invalid input. Site build passed. Human review pending.

Update (2026-12-04):
- Type: decision | audit
- What: Added #23 white/black screen output, brightness and photosensitivity acknowledgment, optional Screen Wake Lock, automatic torch fallback, and a manual playback check.
- Why / alternatives weighed: Brightness must be changed manually. Wake Lock denial leaves output usable with a keep-awake message; page hiding stops output for safety. Capability selection happens after camera setup.
- Human vs AI: Rishi requested #23; implementation and automated checks drafted with coding assistance. Independent cross-model audit found stale selection after self-stop, overlapping demo start races and cross-output cooldown gaps; lifecycle guards and regression tests address these findings.
- Evidence / how measured: npm test baseline 29 tests; after change 38 passed. Lint and site build passed. Physical iPhone/Android Wake Lock verification and human review pending.
