"""Coordinator API over MongoDB: venues, presets, sessions, shows (docs/DESIGN.md, Coordinator API)."""

import time
from dataclasses import dataclass

from fastapi import FastAPI, Response

from backend import errors, presets, sessions, shows, venue

app = FastAPI(title="Terp Light Show Coordinator API")
errors.install(app)
app.include_router(presets.router)
app.include_router(sessions.router)
app.include_router(shows.coordinator)
app.include_router(shows.fans)


@dataclass(frozen=True)
class Venue:
    id: str
    name: str
    rows: int
    cols: int
    sectionCode: str


@app.get("/api/time")
def server_time(response: Response) -> dict[str, int]:
    """Server epoch milliseconds for phone clock sync (docs/DESIGN.md D9). No auth, never cached."""
    response.headers["Cache-Control"] = "no-store"
    return {"serverMs": int(time.time() * 1000)}


@app.get("/api/venues")
def list_venues() -> list[Venue]:
    """List the demo sections available to the coordinator."""
    return [
        Venue(
            id=f"demo-{code}",
            name=section["label"],
            rows=section["rows"],
            cols=section["cols"],
            sectionCode=code,
        )
        for code, section in sorted(venue.sections().items())
    ]
