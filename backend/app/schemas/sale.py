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
    name: Annotated[str, Field(min_length=1, max_length=120)]
    unit: Annotated[str, Field(max_length=20)] = ""
    qty: Quantity = Decimal(1)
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
    name: str
    unit: str
    qty: float
    price: int
    total: int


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
