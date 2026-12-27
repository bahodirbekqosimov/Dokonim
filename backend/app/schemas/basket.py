"""Request and answer data for baskets and estimates."""
import uuid
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import Field

from app.schemas.common import Input, Money, NewRecord, Quantity, SyncOutput
from app.schemas.customer import Note
from app.schemas.stock import ItemName, UnitName


class BasketLineIn(Input):
    """One product put aside."""

    item_id: uuid.UUID | None = None
    name: ItemName
    unit: UnitName = ""
    unit_size: Quantity = Decimal(1)
    qty: Quantity = Decimal(1)
    price: Money


class BasketIn(NewRecord):
    """Goods put aside for a customer."""

    branch_id: uuid.UUID
    kind: Literal["cart", "quote"]
    customer_id: uuid.UUID | None = None
    title: Annotated[str, Field(max_length=80)] = ""
    lines: Annotated[list[BasketLineIn], Field(max_length=200)]
    note: Note = ""


class BasketOut(SyncOutput):
    """A saved basket with its total."""

    branch_id: uuid.UUID
    kind: Literal["cart", "quote"]
    customer_id: uuid.UUID | None
    title: str
    lines: list[dict]
    total: int
    note: str
