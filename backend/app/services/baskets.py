"""Waiting baskets and estimates, shared between the phones of a shop."""
import uuid

from app.models import Basket, Branch, Customer
from app.rules.money import whole
from app.schemas.basket import BasketIn
from app.services.context import Context
from app.services.records import new_row, save_fields


def save_basket(ctx: Context, data: BasketIn, basket_id: uuid.UUID | None = None) -> Basket:
    """Create a basket or replace its content."""
    ctx.get(Branch, data.branch_id, with_deleted=ctx.offline)
    if data.customer_id:
        ctx.get(Customer, data.customer_id, with_deleted=ctx.offline)
    fields = data.model_dump(exclude={"id", "happened_at", "lines"})
    fields["lines"] = [line.model_dump(mode="json") for line in data.lines]
    fields["total"] = sum(whole(line.qty * line.price) for line in data.lines)
    if basket_id is None:
        return new_row(ctx, Basket, data, **fields)
    basket = ctx.get(Basket, basket_id)
    save_fields(ctx, basket, data, fields)
    return basket


def delete_basket(ctx: Context, basket_id: uuid.UUID) -> None:
    """Hide a basket that was sold or is not needed."""
    ctx.get(Basket, basket_id).mark_deleted(ctx.user.id)
