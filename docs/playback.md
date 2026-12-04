# Browser playback

Import `createPlayback` from `src/lib/playback.js` as an ES module. Pass `startUtc`, `endUtc`, the seat's `timeline` array, `clockOffset` (function returning corrected UTC minus local UTC in milliseconds), and `setTorch(on)`. Call `start()` once; create a new instance to restart. Call `stop()` to cancel scheduling and request OFF.

The engine anchors corrected wall time to `performance.now()` once at start and rechecks every 10 ms. Late joins compute current state rather than replaying past flashes. It rejects malformed or unsafe timelines and spaces actual completed ON commands by at least 334 ms. Asynchronous device commands are serialized; stop requests OFF after an in-flight command finishes. Pass `onError` to display hardware failures. A callback rejection stops playback and attempts one final OFF. No physical latency guarantee is possible from JavaScript promises.

Call `start()` after selecting the cell and obtaining camera permission. The offset function is read once at start. A positive offset means the corrected clock is ahead of the device clock. An empty timeline stays OFF. A late join requests the current ON or OFF state on the first tick, subject to the flash cap. If a device command hangs, the camera owner must release the track to shut the hardware down.

Run `node --test tests/playback.test.mjs` with Node 24 or newer. The fake-clock cases cover clock correction, scheduling within 50 ms, wall-clock changes, late joining, runtime flash spacing, cancellation, delayed hardware completion, invalid input, and terminal device failure. The 50 ms criterion measures callback scheduling under a fake clock. Physical torch timing requires a phone test.
