# Screen fallback

`lib/runtime/screenFlash.js` exports `createScreenFlash()` and a default singleton. It supplies `isSupported()`, `start()`, `set(boolean)` and `stop()` like the torch driver. It needs a document body; importing the module in Node is safe. `start()` presents a short photosensitivity warning and asks the user to set brightness to maximum manually. Browsers cannot change phone display brightness. The start promise resolves only after acknowledgment, before any white output.

The fixed overlay covers the viewport in white for ON and black for OFF. A Stop screen button remains visible. `stop()` removes the overlay and releases the screen wake lock; it also cancels pending setup. Hiding/leaving the page stops output and requires starting again on return. ON transitions must be at least 334 ms apart, including across restarts. Repeated ON commands do not flash again.

Screen Wake Lock is requested from acknowledgment when available. HTTPS, a visible page, browser support and browser/OS policy determine whether it is granted. Failure does not prevent output: an on-screen status asks the user to keep the display awake manually. If the OS releases an acquired lock, the status reports that as well. A late lock received after Stop is immediately released. Keep the page visible; no background playback is promised.

## Automatic selection and playback

Use the default export from `lib/runtime/light.js` for automatic selection. Call `start()` from a user interaction and await it before starting playback. It attempts camera setup first because `torch.isSupported()` is false before permission/capability detection. A supported live torch is selected; unsupported cameras, denied access, insecure contexts or unavailable cameras select the screen after camera cleanup. Other errors are surfaced. Screen mode still requires its own warning/brightness acknowledgment. `start({screenOnly: true})` bypasses camera setup for a direct screen check using the same selection-level cooldown. `mode` reports `torch` or `screen` only while that output is active, and null during setup or after it stops (including when the driver stops itself). Use `stop()` to reset selection before starting again.

```js
import light from '../lib/runtime/light.js';
import { createPlayback } from '../lib/runtime/playback.js';
import { safetySession } from '../lib/runtime/safety.js';
await safetySession.request();
await light.start();
const playback = createPlayback({ startUtc, endUtc, timeline,
  setTorch: on => light.set(on) });
playback.start();
// When finished or cancelled:
playback.stop();
await light.stop();
```

The playback callback keeps its existing name `setTorch`, but either driver can supply it. The screen driver also exposes `isActive` for lifecycle detection; restart after closing its overlay before reusing playback. A manual test is at `examples/screen-flash.html`: it offers automatic selection and direct screen testing, then runs three slow pulses. The overlay Stop button also works if playback is interrupted.

## Verification

Run `npm ci`, `npm test`, `npm run lint`, and `sh scripts/build-site.sh`. Unit tests inject DOM and Wake Lock APIs to verify acknowledgment, output, cleanup, rejected and late locks, cooldown and automatic selection. These simulations do not establish physical phone behavior.

On an HTTPS preview of `examples/screen-flash.html`, test iPhone Safari and Android Chrome:

1. Acknowledge the warning and tap Test screen directly. Read the brightness instructions, increase brightness, and acknowledge to start.
2. Confirm three one-second white pulses separated by black. Wait longer than the phone's configured auto-lock period while the page reports Screen awake; confirm the screen stays on. The example retains the lock until Stop even after the pulses.
3. Tap Stop screen; verify the overlay disappears and normal automatic screen locking resumes. Repeat while switching apps; returning should require starting again.
4. Use automatic selection. With torch support, the flashlight is used; with no torch or denied permission, brightness instructions should appear.
5. Record model, OS, browser, Wake Lock status and results in the PR. If Wake Lock is unavailable or denied, record that separately and verify the manual keep-awake message.

Physical iPhone/Android Wake Lock checks remain pending until recorded in the PR.
