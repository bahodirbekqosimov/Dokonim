"""The people who run the service, the subscription payments they take and what they did."""
import uuid
from datetime import date, datetime

from sqlalchemy import BigInteger, ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.clock import now
from app.models.base import Base


class Admin(Base):
    """Administrator of the service. Not a shop user and cannot open shop records."""

    __tablename__ = "admins"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    login: Mapped[str] = mapped_column(String(40), unique=True)
    name: Mapped[str] = mapped_column(String(60), default="", server_default="")
    password_hash: Mapped[str] = mapped_column(String(200))
    # Only a main administrator adds and closes other administrators and reads the log.
    is_main: Mapped[bool] = mapped_column(default=False)
    is_active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(default=now)
    last_login_at: Mapped[datetime | None]

    @property
    def shown_name(self) -> str:
        """The name, or the login of an administrator without a name."""
        return self.name or self.login


class ShopPayment(Base):
    """One subscription payment of a shop. A wrong one is cancelled, never removed."""

    __tablename__ = "shop_payments"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    shop_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    months: Mapped[int]
    amount: Mapped[int] = mapped_column(BigInteger)
    # cash, card, transfer, or gift for free months.
    method: Mapped[str] = mapped_column(String(10), default="cash", server_default="cash")
    # The end of the subscription before this payment, so that it can be cancelled.
    until_before: Mapped[date | None]
    taken_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("admins.id"))
    taken_at: Mapped[datetime] = mapped_column(default=now, index=True)
    cancelled_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("admins.id"))
    cancelled_at: Mapped[datetime | None]


class PinRequest(Base):
    """An owner forgot the PIN and waits for a call of the administrator. One line for a shop."""

    __tablename__ = "pin_requests"

    account_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("accounts.id"), primary_key=True)
    asked_at: Mapped[datetime] = mapped_column(default=now)


class AdminLog(Base):
    """What an administrator did, for example opened or blocked a shop."""

    __tablename__ = "admin_log"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    admin_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("admins.id"))
    shop_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("accounts.id"))
    action: Mapped[str] = mapped_column(String(20))
    # Sums, dates and names that explain the action. Never a PIN or a password.
    details: Mapped[dict] = mapped_column(JSONB, default=dict)
    made_at: Mapped[datetime] = mapped_column(default=now, index=True)
