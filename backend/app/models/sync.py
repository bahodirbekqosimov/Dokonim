"""Offline records that could not be applied."""
import uuid
from datetime import datetime

from sqlalchemy import String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, ShopRow


class SyncReject(ShopRow, Base):
    """Kept so that no record made on a phone is lost silently. created_by = its author."""

    __tablename__ = "sync_rejects"
    __table_args__ = (UniqueConstraint("account_id", "op"),)

    # Id of the action on the phone. Sending the same action again adds no second row.
    op: Mapped[uuid.UUID]
    action: Mapped[str] = mapped_column(String(40))
    # Plain JSON text: broken data must be kept too, and JSONB refuses some of it.
    data: Mapped[str] = mapped_column(Text)
    error: Mapped[str] = mapped_column(String(60))
    resolved_at: Mapped[datetime | None]
