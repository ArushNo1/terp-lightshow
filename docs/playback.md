# Browser playback

Import `createPlayback` from `src/lib/playback.js` as an ES module. Pass `startUtc`, `endUtc`, the seat's `timeline` array, `clockOffset` (function returning corrected UTC minus local UTC in milliseconds), and `setTorch(on)`. Call `start()` once; create a new instance to restart. Call `stop()` to cancel scheduling and request OFF.

The engine anchors corrected wall time to `performance.now()` once at start and rechecks every 10 ms. Late joins compute current state rather than replaying past flashes. It rejects malformed or unsafe timelines and spaces actual completed ON commands by at least 334 ms. Asynchronous device commands are serialized; stop requests OFF after an in-flight command finishes. Pass `onError` to display hardware failures. A callback rejection stops playback and attempts one final OFF. No physical latency guarantee is possible from JavaScript promises.

Run `node --test tests/playback.test.mjs` with Node 24 or newer. Six fake-clock tests cover scheduled transitions, wall-clock changes, late joining, cancellation, delayed hardware completion unsafe input rejection and terminal device failure. These do not replace real phone measurements.
