"""Read-only coordinator API backed by the shared venue fixture."""

import json
from dataclasses import dataclass
from pathlib import Path

from fastapi import FastAPI


_HERE = Path(__file__).resolve().parent
# Deployed as a Vercel service rooted at backend/, the build copies venue.json
# next to this file; locally it is read from the repo's shows/ directory.
_BUNDLED_VENUE = _HERE / "venue.json"
VENUE_FILE = _BUNDLED_VENUE if _BUNDLED_VENUE.exists() else _HERE.parent / "shows" / "venue.json"
app = FastAPI(title="Terp Light Show Coordinator API")


@dataclass(frozen=True)
class Venue:
    id: str
    name: str
    rows: int
    cols: int
    sectionCode: str


@app.get("/api/venues")
def list_venues() -> list[Venue]:
    """List the demo sections available to the coordinator."""
    sections = json.loads(VENUE_FILE.read_text(encoding="utf-8"))["sections"]
    return [
        Venue(
            id=f"demo-{code}",
            name=section["label"],
            rows=section["rows"],
            cols=section["cols"],
            sectionCode=code,
        )
        for code, section in sorted(sections.items())
    ]
