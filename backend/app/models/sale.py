"""Sales, payments and instalment plans."""
import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import BigInteger, ForeignKey, Numeric, String, false
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, ShopRow, SyncRow

CASH = "cash"
CARD = "card"


class Sale(SyncRow, Base):
    """One closed basket. total = paid_cash + paid_card + credit."""

    __tablename__ = "sales"

    # Receipt number, given by the server.
    number: Mapped[int]
    branch_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("branches.id"))
    customer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("customers.id"), index=True)
    happened_at: Mapped[datetime] = mapped_column(index=True)
    total: Mapped[int] = mapped_column(BigInteger)
    paid_cash: Mapped[int] = mapped_column(BigInteger, default=0)
    paid_card: Mapped[int] = mapped_column(BigInteger, default=0)
    credit: Mapped[int] = mapped_column(BigInteger, default=0)
    due_date: Mapped[date | None]
    note: Mapped[str] = mapped_column(String(300), default="")
    # Made without internet and went over the customer's limit: the owner should look at it.
    over_limit: Mapped[bool] = mapped_column(default=False)
    # Some line was sold below its cost. Only people who may see cost get this flag.
    at_loss: Mapped[bool] = mapped_column(default=False, server_default=false())

    lines: Mapped[list["SaleLine"]] = relationship(
        primaryjoin="and_(Sale.id == SaleLine.sale_id, SaleLine.is_deleted.is_(False))",
        order_by="SaleLine.position", lazy="selectin")


class SaleLine(ShopRow, Base):
    """One product in a sale. Keeps its own copy of the name and price."""

    __tablename__ = "sale_lines"

    sale_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sales.id"), index=True)
    # Empty for a "quick" line that has only a name and a sum.
    item_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("items.id"), index=True)
    position: Mapped[int]
    name: Mapped[str] = mapped_column(String(120))
    unit: Mapped[str] = mapped_column(String(20), default="")
    qty: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    price: Mapped[int] = mapped_column(BigInteger)
    # How many base units are in `unit`.
    unit_size: Mapped[Decimal] = mapped_column(Numeric(14, 3), default=Decimal(1),
                                               server_default="1")
    total: Mapped[int] = mapped_column(BigInteger)
    # Cost at the time of sale. Empty if it was unknown: we never guess it.
    cost_total: Mapped[int | None] = mapped_column(BigInteger)


class Plan(SyncRow, Base):
    """Interest-free instalment plan. Its debt comes from one credit sale."""

    __tablename__ = "plans"

    number: Mapped[str] = mapped_column(String(20))
    branch_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("branches.id"))
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("customers.id"), index=True)
    sale_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sales.id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    # [["2027-01-15", 334000], ...]
    schedule: Mapped[list] = mapped_column(JSONB)

    def rows(self) -> list[tuple[date, int]]:
        """Schedule with real dates."""
        return [(date.fromisoformat(day), amount) for day, amount in self.schedule]


class Payment(SyncRow, Base):
    """Money a customer paid for an old debt."""

    __tablename__ = "payments"

    branch_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("branches.id"))
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("customers.id"), index=True)
    plan_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("plans.id"), index=True)
    happened_at: Mapped[datetime] = mapped_column(index=True)
    amount: Mapped[int] = mapped_column(BigInteger)
    method: Mapped[str] = mapped_column(String(10), default=CASH)
    note: Mapped[str] = mapped_column(String(300), default="")
    # Two phones without internet took the same debt twice: the owner should look at it.
    over_debt: Mapped[bool] = mapped_column(default=False)
