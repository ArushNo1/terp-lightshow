"""Request bodies and document helpers shared by the routers."""

from typing import Annotated, Literal
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field

Pattern = Literal["ripple", "rowByRow", "colByCol", "snake", "strobe", "morse", "frames"]
Name = Annotated[str, Field(min_length=1, max_length=80)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Step(Strict):
    """One plan step (schema/plan.schema.json). The compiler checks `params` per pattern."""

    pattern: Pattern
    offsetMs: Annotated[int, Field(ge=0, strict=True)]
    params: dict


Steps = Annotated[list[Step], Field(min_length=1, max_length=50)]


def new_id() -> str:
    # Letters and digits only, so the id is also a valid payload showId.
    return uuid4().hex


def public(document: dict | None) -> dict | None:
    """A stored document as the API returns it: `_id` becomes `id`."""
    if document is None:
        return None
    rest = {key: value for key, value in document.items() if key != "_id"}
    return {"id": document["_id"], **rest}


def steps_json(steps: list[Step]) -> list[dict]:
    return [step.model_dump() for step in steps]
