"""Data for sending offline records and downloading changes."""
import uuid
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import Field

from app.schemas.common import Input, Output


class ActionIn(Input):
    """One thing the user did without internet.

    `data` is the same body as in the normal address and is checked later, so that
    one bad record does not stop the others.
    """

    op: uuid.UUID
    action: Annotated[str, Field(max_length=40)]
    data: dict[str, Any]


class PushIn(Input):
    """Records made on a phone, oldest first."""

    actions: Annotated[list[ActionIn], Field(min_length=1, max_length=200)]


class ActionResult(Output):
    """ok: saved. duplicate: was saved before. stale and rejected: kept for a person to check.

    After any of these answers the phone removes the action from its queue.
    """

    op: uuid.UUID
    status: Literal["ok", "duplicate", "stale", "rejected"]
    error: str | None = None


class PushOut(Output):
    """One result for every sent record."""

    results: list[ActionResult]


class PullOut(Output):
    """Changed rows by table. If `reset` is true, the phone first clears its copy."""

    key: str
    reset: bool
    rev: int
    more: bool
    rows: dict[str, list[dict]]


class RejectOut(Output):
    """A record that could not be saved, for the owner to look at."""

    id: uuid.UUID
    op: uuid.UUID
    action: str
    data: str
    error: str
    created_at: datetime
    created_by: uuid.UUID | None
    resolved_at: datetime | None
