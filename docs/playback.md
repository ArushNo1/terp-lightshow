# Browser playback

Import `createPlayback` from `src/lib/playback.js` as an ES module. Pass `startUtc`, `endUtc`, the seat's `timeline` array, `clockOffset` (function returning corrected UTC minus local UTC in milliseconds), and `setTorch(on)`. Call `start()` once; create a new instance to restart. Call `stop()` to cancel scheduling and request OFF.

For an app, create `createPlaybackClock()` from `src/lib/playbackClock.js` once during app initialization, then await its `ready` promise during loading and pass its `clockOffset` function to `createPlayback`. The torch lab uses this path. The existing engine stays synchronous and can still receive an injected offset function for other callers.

```js
import { createPlaybackClock } from '../src/lib/playbackClock.js';
const clock = createPlaybackClock(); // App load: starts one HTTP Date estimate.
await clock.ready;                  // Finish before enabling playback.
// Later: createPlayback({ ...showOptions, clockOffset: clock.clockOffset });
```

`USE_TIME_OFFSET` in `src/lib/config.js` defaults to `true`. Set it to `false` before building/deploying to skip the request and use zero offset. The request is an uncached HEAD for `src/lib/clock.js` on the same host, resolved relative to the module so PR preview subdirectories work. Missing headers, errors, or a two-second timeout use zero; the timeout aborts the request. The selected offset stays fixed for the page session, even if a timed-out response arrives later. Reload to estimate again. This is optional correction with about one-second precision, not a synchronization guarantee.

Positive offset means the server is ahead: the engine anchors to `Date.now() + offset`. A +3000 ms estimate makes scheduled toggles occur 3000 ms earlier on the device; -3000 makes them occur 3000 ms later. The lab adds its optional manual correction field to that estimate, uses the same sum for expiry and completion, and keeps test-now pulses relative to the tap. No offset requests are made when Start is pressed or while the show plays. Warning and camera acquisition still occur through user interaction.

The engine anchors corrected wall time to `performance.now()` once at start and rechecks every 10 ms. Late joins compute current state rather than replaying past flashes. It rejects malformed timelines, clamps excessive ON rates at runtime, and spaces ON commands by at least 334 ms from completion using a shared page guard. Asynchronous device commands are serialized; stop requests OFF after an in-flight command finishes. Pass `onError` to display hardware failures. A callback rejection stops playback and attempts one final OFF. No physical latency guarantee is possible from JavaScript promises.

First await `safetySession.request()` from `src/lib/safety.js`; `start()` blocks until the flashing lights warning is accepted. See [safety.md](safety.md) for warning lifecycle and clamp semantics. Call `start()` after selecting the cell and obtaining camera permission. The offset function is read once at start. A positive offset means the corrected clock is ahead of the device clock. An empty timeline stays OFF. A late join requests the current ON or OFF state on the first tick, subject to the flash cap. If a device command hangs, the camera owner must release the track to shut the hardware down.

Run `node --test tests/playback.test.mjs` with Node 24 or newer. The fake-clock cases cover clock correction, scheduling within 50 ms, wall-clock changes, late joining, runtime flash spacing, cancellation, delayed hardware completion, invalid input, and terminal device failure. The 50 ms criterion measures callback scheduling under a fake clock. Physical torch timing requires a phone test.
