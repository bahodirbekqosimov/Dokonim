"""Cash desk: other income, expenses and their kinds."""
import uuid

from app.core.clock import safe_time
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Branch, CashCategory, CashRecord
from app.schemas.money import CashIn, CategoryIn
from app.services.context import Context
from app.services.records import new_row, require_undo_right, save_fields


def save_category(ctx: Context, data: CategoryIn, category_id: uuid.UUID | None = None
                  ) -> CashCategory:
    """Create or change a kind of income or expense (owner only)."""
    ctx.require_owner()
    if data.is_personal and data.kind != "out":
        raise AppError(400, "personal_is_expense")
    if category_id is None:
        return new_row(ctx, CashCategory, data, name=data.name, kind=data.kind,
                       is_personal=data.is_personal)
    category = ctx.get(CashCategory, category_id)
    if category.kind != data.kind:
        # Old records of this kind would turn from expense to income.
        raise AppError(400, "wrong_kind")
    save_fields(ctx, category, data)
    return category


def delete_category(ctx: Context, category_id: uuid.UUID) -> None:
    """Hide a kind. Old records keep it."""
    ctx.require_owner()
    ctx.get(CashCategory, category_id).mark_deleted(ctx.user.id)


def add_cash(ctx: Context, data: CashIn) -> CashRecord:
    """Write down income or an expense."""
    ctx.get(Branch, data.branch_id, with_deleted=ctx.offline)
    if data.category_id:
        category = ctx.get(CashCategory, data.category_id, with_deleted=ctx.offline)
        if category.kind != data.kind:
            raise AppError(400, "wrong_kind")
    record = new_row(ctx, CashRecord, data, branch_id=data.branch_id, kind=data.kind,
                     category_id=data.category_id, happened_at=safe_time(data.happened_at),
                     amount=data.amount, method=data.method, note=data.note)
    audit("cash.add", ctx.user, record.id)
    return record


def cancel_cash(ctx: Context, record_id: uuid.UUID) -> None:
    """Cancel a record made by mistake."""
    record = ctx.get(CashRecord, record_id)
    require_undo_right(ctx, record)
    record.mark_deleted(ctx.user.id)
    audit("cash.cancel", ctx.user, record_id)
