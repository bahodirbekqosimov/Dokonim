"""Suppliers and the cash desk."""
import uuid
from datetime import datetime

from sqlalchemy import BigInteger, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, SyncRow


class Supplier(SyncRow, Base):
    """Someone the shop buys goods from. The debt to them is calculated, not stored."""

    __tablename__ = "suppliers"

    name: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str] = mapped_column(String(15), default="")
    note: Mapped[str] = mapped_column(String(300), default="")


class SupplierPayment(SyncRow, Base):
    """Money paid to a supplier later, not at delivery."""

    __tablename__ = "supplier_payments"

    supplier_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("suppliers.id"), index=True)
    branch_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("branches.id"))
    happened_at: Mapped[datetime] = mapped_column(index=True)
    amount: Mapped[int] = mapped_column(BigInteger)
    method: Mapped[str] = mapped_column(String(10), default="cash")
    note: Mapped[str] = mapped_column(String(300), default="")


class CashCategory(SyncRow, Base):
    """Kind of income or expense, for example rent."""

    __tablename__ = "cash_categories"

    name: Mapped[str] = mapped_column(String(60))
    # "in" or "out"
    kind: Mapped[str] = mapped_column(String(3))
    # Money the owner takes home. It leaves the cash desk but does not lower the profit.
    is_personal: Mapped[bool] = mapped_column(default=False)


class CashRecord(SyncRow, Base):
    """Money that came in or went out, except sales, debts and suppliers."""

    __tablename__ = "cash_records"

    branch_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("branches.id"))
    category_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("cash_categories.id"))
    kind: Mapped[str] = mapped_column(String(3))
    happened_at: Mapped[datetime] = mapped_column(index=True)
    amount: Mapped[int] = mapped_column(BigInteger)
    method: Mapped[str] = mapped_column(String(10), default="cash")
    note: Mapped[str] = mapped_column(String(300), default="")
