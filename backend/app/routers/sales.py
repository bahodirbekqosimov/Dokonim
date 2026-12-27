"""Addresses for sales, payments and instalment plans."""
import uuid
from datetime import date

from fastapi import APIRouter

from app.models import Sale
from app.routers.deps import Ctx
from app.schemas.sale import (PaymentIn, PaymentOut, PlanIn, PlanOut, SaleCostOut, SaleEditIn,
                              SaleHistoryOut, SaleIn, SaleOut)
from app.services import payments, sales
from app.services.visible import show

router = APIRouter(tags=["sales"])


@router.post("/sales", response_model=SaleCostOut | SaleOut, status_code=201)
def add_sale(data: SaleIn, ctx: Ctx):
    """Close a sale with cash, card, credit or a mix."""
    with ctx.write():
        sale = sales.add_sale(ctx, data)
    return show(ctx, sale)


@router.get("/sales", response_model=list[SaleCostOut | SaleOut])
def list_sales(ctx: Ctx, first: date, last: date, branch_id: uuid.UUID | None = None):
    """Sales of up to a month."""
    return [show(ctx, sale) for sale in sales.list_sales(ctx, first, last, branch_id)]


@router.get("/sales/{sale_id}", response_model=SaleCostOut | SaleOut)
def get_sale(sale_id: uuid.UUID, ctx: Ctx):
    """One sale, also a cancelled one."""
    return show(ctx, ctx.get(Sale, sale_id, with_deleted=True))


@router.put("/sales/{sale_id}", response_model=SaleCostOut | SaleOut)
def edit_sale(sale_id: uuid.UUID, data: SaleEditIn, ctx: Ctx):
    """Correct a sale. Sellers can do it only if the owner allows."""
    with ctx.write():
        sale = sales.edit_sale(ctx, data, sale_id)
    return show(ctx, sale)


@router.get("/sales/{sale_id}/history", response_model=list[SaleHistoryOut])
def sale_history(sale_id: uuid.UUID, ctx: Ctx):
    """How the sale looked before each edit (owner only)."""
    return sales.sale_history(ctx, sale_id)


@router.delete("/sales/{sale_id}", status_code=204)
def cancel_sale(sale_id: uuid.UUID, ctx: Ctx):
    """Cancel a sale. Sellers can cancel only their own sale within 15 minutes."""
    with ctx.write():
        sales.cancel_sale(ctx, sale_id)


@router.post("/plans", response_model=PlanOut, status_code=201)
def add_plan(data: PlanIn, ctx: Ctx):
    """Sell in interest-free instalments."""
    with ctx.write():
        return payments.add_plan(ctx, data)


@router.post("/payments", response_model=PaymentOut, status_code=201)
def add_payment(data: PaymentIn, ctx: Ctx):
    """Take a debt payment."""
    with ctx.write():
        return payments.add_payment(ctx, data)


@router.delete("/payments/{payment_id}", status_code=204)
def cancel_payment(payment_id: uuid.UUID, ctx: Ctx):
    """Cancel a payment. Sellers can cancel only their own payment within 15 minutes."""
    with ctx.write():
        payments.cancel_payment(ctx, payment_id)
