"""Coordinator API: venues, presets and sessions over MongoDB (docs/DESIGN.md, Coordinator API)."""

from dataclasses import dataclass

from fastapi import FastAPI

from backend import errors, presets, sessions, venue

app = FastAPI(title="Terp Light Show Coordinator API")
errors.install(app)
app.include_router(presets.router)
app.include_router(sessions.router)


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
