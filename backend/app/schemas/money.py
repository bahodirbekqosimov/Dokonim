"""Request and answer data for suppliers, the cash desk and reports."""
import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import Field

from app.schemas.common import NewRecord, OptionalPhone, Output, PositiveMoney, SyncOutput
from app.schemas.customer import Name, Note
from app.schemas.sale import Method

Kind = Literal["in", "out"]


class SupplierIn(NewRecord):
    """A new or changed supplier."""

    name: Name
    phone: OptionalPhone = ""
    note: Note = ""


class SupplierPaymentIn(NewRecord):
    """Money given to a supplier."""

    supplier_id: uuid.UUID
    branch_id: uuid.UUID
    amount: PositiveMoney
    method: Method = "cash"
    note: Note = ""


class CategoryIn(NewRecord):
    """A kind of income or expense. A personal one is money taken home."""

    name: Annotated[str, Field(min_length=1, max_length=60)]
    kind: Kind = "out"
    is_personal: bool = False


class CashIn(NewRecord):
    """Money that came into the desk or left it, except sales and debts."""

    branch_id: uuid.UUID
    category_id: uuid.UUID | None = None
    kind: Kind
    amount: PositiveMoney
    method: Method = "cash"
    note: Note = ""


class SupplierOut(SyncOutput):
    """A supplier without sums."""

    name: str
    phone: str
    note: str


class SupplierRow(SupplierOut):
    """Owner only. A negative debt means the shop paid in advance."""

    debt: int
    needs_price: bool


class SupplierLedgerRow(Output):
    """A delivery or payment with our debt after it."""

    id: uuid.UUID
    happened_at: datetime
    kind: Literal["delivery", "return", "payment"]
    number: int | None
    total: int
    paid: int
    balance: int


class SupplierCard(SupplierRow):
    """A supplier with the whole history."""

    rows: list[SupplierLedgerRow]


class SupplierPaymentOut(SyncOutput):
    """Money that was given to a supplier."""

    supplier_id: uuid.UUID
    branch_id: uuid.UUID
    happened_at: datetime
    amount: int
    method: Method
    note: str


class CategoryOut(SyncOutput):
    """One kind of income or expense."""

    name: str
    kind: Kind
    is_personal: bool


class CashOut(SyncOutput):
    """One saved record of the cash desk."""

    branch_id: uuid.UUID
    category_id: uuid.UUID | None
    kind: Kind
    happened_at: datetime
    amount: int
    method: Method
    note: str


class CategorySum(Output):
    """Total of one kind of expense."""

    name: str
    amount: int


class CashDesk(Output):
    """How much cash should be added to the desk in this period."""

    sales: int
    debt_payments: int
    income: int
    suppliers: int
    expenses: int
    taken_home: int
    returns: int
    expected: int


class ReportOut(Output):
    """Sales, profit and cash of a period."""

    first: date
    last: date
    sale_count: int
    sales: int
    by_cash: int
    by_card: int
    by_credit: int
    returns: int
    revenue: int
    cost: int
    gross_profit: int
    other_income: int
    expenses: int
    expenses_by_category: list[CategorySum]
    net_profit: int
    taken_home: int
    # Sales whose cost is unknown. They are not part of the profit.
    no_cost_total: int
    no_cost_items: list[CategorySum]
    debt_payments: int
    # Goods that arrived minus goods sent back.
    deliveries: int
    cash: CashDesk


class SellerOut(Output):
    """What one person did in a period. `cancelled` counts records they cancelled."""

    user_id: uuid.UUID
    name: str
    sale_count: int
    sales: int
    credit: int
    payments: int
    returns: int
    cancelled: int
