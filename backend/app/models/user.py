"""People who can log in, their sessions and invite codes."""
import uuid
from datetime import datetime

from sqlalchemy import ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.clock import now
from app.models.base import Base, SyncRow

OWNER = "owner"
SELLER = "seller"


class User(SyncRow, Base):
    """Shop owner or seller."""

    __tablename__ = "users"
    # A phone number can be used again after its old user is deleted.
    __table_args__ = (Index("uq_users_phone_active", "phone", unique=True,
                            postgresql_where=text("NOT is_deleted")),)

    phone: Mapped[str] = mapped_column(String(15))
    name: Mapped[str] = mapped_column(String(60))
    role: Mapped[str] = mapped_column(String(10))
    pin_hash: Mapped[str] = mapped_column(String(200))
    can_see_cost: Mapped[bool] = mapped_column(default=False)
    is_active: Mapped[bool] = mapped_column(default=True)

    @property
    def is_owner(self) -> bool:
        """True for the owner of the shop, False for a seller."""
        return self.role == OWNER

    @property
    def sees_cost(self) -> bool:
        """Cost and profit are visible to the owner and to sellers the owner trusts."""
        return self.is_owner or self.can_see_cost


class LoginSession(Base):
    """One logged-in phone. Technical data: old rows may be cleaned up."""

    __tablename__ = "login_sessions"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64))
    device: Mapped[str] = mapped_column(String(80), default="")
    created_at: Mapped[datetime] = mapped_column(default=now)
    expires_at: Mapped[datetime]
    closed_at: Mapped[datetime | None]


class Invite(Base):
    """A code that opens one new shop."""

    __tablename__ = "invites"

    code: Mapped[str] = mapped_column(String(20), primary_key=True)
    note: Mapped[str] = mapped_column(String(80), default="")
    # How many free days the new shop gets. Empty = free of charge for ever.
    trial_days: Mapped[int | None]
    created_at: Mapped[datetime] = mapped_column(default=now)
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("admins.id"))
    deleted_at: Mapped[datetime | None]
    used_at: Mapped[datetime | None]
    account_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("accounts.id"))
