# Browser prototype handoff

The test page accepts same-origin URL parameters (URL-encode each value):

`/apps/torch-lab/?payload=../../examples/tiny.json&show=tiny&section=109&row=0&col=0`

- `payload`: JSON URL resolved relative to the page; cross-origin URLs and redirects are rejected. Omit it to use the tiny fixture.
- `show`: required showId matching the loaded file (default tiny).
- `section`: section code (default 109).
- `row`, `col`: zero-based integer coordinates within the section (default 0).

The link pre-fills the controls. Choose Load show to fetch the payload, then follow the [device setup and verification steps](../apps/torch-lab/README.md). The page requires deliberate warning acknowledgement; LED output also requires camera permission, while screen fallback works without it; a link never enables the torch automatically. Editing the selection stops the session and requires loading again. Server-time correction is estimated once at app load when `USE_TIME_OFFSET` is enabled (default). The optional extra manual field adds milliseconds to that estimate. See [playback.md](playback.md) for failure behavior and configuration.

## Web-only fan flow and limits

The fan app is a website. A QR code opens the site; the fan chooses section and seat in the page. No native iOS app, App Clip, installation or deep-link hand-off is required. The lab's optional URL parameters are a testing convenience. `apps/ios/` is absent. Older presentation entries record earlier decisions; this document and DESIGN.md describe the current product direction.

The page must remain visible and the phone awake. Safari asks for camera permission for LED output; stopping releases the active camera track, but does not revoke Safari's saved permission. No video is recorded. The optional server-time check has about one-second precision and falls back to zero if it fails or times out.

## Output selection and fallback

Load a show and acknowledge the warning, then choose **Enable light / camera**. The shared light controller attempts the browser torch first. If support is absent or camera permission is denied, the camera is released and the screen fallback opens a second warning with instructions to set screen brightness to maximum. After acknowledgment, the loaded show starts automatically because the full-screen overlay covers the form. No screen pulses occur before acknowledgment. **Stop screen**, hiding the page, and show completion stop playback, remove the overlay and release any wake lock. If wake lock is unavailable, keep the device awake manually.

For a repeatable fallback check, select **Use screen only** before enabling the light. This skips camera access and exercises the same screen driver. Leave **Run loaded timeline now** checked for two 200 ms pulses at roughly 2 and 3 seconds after screen acknowledgment; the test finishes at 11 seconds. In scheduled mode the original payload UTC times apply.

The lab passes its explicit warning acknowledgment to the shared playback safety gate. The standard site build publishes the lab, tiny fixture and required modules at the paths above.

## Results

| Device | OS | Browser | Torch supported | Fallback used | Result |
| --- | --- | --- | --- | --- | --- |
| iPhone 14 | iOS 26.5.2 | Safari (separate version not recorded) | Yes, shared capability check passed | No | Rishi confirmed the two physical LED pulses on 2026-12-06. Photo/video deferred. |
| Simulated unsupported camera | Simulated | Node browser harness | No | Yes | Brightness warning, both white/black pulses, camera release and end cleanup pass. |
| Simulated permission denial | Simulated | Node browser harness | No | Yes | Denial falls back without crashing; warning, both pulses and cleanup pass. |

The iPhone row is a user-reported hardware result; capability support is inferred from successful shared-controller setup, not a captured raw capability dump. Simulated rows use the actual playback, torch, light-selection and screen drivers with fake camera, DOM and clock APIs. They are not extra physical-device tests. Android and physical fallback testing remain deferred. Issue #24 remains open until the required evidence and final review/merge are complete.
