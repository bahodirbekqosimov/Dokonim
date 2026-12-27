"""Suppliers and the debt to them (owner only, except adding a new name)."""
import uuid

from app.core.clock import safe_time
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Branch, StockIn, Supplier, SupplierPayment
from app.schemas.money import SupplierIn, SupplierOut, SupplierPaymentIn
from app.services.context import Context
from app.services.records import new_row, save_fields


def save_supplier(ctx: Context, data: SupplierIn, supplier_id: uuid.UUID | None = None
                  ) -> Supplier:
    """Create a supplier or change one. A seller may add a new one when goods arrive."""
    if supplier_id is None:
        supplier = new_row(ctx, Supplier, data, name=data.name, phone=data.phone, note=data.note)
    else:
        ctx.require_owner()
        supplier = ctx.get(Supplier, supplier_id)
        save_fields(ctx, supplier, data)
    audit("supplier.save", ctx.user, supplier.id)
    return supplier


def _delivery_row(delivery: StockIn) -> dict:
    """A delivery, or goods sent back, as one row of the supplier's history."""
    return {"id": delivery.id, "happened_at": delivery.happened_at,
            "kind": "delivery" if delivery.sign > 0 else "return", "number": delivery.number,
            "total": delivery.sign * delivery.total, "paid": delivery.sign * delivery.paid,
            "needs_price": delivery.needs_price}


def _payment_row(payment: SupplierPayment) -> dict:
    """Money given to the supplier as one row of the supplier's history."""
    return {"id": payment.id, "happened_at": payment.happened_at, "kind": "payment",
            "number": None, "total": 0, "paid": payment.amount, "needs_price": False}


def _ledger(ctx: Context, supplier_id: uuid.UUID | None = None) -> dict[uuid.UUID, list[dict]]:
    """History of each supplier in time order, with our debt after each row."""
    ledger: dict[uuid.UUID, list[dict]] = {}
    for model, make_row in ((StockIn, _delivery_row), (SupplierPayment, _payment_row)):
        query = ctx.query(model).where(model.supplier_id.is_not(None))
        if supplier_id:
            query = query.where(model.supplier_id == supplier_id)
        for record in ctx.db.scalars(query):
            ledger.setdefault(record.supplier_id, []).append(make_row(record))
    for rows in ledger.values():
        rows.sort(key=lambda row: row["happened_at"])
        balance = 0
        for row in rows:
            balance += row["total"] - row["paid"]
            row["balance"] = balance
    return ledger


def _with_debt(supplier: Supplier, rows: list[dict]) -> dict:
    """Supplier fields plus the calculated debt."""
    return {**SupplierOut.model_validate(supplier).model_dump(),
            "debt": rows[-1]["balance"] if rows else 0,
            "needs_price": any(row["needs_price"] for row in rows)}


def list_suppliers(ctx: Context) -> list[dict]:
    """Suppliers with debts, biggest debt first. A deleted one stays while money is owed."""
    ctx.require_owner()
    ledger = _ledger(ctx)
    rows = [_with_debt(supplier, ledger.get(supplier.id, []))
            for supplier in ctx.db.scalars(ctx.query(Supplier, with_deleted=True))]
    return sorted((row for row in rows if row["debt"] or not row["is_deleted"]),
                  key=lambda row: (-row["debt"], row["name"].casefold()))


def supplier_card(ctx: Context, supplier_id: uuid.UUID) -> dict:
    """One supplier with all deliveries and payments."""
    ctx.require_owner()
    supplier = ctx.get(Supplier, supplier_id, with_deleted=True)
    rows = _ledger(ctx, supplier_id).get(supplier_id, [])
    return {**_with_debt(supplier, rows), "rows": rows}


def delete_supplier(ctx: Context, supplier_id: uuid.UUID) -> None:
    """Hide a supplier. Not allowed while there is a debt or money paid in advance."""
    ctx.require_owner()
    supplier = ctx.get(Supplier, supplier_id)
    rows = _ledger(ctx, supplier_id).get(supplier_id, [])
    if rows and rows[-1]["balance"]:
        raise AppError(409, "supplier_has_debt", debt=rows[-1]["balance"])
    supplier.mark_deleted(ctx.user.id)
    audit("supplier.delete", ctx.user, supplier_id)


def pay_supplier(ctx: Context, data: SupplierPaymentIn) -> SupplierPayment:
    """Pay a supplier. It can be more than the debt: shops also pay in advance."""
    ctx.require_owner()
    ctx.get(Supplier, data.supplier_id, with_deleted=ctx.offline)
    ctx.get(Branch, data.branch_id, with_deleted=ctx.offline)
    payment = new_row(ctx, SupplierPayment, data, supplier_id=data.supplier_id,
                      branch_id=data.branch_id, happened_at=safe_time(data.happened_at),
                      amount=data.amount, method=data.method, note=data.note)
    audit("supplier.pay", ctx.user, payment.id)
    return payment


def cancel_supplier_payment(ctx: Context, payment_id: uuid.UUID) -> None:
    """Cancel a payment made by mistake."""
    ctx.require_owner()
    ctx.get(SupplierPayment, payment_id).mark_deleted(ctx.user.id)
    audit("supplier.pay_cancel", ctx.user, payment_id)
