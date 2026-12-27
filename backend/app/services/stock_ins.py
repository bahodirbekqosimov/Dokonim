"""Goods from and to suppliers: stock, average cost, missing prices."""
import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import select

from app.core.clock import safe_time
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Branch, Item, Sale, SaleLine, StockIn, StockInLine, Supplier
from app.rules.money import average_cost, cost_without, suggested_price, whole
from app.schemas.stock import StockInIn, StockInLineIn, StockInPricesIn
from app.services.context import Context
from app.services.records import check_newer, new_row, require_undo_right, send_again
from app.services.returns import fill_return_costs
from app.services.stock import (change_cost, check_unit, get_item, move_stock, remove_cost,
                                undo_moves)


def _add_line(ctx: Context, stock_in: StockIn, line: StockInLineIn, position: int) -> Item:
    """Save one line, then change the cost and the stock of its item."""
    item = get_item(ctx, line.item_id, stock_in.branch_id)
    check_unit(ctx, item, line.unit_size)
    base_qty = line.qty * line.unit_size
    total = None if line.price is None else whole(line.qty * line.price)
    # Without a price the last known cost is used, so the average does not change.
    # Free goods (price 0) do not change it either.
    unit_cost = Decimal(total) / base_qty if total else item.cost
    new_row(ctx, StockInLine, line, stock_in_id=stock_in.id, item_id=item.id, position=position,
            name=item.name, unit=line.unit or item.unit, qty=line.qty, unit_size=line.unit_size,
            price=line.price, total=total, unit_cost=unit_cost)
    arrives = stock_in.sign > 0
    if total:
        change_cost(item, base_qty, unit_cost, comes_in=arrives)
    move_stock(ctx, item, base_qty * stock_in.sign, "delivery" if arrives else "to_supplier",
               stock_in.id, stock_in.happened_at)
    return item


def _price_ideas(ctx: Context, items: list[Item], old_costs: dict) -> list[dict]:
    """Suggest new sale prices for items whose cost has changed."""
    if not ctx.user.sees_cost:
        return []
    ideas = []
    for item in {item.id: item for item in items}.values():
        old = old_costs.get(item.id)
        if not old or not item.price or whole(old) == whole(item.cost):
            continue
        suggested = suggested_price(item.price, old, item.cost)
        if suggested != item.price:
            ideas.append({"item_id": item.id, "name": item.name, "price": item.price,
                          "suggested": suggested})
    return ideas


def _update_totals(stock_in: StockIn) -> None:
    """Recalculate the sum and the "needs price" mark."""
    stock_in.total = sum(line.total or 0 for line in stock_in.lines)
    stock_in.needs_price = any(line.price is None for line in stock_in.lines)


def _set_payment(ctx: Context, stock_in: StockIn, data: StockInIn | StockInPricesIn) -> None:
    """Write supplier and payment. Only the owner may write what was paid."""
    if data.supplier_id:
        if stock_in.supplier_id and data.supplier_id != stock_in.supplier_id:
            ctx.require_owner()
        ctx.get(Supplier, data.supplier_id, with_deleted=ctx.offline)
        stock_in.supplier_id = data.supplier_id
    if data.paid is not None and data.paid != (stock_in.paid or 0):
        ctx.require_owner()
        stock_in.paid = data.paid
    if (stock_in.paid or 0) > stock_in.total:
        raise AppError(400, "paid_more_than_total")
    if data.method:
        stock_in.method = data.method


def add_stock_in(ctx: Context, data: StockInIn) -> dict:
    """Receive goods or send them back. People who may not see cost cannot send prices."""
    if any(line.price is not None for line in data.lines):
        ctx.require_cost_access()
    ctx.get(Branch, data.branch_id, with_deleted=ctx.offline)
    account = ctx.db.info["account"]
    account.last_stock_in_number += 1
    stock_in = new_row(ctx, StockIn, data, number=account.last_stock_in_number, kind=data.kind,
                       branch_id=data.branch_id, happened_at=safe_time(data.happened_at),
                       note=data.note)
    ctx.db.flush()
    ids = [line.item_id for line in data.lines]
    old_costs = dict(ctx.db.execute(select(Item.id, Item.cost).where(
        Item.account_id == ctx.account_id, Item.id.in_(ids))).all())
    items = [_add_line(ctx, stock_in, line, n) for n, line in enumerate(data.lines)]
    ctx.db.flush()
    ctx.db.refresh(stock_in, ["lines"])
    _update_totals(stock_in)
    _set_payment(ctx, stock_in, data)
    audit("stock_in.add", ctx.user, stock_in.id, offline=ctx.offline)
    ideas = _price_ideas(ctx, items, old_costs) if stock_in.sign > 0 else []
    return {"stock_in": stock_in, "new_prices": ideas}


def _fill_sales(ctx: Context, item: Item, since: datetime) -> None:
    """Give a cost to sales of an item that were made after its first, unpriced delivery."""
    rows = ctx.db.execute(
        select(SaleLine, Sale).join(Sale, Sale.id == SaleLine.sale_id)
        .where(SaleLine.account_id == ctx.account_id, SaleLine.item_id == item.id,
               SaleLine.cost_total.is_(None), SaleLine.is_deleted.is_(False),
               Sale.happened_at >= since)).all()
    for line, sale in rows:
        line.cost_total = whole(line.qty * line.unit_size * item.cost)
        if line.total < line.cost_total:
            sale.at_loss = True
        fill_return_costs(ctx, line)
        send_again(sale)


def set_prices(ctx: Context, data: StockInPricesIn, stock_in_id: uuid.UUID) -> dict:
    """The owner (or a seller allowed to see cost) fills in or corrects delivery prices."""
    ctx.require_cost_access()
    stock_in = ctx.get(StockIn, stock_in_id)
    if not ctx.user.is_owner and (stock_in.paid or 0) > 0:
        raise AppError(403, "owner_only")
    check_newer(stock_in, data)
    lines = {line.id: line for line in stock_in.lines}
    old_costs, items = {}, []
    for new in data.prices:
        line = lines.get(new.line_id)
        if line is None:
            raise AppError(404, "line_not_found")
        item = ctx.get(Item, line.item_id, with_deleted=True)
        old_costs.setdefault(item.id, item.cost)
        items.append(item)
        base_qty = line.qty * line.unit_size
        was_unknown = item.cost is None
        old_unit_cost, old_total = line.unit_cost, line.total
        line.price, line.total = new.price, whole(line.qty * new.price)
        if line.total:
            line.unit_cost = Decimal(line.total) / base_qty
            item.cost = _corrected_cost(item, base_qty, old_unit_cost, line.unit_cost,
                                        stock_in.sign > 0)
        elif old_total:
            # Changing a priced delivery to free (0) takes its old cost effect back.
            change_cost(item, base_qty, old_unit_cost, comes_in=stock_in.sign < 0)
            line.unit_cost = item.cost
        if was_unknown and item.cost is not None and stock_in.sign > 0:
            _fill_sales(ctx, item, stock_in.happened_at)
    _update_totals(stock_in)
    _set_payment(ctx, stock_in, data)
    audit("stock_in.prices", ctx.user, stock_in.id)
    return {"stock_in": stock_in, "new_prices": _price_ideas(ctx, items, old_costs)}


def _corrected_cost(item: Item, qty: Decimal, old: Decimal | None, new: Decimal,
                    arrived: bool) -> Decimal | None:
    """Average cost after the price of an earlier delivery or return is corrected.

    The old effect is taken out first, then the goods are counted again with the new price.
    """
    if arrived:
        remove_cost(item, qty, old)
        return average_cost(item.stock - qty, item.cost, qty, new)
    if item.cost is None:
        return None
    with_goods = average_cost(item.stock, item.cost, qty, old or item.cost)
    return cost_without(item.stock + qty, with_goods, qty, new)


def cancel_stock_in(ctx: Context, stock_in_id: uuid.UUID) -> None:
    """Cancel a delivery made by mistake: stock and average cost go back."""
    stock_in = ctx.get(StockIn, stock_in_id)
    require_undo_right(ctx, stock_in)
    # Once the owner priced or paid a delivery, a seller may no longer cancel it.
    if not ctx.user.is_owner and ((stock_in.paid or 0) > 0 or stock_in.updated_by != ctx.user.id):
        raise AppError(403, "owner_only")
    for line in stock_in.lines:
        item = ctx.get(Item, line.item_id, with_deleted=True)
        if line.total:
            change_cost(item, line.qty * line.unit_size, line.unit_cost,
                        comes_in=stock_in.sign < 0)
    undo_moves(ctx, stock_in.id)
    stock_in.mark_deleted(ctx.user.id)
    audit("stock_in.cancel", ctx.user, stock_in.id)
