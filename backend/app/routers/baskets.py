"""Addresses for waiting baskets and estimates."""
import uuid

from fastapi import APIRouter

from app.routers.deps import Ctx
from app.schemas.basket import BasketIn, BasketOut
from app.services import baskets

router = APIRouter(prefix="/baskets", tags=["baskets"])


@router.post("", response_model=BasketOut, status_code=201)
def add_basket(data: BasketIn, ctx: Ctx):
    """Keep a basket or an estimate."""
    with ctx.write():
        return baskets.save_basket(ctx, data)


@router.put("/{basket_id}", response_model=BasketOut)
def edit_basket(basket_id: uuid.UUID, data: BasketIn, ctx: Ctx):
    """Replace the content of a basket."""
    with ctx.write():
        return baskets.save_basket(ctx, data, basket_id)


@router.delete("/{basket_id}", status_code=204)
def delete_basket(basket_id: uuid.UUID, ctx: Ctx):
    """Hide a basket."""
    with ctx.write():
        baskets.delete_basket(ctx, basket_id)
