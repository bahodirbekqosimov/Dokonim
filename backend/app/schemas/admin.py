"""Request and answer data of the administrator's panel."""
import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import Field, StringConstraints, model_validator

from app.schemas.auth import PersonName, ShopName, SubscriptionOut, TradeType
from app.schemas.common import Input, Money, Output, Phone

# The panel has the same number, contract/rights.json keeps them equal.
MIN_PASSWORD = 8
Password = Annotated[str, Field(min_length=MIN_PASSWORD, max_length=200)]
# How many free days a new shop gets. None = free of charge for ever.
TrialDays = Annotated[int, Field(ge=1, le=365)] | None
Method = Literal["cash", "card", "transfer", "gift"]


class AdminLoginIn(Input):
    """Login and password of an administrator."""

    login: Annotated[str, Field(min_length=3, max_length=40)]
    password: Password


class PasswordIn(Input):
    """Changing one's own password."""

    old_password: Password
    new_password: Password


class HelperIn(Input):
    """A new administrator who helps the main one."""

    login: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9._-]{3,40}$", to_lower=True)]
    name: PersonName


class AccessIn(Input):
    """Closing or opening the access of an administrator."""

    is_active: bool


class InviteIn(Input):
    """A note about who the new code is for."""

    note: Annotated[str, Field(max_length=80)] = ""
    trial_days: TrialDays = None


class OpenShopIn(Input):
    """A shop that the administrator opens for its owner. The PIN is made by the program."""

    name: ShopName
    owner_name: PersonName
    phone: Phone
    trade_types: Annotated[list[TradeType], Field(max_length=30)] = []
    trial_days: TrialDays


class ShopEditIn(Input):
    """Corrected data of a shop. Fields that are not sent stay as they are."""

    name: ShopName | None = None
    owner_name: PersonName | None = None
    owner_phone: Phone | None = None
    paid_until: date | None = None


class BlockIn(Input):
    """Stopping a shop or letting it work again."""

    is_blocked: bool


class PaymentIn(Input):
    """A subscription payment. The id is made by the page, so it is never written twice."""

    id: uuid.UUID
    months: Annotated[int, Field(ge=1, le=24)]
    amount: Money
    method: Method

    @model_validator(mode="after")
    def check_sum(self) -> "PaymentIn":
        """Money needs a sum. Only a gift has none."""
        if (self.amount == 0) != (self.method == "gift"):
            raise ValueError("wrong sum")
        return self


class AdminOut(Output):
    """An administrator as the panel shows them."""

    id: uuid.UUID
    login: str
    name: str
    is_main: bool
    is_active: bool
    last_login_at: datetime | None


class AdminTokenOut(Output):
    """The token for the panel and who logged in."""

    access_token: str
    admin: AdminOut


class NewPasswordOut(Output):
    """A password made by the program. It is shown once."""

    password: str


class NewPinOut(Output):
    """A PIN made by the program. It is shown once."""

    pin: str


class OpenedShopOut(NewPinOut):
    """The new shop and the first PIN of its owner."""

    id: uuid.UUID


class InviteOut(Output):
    """A one-time code and the shop that was opened with it."""

    code: str
    note: str
    trial_days: int | None
    created_at: datetime
    used_at: datetime | None
    shop_id: uuid.UUID | None = None
    shop_name: str | None = None


class PaymentOut(Output):
    """One payment. A cancelled one stays in the list."""

    id: uuid.UUID
    shop_id: uuid.UUID
    shop_name: str
    months: int
    amount: int
    method: Method
    taken_at: datetime
    taken_by: str
    cancelled_at: datetime | None
    cancelled_by: str | None


class PaidOut(Output):
    """The end of the subscription after a payment was written or cancelled."""

    paid_until: date | None


class IncomeOut(Output):
    """Money taken in one month."""

    month: str
    amount: int


class ShopOut(Output):
    """A shop as the administrator sees it: no customers, debts or sums of sales."""

    id: uuid.UUID
    name: str
    owner_name: str
    owner_phone: str
    created_at: datetime
    last_backup_at: datetime | None
    last_change_at: datetime | None
    subscription: SubscriptionOut
    # False: the shop uses its free days and has never paid.
    has_paid: bool
    # Nobody can log in: the shop is stopped or deleted.
    is_blocked: bool
    deleted_at: datetime | None
    # When the owner asked for a new PIN on the login page.
    pin_asked_at: datetime | None


class ShopCardOut(ShopOut):
    """Everything on the page of one shop."""

    sellers: int
    branches: int
    phones: int
    payments: list[PaymentOut]


class LogOut(Output):
    """One line of "who did what"."""

    id: uuid.UUID
    action: str
    details: dict
    made_at: datetime
    admin_name: str
    shop_id: uuid.UUID | None
    shop_name: str | None
