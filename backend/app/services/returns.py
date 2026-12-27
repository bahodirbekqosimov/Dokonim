"""Customers bring goods back."""
import uuid
from decimal import Decimal

from sqlalchemy import case, func, select

from app.core.clock import safe_time
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Item, Plan, Return, ReturnLine, Sale, SaleLine
from app.rules.money import whole
from app.schemas.stock import ReturnIn
from app.services.context import Context
from app.services.ledger import customer_debt
from app.services.records import new_row, require_undo_right
from app.services.stock import move_stock, undo_moves


def _returned_before(ctx: Context, line_id: uuid.UUID) -> tuple[Decimal, int, Decimal, int]:
    """Already returned qty and sum, plus the qty and cost that went back to stock."""
    qty, total, stock_qty, stock_cost = ctx.db.execute(
        select(func.coalesce(func.sum(ReturnLine.qty), 0),
               func.coalesce(func.sum(ReturnLine.total), 0),
               func.coalesce(func.sum(case((ReturnLine.to_stock.is_(True), ReturnLine.qty),
                                           else_=0)), 0),
               func.coalesce(func.sum(case((ReturnLine.to_stock.is_(True),
                                            func.coalesce(ReturnLine.cost_total, 0)),
                                           else_=0)), 0))
        .join(Return, Return.id == ReturnLine.return_id)
        .where(ReturnLine.sale_line_id == line_id, ReturnLine.account_id == ctx.account_id,
               Return.is_deleted.is_(False))).one()
    return Decimal(qty), int(total), Decimal(stock_qty), int(stock_cost)


def _return_values(ctx: Context, line: SaleLine, qty: Decimal, to_stock: bool) -> dict:
    """Sum and cost of the returned part. All parts together give exactly the sold sum."""
    old_qty, old_total, stock_qty, stock_cost = _returned_before(ctx, line.id)
    if old_qty + qty > line.qty:
        raise AppError(409, "more_than_sold", name=line.name, left=float(line.qty - old_qty))
    cost = None
    if line.cost_total is not None:
        if to_stock:
            cost = whole(line.cost_total * (stock_qty + qty) / line.qty) - stock_cost
        else:
            cost = 0
    return {"sale_line_id": line.id, "qty": qty, "to_stock": to_stock, "cost_total": cost,
            "total": whole(line.total * (old_qty + qty) / line.qty) - old_total}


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
