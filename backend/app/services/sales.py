"""Closing and cancelling a sale."""
import uuid

from app.core.clock import safe_time
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Branch, Customer, Payment, Plan, Sale, SaleLine
from app.rules.money import line_total
from app.schemas.sale import LineIn, SaleIn
from app.services.context import Context
from app.services.ledger import customer_debt
from app.services.records import new_row, require_undo_right


def _line_values(line: LineIn) -> dict:
    """Check one line and calculate its sum."""
    total = line_total(line.qty, line.price, line.total)
    if total is None:
        raise AppError(400, "wrong_line_total", name=line.name)
    return {"name": line.name, "unit": line.unit, "qty": line.qty, "price": line.price,
            "total": total}


def _add_lines(ctx: Context, sale_id: uuid.UUID, lines: list[LineIn], values: list[dict]) -> None:
    """Save the lines of a sale in their order."""
    for position, (line, fields) in enumerate(zip(lines, values)):
        new_row(ctx, SaleLine, line, sale_id=sale_id, position=position, **fields)


def _credit_part(data: SaleIn, total: int) -> int:
    """What is left on credit after the money paid now."""
    credit = total - data.paid_cash - data.paid_card
    if total <= 0:
        raise AppError(400, "empty_sale")
    if credit < 0:
        raise AppError(400, "paid_more_than_total")
    if credit and data.customer_id is None:
        raise AppError(400, "customer_needed")
    return credit


def check_limit(ctx: Context, customer: Customer, credit: int, allowed: bool) -> bool:
    """Check the credit limit. Returns True if an offline sale went over it."""
    new_debt = customer_debt(ctx, customer.id).debt + credit
    if not customer.debt_limit or new_debt <= customer.debt_limit:
        return False
    if ctx.offline:
        return True
    blocked = ctx.settings().limit_blocks
    if blocked or not allowed:
        raise AppError(409, "limit_blocked" if blocked else "limit_warning",
                       limit=customer.debt_limit, new_debt=new_debt)
    return False


def add_sale(ctx: Context, data: SaleIn) -> Sale:
    """Close a basket: cash, card, credit or a mix."""
    # Offline records may point to a branch or customer that was deleted meanwhile.
    ctx.get(Branch, data.branch_id, with_deleted=ctx.offline)
    values = [_line_values(line) for line in data.lines]
    total = sum(line["total"] for line in values)
    credit = _credit_part(data, total)
    over_limit = False
    if data.customer_id:
        customer = ctx.get(Customer, data.customer_id, with_deleted=ctx.offline)
        customer.is_archived = False
        if credit:
            over_limit = check_limit(ctx, customer, credit, data.allow_over_limit)

    account = ctx.db.info["account"]
    account.last_sale_number += 1
    sale = new_row(ctx, Sale, data, number=account.last_sale_number, branch_id=data.branch_id,
                   customer_id=data.customer_id, happened_at=safe_time(data.happened_at),
                   total=total, paid_cash=data.paid_cash, paid_card=data.paid_card, credit=credit,
                   due_date=data.due_date if credit else None, note=data.note,
                   over_limit=over_limit)
    ctx.db.flush()
    _add_lines(ctx, sale.id, data.lines, values)
    ctx.db.flush()
    ctx.db.refresh(sale, ["lines"])
    audit("sale.add", ctx.user, sale.id, offline=ctx.offline)
    return sale


def cancel_sale(ctx: Context, sale_id: uuid.UUID) -> None:
    """Cancel a sale made by mistake. It stays in the database, marked as deleted."""
    sale = ctx.get(Sale, sale_id)
    require_undo_right(ctx, sale, ctx.settings().sellers_can_edit_sales)
    plan = ctx.db.scalar(ctx.query(Plan).where(Plan.sale_id == sale.id))
    if plan:
        if ctx.db.scalar(ctx.query(Payment).where(Payment.plan_id == plan.id).limit(1)):
            raise AppError(409, "plan_has_payments")
        plan.mark_deleted(ctx.user.id)
    sale.mark_deleted(ctx.user.id)
    audit("sale.cancel", ctx.user, sale.id)
