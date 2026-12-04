# Browser torch prototype (#24)

This adapts Rishi's HTML/CSS/JavaScript phone test into the shared payload and playback contract. No app installation is required. The original standalone files remain outside this repository. The unrestricted speed test is omitted.

From the repository root run `python3 -m http.server 8000`, then open `http://localhost:8000/apps/torch-lab/` on the same computer. For a real phone, serve the repository over HTTPS using the team's hosting or a trusted development tunnel; phone camera access is not available over an ordinary LAN HTTP address. No secrets or backend are required.

Edit `examples/tiny.json` with upcoming `startUtc` and `endUtc` UTC timestamps (at least ten seconds apart). Open the page, acknowledge the photosensitivity warning, Load show, Enable camera, then Play scheduled show. Keep the page visible and the device awake. Stop releases camera capture. Unsupported cameras report a clear error; the production screen fallback is tracked separately in #23. Do not assume iPhone torch support without testing the actual browser and device.

The page validates payload semantics before selecting the cell; downloads happen before playback. URL handoff parameters are in `../../docs/browser-handoff.md`.

Checks: `node --check apps/torch-lab/app.js` and `node --test tests/playback.test.mjs`. These verify syntax and shared engine behavior, not physical LED behavior. Real iPhone video/photo evidence is pending. Record device model, OS/browser, chosen timeline, start time, observed behavior, and evidence in #24. Camera promise duration cannot establish physical timing.

Automated session checks: `node --test tests/*.mjs` runs 10 tests for shared playback and mocked browser lifecycle. They cover camera permission cancellation, stale session failures and warning gating. Mocked camera tests do not prove browser compatibility or physical torch timing. Cross-model audit identified failure retry and camera-session races; fixes and regression tests are included. Human review and real-device evidence remain pending.
