"""Addresses for suppliers and the cash desk."""
import uuid

from fastapi import APIRouter

from app.routers.deps import Ctx
from app.schemas.money import (CashIn, CashOut, CategoryIn, CategoryOut, SupplierCard, SupplierIn,
                               SupplierOut, SupplierPaymentIn, SupplierPaymentOut, SupplierRow)
from app.services import cash, suppliers

router = APIRouter(tags=["money"])


@router.get("/suppliers", response_model=list[SupplierRow])
def list_suppliers(ctx: Ctx):
    """Suppliers with debts (owner only)."""
    return suppliers.list_suppliers(ctx)


@router.post("/suppliers", response_model=SupplierOut, status_code=201)
def add_supplier(data: SupplierIn, ctx: Ctx):
    """Add a supplier."""
    with ctx.write():
        return suppliers.save_supplier(ctx, data)


@router.get("/suppliers/{supplier_id}", response_model=SupplierCard)
def supplier_card(supplier_id: uuid.UUID, ctx: Ctx):
    """Deliveries, payments and debt of one supplier (owner only)."""
    return suppliers.supplier_card(ctx, supplier_id)


@router.put("/suppliers/{supplier_id}", response_model=SupplierOut)
def edit_supplier(supplier_id: uuid.UUID, data: SupplierIn, ctx: Ctx):
    """Change a supplier (owner only)."""
    with ctx.write():
        return suppliers.save_supplier(ctx, data, supplier_id)


@router.delete("/suppliers/{supplier_id}", status_code=204)
def delete_supplier(supplier_id: uuid.UUID, ctx: Ctx):
    """Hide a supplier without debt (owner only)."""
    with ctx.write():
        suppliers.delete_supplier(ctx, supplier_id)


@router.post("/supplier-payments", response_model=SupplierPaymentOut, status_code=201)
def pay_supplier(data: SupplierPaymentIn, ctx: Ctx):
    """Pay a supplier (owner only)."""
    with ctx.write():
        return suppliers.pay_supplier(ctx, data)


@router.delete("/supplier-payments/{payment_id}", status_code=204)
def cancel_supplier_payment(payment_id: uuid.UUID, ctx: Ctx):
    """Cancel a payment to a supplier (owner only)."""
    with ctx.write():
        suppliers.cancel_supplier_payment(ctx, payment_id)


@router.post("/cash-categories", response_model=CategoryOut, status_code=201)
def add_category(data: CategoryIn, ctx: Ctx):
    """Add a kind of income or expense (owner only)."""
    with ctx.write():
        return cash.save_category(ctx, data)


@router.put("/cash-categories/{category_id}", response_model=CategoryOut)
def edit_category(category_id: uuid.UUID, data: CategoryIn, ctx: Ctx):
    """Change a kind of income or expense (owner only)."""
    with ctx.write():
        return cash.save_category(ctx, data, category_id)


@router.delete("/cash-categories/{category_id}", status_code=204)
def delete_category(category_id: uuid.UUID, ctx: Ctx):
    """Hide a kind of income or expense (owner only)."""
    with ctx.write():
        cash.delete_category(ctx, category_id)


@router.post("/cash", response_model=CashOut, status_code=201)
def add_cash(data: CashIn, ctx: Ctx):
    """Write down income or an expense."""
    with ctx.write():
        return cash.add_cash(ctx, data)


@router.delete("/cash/{record_id}", status_code=204)
def cancel_cash(record_id: uuid.UUID, ctx: Ctx):
    """Cancel a cash record."""
    with ctx.write():
        cash.cancel_cash(ctx, record_id)
