"""The demo venue from shows/venue.json. It is repository data, not edited at runtime."""

import json
from functools import lru_cache
from pathlib import Path

_HERE = Path(__file__).resolve().parent
# Deployed as a Vercel service rooted at backend/, the build copies venue.json next to this file;
# locally it is read from the repo's shows/ directory.
_BUNDLED = _HERE / "venue.json"
VENUE_FILE = _BUNDLED if _BUNDLED.exists() else _HERE.parent / "shows" / "venue.json"


@lru_cache(maxsize=1)
def sections() -> dict[str, dict]:
    return json.loads(VENUE_FILE.read_text(encoding="utf-8"))["sections"]
