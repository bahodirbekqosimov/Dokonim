"""Database connection and the two rules every shop write must follow.

1. Each saved row gets the next revision number of its shop, so phones can ask "what is new?".
2. Shop rows are never deleted from the database, only marked as deleted.
"""
from collections.abc import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.clock import now
from app.core.config import settings
from app.models.base import ShopRow, SyncRow

# hide_parameters keeps names and phone numbers out of error logs.
engine = create_engine(settings.database_url, pool_pre_ping=True, hide_parameters=True)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    """Give one database session to a request and close it afterwards."""
    with SessionLocal() as db:
        yield db


@event.listens_for(Session, "before_flush")
def number_changes(db: Session, *_) -> None:
    """Give changed rows a revision number and refuse real deletes."""
    if any(isinstance(row, ShopRow) for row in db.deleted):
        raise RuntimeError("Shop rows must be marked as deleted, not removed")
    changed = [row for row in [*db.new, *db.dirty]
               if isinstance(row, SyncRow) and (row in db.new or db.is_modified(row))]
    if not changed:
        return
    account = db.info.get("account")
    if account is None:
        raise RuntimeError("Shop rows can be changed only inside Context.write()")
    for row in changed:
        account.rev += 1
        row.rev = account.rev
        row.updated_at = now()
        row.updated_by = db.info.get("user_id")
