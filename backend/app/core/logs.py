"""Logging. Never log PINs, tokens, phone numbers or customer names: only ids and codes."""
import logging
import time
import uuid
from logging.handlers import TimedRotatingFileHandler

from fastapi import FastAPI, Request

from app.core.config import settings

LOG_DAYS = 30
access_log = logging.getLogger("app.access")
audit_log = logging.getLogger("app.audit")


def setup_logging() -> None:
    """Write logs to the console and, if LOG_DIR is set, to a daily file."""
    handlers: list[logging.Handler] = [logging.StreamHandler()]
    if settings.log_dir:
        settings.log_dir.mkdir(parents=True, exist_ok=True)
        handlers.append(TimedRotatingFileHandler(
            settings.log_dir / "api.log", when="midnight", backupCount=LOG_DAYS, encoding="utf-8"))
    logging.basicConfig(
        level=settings.log_level, handlers=handlers, force=True,
        format="%(asctime)s %(levelname)s %(name)s %(message)s")
    # Uvicorn's own access log would write full addresses with search text.
    logging.getLogger("uvicorn.access").disabled = True


def safe_path(request: Request) -> str:
    """Address without secrets: the customer's page has its secret code in the path."""
    path = request.url.path
    return "/api/public/..." if path.startswith("/api/public/") else path


def audit(action: str, user=None, target=None, **details) -> None:
    """Record who did what. Pass only ids, codes and counts in details."""
    extra = " ".join(f"{key}={value}" for key, value in details.items())
    audit_log.info("action=%s account=%s user=%s target=%s %s", action,
                   getattr(user, "account_id", "-"), getattr(user, "id", "-"), target or "-", extra)


def register_request_log(app: FastAPI) -> None:
    """Log each request: path without the query text, status and duration."""

    @app.middleware("http")
    async def log_request(request: Request, call_next):
        """Write one line for every request: address, status and time."""
        request_id = uuid.uuid4().hex[:12]
        started = time.perf_counter()
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
            response.headers["X-Request-ID"] = request_id
            return response
        finally:
            access_log.info("id=%s %s %s status=%s ms=%d", request_id, request.method,
                            safe_path(request), status, (time.perf_counter() - started) * 1000)
