# Browser torch prototype (#24)

The torch lab lets you test a seat timeline from the shared show payload in a phone browser. The [URL handoff](../../docs/browser-handoff.md) describes how to prefill the show and seat from a link.

## Run the tiny fixture

From the repository root, prepare a temporary copy with a show starting in five minutes. The copy retains the same seat and toggle timeline as [examples/tiny.json](../../examples/tiny.json).

```sh
terp_preview_dir=$(mktemp -d)
cp -R apps examples src "$terp_preview_dir/"
python3 - "$terp_preview_dir/examples/tiny.json" <<'PY'
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sys

path = Path(sys.argv[1])
show = json.loads(path.read_text())
start = datetime.now(timezone.utc) + timedelta(minutes=5)
show["startUtc"] = start.strftime("%Y-%m-%dT%H:%M:%SZ")
show["endUtc"] = (start + timedelta(seconds=10)).strftime("%Y-%m-%dT%H:%M:%SZ")
path.write_text(json.dumps(show, indent=2) + "\n")
print(f"Show starts at {show['startUtc']}")
PY
python3 -m http.server 8000 --bind 127.0.0.1 --directory "$terp_preview_dir"
```

1. On the same computer, open `http://localhost:8000/apps/torch-lab/`. For an iPhone, serve the preview directory over HTTPS using the team's preview hosting or a trusted development tunnel to the local server. Open `/apps/torch-lab/` under that HTTPS URL. An ordinary LAN HTTP address cannot grant browser camera access.
2. Acknowledge the warning, select **Load show**, and leave the default seat at section 109, row 0, column 0. Verify the displayed start time. Choose **Enable camera**, grant access, and wait for **Camera ready**.
3. Choose **Play scheduled show** before the listed start. Keep the phone unlocked and the tab visible, with the torch pointed away from people. Expect two 200 ms pulses starting about one and two seconds after the show start. Select **Stop / release camera** when finished.
4. Log the device model, OS/browser version, UTC start, observed result, and a video or photo link in [issue #24](https://github.com/ArushNo1/terp-lightshow/issues/24). If the lab reports that torch is unavailable, record the exact error and device details. If the show expired, stop the server and repeat the setup to get a new start time.

## Verification

Run `node --check apps/torch-lab/app.js` and `node --test tests/*.mjs` from the repository root. Tests cover engine timing and mocked camera sessions. A Chrome smoke test exercised the warning, URL handoff, both pulses, and camera release using simulated hardware. Real-iPhone playback and human review are pending.
