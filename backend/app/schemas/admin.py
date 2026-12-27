"""Request and answer data for the administrator's page."""
import uuid
from datetime import date, datetime
from typing import Annotated

from pydantic import Field

from app.schemas.auth import SubscriptionOut
from app.schemas.common import Input, Money, Output, Pin


class AdminLoginIn(Input):
    """Login and password of the person who runs the service."""

    login: Annotated[str, Field(min_length=3, max_length=40)]
    password: Annotated[str, Field(min_length=10, max_length=200)]


class AdminTokenOut(Output):
    """The token for the admin page."""

    access_token: str


class InviteIn(Input):
    """A note about who the new code is for."""

    note: Annotated[str, Field(max_length=80)] = ""


class InviteOut(Output):
    """A one-time code and whether it was used."""

    code: str
    note: str
    created_at: datetime
    used_at: datetime | None


class PaidIn(Input):
    """How many months a shop paid for and how much."""

    months: Annotated[int, Field(ge=1, le=24)] = 1
    amount: Money = 0


class OwnerPinIn(Input):
    """A new PIN for an owner who forgot the old one."""

    pin: Pin


class ShopOut(Output):
    """A shop as the administrator sees it: no customers, sales or sums."""

    id: uuid.UUID
    name: str
    owner_name: str
    owner_phone: str
    created_at: datetime
    last_backup_at: datetime | None
    last_change_at: datetime | None
    subscription: SubscriptionOut
    last_payment: date | None
