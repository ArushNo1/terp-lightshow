# Browser torch prototype (#24)

The torch lab lets you test a seat timeline from the shared show payload in a phone browser. The [URL handoff](../../docs/browser-handoff.md) describes how to prefill the show and seat from a link.

## Run the tiny fixture

The lab uses the shared `src/lib/light.js` selector and `src/lib/torch.js` controller for camera acquisition, command serialization, support detection and track release. Load show displays the pulse plan; status reports ON/OFF commands and failures. All shows stop the light and release the camera automatically at their end; Stop remains available throughout.

The default **Run loaded timeline now** checkbox is a manual-test mode: pressing Play uses the loaded seat's unchanged timeline and duration, with a new start one second after the tap. This avoids expiring sample dates. It does not edit the payload file or production show schedules. Uncheck it to use the original scheduled UTC times.

1. Serve the repository root, for example with `python3 -m http.server 8000 --bind 127.0.0.1`. For a phone, use a repository-root HTTPS preview or trusted development tunnel; ordinary LAN HTTP cannot grant camera access.
2. Open `/apps/torch-lab/` on the phone in Safari, acknowledge the warning, and choose **Load show**. Leave section 101, row 1, column 1 and **Run loaded timeline now** checked.
3. Choose **Enable light / camera**, allow access, and wait for **Camera ready**. This alone does not turn on the flashlight.
4. Choose **Start test now**. The fixture emits a 300 ms pulse about three seconds after your tap, then a 500 ms pulse about six seconds after your tap. Keep the phone unlocked, tab visible, and torch pointed away from people. Choose **Stop / release camera** afterward.
5. After camera setup, copy the displayed Safari version and raw `track.getCapabilities().torch` value into [issue #24](https://github.com/ArushNo1/terp-lightshow/issues/24), along with device, OS, result and a photo/video link. If it stays dark, record the exact status message. A successful camera setup is not evidence of physical torch output.

## Scheduled clock correction

At app load, the lab estimates server clock offset once. Load show waits for the estimate (at most two seconds) before enabling playback. `USE_TIME_OFFSET` in `src/lib/config.js` defaults on; set false before deploying to use the device clock without a request. Errors or missing headers also use zero. Keep **Extra manual clock correction** at 0 normally. It adds to the estimate for debugging. Test-now pulses stay relative to the tap; uncheck test mode to exercise original UTC schedules. See [playback.md](../../docs/playback.md).

## Screen fallback

Load show first, acknowledge the warning, then enable the light. Unsupported torch or denied camera permission automatically opens the screen warning and max-brightness prompt. Acknowledge that prompt to start the loaded timeline on screen. Use **Stop screen** to exit immediately; show completion also removes the overlay and releases the wake lock. Keep the device awake if wake lock is unavailable.

To check the fallback on a supported phone, select **Use screen only** before enabling the light. Camera access is skipped. The same two pulses run about 3 and 6 seconds after screen acknowledgment in test mode. Denied and unsupported cases are also covered by simulated integration tests; these are recorded separately from real-phone results in [browser-handoff.md](../../docs/browser-handoff.md).

## Verification

Run `node --check apps/torch-lab/app.js` and `node --test tests/*.mjs` from the repository root. Tests cover engine timing and mocked camera sessions. A Chrome smoke test exercised the warning, URL handoff, both pulses, and camera release using simulated hardware. Rishi confirmed real LED pulses on iPhone 14, iOS 26.5.2, Safari. Photo/video evidence and final human review remain pending.
