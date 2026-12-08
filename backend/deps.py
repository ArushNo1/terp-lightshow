"""Request dependencies: database, coordinator token and clock. Tests override them."""

import hmac
import os
from datetime import datetime, timezone
from functools import lru_cache

from fastapi import Header
from pymongo import MongoClient
from pymongo.database import Database

from backend.errors import ApiError


@lru_cache(maxsize=1)
def _client(uri: str) -> MongoClient:
    # One client per process; serverless instances reuse it across warm invocations.
    return MongoClient(uri, serverSelectionTimeoutMS=5000, tz_aware=True)


def get_db() -> Database:
    uri = os.environ.get("MONGODB_URI")
    if not uri:
        raise ApiError(503, "database_not_configured")
    return _client(uri)[os.environ.get("MONGODB_DB", "terp_lightshow")]


def require_coordinator(authorization: str | None = Header(default=None)) -> None:
    """Coordinator routes need `Authorization: Bearer <COORDINATOR_TOKEN>`."""
    token = os.environ.get("COORDINATOR_TOKEN")
    if not token:
        raise ApiError(503, "token_not_configured")
    scheme, _, supplied = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not hmac.compare_digest(supplied.encode(), token.encode()):
        raise ApiError(401, "unauthorized")


def get_now() -> datetime:
    return datetime.now(timezone.utc)


def utc_string(moment: datetime) -> str:
    """RFC 3339 UTC with a Z suffix and millisecond precision, the format payloads use."""
    return moment.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
