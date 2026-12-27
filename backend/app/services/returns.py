"""Customers bring goods back."""
import uuid
from decimal import Decimal

from sqlalchemy import select

from app.core.clock import safe_time
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Item, Plan, Return, ReturnLine, Sale, SaleLine
from app.rules.money import whole
from app.schemas.stock import ReturnIn
from app.services.context import Context
from app.services.ledger import customer_debt
from app.services.records import new_row, require_undo_right, send_again
from app.services.stock import move_stock, undo_moves


def _returned_parts(ctx: Context, line: SaleLine) -> list[ReturnLine]:
    """Parts of a sale line that already came back, oldest first."""
    return list(ctx.db.scalars(
        select(ReturnLine).join(Return, Return.id == ReturnLine.return_id)
        .where(ReturnLine.sale_line_id == line.id, ReturnLine.account_id == ctx.account_id,
               Return.is_deleted.is_(False))
        .order_by(Return.created_at)))


def _cost_back(line: SaleLine, qty: Decimal, earlier: list[ReturnLine]) -> int:
    """Cost that goes back to stock with `qty`. All parts together give exactly the sold cost."""
    to_stock = [part for part in earlier if part.to_stock]
    qty_back = sum(part.qty for part in to_stock) + qty
    cost_before = sum(part.cost_total or 0 for part in to_stock)
    return whole(line.cost_total * qty_back / line.qty) - cost_before


def _return_values(ctx: Context, line: SaleLine, qty: Decimal, to_stock: bool) -> dict:
    """Sum and cost of the returned part. All parts together give exactly the sold sum."""
    earlier = _returned_parts(ctx, line)
    qty_before = sum(part.qty for part in earlier)
    if qty_before + qty > line.qty:
        raise AppError(409, "more_than_sold", name=line.name, left=float(line.qty - qty_before))
    total_before = sum(part.total for part in earlier)
    total = whole(line.total * (qty_before + qty) / line.qty) - total_before
    cost = None
    if line.cost_total is not None:
        cost = _cost_back(line, qty, earlier) if to_stock else 0
    return {"sale_line_id": line.id, "qty": qty, "to_stock": to_stock, "total": total,
            "cost_total": cost}


def fill_return_costs(ctx: Context, line: SaleLine) -> None:
    """Give a cost to goods that came back before the cost of their sale was known."""
    parts = _returned_parts(ctx, line)
    for position, part in enumerate(parts):
        part.cost_total = _cost_back(line, part.qty, parts[:position]) if part.to_stock else 0
        send_again(ctx.get(Return, part.return_id))


def _check_off_debt(ctx: Context, sale: Sale, off_debt: int) -> None:
    """The part taken off the debt cannot be more than the debt."""
    if off_debt < 0:
        raise AppError(400, "paid_more_than_total")
    if not off_debt:
        return
    if sale.customer_id is None:
        raise AppError(400, "customer_needed")
    debt = customer_debt(ctx, sale.customer_id).in_branch(sale.branch_id).ordinary.debt
    if off_debt > debt and not ctx.offline:
        raise AppError(409, "more_than_debt", debt=debt, off_debt=off_debt)


def add_return(ctx: Context, data: ReturnIn) -> Return:
    """Take goods back: less debt, cash back, card back or a mix."""
    sale = ctx.get(Sale, data.sale_id)
    if ctx.db.scalar(ctx.query(Plan).where(Plan.sale_id == sale.id).limit(1)):
        raise AppError(409, "sale_has_plan")
    sold = {line.id: line for line in sale.lines}
    if len({line.sale_line_id for line in data.lines}) != len(data.lines):
        raise AppError(400, "repeated_line")
    if not sold.keys() >= {line.sale_line_id for line in data.lines}:
        raise AppError(404, "line_not_found")
    values = [_return_values(ctx, sold[line.sale_line_id], line.qty, line.to_stock)
              for line in data.lines]
    total = sum(fields["total"] for fields in values)
    off_debt = total - data.cash_back - data.card_back
    _check_off_debt(ctx, sale, off_debt)

    row = new_row(ctx, Return, data, sale_id=sale.id, branch_id=sale.branch_id,
                  customer_id=sale.customer_id, happened_at=safe_time(data.happened_at),
                  total=total, off_debt=off_debt, cash_back=data.cash_back,
                  card_back=data.card_back, note=data.note)
    ctx.db.flush()
    for line, fields in zip(data.lines, values):
        new_row(ctx, ReturnLine, line, return_id=row.id, **fields)
        source = sold[line.sale_line_id]
        if source.item_id and line.to_stock:
            item = ctx.get(Item, source.item_id, with_deleted=True)
            move_stock(ctx, item, line.qty * source.unit_size, "return", row.id, row.happened_at)
    ctx.db.flush()
    ctx.db.refresh(row, ["lines"])
    audit("return.add", ctx.user, row.id, offline=ctx.offline)
    return row


def cancel_return(ctx: Context, return_id: uuid.UUID) -> None:
    """Cancel a return made by mistake."""
    row = ctx.get(Return, return_id)
    require_undo_right(ctx, row)
    undo_moves(ctx, row.id)
    row.mark_deleted(ctx.user.id)
    audit("return.cancel", ctx.user, row.id)
