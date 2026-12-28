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
    """Opening a new shop with a one-time code."""

    invite: Annotated[str, Field(max_length=20)]
    shop_name: ShopName
    owner_name: PersonName
    phone: Phone
    pin: Pin
    trade_types: Annotated[list[TradeType], Field(max_length=30)] = []
    device: Device = ""


class LoginIn(Input):
    """Phone number and PIN of an owner or seller."""

    phone: Phone
    pin: Pin
    device: Device = ""


class ForgotPinIn(Input):
    """Phone number of somebody who forgot the PIN."""

    phone: Phone


class RefreshIn(Input):
    """A long-lived token to get a new short-lived one."""

    refresh_token: RefreshToken


class ChangePinIn(Input):
    """Changing one's own PIN."""

    old_pin: Pin
    new_pin: Pin


class ConfirmIn(Input):
    """PIN typed again before a dangerous action."""

    pin: Pin


class StaffIn(Input):
    """A new seller. The owner chooses the first PIN."""

    name: PersonName
    phone: Phone
    pin: Pin
    can_see_cost: bool = False


class StaffEditIn(Input):
    """Changes to a seller. Empty fields stay as they are."""

    name: PersonName | None = None
    phone: Phone | None = None
    can_see_cost: bool | None = None
    is_active: bool | None = None
    pin: Pin | None = None


class ShopEditIn(Input):
    """A new name of the shop."""

    name: ShopName


class ProfileEditIn(Input):
    """Changes to one's own name or phone. A new phone needs the PIN."""

    name: PersonName | None = None
    phone: Phone | None = None
    pin: Pin | None = None


class BranchIn(Input):
    """A new or changed branch."""

    id: uuid.UUID | None = None
    name: ShopName
    trade_types: Annotated[list[TradeType], Field(max_length=30)] = []
    layout: dict = {}


class SettingsIn(Input):
    """Changed shop settings. Empty fields stay as they are."""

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
    """A person as everyone in the shop sees them."""

    name: str
    role: Literal["owner", "seller"]
    can_see_cost: bool
    is_active: bool


class StaffOut(UserOut):
    """A person with the phone number, for the owner."""

    phone: str


class BranchOut(SyncOutput):
    """One branch of the shop."""

    name: str
    trade_types: list[str]
    layout: dict


class SettingsOut(SyncOutput):
    """All settings of the shop."""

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
    """The shop itself."""

    id: uuid.UUID
    name: str
    status: str
    last_backup_at: datetime | None


class TokensOut(Output):
    """Answer after a login: both tokens, the person and the shop."""

    access_token: str
    refresh_token: str
    user: StaffOut
    account: AccountOut


class AccessOut(Output):
    """A new short-lived token."""

    access_token: str


class SubscriptionOut(Output):
    """Until when the shop has paid and how many days are left."""

    state: Literal["free", "active", "ending", "grace", "read_only"]
    paid_until: date | None
    days: int


class MeOut(Output):
    """Everything a phone needs right after it opens the app."""

    subscription: SubscriptionOut
    user: StaffOut
    account: AccountOut
    branches: list[BranchOut]
    settings: SettingsOut
