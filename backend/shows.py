"""Shows: drafts with the cutoff rule, preview and publish, plus the public fan endpoints."""

import json
from datetime import datetime, timedelta

from fastapi import APIRouter, Body, Depends, Response
from pydantic import AwareDatetime
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from backend.compiler import Compile, get_compiler
from backend.deps import get_db, get_now, require_coordinator, utc_string
from backend.errors import ApiError, not_found, parse
from backend.models import Name, Steps, Strict, new_id, public, steps_json
from backend.sessions import load_session

coordinator = APIRouter(dependencies=[Depends(require_coordinator)])
fans = APIRouter()

PAYLOAD_CACHE = "public, max-age=31536000, immutable"
SCHEDULE_CACHE = "public, s-maxage=5"
# Cap on payload JSON inlined into one schedule response, so a long event cannot make the join request huge.
INLINE_BUDGET_BYTES = 256 * 1024


class ShowIn(Strict):
    name: Name
    startUtc: AwareDatetime
    endUtc: AwareDatetime
    steps: Steps


class ShowPatch(Strict):
    name: Name | None = None
    startUtc: AwareDatetime | None = None
    endUtc: AwareDatetime | None = None
    steps: Steps | None = None


def at(value: str) -> datetime:
    return datetime.fromisoformat(value)


def check_cutoff(start: datetime, session: dict, now: datetime) -> None:
    """Changes are allowed only while now is at or before start - leadTimeS."""
    if now > start - timedelta(seconds=session["leadTimeS"]):
        raise ApiError(409, "cutoff_passed")


def check_bounds(start: datetime, end: datetime) -> None:
    if end <= start:
        raise ApiError(422, "invalid_show", "endUtc must be after startUtc")


def load_show(db: Database, show_id: str) -> dict:
    show = db.shows.find_one({"_id": show_id})
    if show is None:
        raise not_found()
    return show


def load_draft(db: Database, show_id: str) -> dict:
    show = load_show(db, show_id)
    if show["state"] == "published":
        raise ApiError(409, "published_locked")
    return show


def plan_for(show: dict, session: dict) -> dict:
    return {
        "showId": show["_id"],
        "startUtc": show["startUtc"],
        "endUtc": show["endUtc"],
        "layout": session["layout"],
        "steps": show["steps"],
    }


@coordinator.get("/api/sessions/{session_id}/shows")
def list_shows(session_id: str, db: Database = Depends(get_db)) -> list[dict]:
    load_session(db, session_id)
    return [public(show) for show in db.shows.find({"sessionId": session_id}).sort("startUtc", 1)]


@coordinator.post("/api/sessions/{session_id}/shows", status_code=201)
def create_show(
    session_id: str, body: object = Body(), db: Database = Depends(get_db), now: datetime = Depends(get_now)
) -> dict:
    session = load_session(db, session_id)
    request = parse(ShowIn, body, "invalid_show")
    check_bounds(request.startUtc, request.endUtc)
    check_cutoff(request.startUtc, session, now)
    stamp = utc_string(now)
    document = {
        "_id": new_id(),
        "sessionId": session_id,
        "name": request.name,
        "startUtc": utc_string(request.startUtc),
        "endUtc": utc_string(request.endUtc),
        "steps": steps_json(request.steps),
        "state": "draft",
        "createdAt": stamp,
        "updatedAt": stamp,
        "publishedAt": None,
        "payloadVersion": None,
    }
    db.shows.insert_one(document)
    return public(document)


@coordinator.patch("/api/shows/{show_id}")
def update_show(show_id: str, body: object = Body(), db: Database = Depends(get_db), now: datetime = Depends(get_now)) -> dict:
    show = load_draft(db, show_id)
    session = load_session(db, show["sessionId"])
    patch = parse(ShowPatch, body, "invalid_show")
    start = patch.startUtc or at(show["startUtc"])
    end = patch.endUtc or at(show["endUtc"])
    check_bounds(start, end)
    # Both the stored and the proposed start: moving the start later cannot unlock a frozen draft.
    check_cutoff(at(show["startUtc"]), session, now)
    check_cutoff(start, session, now)
    changes = {"startUtc": utc_string(start), "endUtc": utc_string(end), "updatedAt": utc_string(now)}
    if patch.name is not None:
        changes["name"] = patch.name
    if patch.steps is not None:
        changes["steps"] = steps_json(patch.steps)
    if db.shows.update_one({"_id": show_id, "state": "draft"}, {"$set": changes}).matched_count == 0:
        raise ApiError(409, "published_locked")
    return public(load_show(db, show_id))


@coordinator.delete("/api/shows/{show_id}", status_code=204)
def delete_show(show_id: str, db: Database = Depends(get_db)) -> Response:
    show = load_draft(db, show_id)
    if db.shows.delete_one({"_id": show_id, "state": "draft"}).deleted_count == 0:
        raise ApiError(409, "published_locked")
    return Response(status_code=204)


@coordinator.post("/api/shows/{show_id}/preview")
def preview_show(show_id: str, db: Database = Depends(get_db), compile_plan: Compile = Depends(get_compiler)) -> dict:
    show = load_show(db, show_id)
    if show["state"] == "published":
        return {"payload": db.payloads.find_one({"_id": show_id})["payload"]}
    session = load_session(db, show["sessionId"])
    return {"payload": compile_plan(plan_for(show, session), session["sections"])}


@coordinator.post("/api/shows/{show_id}/publish")
def publish_show(
    show_id: str,
    db: Database = Depends(get_db),
    now: datetime = Depends(get_now),
    compile_plan: Compile = Depends(get_compiler),
) -> dict:
    show = load_show(db, show_id)
    if show["state"] == "published":
        return public(show)
    session = load_session(db, show["sessionId"])
    start, end = at(show["startUtc"]), at(show["endUtc"])
    check_cutoff(start, session, now)
    if session["state"] != "active":
        raise ApiError(409, "session_inactive")
    for other in db.shows.find({"sessionId": session["_id"], "state": "published", "_id": {"$ne": show_id}}):
        if start < at(other["endUtc"]) and end > at(other["startUtc"]):
            raise ApiError(409, "overlap", f"overlaps {other['name']!r}")

    payload = compile_plan(plan_for(show, session), session["sections"])
    # Store the payload first: if this fails the show stays a draft. The payload endpoint serves
    # only published shows, so a payload left behind by a failed status update is never visible.
    try:
        db.payloads.insert_one({"_id": show_id, "payload": payload})
    except DuplicateKeyError:
        pass  # A concurrent publish of the same draft stored the same compiled show.
    db.shows.update_one(
        {"_id": show_id, "state": "draft"},
        {
            "$set": {
                "state": "published",
                "publishedAt": utc_string(now),
                "payloadVersion": new_id(),
                "updatedAt": utc_string(now),
            }
        },
    )
    return public(load_show(db, show_id))


@coordinator.post("/api/shows/{show_id}/unpublish")
def unpublish_show(show_id: str, db: Database = Depends(get_db), now: datetime = Depends(get_now)) -> dict:
    """Back to draft at any time, even mid-show: no cutoff. A draft is returned unchanged."""
    show = load_show(db, show_id)
    if show["state"] == "draft":
        return public(show)
    # Draft first so the payload endpoint and schedule stop serving it, then drop the payload.
    db.shows.update_one(
        {"_id": show_id, "state": "published"},
        {"$set": {"state": "draft", "publishedAt": None, "payloadVersion": None, "updatedAt": utc_string(now)}},
    )
    db.payloads.delete_one({"_id": show_id})
    return public(load_show(db, show_id))


@fans.get("/api/shows/{show_id}/payload")
def show_payload(show_id: str, response: Response, db: Database = Depends(get_db)) -> dict:
    show = db.shows.find_one({"_id": show_id, "state": "published"})
    stored = show and db.payloads.find_one({"_id": show_id})
    if not stored:
        raise not_found()
    response.headers["Cache-Control"] = PAYLOAD_CACHE
    return stored["payload"]


@fans.get("/api/sessions/{session_id}/schedule")
def session_schedule(
    session_id: str,
    response: Response,
    inline: bool = False,
    db: Database = Depends(get_db),
    now: datetime = Depends(get_now),
) -> dict:
    session = load_session(db, session_id)
    shows = [
        {
            "id": show["_id"],
            "name": show["name"],
            "startUtc": show["startUtc"],
            "endUtc": show["endUtc"],
            "payloadUrl": f"/api/shows/{show['_id']}/payload" + (f"?v={show['payloadVersion']}" if show.get("payloadVersion") else ""),
        }
        for show in db.shows.find({"sessionId": session_id, "state": "published"}).sort("startUtc", 1)
        if at(show["endUtc"]) > now
    ]
    if inline and shows:
        stored = {doc["_id"]: doc["payload"] for doc in db.payloads.find({"_id": {"$in": [show["id"] for show in shows]}})}
        used = 0
        for show in shows:  # start order; stop at the first payload that does not fit
            payload = stored.get(show["id"])
            if payload is None:
                continue
            used += len(json.dumps(payload, separators=(",", ":")).encode())
            if used > INLINE_BUDGET_BYTES:
                break
            show["payload"] = payload
    response.headers["Cache-Control"] = SCHEDULE_CACHE
    return {
        "session": {"id": session["_id"], "name": session["name"], "state": session["state"]},
        "sections": session["sections"],
        "shows": shows,
    }
