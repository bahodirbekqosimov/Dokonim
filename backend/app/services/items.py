"""Goods: create, edit, delete, correct stock, low stock."""
import uuid
from decimal import Decimal

from app.core.clock import safe_time
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Branch, Item, StockMove
from app.schemas.stock import CorrectionIn, CostIn, ItemIn, ItemOut
from app.services.context import Context
from app.services.records import new_row, save_fields
from app.services.stock import move_stock

CREATE_ONLY = {"opening_stock", "opening_cost"}


def _check_parent(ctx: Context, data: ItemIn, item_id: uuid.UUID | None) -> None:
    """A size belongs to a main item of the same branch. Sizes have no sizes of their own."""
    if data.parent_id is None:
        return
    parent = ctx.get(Item, data.parent_id, with_deleted=ctx.offline)
    has_sizes = item_id and ctx.db.scalar(
        ctx.query(Item).where(Item.parent_id == item_id).limit(1))
    if parent.parent_id or parent.id == item_id or parent.branch_id != data.branch_id or has_sizes:
        raise AppError(400, "wrong_parent")


def save_item(ctx: Context, data: ItemIn, item_id: uuid.UUID | None = None) -> Item:
    """Create an item or change it. An edit never touches stock and cost."""
    ctx.require_owner()
    # Offline sales may need this item even if its branch was deleted meanwhile.
    ctx.get(Branch, data.branch_id, with_deleted=ctx.offline)
    _check_parent(ctx, data, item_id)
    fields = data.model_dump(mode="python", exclude={"id", "happened_at", *CREATE_ONLY})
    # Sizes are kept as numbers in JSON.
    fields["units"] = [unit.model_dump(mode="json") for unit in data.units]
    if item_id is not None:
        item = ctx.get(Item, item_id)
        if item.branch_id != data.branch_id:
            raise AppError(400, "wrong_branch")
        save_fields(ctx, item, data, fields)
        audit("item.edit", ctx.user, item.id)
        return item
    item = new_row(ctx, Item, data, stock=Decimal(0), cost=data.opening_cost, **fields)
    ctx.db.flush()
    if data.opening_stock:
        move_stock(ctx, item, data.opening_stock, "opening", None, safe_time(data.happened_at))
    audit("item.add", ctx.user, item.id)
    return item


def set_cost(ctx: Context, data: CostIn, item_id: uuid.UUID) -> Item:
    """The owner writes the cost by hand. Old sales keep their old cost."""
    ctx.require_owner()
    item = ctx.get(Item, item_id)
    item.cost = data.cost
    audit("item.cost", ctx.user, item.id)
    return item


def delete_item(ctx: Context, item_id: uuid.UUID) -> None:
    """Hide an item together with its sizes. Old sales still show it."""
    ctx.require_owner()
    item = ctx.get(Item, item_id)
    item.mark_deleted(ctx.user.id)
    for size in ctx.db.scalars(ctx.query(Item).where(Item.parent_id == item.id)):
        size.mark_deleted(ctx.user.id)
    audit("item.delete", ctx.user, item_id)


def correct_stock(ctx: Context, data: CorrectionIn) -> Item:
    """Write the difference found when the goods were counted (owner only)."""
    ctx.require_owner()
    item = ctx.get(Item, data.item_id, with_deleted=ctx.offline)
    if not item.tracks_stock:
        raise AppError(400, "stock_not_counted")
    new_row(ctx, StockMove, data, item_id=item.id, kind="correction", qty=data.change,
            happened_at=safe_time(data.happened_at), note=data.note)
    item.stock += data.change
    audit("item.correct", ctx.user, item.id)
    return item


def low_items(ctx: Context, branch_id: uuid.UUID | None = None) -> list[dict]:
    """Items at or below their minimum, with a suggested order."""
    query = ctx.query(Item).where(Item.tracks_stock, Item.min_stock > 0,
                                  Item.stock <= Item.min_stock)
    if branch_id:
        query = query.where(Item.branch_id == branch_id)
    return [{**ItemOut.model_validate(item).model_dump(),
             "order_qty": max(item.min_stock, 2 * item.min_stock - item.stock)}
            for item in ctx.db.scalars(query.order_by(Item.name))]
