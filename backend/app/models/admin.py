"""The person who runs the service: gives invite codes and takes subscription payments."""
import uuid
from datetime import datetime

from sqlalchemy import BigInteger, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.clock import now
from app.models.base import Base


class Admin(Base):
    """Administrator of the service. Not a shop user and cannot open shop records."""

    __tablename__ = "admins"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    login: Mapped[str] = mapped_column(String(40), unique=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    is_active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(default=now)


class ShopPayment(Base):
    """One subscription payment of a shop."""

    __tablename__ = "shop_payments"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    shop_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    months: Mapped[int]
    amount: Mapped[int] = mapped_column(BigInteger)
    taken_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("admins.id"))
    taken_at: Mapped[datetime] = mapped_column(default=now)
