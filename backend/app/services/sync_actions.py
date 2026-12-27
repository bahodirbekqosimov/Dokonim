"""List of everything a phone may do without internet."""
import uuid
from collections.abc import Callable
from dataclasses import dataclass

from pydantic import BaseModel

from app.core.errors import AppError
from app.models import (Basket, CashCategory, CashRecord, Customer, CustomerGroup, Item, Payment,
                        Plan, Return, Sale, ShopRow, StockIn, StockMove, Supplier,
                        SupplierPayment)
from app.schemas.basket import BasketIn
from app.schemas.common import NewRecord
from app.schemas.customer import CustomerIn, DeleteIn, GroupIn
from app.schemas.money import CashIn, CategoryIn, SupplierIn, SupplierPaymentIn
from app.schemas.sale import PaymentIn, PlanIn, SaleEditIn, SaleIn
from app.schemas.stock import (CorrectionIn, CostIn, ItemIn, ReturnIn, StockInIn,
                               StockInPricesIn)
from app.services import (baskets, cash, customers, items, payments, returns, sales, stock_ins,
                          suppliers)
from app.services.context import Context


@dataclass(frozen=True)
class Action:
    """How to run one kind of offline action.

    add: create once. save: create or change. edit: change an existing row.
    delete: mark as deleted. mark: remember only when something happened.
    """

    kind: str
    model: type[ShopRow]
    schema: type[BaseModel]
    run: Callable


ACTIONS = {
    "group.save": Action("save", CustomerGroup, GroupIn, customers.save_group),
    "group.delete": Action("delete", CustomerGroup, DeleteIn, customers.delete_group),
    "customer.save": Action("save", Customer, CustomerIn, customers.save_customer),
    "customer.delete": Action("delete", Customer, DeleteIn, customers.delete_customer),
    "customer.reminded": Action("mark", Customer, NewRecord, customers.mark_reminded),
    "sale.add": Action("add", Sale, SaleIn, sales.add_sale),
    "sale.edit": Action("edit", Sale, SaleEditIn, sales.edit_sale),
    "sale.cancel": Action("delete", Sale, DeleteIn, sales.cancel_sale),
    "plan.add": Action("add", Plan, PlanIn, payments.add_plan),
    "payment.add": Action("add", Payment, PaymentIn, payments.add_payment),
    "payment.cancel": Action("delete", Payment, DeleteIn, payments.cancel_payment),
    "return.add": Action("add", Return, ReturnIn, returns.add_return),
    "return.cancel": Action("delete", Return, DeleteIn, returns.cancel_return),
    "item.save": Action("save", Item, ItemIn, items.save_item),
    "item.cost": Action("edit", Item, CostIn, items.set_cost),
    "item.delete": Action("delete", Item, DeleteIn, items.delete_item),
    "stock.correct": Action("add", StockMove, CorrectionIn, items.correct_stock),
    "stock_in.add": Action("add", StockIn, StockInIn, stock_ins.add_stock_in),
    "stock_in.prices": Action("edit", StockIn, StockInPricesIn, stock_ins.set_prices),
    "stock_in.cancel": Action("delete", StockIn, DeleteIn, stock_ins.cancel_stock_in),
    "supplier.save": Action("save", Supplier, SupplierIn, suppliers.save_supplier),
    "supplier.delete": Action("delete", Supplier, DeleteIn, suppliers.delete_supplier),
    "supplier_payment.add": Action("add", SupplierPayment, SupplierPaymentIn,
                                   suppliers.pay_supplier),
    "supplier_payment.cancel": Action("delete", SupplierPayment, DeleteIn,
                                      suppliers.cancel_supplier_payment),
    "cash_category.save": Action("save", CashCategory, CategoryIn, cash.save_category),
    "cash_category.delete": Action("delete", CashCategory, DeleteIn, cash.delete_category),
    "cash.add": Action("add", CashRecord, CashIn, cash.add_cash),
    "basket.save": Action("save", Basket, BasketIn, baskets.save_basket),
    "basket.delete": Action("delete", Basket, DeleteIn, baskets.delete_basket),
    "cash.cancel": Action("delete", CashRecord, DeleteIn, cash.cancel_cash),
}


def _find(ctx: Context, model: type[ShopRow], row_id: uuid.UUID) -> ShopRow | None:
    """A row of this shop, also a deleted one."""
    return ctx.db.scalar(ctx.query(model, with_deleted=True).where(model.id == row_id))


def run_action(ctx: Context, name: str, data: dict) -> str:
    """Do one offline action. Returns "ok" or "duplicate", or raises an error."""
    action = ACTIONS.get(name)
    if action is None:
        raise AppError(400, "unknown_action")
    body = action.schema.model_validate(data)
    if body.id is None:
        # Without an id a repeated send could not be recognised.
        raise AppError(400, "id_needed")
    row = _find(ctx, action.model, body.id)
    if action.kind == "add":
        if row is not None:
            return "duplicate"
        action.run(ctx, body)
    elif action.kind in ("save", "edit"):
        if row is not None and row.is_deleted:
            # An old edit must never bring a deleted record back.
            raise AppError(409, "record_deleted")
        # "save" of an unknown id creates a row, "edit" of an unknown id is an error.
        is_new = row is None and action.kind == "save"
        action.run(ctx, body, None if is_new else body.id)
    elif action.kind == "mark":
        action.run(ctx, body.id, body.happened_at)
    else:
        if row is not None and row.is_deleted:
            return "duplicate"
        action.run(ctx, body.id)
    ctx.db.flush()
    return "ok"
