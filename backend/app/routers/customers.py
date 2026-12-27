"""Addresses for customers, groups, debts and reminders."""
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Query, UploadFile

from app.routers.deps import Ctx
from app.schemas.customer import (CustomerCard, CustomerIn, CustomerOut, CustomerRow, DebtSummary,
                                  GroupIn, GroupOut, PersonOut, ReminderOut, StatementOut)
from app.services import customers, reminders, share
from app.services.import_file import MAX_BYTES, read_customers

router = APIRouter(tags=["customers"])


@router.get("/customers", response_model=list[CustomerRow])
def list_customers(ctx: Ctx, search: Annotated[str, Query(max_length=80)] = "",
                   sort: Literal["debt", "name", "oldest"] = "debt",
                   branch_id: uuid.UUID | None = None, group_id: uuid.UUID | None = None,
                   archived: bool = False, only_debtors: bool = False):
    """Customers with their debts."""
    return customers.list_customers(ctx, search, sort, branch_id, group_id, archived,
                                    only_debtors)


@router.post("/customers", response_model=CustomerOut, status_code=201)
def add_customer(data: CustomerIn, ctx: Ctx):
    """Add a customer."""
    with ctx.write():
        return customers.save_customer(ctx, data)


@router.get("/customers/{customer_id}", response_model=CustomerCard)
def customer_card(customer_id: uuid.UUID, ctx: Ctx):
    """One customer with debts and instalment plans."""
    return customers.customer_card(ctx, customer_id)


@router.put("/customers/{customer_id}", response_model=CustomerOut)
def edit_customer(customer_id: uuid.UUID, data: CustomerIn, ctx: Ctx):
    """Change a customer or move them to the archive."""
    with ctx.write():
        return customers.save_customer(ctx, data, customer_id)


@router.delete("/customers/{customer_id}", status_code=204)
def delete_customer(customer_id: uuid.UUID, ctx: Ctx):
    """Hide a customer without debt (owner only)."""
    with ctx.write():
        customers.delete_customer(ctx, customer_id)


@router.get("/customers/{customer_id}/statement", response_model=StatementOut)
def statement(customer_id: uuid.UUID, ctx: Ctx):
    """All credit records of a customer, to share with them."""
    return customers.statement(ctx, customer_id)


@router.post("/customers/{customer_id}/reminded", response_model=CustomerOut)
def mark_reminded(customer_id: uuid.UUID, ctx: Ctx):
    """Remember that the customer was reminded now."""
    with ctx.write():
        return customers.mark_reminded(ctx, customer_id)


@router.post("/customers/{customer_id}/share", response_model=CustomerOut)
def turn_page_on(customer_id: uuid.UUID, ctx: Ctx):
    """Create the customer's own page. The QR code contains its secret address."""
    with ctx.write():
        return share.share_customer(ctx, customer_id, turn_on=True)


@router.delete("/customers/{customer_id}/share", response_model=CustomerOut)
def turn_page_off(customer_id: uuid.UUID, ctx: Ctx):
    """Turn the customer's page off. The old QR code stops working."""
    with ctx.write():
        return share.share_customer(ctx, customer_id, turn_on=False)


@router.post("/customers/read-file", response_model=list[PersonOut])
def read_file(file: UploadFile, ctx: Ctx):
    """Read customers from an Excel or CSV file. Nothing is saved yet."""
    return read_customers(file.file.read(MAX_BYTES + 1))


@router.get("/debts/summary", response_model=DebtSummary)
def debt_summary(ctx: Ctx, branch_id: uuid.UUID | None = None):
    """Total debt, number of debtors, late and due today."""
    return reminders.debt_summary(ctx, branch_id)


@router.get("/debts/reminders", response_model=list[ReminderOut])
def list_reminders(ctx: Ctx, branch_id: uuid.UUID | None = None):
    """Who must pay soon and who is late."""
    return reminders.list_reminders(ctx, branch_id)


@router.post("/customer-groups", response_model=GroupOut, status_code=201)
def add_group(data: GroupIn, ctx: Ctx):
    """Add a customer group."""
    with ctx.write():
        return customers.save_group(ctx, data)


@router.put("/customer-groups/{group_id}", response_model=GroupOut)
def edit_group(group_id: uuid.UUID, data: GroupIn, ctx: Ctx):
    """Rename a customer group."""
    with ctx.write():
        return customers.save_group(ctx, data, group_id)


@router.delete("/customer-groups/{group_id}", status_code=204)
def delete_group(group_id: uuid.UUID, ctx: Ctx):
    """Hide a customer group (owner only)."""
    with ctx.write():
        customers.delete_group(ctx, group_id)
