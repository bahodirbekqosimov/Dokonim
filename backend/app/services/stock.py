"""Stock and average cost. The only place that changes `Item.stock` and `Item.cost`."""
import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import select

from app.core.errors import AppError
from app.models import Item, StockMove
from app.rules.money import average_cost, cost_without
from app.services.context import Context


def get_item(ctx: Context, item_id: uuid.UUID, branch_id: uuid.UUID) -> Item:
    """Find an item that can be sold or received in this branch."""
    item = ctx.get(Item, item_id, with_deleted=ctx.offline)
    if item.branch_id != branch_id:
        raise AppError(400, "wrong_branch")
    if not ctx.offline and ctx.db.scalar(
            ctx.query(Item).with_only_columns(Item.id).where(Item.parent_id == item.id).limit(1)):
        raise AppError(400, "choose_size", name=item.name)
    return item


def check_unit(ctx: Context, item: Item, unit_size: Decimal) -> None:
    """The unit must be the base unit or one of the item's other units.

    An offline record is trusted: the owner may have changed the units after it was made.
    """
    known = {Decimal(1), *(Decimal(str(unit["size"])) for unit in item.units)}
    if not ctx.offline and unit_size not in known:
        raise AppError(400, "wrong_unit", name=item.name)


def move_stock(ctx: Context, item: Item, qty: Decimal, kind: str, source_id: uuid.UUID | None,
               when: datetime) -> None:
    """Add (or with a minus, take) stock and write down why."""
    if not item.tracks_stock:
        return
    item.stock += qty
    ctx.db.add(StockMove(account_id=ctx.account_id, created_by=ctx.user.id, item_id=item.id,
                         kind=kind, qty=qty, source_id=source_id, happened_at=when))


def undo_moves(ctx: Context, source_id: uuid.UUID) -> None:
    """Take back all stock changes of a cancelled or edited record."""
    ctx.db.flush()
    rows = ctx.db.execute(
        select(StockMove, Item).join(Item, Item.id == StockMove.item_id)
        .where(StockMove.account_id == ctx.account_id, StockMove.source_id == source_id,
               StockMove.is_deleted.is_(False))).all()
    for move, item in rows:
        item.stock -= move.qty
        move.mark_deleted(ctx.user.id)


def add_cost(item: Item, qty: Decimal, unit_cost: Decimal) -> None:
    """Mix a delivery into the average cost. Call it BEFORE the stock is moved."""
    item.cost = average_cost(item.stock, item.cost, qty, unit_cost)


def change_cost(item: Item, qty: Decimal, unit_cost: Decimal, comes_in: bool) -> None:
    """Goods come in or go out at this cost. Call it BEFORE the stock is moved."""
    if comes_in:
        add_cost(item, qty, unit_cost)
    else:
        remove_cost(item, qty, unit_cost)


def remove_cost(item: Item, qty: Decimal, unit_cost: Decimal | None) -> None:
    """Take a delivery out of the average cost. Call it BEFORE its stock is taken back."""
    if item.cost is not None and unit_cost is not None and item.tracks_stock:
        item.cost = cost_without(item.stock, item.cost, qty, unit_cost)
