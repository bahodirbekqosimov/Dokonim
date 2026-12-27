"""Goods, stock movements, deliveries and customer returns."""
import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import BigInteger, ForeignKey, Numeric, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, ShopRow, SyncRow

Qty = Numeric(14, 3)
# Average cost of one base unit. Four decimals, because one nail may cost 12.5 so'm.
UnitCost = Numeric(18, 4)


class Item(SyncRow, Base):
    """A product. A size or colour is also an item and points to its main item."""

    __tablename__ = "items"

    branch_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("branches.id"))
    parent_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("items.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    category: Mapped[str] = mapped_column(String(60), default="")
    unit: Mapped[str] = mapped_column(String(20), default="")
    # Other units: [{"name": "tonna", "size": 20, "price": 1300000}], size in base units.
    units: Mapped[list] = mapped_column(JSONB, default=list)
    price: Mapped[int] = mapped_column(BigInteger, default=0)
    # For goods priced in dollars. The app shows so'm by the shop's rate.
    price_usd: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    barcode: Mapped[str] = mapped_column(String(40), default="")
    min_stock: Mapped[Decimal] = mapped_column(Qty, default=Decimal(0))
    tracks_stock: Mapped[bool] = mapped_column(default=True)
    # Calculated by the server. An item edit never touches these two.
    stock: Mapped[Decimal] = mapped_column(Qty, default=Decimal(0))
    cost: Mapped[Decimal | None] = mapped_column(UnitCost)


class StockMove(ShopRow, Base):
    """One change of stock. The stock of an item is the sum of its moves."""

    __tablename__ = "stock_moves"

    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("items.id"), index=True)
    # opening, sale, return, delivery, to_supplier or correction
    kind: Mapped[str] = mapped_column(String(12))
    qty: Mapped[Decimal] = mapped_column(Qty)
    # The sale, return or delivery that made this move.
    source_id: Mapped[uuid.UUID | None] = mapped_column(index=True)
    happened_at: Mapped[datetime]
    note: Mapped[str] = mapped_column(String(300), default="")


class StockIn(SyncRow, Base):
    """Goods that arrived ("mol keldi") or were sent back to the supplier.

    For goods sent back all numbers are positive too; `sign` turns them around.
    """

    __tablename__ = "stock_ins"

    number: Mapped[int]
    # "in" or "return"
    kind: Mapped[str] = mapped_column(String(6), default="in", server_default="in")
    branch_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("branches.id"))
    happened_at: Mapped[datetime] = mapped_column(index=True)
    supplier_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("suppliers.id"), index=True)
    total: Mapped[int] = mapped_column(BigInteger, default=0)
    # Paid at delivery (or given back by the supplier). The rest changes the debt.
    paid: Mapped[int] = mapped_column(BigInteger, default=0, server_default="0")
    method: Mapped[str] = mapped_column(String(10), default="cash", server_default="cash")
    note: Mapped[str] = mapped_column(String(300), default="")
    # A seller recorded it without prices: the owner has to fill them in.
    needs_price: Mapped[bool] = mapped_column(default=False)

    lines: Mapped[list["StockInLine"]] = relationship(
        order_by="StockInLine.position", lazy="selectin")

    @property
    def sign(self) -> int:
        """1 for goods that arrived, -1 for goods sent back."""
        return -1 if self.kind == "return" else 1


class StockInLine(ShopRow, Base):
    """One product of a delivery."""

    __tablename__ = "stock_in_lines"

    stock_in_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("stock_ins.id"), index=True)
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("items.id"))
    position: Mapped[int]
    name: Mapped[str] = mapped_column(String(120))
    unit: Mapped[str] = mapped_column(String(20), default="")
    qty: Mapped[Decimal] = mapped_column(Qty)
    # How many base units are in `unit`.
    unit_size: Mapped[Decimal] = mapped_column(Qty, default=Decimal(1))
    price: Mapped[int | None] = mapped_column(BigInteger)
    total: Mapped[int | None] = mapped_column(BigInteger)
    # Cost of one base unit used for the average. Needed to undo the delivery.
    unit_cost: Mapped[Decimal | None] = mapped_column(UnitCost)


class Return(SyncRow, Base):
    """Goods a customer brought back. total = off_debt + cash_back + card_back."""

    __tablename__ = "returns"

    sale_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sales.id"), index=True)
    branch_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("branches.id"))
    customer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("customers.id"), index=True)
    happened_at: Mapped[datetime] = mapped_column(index=True)
    total: Mapped[int] = mapped_column(BigInteger)
    off_debt: Mapped[int] = mapped_column(BigInteger, default=0)
    cash_back: Mapped[int] = mapped_column(BigInteger, default=0)
    card_back: Mapped[int] = mapped_column(BigInteger, default=0)
    note: Mapped[str] = mapped_column(String(300), default="")

    lines: Mapped[list["ReturnLine"]] = relationship(lazy="selectin")


class ReturnLine(ShopRow, Base):
    """A returned part of one sale line."""

    __tablename__ = "return_lines"

    return_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("returns.id"), index=True)
    sale_line_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sale_lines.id"), index=True)
    qty: Mapped[Decimal] = mapped_column(Qty)
    total: Mapped[int] = mapped_column(BigInteger)
    # Damaged goods do not go back to stock, so their cost stays a loss.
    to_stock: Mapped[bool] = mapped_column(default=True)
    # Cost that came back to stock. Empty if the cost of the sale is unknown.
    cost_total: Mapped[int | None] = mapped_column(BigInteger)


class SaleHistory(ShopRow, Base):
    """How a sale looked before an edit. created_by = who edited it."""

    __tablename__ = "sale_history"

    sale_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sales.id"), index=True)
    before: Mapped[dict] = mapped_column(JSONB)
