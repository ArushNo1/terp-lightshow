# Playback safety

Flashing lights may cause seizures or discomfort for people with photosensitivity. Fans must read and acknowledge the warning before starting a show. A rate limit does not make flashing lights safe for everyone.

## Required warning

`lib/runtime/safety.js` exports a page-scoped `safetySession`. Call `await safetySession.request()` before camera setup or joining playback. This displays a warning with Continue and Cancel buttons, traps keyboard focus, and restores focus on dismissal. Continue records acceptance; Cancel, hiding the page, or leaving rejects the request. Concurrent requests share one warning. Later requests in the same page session resolve without displaying it again. Reloading the page resets acknowledgment; nothing is stored persistently.

`createPlayback().start()` checks acceptance synchronously and throws before scheduling or output if consent is missing. A blocked player can be started after acknowledgment. Tests or isolated applications can inject their own `safety` session, but must not supply an always-accepted stub in production.

```js
import { safetySession } from '../lib/runtime/safety.js';
import { createPlayback } from '../lib/runtime/playback.js';
await safetySession.request();
// Obtain camera access / select the output driver here.
const playback = createPlayback({ startUtc, endUtc, timeline, setTorch });
playback.start();
```

For a manual check, run `python3 -m http.server 8000 --bind 127.0.0.1` from the repository root and open `http://localhost:8000/examples/safety.html` on the same computer. The site build publishes the same page at `/examples/safety.html` with its required modules, including under each PR preview. Use that HTTPS link for phone checks.

`examples/safety.html` demonstrates the complete warning and playback path. Click Start, cancel to confirm no output, then start and continue. The example clamps a deliberately excessive 10-flashes-per-second input. Start again to verify no repeated warning; reload to reset it. Hiding the example stops playback.

## Runtime flash clamp

The engine retains structural validation on explicit `{ time, action }` events (v1 inputs are converted to events first): `checkEvents(events, durationMs)` in `lib/runtime/safety.js` requires actions that alternate starting with `on` and end with `off`, and times that strictly increase, are nonnegative integers, and fall within the show duration. Excessive flash frequency alone is clamped rather than rejected at construction. Publish-time validation must still reject unsafe payloads; this runtime protection is defense in depth.

ON commands are spaced at least 334 milliseconds apart on the monotonic clock. Four commands therefore span at least 1002 ms: no rolling 1000 ms window can contain more than three ON commands. An ON reserves the shared guard at dispatch and holds it through completion; the next cooldown is measured from completion, including slow asynchronous hardware calls. Errors also release the reservation and conservatively extend cooldown. OFF is never rate-limited.

While an ON is blocked, each scheduler tick recomputes the current desired state. Expired pulses are skipped rather than queued; if a pulse is still ON when cooldown expires, it can begin late. Stop and end-of-show request OFF. The default guard is shared across playback instances in this page, so a new player cannot reset the cooldown. Clock-injected tests use `createFlashGuard()` per isolated clock. All production players sharing an output must use the same guard and monotonic clock. Do not run independent players concurrently against the same device.

Device callbacks are serialized within a player. An indefinitely hung command keeps its reservation; the device owner must release camera capture to shut it down. JavaScript promises cannot establish physical hardware timing or protect other tabs/apps. Torch and screen drivers may apply additional safeguards.

## Verification

Run `npm ci`, `npm test`, `npm run lint`, and `sh scripts/build-site.sh`. Tests cover acknowledgment, cancellation, once-per-session behavior, blocked playback, excessive timelines, rolling-window counts, late joins, shared cooldown, delayed hardware commands and terminal errors. Physical flash timing is not measured by these tests.
