"""Shared field types for request data."""
import re
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import (AfterValidator, BaseModel, ConfigDict, Field, PlainSerializer,
                      StringConstraints)


def clean_phone(value: str) -> str:
    """Keep digits only. A 9-digit number is an Uzbek number without the country code."""
    digits = re.sub(r"\D", "", value)
    if len(digits) == 9:
        digits = "998" + digits
    if not 11 <= len(digits) <= 15:
        raise ValueError("bad phone")
    return digits


def clean_optional_phone(value: str) -> str:
    """Same as clean_phone, but the number may be empty."""
    return clean_phone(value) if value.strip() else ""


MAX_MONEY = 1_000_000_000_000

Phone = Annotated[str, AfterValidator(clean_phone)]
OptionalPhone = Annotated[str, Field(max_length=40), AfterValidator(clean_optional_phone)]
Pin = Annotated[str, StringConstraints(pattern=r"^[0-9]{4}$")]
Money = Annotated[int, Field(ge=0, le=MAX_MONEY)]
PositiveMoney = Annotated[int, Field(gt=0, le=MAX_MONEY)]
# Written to JSON as a number: phones calculate with it.
Quantity = Annotated[Decimal, Field(gt=0, le=10_000_000, max_digits=11, decimal_places=3),
                     PlainSerializer(float, return_type=float, when_used="json")]


class Input(BaseModel):
    """Base for request bodies. Unknown fields are refused to catch typing mistakes."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class NewRecord(Input):
    """Base for new records. The phone may choose the id and tell when it happened."""

    id: uuid.UUID | None = None
    happened_at: datetime | None = None


class Output(BaseModel):
    """Base for answers made from database rows."""

    model_config = ConfigDict(from_attributes=True)


class SyncOutput(Output):
    """Fields that every synced record has."""

    id: uuid.UUID
    rev: int
    created_at: datetime
    created_by: uuid.UUID | None
    changed_at: datetime
    is_deleted: bool
    deleted_at: datetime | None
    # Who deleted or cancelled it, so a cancelled record does not disappear silently.
    deleted_by: uuid.UUID | None
