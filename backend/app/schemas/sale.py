"""Request and answer data for sales, payments and instalment plans."""
import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import Field

from app.schemas.common import (Money, NewRecord, Output, PositiveMoney, Quantity, SyncOutput)
from app.schemas.customer import Note

Method = Literal["cash", "card"]


class LineIn(NewRecord):
    # Empty for a "quick" line that has only a name and a sum.
    item_id: uuid.UUID | None = None
    name: Annotated[str, Field(min_length=1, max_length=120)]
    unit: Annotated[str, Field(max_length=20)] = ""
    # How many base units are in `unit`: 1 tonna = 20 qop.
    unit_size: Quantity = Decimal(1)
    qty: Quantity = Decimal(1)
    # Price of one `unit`.
    price: Money
    # Send it when goods are sold by sum. Otherwise the server multiplies.
    total: Money | None = None


class SaleIn(NewRecord):
    branch_id: uuid.UUID
    customer_id: uuid.UUID | None = None
    lines: Annotated[list[LineIn], Field(min_length=1, max_length=200)]
    paid_cash: Money = 0
    paid_card: Money = 0
    due_date: date | None = None
    note: Note = ""
    # Set after the user saw the warning and chose to continue.
    allow_over_limit: bool = False
    allow_loss: bool = False


class SaleEditIn(SaleIn):
    """New content of a sale. New lines need new ids; `happened_at` is the time of the edit."""


class PlanIn(NewRecord):
    """An instalment sale. The first payment is paid_cash + paid_card."""

    sale: SaleIn
    title: Annotated[str, Field(max_length=200)] = ""
    months: Annotated[int, Field(ge=1, le=60)]
    first_due: date


class PaymentIn(NewRecord):
    branch_id: uuid.UUID
    customer_id: uuid.UUID
    plan_id: uuid.UUID | None = None
    amount: PositiveMoney
    method: Method = "cash"
    note: Note = ""


class LineOut(Output):
    id: uuid.UUID
    item_id: uuid.UUID | None
    name: str
    unit: str
    unit_size: float
    qty: float
    price: int
    total: int


class LineCostOut(LineOut):
    cost_total: int | None


class SaleOut(SyncOutput):
    number: int
    branch_id: uuid.UUID
    customer_id: uuid.UUID | None
    happened_at: datetime
    total: int
    paid_cash: int
    paid_card: int
    credit: int
    due_date: date | None
    note: str
    over_limit: bool
    lines: list[LineOut]


class SaleCostOut(SaleOut):
    """For people who may see cost."""

    at_loss: bool
    lines: list[LineCostOut]


class SaleHistoryOut(Output):
    created_at: datetime
    created_by: uuid.UUID | None
    before: dict


class PlanOut(SyncOutput):
    number: str
    branch_id: uuid.UUID
    customer_id: uuid.UUID
    sale_id: uuid.UUID
    title: str
    schedule: list[tuple[date, int]]


class PaymentOut(SyncOutput):
    branch_id: uuid.UUID
    customer_id: uuid.UUID
    plan_id: uuid.UUID | None
    happened_at: datetime
    amount: int
    method: Method
    note: str
    over_debt: bool
