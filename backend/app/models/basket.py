"""Open baskets and estimates ("smeta")."""
import uuid

from sqlalchemy import BigInteger, ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, SyncRow


class Basket(SyncRow, Base):
    """Goods chosen but not sold yet. It moves neither stock nor money."""

    __tablename__ = "baskets"

    branch_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("branches.id"))
    # "cart" = waiting basket, "quote" = estimate for a customer
    kind: Mapped[str] = mapped_column(String(5))
    customer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("customers.id"))
    title: Mapped[str] = mapped_column(String(80), default="")
    lines: Mapped[list] = mapped_column(JSONB, default=list)
    total: Mapped[int] = mapped_column(BigInteger, default=0)
    note: Mapped[str] = mapped_column(String(300), default="")
