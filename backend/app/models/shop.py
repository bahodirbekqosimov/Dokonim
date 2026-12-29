"""Shop account, its branches and settings."""
import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import BigInteger, Numeric, String, false
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.clock import now
from app.models.base import Base, SyncRow

# States of a shop. Nobody can log in to a blocked or a deleted one.
ACTIVE = "active"
BLOCKED = "blocked"
# Out of the lists, but its records stay, so a main administrator can bring it back.
DELETED = "deleted"


class Account(Base):
    """One shop owner's account. All other shop data points to it."""

    __tablename__ = "accounts"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(80))
    status: Mapped[str] = mapped_column(String(20), default=ACTIVE)
    # Number of the last change in this shop.
    rev: Mapped[int] = mapped_column(BigInteger, default=0)
    # Changes after a restore: phones then download everything again.
    epoch: Mapped[str] = mapped_column(String(32))
    # Counters for receipt, delivery and contract numbers.
    last_sale_number: Mapped[int] = mapped_column(default=0)
    last_stock_in_number: Mapped[int] = mapped_column(default=0, server_default="0")
    last_plan_number: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(default=now)
    last_backup_at: Mapped[datetime | None]
    # Paid up to and including this day. Empty = free of charge.
    paid_until: Mapped[date | None]


class Branch(SyncRow, Base):
    """A shop location. One branch can have several trade types."""

    __tablename__ = "branches"

    name: Mapped[str] = mapped_column(String(80))
    trade_types: Mapped[list] = mapped_column(JSONB, default=list)
    # Order of quick sale buttons and other screen options of this branch.
    layout: Mapped[dict] = mapped_column(JSONB, default=dict)


class ShopSettings(SyncRow, Base):
    """Owner's settings, the same on every phone. One row per shop."""

    __tablename__ = "shop_settings"

    limit_blocks: Mapped[bool] = mapped_column(default=False)
    reminder_days: Mapped[int] = mapped_column(default=14)
    sellers_can_edit_sales: Mapped[bool] = mapped_column(default=False)
    sms_template: Mapped[str] = mapped_column(String(500), default="")
    # Ask for the PIN every time the app is opened.
    pin_lock: Mapped[bool] = mapped_column(default=False, server_default=false())
    # So'm for one dollar. 0 = dollars are not used.
    usd_rate: Mapped[int] = mapped_column(BigInteger, default=0, server_default="0")
    usd_rate_at: Mapped[datetime | None]
    tax_enabled: Mapped[bool] = mapped_column(default=False)
    tax_id: Mapped[str] = mapped_column(String(20), default="")
    tax_percent: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("4"))
    # Options that only the screens use: language, theme, printer and so on.
    display: Mapped[dict] = mapped_column(JSONB, default=dict)
