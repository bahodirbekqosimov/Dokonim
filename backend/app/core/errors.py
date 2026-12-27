"""One error type for the whole API. The frontend translates the short code."""
import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.core.logs import safe_path

log = logging.getLogger("app.errors")


class AppError(Exception):
    """An expected problem: HTTP status, short code and optional details."""

    def __init__(self, status: int, code: str, **details):
        super().__init__(code)
        self.status = status
        self.code = code
        self.details = details


def register_error_handlers(app: FastAPI) -> None:
    """Make every error answer look the same: {"error": code, ...}."""

    @app.exception_handler(AppError)
    def handle_app_error(_: Request, error: AppError):
        return JSONResponse({"error": error.code, **error.details}, status_code=error.status)

    @app.exception_handler(RequestValidationError)
    def handle_bad_input(_: Request, error: RequestValidationError):
        # The sent values are not returned: they may contain a PIN.
        fields = [".".join(str(p) for p in e["loc"] if p != "body") for e in error.errors()]
        return JSONResponse({"error": "bad_input", "fields": fields}, status_code=422)

    @app.exception_handler(Exception)
    def handle_unexpected(request: Request, error: Exception):
        log.error("unexpected error path=%s", safe_path(request), exc_info=error)
        return JSONResponse({"error": "server"}, status_code=500)
