"""Request and answer data for customers and their debts."""
import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import Field

from app.schemas.common import Input, Money, NewRecord, OptionalPhone, Output, SyncOutput

Name = Annotated[str, Field(min_length=2, max_length=80)]
Note = Annotated[str, Field(max_length=300)]


class GroupIn(NewRecord):
    """A new or renamed group of customers."""

    name: Annotated[str, Field(min_length=1, max_length=60)]


class CustomerIn(NewRecord):
    """A new or changed customer."""

    name: Name
    phone: OptionalPhone = ""
    note: Note = ""
    group_id: uuid.UUID | None = None
    debt_limit: Money = 0
    guarantor_name: Annotated[str, Field(max_length=80)] = ""
    guarantor_phone: OptionalPhone = ""
    latitude: Annotated[float, Field(ge=-90, le=90)] | None = None
    longitude: Annotated[float, Field(ge=-180, le=180)] | None = None
    is_archived: bool = False


class DeleteIn(Input):
    """Used by offline records: which row to delete."""

    id: uuid.UUID


class GroupOut(SyncOutput):
    """One group of customers."""

    name: str


class CustomerOut(SyncOutput):
    """A customer without debts. Phones calculate debts themselves."""

    name: str
    phone: str
    note: str
    group_id: uuid.UUID | None
    debt_limit: int
    guarantor_name: str
    guarantor_phone: str
    latitude: float | None
    longitude: float | None
    share_code: str | None
    is_archived: bool
    reminded_at: datetime | None


class CustomerRow(CustomerOut):
    """A customer in the list, with the calculated debt."""

    debt: int
    overpaid: int
    oldest_debt: date | None
    rating: Literal["none", "green", "yellow", "red"]


class MonthOut(Output):
    """One month of an instalment plan."""

    due: date
    amount: int
    paid: int
    status: str


class PlanDebtOut(Output):
    """What is left of one instalment plan."""

    id: uuid.UUID
    number: str
    title: str
    left: int
    late: int
    today: int
    rows: list[MonthOut]


class BranchDebtOut(Output):
    """Debt of a customer in one branch."""

    branch_id: uuid.UUID
    debt: int
    ordinary_debt: int
    overpaid: int
    plans: list[PlanDebtOut]


class CustomerCard(CustomerRow):
    """A customer with the debt in every branch."""

    branches: list[BranchDebtOut]


class StatementRow(Output):
    """One credit record with the balance after it."""

    id: uuid.UUID
    happened_at: datetime
    kind: Literal["sale", "payment", "return"]
    branch_id: uuid.UUID
    details: str
    amount: int
    balance: int


class StatementOut(Output):
    """For the customer. The rating and the shop's own notes must never be added here."""

    customer_name: str
    customer_phone: str
    rows: list[StatementRow]
    debt: int
    overpaid: int


class ReminderOut(Output):
    """A customer who should be reminded and why."""

    customer_id: uuid.UUID
    name: str
    phone: str
    kind: Literal["debt", "plan"]
    status: Literal["late", "today", "tomorrow", "no_date"]
    days: int
    due_date: date | None
    amount: int
    reminded_at: datetime | None


class DebtSummary(Output):
    """Total debt and counters for the home screen."""

    total: int
    debtors: int
    late: int
    today: int
    overpaid: int


class PersonOut(Output):
    """One row of an imported file."""

    name: str
    phone: str
    debt: int
    note: str
