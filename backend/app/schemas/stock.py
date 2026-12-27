"""Request and answer data for goods, deliveries and returns."""
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import Field

from app.schemas.common import Input, Money, NewRecord, Output, Quantity, SyncOutput
from app.schemas.customer import Note
from app.schemas.sale import Method

ItemName = Annotated[str, Field(min_length=1, max_length=120)]
UnitName = Annotated[str, Field(max_length=20)]
StockAmount = Annotated[Decimal, Field(ge=0, le=10_000_000, max_digits=11, decimal_places=3)]
StockChange = Annotated[Decimal, Field(ge=-10_000_000, le=10_000_000, max_digits=11,
                                       decimal_places=3)]
Cost = Annotated[Decimal, Field(gt=0, le=1_000_000_000_000, decimal_places=4)]


class UnitIn(Input):
    """Another unit of an item, for example 1 tonna = 20 qop."""

    name: Annotated[str, Field(min_length=1, max_length=20)]
    size: Quantity
    price: Money | None = None


class ItemIn(NewRecord):
    branch_id: uuid.UUID
    parent_id: uuid.UUID | None = None
    name: ItemName
    category: Annotated[str, Field(max_length=60)] = ""
    unit: UnitName = ""
    units: Annotated[list[UnitIn], Field(max_length=10)] = []
    price: Money = 0
    price_usd: Annotated[Decimal, Field(gt=0, le=10_000_000, decimal_places=2)] | None = None
    barcode: Annotated[str, Field(max_length=40)] = ""
    min_stock: StockAmount = Decimal(0)
    tracks_stock: bool = True
    # Used only when the item is created.
    opening_stock: StockAmount = Decimal(0)
    opening_cost: Cost | None = None


class CostIn(NewRecord):
    cost: Cost


class CorrectionIn(NewRecord):
    """Difference after counting. A difference, because other phones may sell meanwhile."""

    item_id: uuid.UUID
    change: StockChange
    note: Note = ""


class StockInLineIn(NewRecord):
    item_id: uuid.UUID
    qty: Quantity
    unit: UnitName = ""
    unit_size: Quantity = Decimal(1)
    # Price of one `unit`. A seller does not send it.
    price: Money | None = None


class StockInIn(NewRecord):
    """Goods arrive ("in") or go back to the supplier ("return")."""

    kind: Literal["in", "return"] = "in"
    branch_id: uuid.UUID
    supplier_id: uuid.UUID | None = None
    # Paid at once, or for a return: given back at once. Only the owner sends it.
    paid: Money = 0
    method: Method = "cash"
    lines: Annotated[list[StockInLineIn], Field(min_length=1, max_length=200)]
    note: Note = ""


class LinePriceIn(Input):
    line_id: uuid.UUID
    price: Money


class StockInPricesIn(NewRecord):
    """Prices, and also supplier and payment if they were not known at delivery."""

    supplier_id: uuid.UUID | None = None
    paid: Money | None = None
    method: Method | None = None
    prices: Annotated[list[LinePriceIn], Field(min_length=1, max_length=200)]


class ReturnLineIn(NewRecord):
    sale_line_id: uuid.UUID
    qty: Quantity
    to_stock: bool = True


class ReturnIn(NewRecord):
    """What is not given back in cash or to a card is taken off the debt."""

    sale_id: uuid.UUID
    lines: Annotated[list[ReturnLineIn], Field(min_length=1, max_length=200)]
    cash_back: Money = 0
    card_back: Money = 0
    note: Note = ""


class ItemOut(SyncOutput):
    branch_id: uuid.UUID
    parent_id: uuid.UUID | None
    name: str
    category: str
    unit: str
    units: list[dict]
    price: int
    price_usd: float | None
    barcode: str
    min_stock: float
    tracks_stock: bool
    stock: float


class ItemCostOut(ItemOut):
    cost: float | None


class LowItemOut(ItemOut):
    order_qty: float


class StockInLineOut(Output):
    id: uuid.UUID
    item_id: uuid.UUID
    name: str
    unit: str
    unit_size: float
    qty: float


class StockInLineCostOut(StockInLineOut):
    price: int | None
    total: int | None


class StockInOut(SyncOutput):
    number: int
    kind: Literal["in", "return"]
    branch_id: uuid.UUID
    supplier_id: uuid.UUID | None
    happened_at: datetime
    note: str
    needs_price: bool
    lines: list[StockInLineOut]


class StockInCostOut(StockInOut):
    total: int
    lines: list[StockInLineCostOut]


class StockInOwnerOut(StockInCostOut):
    """What was paid shows the debt to the supplier, so only the owner gets it."""

    paid: int
    method: Method


class NewPriceOut(Output):
    """"Update the sale price?" The price itself is never changed automatically."""

    item_id: uuid.UUID
    name: str
    price: int
    suggested: int


class StockInAnswer(Output):
    stock_in: StockInOwnerOut | StockInCostOut | StockInOut
    new_prices: list[NewPriceOut]


class ReturnLineOut(Output):
    id: uuid.UUID
    sale_line_id: uuid.UUID
    qty: float
    total: int
    to_stock: bool


class ReturnLineCostOut(ReturnLineOut):
    cost_total: int | None


class ReturnOut(SyncOutput):
    sale_id: uuid.UUID
    branch_id: uuid.UUID
    customer_id: uuid.UUID | None
    happened_at: datetime
    total: int
    off_debt: int
    cash_back: int
    card_back: int
    note: str
    lines: list[ReturnLineOut]


class ReturnCostOut(ReturnOut):
    lines: list[ReturnLineCostOut]
