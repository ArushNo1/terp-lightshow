# Browser prototype handoff

The test page accepts same-origin URL parameters (URL-encode each value):

`/apps/torch-lab/?payload=../../examples/tiny.json&show=tiny&section=109&row=0&col=0`

- `payload`: JSON URL resolved relative to the page; cross-origin URLs and redirects are rejected. Omit it to use the tiny fixture.
- `show`: required showId matching the loaded file (default tiny).
- `section`: section code (default 109).
- `row`, `col`: zero-based integer coordinates within the section (default 0).

The link pre-fills the controls. Choose Load show to fetch the payload, then follow the [device setup and verification steps](../apps/torch-lab/README.md). The page requires deliberate warning acknowledgement and camera permission; a link never enables the torch automatically. Editing the selection stops the session and requires loading again. Clock correction is entered manually in milliseconds (corrected UTC minus local UTC); automatic offset measurement remains #15/#21.

## Scope reconciliation for #24

Rishi clarified that the supplied prototype is a browser website tested on iPhone. It contains no native iOS project. This implementation therefore supplies browser playback and setup documentation, rather than native deep links, App Clips or an apps/ios directory. The design is updated to reflect that direction. The GitHub issue still describes native integration. The repository runbook assigns that issue edit to the project owner.

Suggested revised title: Integrate the browser torch prototype with the shared payload. Suggested criteria: browser setup documented; tiny payload plays on a real iPhone with linked evidence; URL handoff parameters documented here. The device evidence criterion remains pending. Do not close #24 based only on code or automated tests.
