"""The one error shape of the coordinator API: {"code": "<reason>"} plus an optional message."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ValidationError


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str | None = None):
        super().__init__(code)
        self.status = status
        self.code = code
        self.message = message


def not_found() -> ApiError:
    return ApiError(404, "not_found")


def _body(code: str, message: str | None) -> dict:
    return {"code": code} if message is None else {"code": code, "message": message}


def _describe(error: ValidationError | RequestValidationError) -> str:
    first = error.errors()[0]
    where = ".".join(str(part) for part in first.get("loc", ()) if part != "body")
    return f"{where}: {first['msg']}" if where else first["msg"]


def parse(model: type[BaseModel], body: object, code: str):
    """Validate a request body against `model`, raising 422 `code` with the first problem."""
    try:
        return model.model_validate(body)
    except ValidationError as error:
        raise ApiError(422, code, _describe(error)) from error


def install(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error(_: Request, error: ApiError) -> JSONResponse:
        return JSONResponse(_body(error.code, error.message), status_code=error.status)

    @app.exception_handler(RequestValidationError)
    async def request_error(_: Request, error: RequestValidationError) -> JSONResponse:
        return JSONResponse(_body("invalid_request", _describe(error)), status_code=422)
