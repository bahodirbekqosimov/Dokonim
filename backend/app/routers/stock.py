"""Addresses for goods, deliveries and returns."""
import uuid

from fastapi import APIRouter

from app.routers.deps import Ctx
from app.schemas.stock import (CorrectionIn, CorrectionOut, CostIn, ItemCostOut, ItemIn, ItemOut,
                               LowItemOut, ReturnCostOut, ReturnIn, ReturnOut, StockInAnswer,
                               StockInIn, StockInPricesIn)
from app.services import items, returns, stock_ins
from app.services.visible import show

router = APIRouter(tags=["stock"])


@router.post("/items", response_model=ItemCostOut | ItemOut, status_code=201)
def add_item(data: ItemIn, ctx: Ctx):
    """Add an item or a size (owner only)."""
    with ctx.write():
        item = items.save_item(ctx, data)
    return show(ctx, item)


@router.put("/items/{item_id}", response_model=ItemCostOut | ItemOut)
def edit_item(item_id: uuid.UUID, data: ItemIn, ctx: Ctx):
    """Change an item. Stock and cost stay as they are (owner only)."""
    with ctx.write():
        item = items.save_item(ctx, data, item_id)
    return show(ctx, item)


@router.put("/items/{item_id}/cost", response_model=ItemCostOut)
def set_cost(item_id: uuid.UUID, data: CostIn, ctx: Ctx):
    """Write the cost of an item by hand (owner only)."""
    with ctx.write():
        return items.set_cost(ctx, data, item_id)


@router.delete("/items/{item_id}", status_code=204)
def delete_item(item_id: uuid.UUID, ctx: Ctx):
    """Hide an item and its sizes (owner only)."""
    with ctx.write():
        items.delete_item(ctx, item_id)


@router.post("/stock-corrections", response_model=ItemCostOut | ItemOut, status_code=201)
def correct_stock(data: CorrectionIn, ctx: Ctx):
    """Write the difference found when counting goods (owner only)."""
    with ctx.write():
        item = items.correct_stock(ctx, data)
    return show(ctx, item)


@router.get("/items/{item_id}/corrections", response_model=list[CorrectionOut])
def list_corrections(item_id: uuid.UUID, ctx: Ctx):
    """Who corrected the stock of an item, from what and to what (owner only)."""
    return items.list_corrections(ctx, item_id)


@router.get("/items/low", response_model=list[LowItemOut])
def low_items(ctx: Ctx, branch_id: uuid.UUID | None = None):
    """Goods that are running out."""
    return items.low_items(ctx, branch_id)


@router.post("/stock-ins", response_model=StockInAnswer, status_code=201)
def add_stock_in(data: StockInIn, ctx: Ctx):
    """Receive goods. Sellers record only quantities."""
    with ctx.write():
        result = stock_ins.add_stock_in(ctx, data)
    return {**result, "stock_in": show(ctx, result["stock_in"])}


@router.put("/stock-ins/{stock_in_id}/prices", response_model=StockInAnswer)
def set_prices(stock_in_id: uuid.UUID, data: StockInPricesIn, ctx: Ctx):
    """Fill in the prices of a delivery."""
    with ctx.write():
        result = stock_ins.set_prices(ctx, data, stock_in_id)
    return {**result, "stock_in": show(ctx, result["stock_in"])}


@router.delete("/stock-ins/{stock_in_id}", status_code=204)
def cancel_stock_in(stock_in_id: uuid.UUID, ctx: Ctx):
    """Cancel a delivery."""
    with ctx.write():
        stock_ins.cancel_stock_in(ctx, stock_in_id)


@router.post("/returns", response_model=ReturnCostOut | ReturnOut, status_code=201)
def add_return(data: ReturnIn, ctx: Ctx):
    """Take sold goods back."""
    with ctx.write():
        row = returns.add_return(ctx, data)
    return show(ctx, row)


@router.delete("/returns/{return_id}", status_code=204)
def cancel_return(return_id: uuid.UUID, ctx: Ctx):
    """Cancel a return."""
    with ctx.write():
        returns.cancel_return(ctx, return_id)
