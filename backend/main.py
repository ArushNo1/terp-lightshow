"""Read-only coordinator API backed by the shared venue fixture."""

import json
from dataclasses import dataclass
from pathlib import Path

from fastapi import FastAPI


VENUE_FILE = Path(__file__).resolve().parents[1] / "shows" / "venue.json"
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
