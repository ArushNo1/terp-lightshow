"""Sessions (events): a named game over a snapshot of venue sections, activated to open joins."""

from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Body, Depends
from pydantic import Field
from pymongo.database import Database

from backend import venue
from backend.deps import get_db, get_now, require_coordinator, utc_string
from backend.errors import ApiError, not_found, parse
from backend.models import Name, Strict, new_id, public

router = APIRouter(prefix="/api/sessions", dependencies=[Depends(require_coordinator)])


class SessionIn(Strict):
    name: Name
    sections: Annotated[list[str], Field(min_length=1, max_length=20)] = ["P"]
    leadTimeS: Literal[15, 120] = 120


def snapshot(codes: list[str]) -> tuple[dict, dict]:
    """Copy the chosen sections and place them left to right, top-aligned, on one shared grid."""
    known = venue.sections()
    sections, layout, col = {}, {}, 0
    for code in dict.fromkeys(codes):
        if code not in known:
            raise ApiError(422, "invalid_session", f"unknown section {code!r}")
        section = known[code]
        sections[code] = {"label": section["label"], "rows": section["rows"], "cols": section["cols"]}
        layout[code] = {"row": 0, "col": col}
        col += section["cols"]
    return sections, layout


def with_join_url(session: dict) -> dict:
    return {**public(session), "joinUrl": f"/app/mockup/?session={session['_id']}"}


def load_session(db: Database, session_id: str) -> dict:
    session = db.sessions.find_one({"_id": session_id})
    if session is None:
        raise not_found()
    return session


@router.get("")
def list_sessions(db: Database = Depends(get_db)) -> list[dict]:
    return [with_join_url(session) for session in db.sessions.find().sort("createdAt", -1)]


@router.post("", status_code=201)
def create_session(body: object = Body(), db: Database = Depends(get_db), now: datetime = Depends(get_now)) -> dict:
    request = parse(SessionIn, body, "invalid_session")
    sections, layout = snapshot(request.sections)
    document = {
        "_id": new_id(),
        "name": request.name,
        "sections": sections,
        "layout": layout,
        "leadTimeS": request.leadTimeS,
        "state": "draft",
        "createdAt": utc_string(now),
        "activatedAt": None,
    }
    db.sessions.insert_one(document)
    return with_join_url(document)


@router.get("/{session_id}")
def get_session(session_id: str, db: Database = Depends(get_db)) -> dict:
    return with_join_url(load_session(db, session_id))


@router.post("/{session_id}/activate")
def activate_session(session_id: str, db: Database = Depends(get_db), now: datetime = Depends(get_now)) -> dict:
    # Only a draft changes; activating an active session returns it unchanged.
    db.sessions.update_one({"_id": session_id, "state": "draft"}, {"$set": {"state": "active", "activatedAt": utc_string(now)}})
    return with_join_url(load_session(db, session_id))
