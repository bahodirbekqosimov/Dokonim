"""Base classes for all tables."""
import uuid
from datetime import datetime

from sqlalchemy import BigInteger, DateTime, ForeignKey, MetaData, Uuid
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.core.clock import now

# Fixed names let Alembic change constraints later.
NAMING = {
    "ix": "ix_%(column_0_label)s", "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s", "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    """Parent of every table."""

    metadata = MetaData(naming_convention=NAMING)
    type_annotation_map = {datetime: DateTime(timezone=True), uuid.UUID: Uuid}


class ShopRow:
    """A row that belongs to one shop. It is never removed, only marked as deleted."""

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    account_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(default=now)
    created_by: Mapped[uuid.UUID | None]
    is_deleted: Mapped[bool] = mapped_column(default=False)
    deleted_at: Mapped[datetime | None]
    deleted_by: Mapped[uuid.UUID | None]

    def mark_deleted(self, user_id: uuid.UUID | None) -> None:
        """Hide the row from the shop. The data stays in the database."""
        if not self.is_deleted:
            self.is_deleted = True
            self.deleted_at = now()
            self.deleted_by = user_id


class SyncRow(ShopRow):
    """A shop row that phones receive. `rev` grows with every change in the shop."""

    rev: Mapped[int] = mapped_column(BigInteger, default=0)
    # When the user made the last edit (phone time). Decides which offline edit is newer.
    changed_at: Mapped[datetime] = mapped_column(default=now)
    updated_at: Mapped[datetime] = mapped_column(default=now)
    updated_by: Mapped[uuid.UUID | None]
