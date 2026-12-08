"""Add the default presets (shows/presets.json) to an empty database: python -m backend.seed"""

import json
from pathlib import Path

from backend.deps import get_db, get_now, utc_string
from backend.models import new_id

PRESETS_FILE = Path(__file__).resolve().parent.parent / "shows" / "presets.json"


def seed(db, now) -> int:
    """Insert the default presets unless the collection already has any. Returns how many were added."""
    if db.presets.count_documents({}, limit=1):
        return 0
    stamp = utc_string(now)
    defaults = json.loads(PRESETS_FILE.read_text(encoding="utf-8"))["presets"]
    db.presets.insert_many(
        [{"_id": new_id(), "name": p["name"], "steps": p["steps"], "createdAt": stamp, "updatedAt": stamp} for p in defaults]
    )
    return len(defaults)


if __name__ == "__main__":
    added = seed(get_db(), get_now())
    print(f"Added {added} presets." if added else "Presets already present; nothing added.")
