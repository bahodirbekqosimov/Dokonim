"""Request and answer data for login, staff and shop settings."""
import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from app.schemas.common import Input, Output, Phone, Pin, SyncOutput

Device = Annotated[str, Field(max_length=300)]
PersonName = Annotated[str, Field(min_length=2, max_length=60)]
ShopName = Annotated[str, Field(min_length=2, max_length=80)]
TradeType = Annotated[str, StringConstraints(pattern=r"^[a-z_]{2,20}$")]
RefreshToken = Annotated[str, Field(max_length=200)]


class SignupIn(Input):
    invite: Annotated[str, Field(max_length=20)]
    shop_name: ShopName
    owner_name: PersonName
    phone: Phone
    pin: Pin
    trade_types: Annotated[list[TradeType], Field(max_length=30)] = []
    device: Device = ""


class LoginIn(Input):
    phone: Phone
    pin: Pin
    device: Device = ""


class RefreshIn(Input):
    refresh_token: RefreshToken


class ChangePinIn(Input):
    old_pin: Pin
    new_pin: Pin


class ConfirmIn(Input):
    """PIN typed again before a dangerous action."""

    pin: Pin


class StaffIn(Input):
    name: PersonName
    phone: Phone
    pin: Pin
    can_see_cost: bool = False


class StaffEditIn(Input):
    name: PersonName | None = None
    phone: Phone | None = None
    can_see_cost: bool | None = None
    is_active: bool | None = None
    pin: Pin | None = None


class ShopEditIn(Input):
    name: ShopName


class ProfileEditIn(Input):
    name: PersonName | None = None
    phone: Phone | None = None
    pin: Pin | None = None


class BranchIn(Input):
    id: uuid.UUID | None = None
    name: ShopName
    trade_types: Annotated[list[TradeType], Field(max_length=30)] = []
    layout: dict = {}


class SettingsIn(Input):
    limit_blocks: bool | None = None
    reminder_days: Annotated[int, Field(ge=1, le=365)] | None = None
    sellers_can_edit_sales: bool | None = None
    sms_template: Annotated[str, Field(max_length=500)] | None = None
    pin_lock: bool | None = None
    usd_rate: Annotated[int, Field(ge=0, le=1_000_000)] | None = None
    tax_enabled: bool | None = None
    tax_id: Annotated[str, StringConstraints(pattern=r"^[0-9]{0,14}$")] | None = None
    tax_percent: Annotated[Decimal, Field(ge=0, le=100, decimal_places=2)] | None = None
    display: dict | None = None


class UserOut(SyncOutput):
    name: str
    role: Literal["owner", "seller"]
    can_see_cost: bool
    is_active: bool


class StaffOut(UserOut):
    phone: str


class BranchOut(SyncOutput):
    name: str
    trade_types: list[str]
    layout: dict


class SettingsOut(SyncOutput):
    limit_blocks: bool
    reminder_days: int
    sellers_can_edit_sales: bool
    sms_template: str
    pin_lock: bool
    usd_rate: int
    usd_rate_at: datetime | None
    tax_enabled: bool
    tax_id: str
    tax_percent: float
    display: dict


class AccountOut(Output):
    id: uuid.UUID
    name: str
    status: str
    last_backup_at: datetime | None


class TokensOut(Output):
    access_token: str
    refresh_token: str
    user: StaffOut
    account: AccountOut


class AccessOut(Output):
    access_token: str


class SubscriptionOut(Output):
    state: Literal["free", "active", "ending", "grace", "read_only"]
    paid_until: date | None
    days: int


class MeOut(Output):
    subscription: SubscriptionOut
    user: StaffOut
    account: AccountOut
    branches: list[BranchOut]
    settings: SettingsOut
