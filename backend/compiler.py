"""Client for the private compile service (compiler/, reached through COMPILER_URL)."""

import json
import os
import urllib.error
import urllib.request
from typing import Callable

from backend.errors import ApiError

Compile = Callable[[dict, dict], dict]


def compile_remote(plan: dict, sections: dict) -> dict:
    """POST {plan, venue} to the compile service and return the validated payload."""
    base = os.environ.get("COMPILER_URL")
    if not base:
        raise ApiError(502, "compiler_unavailable", "COMPILER_URL is not set")
    body = json.dumps({"plan": plan, "venue": {"sections": sections}}).encode()
    request = urllib.request.Request(
        base.rstrip("/") + "/compile", data=body, method="POST", headers={"Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return json.load(response)["payload"]
    except urllib.error.HTTPError as error:
        if error.code == 422:
            detail = json.load(error)
            raise ApiError(422, "invalid_plan", detail.get("message")) from error
        raise ApiError(502, "compiler_unavailable", f"compile service answered {error.code}") from error
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as error:
        raise ApiError(502, "compiler_unavailable", str(error)) from error


def get_compiler() -> Compile:
    return compile_remote
