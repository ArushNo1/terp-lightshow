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

Update (2026-12-03):
- Type: decision
- What: Added injectable browser playback for #20; serialized torch requests and anchored scheduling to monotonic time.
- Why / alternatives weighed: Recomputing desired state avoids replaying stale toggles after delays; final OFF follows any pending command.
- Human vs AI: Rishi directed website implementation; code and fake-clock checks drafted with coding assistance.
- Evidence / how measured: `node --test tests/playback.test.mjs`: 5 passed, 0 failed. Device measurements, human review and cross-model audit: pending.

Update (2026-12-03):
- Type: decision
- What: Adapted the supplied browser torch prototype to the common payload and playback engine for #24; documented URL seat handoff and the mismatch with the native-app issue wording.
- Why / alternatives weighed: Rishi confirmed the product is a website and iPhone was the test device. The lab omits unrestricted speed testing and requires warning acknowledgement.
- Human vs AI: Rishi supplied the prototype and product direction; integration drafted with coding assistance.
- Evidence / how measured: JavaScript syntax check and 5 playback tests passed. Real iPhone evidence, human review and cross-model audit: pending.

Update (2026-12-03):
- Type: audit
- What: Independent cross-model review found device-error retry recursion and camera-session races. Added a terminal failure guard, initialization readiness and generation guards, and rejected payload redirects.
- Human vs AI: Cross-model review and implementation performed with coding assistance; human acceptance pending.
- Evidence / how measured: `node --test tests/*.mjs`: 10 passed, 0 failed. Cross-model audit completed with findings; fixes need final human review. Real iPhone test remains pending.

Update (2026-12-03):
- Type: audit
- What: Rechecked #6, #20 and #24 against the issue descriptions. Added clock correction and late-join flash-spacing checks, aligned browser payload validation with the schema, and documented the real-iPhone test.
- Evidence / how measured: Cross-model audit of #6 verified the 48 cell timelines. `node --test tests/*.mjs` passed 14 tests. Headless Chrome exercised the URL handoff and both pulses with simulated camera hardware. Human review and real-iPhone evidence remain pending.
