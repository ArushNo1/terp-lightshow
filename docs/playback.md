# Browser playback

Import `createPlayback` from `lib/runtime/playback.js` as an ES module. Give it the seat's schedule in one of three ways:

- `payload` and `seat`: a whole v1 or v2 show payload (see [payload-schema.md](payload-schema.md)) and the seat as a seatcode string (`"109-0-0"`) or `{ section, row, col }`. `startUtc` and `endUtc` come from the payload. A v1 payload is converted once at load with `v1ToV2` from `lib/runtime/payloadV2.js`. A seat missing from the payload stays OFF.
- `events`: the seat's explicit v2 `{ time, action }` list, plus `startUtc` and `endUtc`.
- `timeline`: a legacy v1 single-seat array with implied ON/OFF alternation, plus `startUtc` and `endUtc`. It is turned into explicit events at load.

After loading, the engine works only on explicit `{ time, action }` events; v1 and v2 inputs for the same show schedule identical on/off times. Also pass `clockOffset` (function returning corrected UTC minus local UTC in milliseconds), and `setTorch(on)`. Call `start()` once; create a new instance to restart. Call `stop()` to cancel scheduling and request OFF.

For an app, create `createPlaybackClock()` from `lib/runtime/playbackClock.js` once during app initialization, then await its `ready` promise during loading and pass its `clockOffset` function to `createPlayback`. The torch lab uses this path. The existing engine stays synchronous and can still receive an injected offset function for other callers.

```js
import { createPlaybackClock } from '../lib/runtime/playbackClock.js';
const clock = createPlaybackClock(); // App load: starts one HTTP Date estimate.
await clock.ready;                  // Finish before enabling playback.
// Later: createPlayback({ ...showOptions, clockOffset: clock.clockOffset });
```

`USE_TIME_OFFSET` in `lib/runtime/config.js` defaults to `true`. Set it to `false` before building/deploying to skip the request and use zero offset. The request is an uncached HEAD for `lib/runtime/clock.js` on the same host, resolved relative to the module so PR preview subdirectories work. Missing headers, errors, or a two-second timeout use zero; the timeout aborts the request. The selected offset stays fixed for the page session, even if a timed-out response arrives later. Reload to estimate again. This is optional correction with about one-second precision, not a synchronization guarantee.

Positive offset means the server is ahead: the engine anchors to `Date.now() + offset`. A +3000 ms estimate makes scheduled toggles occur 3000 ms earlier on the device; -3000 makes them occur 3000 ms later. The lab adds its optional manual correction field to that estimate, uses the same sum for expiry and completion, and keeps test-now pulses relative to the tap. No offset requests are made when Start is pressed or while the show plays. Warning and camera acquisition still occur through user interaction.

The engine anchors corrected wall time to `performance.now()` once at start and rechecks every 10 ms. Late joins compute current state rather than replaying past flashes. It rejects malformed timelines, clamps excessive ON rates at runtime, and spaces ON commands by at least 334 ms from completion using a shared page guard. Asynchronous device commands are serialized; stop requests OFF after an in-flight command finishes. Pass `onError` to display hardware failures. A callback rejection stops playback and attempts one final OFF. No physical latency guarantee is possible from JavaScript promises.

First await `safetySession.request()` from `lib/runtime/safety.js`; `start()` blocks until the flashing lights warning is accepted. See [safety.md](safety.md) for warning lifecycle and clamp semantics. Call `start()` after selecting the cell and obtaining camera permission. The offset function is read once at start. A positive offset means the corrected clock is ahead of the device clock. An empty timeline stays OFF. A late join requests the current ON or OFF state on the first tick, subject to the flash cap. If a device command hangs, the camera owner must release the track to shut the hardware down.

Run `node --test tests/playback.test.mjs` with Node 24 or newer. The fake-clock cases cover clock correction, scheduling within 50 ms, wall-clock changes, late joining, runtime flash spacing, cancellation, delayed hardware completion, invalid input, terminal device failure, and the same show as a v1 and a v2 payload producing identical schedules. The 50 ms criterion measures callback scheduling under a fake clock. Physical torch timing requires a phone test.
