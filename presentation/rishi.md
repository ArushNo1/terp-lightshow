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

Update (2026-12-05):
- Type: decision | audit
- What: Added #26 once-per-page photosensitivity consent and a shared runtime ON clamp. Playback blocks before consent and accepts structurally valid excessive timelines while spacing actual ON commands at least 334 ms apart.
- Why / alternatives weighed: Runtime clamping skips expired pulses without queuing flashes; shared reservations preserve cooldown across player restarts and slow hardware requests. Publish-time validation remains required.
- Human vs AI: Rishi requested #26. Implementation and tests drafted with coding assistance; independent cross-model audit found a throwing then-property cleanup gap and a focus-restoration consent race. Both were fixed with regression tests.
- Evidence / how measured: npm test baseline 29 tests, final 37 passed. The 10-flashes-per-second test checks every rolling second has at most 3 ONs. Lint and site build passed. Human review pending.

Update (2026-12-05):
- Type: pitfall
- What: Fixed the #26 preview 404 by publishing manual HTML examples and their browser modules in the site build. Updated the screen fallback example to request the new playback warning before starting.
- Why / alternatives weighed: The prior build copied only public files and docs, leaving source-only test pages out of every preview. Preserving paths keeps relative imports valid under PR subdirectories.
- Human vs AI: Rishi reported the missing page; build and integration fix drafted with coding assistance.
- Evidence / how measured: Build output increased from 14 to 24 files after merging the screen fallback and copying examples/modules. All 46 combined tests, lint and build passed.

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

Update (2026-12-06):
- Type: pitfall | audit
- What: Added explicit test-now playback to the browser torch lab, rebasing the loaded seat timeline on each Start tap instead of relying on fixed fixture dates. Scheduled mode remains available when unchecked.
- Why / alternatives weighed: A static sample can be too early or expired when the phone test runs; refreshing UTC times manually is fragile. The test keeps the seat timeline and duration unchanged and starts one second after the tap.
- Human vs AI: Rishi reported camera setup succeeding but no torch output. Fix drafted with coding assistance; independent audit found date-range error cleanup and a stale button label, which were corrected.
- Evidence / how measured: Baseline node --test tests/*.mjs passed 14 tests; after change 16 passed, including expired-fixture rebasing and invalid-date cleanup. The temporary preview serves the new mode. Physical iPhone retest pending.

Update (2026-12-06):
- Type: pitfall | audit
- What: Routed the torch lab through the shared torch controller and added a persistent loaded pulse plan, per-command status, cache versioning and automatic test completion cleanup. Start reports camera loss instead of silently doing nothing.
- Why / alternatives weighed: The lab's separate camera path did not match the tested controller. A visible relative pulse plan avoids confusing expired fixture dates with output failure; bounded completion timers avoid early release for long durations.
- Human vs AI: Rishi reported disappearing camera access without visible flashes. Implementation drafted with coding assistance; independent audit identified completion timer overflow and missing idle-camera feedback, both addressed.
- Evidence / how measured: node --test tests/*.mjs baseline 16 tests, final 18 passed. Integration checks use the actual playback engine and shared torch controller with simulated hardware: two ON/OFF pulses, camera retained through pulses, release at test end. Physical iPhone retest pending.

Update (2026-12-06):
- Type: decision | audit
- What: Connected the browser torch lab to the shared light selector and screen driver, with automatic fallback for unsupported torch and camera permission denial. Screen warning acknowledgment starts the loaded show; Stop screen and show completion now stop the lab immediately. Current product is web only; prior native-app references in historical presentation entries are superseded by docs/DESIGN.md and docs/browser-handoff.md.
- Why / alternatives weighed: Camera permission and hardware support must not prevent screen playback. The lab includes an explicit screen-only option to exercise fallback without changing Safari permissions.
- Human vs AI: Rishi confirmed the two physical LED pulses on iPhone 14, iOS 26.5.2, Safari. Implementation and simulated checks used coding assistance. Photo/video deferred by Rishi; physical fallback not reported.
- Evidence / how measured: Baseline 18 tests; node --test tests/*.mjs now passes 24, including actual drivers for denied/unsupported paths, both screen pulses, warning cancellation, immediate Stop and scheduled completion. Independent audit found invalid-offset overlay trapping and delayed screen cleanup; both fixed and re-audited. Final human review pending.

Update (2026-12-06):
- Type: integration
- What: Rebased the lab on current main, preserved the shared playback safety gate using the lab's explicit warning checkbox, and published the lab assets and tiny fixture in the static site build.
- Evidence / how measured: After integration npm test passed 76 tests, npm run lint checked 29 files, sh scripts/build-site.sh built 32 files, and git diff --check passed. Real iPhone LED result is recorded; physical fallback and photo/video remain deferred. Historical presentation entries are retained as required by the append-only log rule.

Update (2026-12-06):
- Type: audit
- What: Final integration audit found that the current engine clamps rapid timelines but no longer rejects them on construction. Restored the lab's independent 334 ms ON-spacing rejection before output setup, keeping validation and runtime protection together.
- Evidence / how measured: npm test passed 77 tests; lint and static build passed; independent reviewer confirmed the actual-engine rapid-timeline regression and clean diff. Photo/video and physical fallback remain deferred; human review pending.

Update (2026-12-06):
- Type: decision | integration
- What: Wired one app-load server-time estimate into lab playback, expiry and completion behind default-on USE_TIME_OFFSET. Added a reusable playback-clock helper with a two-second abort timeout and a fixed session estimate; disabled and failed checks use zero.
- Why / alternatives weighed: The scheduler already accepted injected correction. Sampling before camera setup keeps network requests out of showtime and preserves the existing relative test-now pulses.
- Human vs AI: Rishi requested #21; implementation and simulated checks drafted with coding assistance. Independent audit pending; human review pending.
- Evidence / how measured: npm test baseline 77 passed, final 84 passed. Fake clocks show +3000/-3000 ms shifts, flag-off equivalence, failure recovery, actual estimator wiring and ignored late responses. Lint, sample validation and static build passed (34 output files). Physical multi-phone timing not measured.

Update (2026-12-06):
- Type: audit
- What: Independent review found HTTP error responses could still provide a misleading Date header. The estimator now treats unsuccessful HTTP responses as zero offset; integration regression covers 404, 405 and 500.
- Evidence / how measured: Final npm test passed 85 tests, 0 failures; npm run lint, npm run validate, sh scripts/build-site.sh and git diff --check passed. Independent audit completed with findings resolved; final human review pending.

Update (2026-12-06):
- Type: documentation | device test
- What: Cleaned active README and hosting wording to match the browser-only product. Added torch capability and Safari version diagnostics to the lab so the real-device result can report the values directly.
- Human vs AI: Rishi asked to finish issue #24; he had previously confirmed two physical pulses on iPhone 14 running iOS 26.5.2 Safari. This follow-up requires one quick retest to capture the diagnostic values and the requested photo/video.
- Evidence / how measured: Added live-controller and lab diagnostics tests; npm test passed 87 tests. Physical diagnostic retest and media evidence remain pending.

Update (2026-12-06):
- Type: decision | integration | audit
- What: Built the coordinator React mockup from the supplied workflow PDF and the linked coordinator proposal. Added four screens, pattern presets and visual preview, local UTC scheduling/publication, a genuine QR code, seat coverage/activity, and a participant flow preview. White surfaces, square edges, and Terps-red actions follow Rishi's direction.
- Why / alternatives weighed: Browser-local state keeps the mockup complete and interactive without adding an API, database, physical output, or changing the phone payload contract. Fonts are bundled locally. Static assembly includes /coordinator/ and relative asset paths for PR previews.
- Human vs AI: Rishi specified scope and design and requested checkpoint pushes. Implementation used coding assistance. Independent cross-model audit found stale saved-draft selection, missing cross-tab storage synchronization, snake segment timing, lit preview end states, and hidden mobile keyboard targets; fixes added. Human review pending.
- Evidence / how measured: Baseline npm test passed 116 tests. The first workflow checkpoint passed 8 targeted model tests. Browser checks verified the failed publish stays a draft, retry enters the published schedule, and desktop layout renders. Final checks and audit follow-up will be appended after validation.

Update (2026-12-06):
- Type: audit | integration
- What: Completed coordinator verification and fixed stale cross-tab publication reviews. Repeated publication now returns the canonical immutable show; reviews are bound to their event, and replacing an event cancels pending local publication. Separated the React application from its entry point for reliable development refresh.
- Evidence / how measured: Final npm test passed 128 tests (baseline 116); npm run lint checked 68 files; npm run validate and npm run validate:fixtures passed all four fixtures; sh scripts/build-site.sh produced 61 static files; git diff --check passed. Browser verification covered creation/activation, presets, unsafe timing rejection, preview controls, failed publication/retry, immutable shows, participant consent/check-in/local Stop, persisted drafts, cross-tab preservation, and 1440px/390px layouts. Independent cross-model audit completed with all findings resolved. Human review pending in PR #98.

Update (2026-12-06):
- Type: decision | integration
- What: Simplified the coordinator at Rishi's request. Removed the separate schedule page, recent activity feed, repeated QR panels, and summary tiles. The event overview now contains a short list of shows and seat check-ins. One header button opens a full-page QR code and Back returns to the previous page.
- Why / alternatives weighed: Keep the tasks visible without asking coordinators to interpret redundant sections. Show start/end times and publish rules remain with each show. Backend behavior is unchanged.
- Evidence / how measured: npm run build:coordinator and git diff --check passed for this simplification checkpoint. Browser checks and independent follow-up audit pending.

Update (2026-12-06):
- Type: decision | audit
- What: Reduced the show editor to a pattern dropdown, output choice, direction/color, UTC bounds, and preview. Detailed timing/origin/segment settings live under More pattern settings; saved patterns remain available. Removed redundant safety cards, summary copy, and obsolete CSS for deleted sections.
- Why / alternatives weighed: Keep the common choices visible and detailed controls available on demand. QR presentation hides the workspace without unmounting forms, preserving unsaved edits; Back/Escape and browser Back/Forward return correctly.
- Evidence / how measured: npm test passed 128 tests; sample validation, static build and git diff --check passed. Browser checks confirmed show/event draft preservation across QR, advanced timing entry without auto-collapse, publication returning to the overview, and mobile QR/editor without horizontal overflow. Follow-up independent audit pending; human review pending.

Update (2026-12-06):
- Type: audit
- What: Completed the independent follow-up audit of the simplified coordinator. All findings resolved: QR form preservation and focus, browser Back/Forward routing, stable advanced settings, and obsolete styles. Model regressions remain 12/12 passing; the full suite remains 128/128 passing. Human review pending in PR #98.

Update (2026-12-06):
- Type: decision | integration
- What: Changed the overview to show the current show's seat check-ins first, with only preset buttons below. Empty sessions prompt Create show. Removed show history and check-in simulation controls from the overview. Creating/saving a show returns to its check-ins, and presets start independent editable drafts.
- Why / alternatives weighed: Rishi requested a current-show page instead of a show list. Counts are scoped per show in browser-local mock state; old event-wide counts cannot be attributed to a show. A running publication takes priority, otherwise the most recently saved show is current. No backend contract changed.
- Evidence / how measured: Baseline suite 128 tests; 17 targeted coordinator tests pass after adding current-show selection, empty state, per-show uniqueness/isolation and legacy-state coverage checks. Build and git diff --check passed. Browser checks and independent audit pending for this checkpoint.

Update (2026-12-06):
- Type: audit | integration
- What: Bound participant check-ins to the explicitly displayed show and reset the participant seat/consent state when the target changes. Ended publications cannot receive new joins. This prevents a selected coordinator draft from receiving a different published show's check-in.
- Evidence / how measured: npm test passed 134 tests, including 18 coordinator model regressions; lint, payload/fixture validation, static build, and git diff --check passed. Browser verified empty/create flow, automatic return to current-show check-ins, reload persistence, preset cloning, no count carry-over, named publication check-in, new target requiring a fresh join, and mobile ordering (Seat check-ins then Presets). Independent audit completed with all findings resolved; human review pending in PR #98.

Update (2026-12-06):
- Type: integration
- What: Added a confirmation-based delete control for the current browser-local show and its check-ins. Other shows, event settings and presets are retained.
- Evidence / how measured: npm test, coordinator build and git diff --check passed. Cross-model audit and human review pending.
