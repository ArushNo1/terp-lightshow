# Browser torch API

Issue #22 supplies `lib/runtime/torch.js` as a browser ES module with no dependencies. Import the shared controller as `import torch from './lib/runtime/torch.js'` and call `torch.start()` from a button click after showing the photosensitivity warning.

## Interface

- `isSupported()` returns a boolean synchronously. It is false before initialization, while permission is pending, after Stop, and after a camera error. It becomes true when the selected live track advertises torch capability and the initial OFF command succeeds. A false value before initialization means support is unconfirmed. Offer camera permission before deciding to use the screen fallback.
- `start()` returns a promise. It requests video using the preferred rear camera, checks `track.getCapabilities().torch`, and initializes OFF. Concurrent calls share the same initialization. Calling Start on an active session is safe.
- `set(on)` returns a promise and accepts a boolean. Hardware commands execute in order. Repeating the current state does nothing. An ON request within 334 ms of the previous dispatched or completed ON rejects with `RATE_LIMIT`. The cooldown survives camera restarts. OFF is always allowed. A playback caller should handle a rate-limit rejection by skipping that flash, then recomputing the current state on the next tick.
- `stop()` returns a promise and immediately stops all capture tracks, including during a pending command or permission request. It is safe to call repeatedly. Queued requests reject with `ABORTED` once preceding browser operations settle. A hung browser operation can leave its promise and queued promises pending even though capture has been released. A late camera permission result is released without issuing any torch command.

When the browser exposes a boolean torch setting, commands verify that setting and fail with cleanup on a mismatch.

The module releases capture on page hiding, navigation, camera interruption, and hardware failure. Restart explicitly after a stop. The browser handles physical camera shutdown through `track.stop()`. Command completion is not a measurement of physical LED latency. The controller captures video tracks without recording or uploading frames.

## UI errors

Errors are `TorchError` instances with a stable `code`, a displayable `message`, and the original error in `cause` where available.

- `PERMISSION_DENIED` for denied permission or browser policy restrictions.
- `UNSUPPORTED` for unavailable camera APIs, absent cameras, or missing torch capability.
- `INSECURE_CONTEXT` when camera access needs HTTPS.
- `CAMERA_UNAVAILABLE` for a busy, interrupted, or ended camera.
- `DEVICE_ERROR` for a failed camera operation.
- `NOT_STARTED`, `INVALID_STATE`, `ABORTED`, and `PAGE_HIDDEN` for invalid use or interrupted sessions.
- `RATE_LIMIT` for ON requests that exceed the flash spacing limit.

Callers should catch rejections and display the message. Permission errors leave support false and release capture. `createTorch(options)` is also exported for tests that inject browser APIs and a monotonic clock. The website normally uses the shared `torch` export so it has one camera owner.

## Verification

Run `npm test` and `npm run lint` with Node 20 or newer. Tests use fake cameras for permissions, unsupported devices, serialization, cancellation, track cleanup, and flash spacing.

For a real phone, serve this branch over HTTPS and open `examples/torch.html`. For a desktop check, run `python3 -m http.server 8000 --bind 127.0.0.1` from the repository root and open `http://localhost:8000/examples/torch.html`. Phone testing needs a trusted HTTPS preview or tunnel to this server. The current Pages build serves `public/` and `docs/`, so this source test page is available through a repository-root preview.

1. On Android Chrome, acknowledge the warning and Enable camera. Grant permission, test ON and OFF, then Stop. Observe the physical LED and confirm the camera indicator clears.
2. On iPhone, repeat the check. If the camera does not advertise torch support, expect an `UNSUPPORTED` message, disabled ON/OFF controls, and camera capture released. Capability detection uses the selected device rather than the platform name.
3. Deny permission and confirm `PERMISSION_DENIED` is shown. Re-enable permission in site settings before retrying.
4. Stop while permission is pending. If permission is later granted, verify the camera immediately releases. Hide the tab while ON and confirm capture stops.
5. Record device model, OS, browser version, outcome and any video evidence in the PR. Android and iPhone physical-device acceptance remains pending until those observations are recorded.

API references are [getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), [getCapabilities](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/getCapabilities), and [track.stop](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop).
