"""Presets: reusable lists of plan steps. Shows copy the steps, so later edits never reach them."""

from datetime import datetime

from fastapi import APIRouter, Body, Depends, Response
from pymongo import ReturnDocument
from pymongo.database import Database

from backend.deps import get_db, get_now, require_coordinator, utc_string
from backend.errors import not_found, parse
from backend.models import Name, Steps, Strict, new_id, public, steps_json

router = APIRouter(prefix="/api/presets", dependencies=[Depends(require_coordinator)])


class PresetIn(Strict):
    name: Name
    steps: Steps


class PresetPatch(Strict):
    name: Name | None = None
    steps: Steps | None = None


@router.get("")
def list_presets(db: Database = Depends(get_db)) -> list[dict]:
    return [public(preset) for preset in db.presets.find().sort("createdAt", 1)]


@router.post("", status_code=201)
def create_preset(body: object = Body(), db: Database = Depends(get_db), now: datetime = Depends(get_now)) -> dict:
    preset = parse(PresetIn, body, "invalid_preset")
    stamp = utc_string(now)
    document = {"_id": new_id(), "name": preset.name, "steps": steps_json(preset.steps), "createdAt": stamp, "updatedAt": stamp}
    db.presets.insert_one(document)
    return public(document)


@router.patch("/{preset_id}")
def update_preset(
    preset_id: str, body: object = Body(), db: Database = Depends(get_db), now: datetime = Depends(get_now)
) -> dict:
    patch = parse(PresetPatch, body, "invalid_preset")
    changes = {"updatedAt": utc_string(now)}
    if patch.name is not None:
        changes["name"] = patch.name
    if patch.steps is not None:
        changes["steps"] = steps_json(patch.steps)
    updated = db.presets.find_one_and_update({"_id": preset_id}, {"$set": changes}, return_document=ReturnDocument.AFTER)
    if updated is None:
        raise not_found()
    return public(updated)


@router.delete("/{preset_id}", status_code=204)
def delete_preset(preset_id: str, db: Database = Depends(get_db)) -> Response:
    if db.presets.delete_one({"_id": preset_id}).deleted_count == 0:
        raise not_found()
    return Response(status_code=204)
