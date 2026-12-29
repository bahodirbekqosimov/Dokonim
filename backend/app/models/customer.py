"""Customers and their groups."""
import uuid
from datetime import datetime

from sqlalchemy import BigInteger, Float, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, SyncRow


class CustomerGroup(SyncRow, Base):
    """For example "neighbours" or "builders"."""

    __tablename__ = "customer_groups"

    name: Mapped[str] = mapped_column(String(60))


class Customer(SyncRow, Base):
    """A person who buys on credit. Belongs to one shop only."""

    __tablename__ = "customers"

    name: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str] = mapped_column(String(15), default="")
    note: Mapped[str] = mapped_column(String(300), default="")
    group_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("customer_groups.id"))
    # 0 means "no limit".
    debt_limit: Mapped[int] = mapped_column(BigInteger, default=0)
    guarantor_name: Mapped[str] = mapped_column(String(80), default="")
    guarantor_phone: Mapped[str] = mapped_column(String(15), default="")
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    # Secret part of the address of the customer's own page. Empty = the page is off.
    share_code: Mapped[str | None] = mapped_column(String(40), unique=True)
    is_archived: Mapped[bool] = mapped_column(default=False)
    reminded_at: Mapped[datetime | None]

    def bring_back(self) -> None:
        """Show the customer in the list again, because a new record about them was written.

        A phone without internet can write a record for somebody deleted meanwhile. A customer with
        records is never deleted, so they come back.
        """
        self.is_archived = self.is_deleted = False
        self.deleted_at = self.deleted_by = None
