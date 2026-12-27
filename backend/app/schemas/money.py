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
    name: Name
    phone: OptionalPhone = ""
    note: Note = ""


class SupplierPaymentIn(NewRecord):
    supplier_id: uuid.UUID
    branch_id: uuid.UUID
    amount: PositiveMoney
    method: Method = "cash"
    note: Note = ""


class CategoryIn(NewRecord):
    name: Annotated[str, Field(min_length=1, max_length=60)]
    kind: Kind = "out"
    is_personal: bool = False


class CashIn(NewRecord):
    branch_id: uuid.UUID
    category_id: uuid.UUID | None = None
    kind: Kind
    amount: PositiveMoney
    method: Method = "cash"
    note: Note = ""


class SupplierOut(SyncOutput):
    name: str
    phone: str
    note: str


class SupplierRow(SupplierOut):
    """Owner only. A negative debt means the shop paid in advance."""

    debt: int
    needs_price: bool


class SupplierLedgerRow(Output):
    id: uuid.UUID
    happened_at: datetime
    kind: Literal["delivery", "return", "payment"]
    number: int | None
    total: int
    paid: int
    balance: int


class SupplierCard(SupplierRow):
    rows: list[SupplierLedgerRow]


class SupplierPaymentOut(SyncOutput):
    supplier_id: uuid.UUID
    branch_id: uuid.UUID
    happened_at: datetime
    amount: int
    method: Method
    note: str


class CategoryOut(SyncOutput):
    name: str
    kind: Kind
    is_personal: bool


class CashOut(SyncOutput):
    branch_id: uuid.UUID
    category_id: uuid.UUID | None
    kind: Kind
    happened_at: datetime
    amount: int
    method: Method
    note: str


class CategorySum(Output):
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
