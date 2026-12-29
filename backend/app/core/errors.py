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
        """Keep the parts of the answer. `details` become extra fields of it."""
        super().__init__(code)
        self.status = status
        self.code = code
        self.details = details


def _wrong_fields(error: RequestValidationError) -> list[str]:
    """Names of the fields that were not accepted, for example "lines.0.qty"."""
    names = []
    for problem in error.errors():
        parts = [str(part) for part in problem["loc"] if part != "body"]
        names.append(".".join(parts))
    return names


def register_error_handlers(app: FastAPI) -> None:
    """Make every error answer look the same: {"error": code, ...}."""

    @app.exception_handler(AppError)
    def handle_app_error(_: Request, error: AppError):
        """An expected problem."""
        return JSONResponse({"error": error.code, **error.details}, status_code=error.status)

    @app.exception_handler(RequestValidationError)
    def handle_bad_input(_: Request, error: RequestValidationError):
        """The request has missing or wrong fields."""
        # The sent values are not returned: they may contain a PIN.
        return JSONResponse({"error": "bad_input", "fields": _wrong_fields(error)},
                            status_code=422)

    @app.middleware("http")
    async def catch_unexpected(request: Request, call_next):
        """A mistake in our code. Details go only to the log.

        This is a layer, not an exception handler: such a handler works outside the layer that lets
        the website read an answer, so the website would say "no internet" instead of "server error".
        """
        try:
            return await call_next(request)
        except Exception as error:
            log.error("unexpected error path=%s", safe_path(request), exc_info=error)
            return JSONResponse({"error": "server"}, status_code=500)
