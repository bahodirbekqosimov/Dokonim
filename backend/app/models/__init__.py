"""All tables. Importing this package registers them for Alembic."""
from sqlalchemy import CheckConstraint, Index

from app.models.base import Base, ShopRow, SyncRow
from app.models.admin import Admin, AdminLog, PinRequest, ShopPayment
from app.models.basket import Basket
from app.models.customer import Customer, CustomerGroup
from app.models.money import CashCategory, CashRecord, Supplier, SupplierPayment
from app.models.sale import Payment, Plan, Sale, SaleLine
from app.models.shop import Account, Branch, ShopSettings
from app.models.stock import (Item, Return, ReturnLine, SaleHistory, StockIn, StockInLine,
                              StockMove)
from app.models.sync import SyncReject
from app.models.user import Invite, LoginSession, User

__all__ = ["Base", "ShopRow", "SyncRow", "Account", "Branch", "ShopSettings",
           "User", "LoginSession", "Invite", "Customer", "CustomerGroup", "Sale", "SaleLine",
           "Plan", "Payment", "SyncReject", "Item", "StockMove", "StockIn",
           "StockInLine", "Return", "ReturnLine", "SaleHistory", "Supplier",
           "SupplierPayment", "CashCategory", "CashRecord", "Basket", "Admin",
           "AdminLog", "PinRequest", "ShopPayment"]


def add_common_rules() -> None:
    """Add the rules shared by all shop tables, so no model can forget them."""
    for table in Base.metadata.tables.values():
        if "is_deleted" in table.c:
            table.append_constraint(CheckConstraint(
                "is_deleted = (deleted_at IS NOT NULL)", name="deleted_time"))
        if "rev" in table.c and "account_id" in table.c:
            Index(f"ix_{table.name}_account_rev", table.c.account_id, table.c.rev)


add_common_rules()
