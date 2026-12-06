# Browser torch prototype (#24)

The torch lab lets you test a seat timeline from the shared show payload in a phone browser. The [URL handoff](../../docs/browser-handoff.md) describes how to prefill the show and seat from a link.

## Run the tiny fixture

The lab uses the shared `src/lib/torch.js` controller for camera acquisition, command serialization, support detection and track release. Load show displays the pulse plan; status reports ON/OFF commands and failures. Manual tests release the camera automatically at their end; Stop remains available throughout.

The default **Run loaded timeline now** checkbox is a manual-test mode: pressing Play uses the loaded seat's unchanged timeline and duration, with a new start one second after the tap. This avoids expiring sample dates. It does not edit the payload file or production show schedules. Uncheck it to use the original scheduled UTC times.

1. Serve the repository root, for example with `python3 -m http.server 8000 --bind 127.0.0.1`. For a phone, use a repository-root HTTPS preview or trusted development tunnel; ordinary LAN HTTP cannot grant camera access.
2. Open `/apps/torch-lab/` on the phone in Safari, acknowledge the warning, and choose **Load show**. Leave section 109, row 0, column 0 and **Run loaded timeline now** checked.
3. Choose **Enable camera**, allow access, and wait for **Camera ready**. This alone does not turn on the flashlight.
4. Choose **Start test now**. The fixture emits two 200 ms pulses about two and three seconds after your tap. Keep the phone unlocked, tab visible, and torch pointed away from people. Choose **Stop / release camera** afterward.
5. Record device, OS/browser version, result, and a photo/video link in [issue #24](https://github.com/ArushNo1/terp-lightshow/issues/24). If it stays dark, record the exact status message. A successful camera setup is not evidence of physical torch output.

## Verification

Run `node --check apps/torch-lab/app.js` and `node --test tests/*.mjs` from the repository root. Tests cover engine timing and mocked camera sessions. A Chrome smoke test exercised the warning, URL handoff, both pulses, and camera release using simulated hardware. Real-iPhone playback and human review are pending.
