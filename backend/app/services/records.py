"""Rules shared by all records: creating, editing, cancelling."""
import uuid
from datetime import timedelta

from app.core.clock import now, safe_time
from app.core.errors import AppError
from app.models import ShopRow, SyncRow
from app.schemas.common import NewRecord
from app.services.context import Context, free_id

# A seller can undo their own mistake during this time.
UNDO_TIME = timedelta(minutes=15)


def new_row(ctx: Context, model: type[ShopRow], data: NewRecord, **values) -> ShopRow:
    """Create a row of this shop and add it to the session."""
    if issubclass(model, SyncRow):
        values["changed_at"] = safe_time(data.happened_at)
    row = model(id=free_id(ctx.db, model, data.id), account_id=ctx.account_id,
                created_by=ctx.user.id, **values)
    ctx.db.add(row)
    return row


def check_newer(row: SyncRow, data: NewRecord) -> None:
    """Remember the time of this edit. An older offline edit is refused."""
    changed_at = safe_time(data.happened_at)
    if changed_at < row.changed_at:
        raise AppError(409, "newer_edit_exists")
    row.changed_at = changed_at


def save_fields(ctx: Context, row: SyncRow, data: NewRecord, fields: dict | None = None) -> None:
    """Copy the sent fields to an existing row."""
    check_newer(row, data)
    for field, value in (fields or data.model_dump(exclude={"id", "happened_at"})).items():
        setattr(row, field, value)


def send_again(row: SyncRow) -> None:
    """Make phones download a row again when only its lines have changed."""
    # Every changed row gets the next revision number when it is saved (see core/db.py).
    row.rev = 0


def require_undo_right(ctx: Context, row: ShopRow, extra_right: bool = False) -> None:
    """The owner may cancel anything; a seller only their own fresh record."""
    fresh = row.created_by == ctx.user.id and now() - row.created_at <= UNDO_TIME
    if not (ctx.user.is_owner or fresh or extra_right):
        raise AppError(403, "owner_only")


def require_same_customer(row, customer_id: uuid.UUID, branch_id: uuid.UUID) -> None:
    """Stop if a plan or sale belongs to another customer or branch."""
    if (row.customer_id, row.branch_id) != (customer_id, branch_id):
        raise AppError(400, "wrong_customer_or_branch")
