"""Chooses which fields a user may see. Cost never leaves the server for other users."""
from pydantic import BaseModel

from app.models import Item, Return, Sale, StockIn, SyncRow
from app.schemas.sale import SaleCostOut, SaleOut
from app.schemas.stock import (ItemCostOut, ItemOut, ReturnCostOut, ReturnOut, StockInCostOut,
                               StockInOut, StockInOwnerOut)
from app.services.context import Context

# table: (fields for everyone, fields with cost)
WITH_COST: dict[type[SyncRow], tuple[type[BaseModel], type[BaseModel]]] = {
    Item: (ItemOut, ItemCostOut),
    Sale: (SaleOut, SaleCostOut),
    Return: (ReturnOut, ReturnCostOut),
    StockIn: (StockInOut, StockInCostOut),
}


def visible_schema(ctx: Context, model: type[SyncRow]) -> type[BaseModel]:
    """The answer type of a table for this user."""
    if model is StockIn and ctx.user.is_owner:
        return StockInOwnerOut
    for_everyone, with_cost = WITH_COST[model]
    return with_cost if ctx.user.sees_cost else for_everyone


def show(ctx: Context, row: SyncRow) -> BaseModel:
    """Turn a row into an answer without forbidden fields."""
    return visible_schema(ctx, type(row)).model_validate(row)
