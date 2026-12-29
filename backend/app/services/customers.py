"""Customers: list, card, groups, statement."""
import uuid
from datetime import datetime

from app.core.clock import safe_time
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Customer, CustomerGroup, Payment, Return, Sale
from app.schemas.customer import CustomerIn, CustomerOut, GroupIn
from app.services.context import Context
from app.services.ledger import BranchDebt, CustomerDebt, customer_debt, load_debts
from app.services.records import new_row, save_fields


def save_group(ctx: Context, data: GroupIn, group_id: uuid.UUID | None = None) -> CustomerGroup:
    """Create or rename a group."""
    if group_id is None:
        return new_row(ctx, CustomerGroup, data, name=data.name)
    group = ctx.get(CustomerGroup, group_id)
    save_fields(ctx, group, data)
    return group


def delete_group(ctx: Context, group_id: uuid.UUID) -> None:
    """Hide a group. Its customers stay without a group."""
    ctx.require_owner()
    ctx.get(CustomerGroup, group_id).mark_deleted(ctx.user.id)
    for customer in ctx.db.scalars(ctx.query(Customer).where(Customer.group_id == group_id)):
        customer.group_id = None


def save_customer(ctx: Context, data: CustomerIn, customer_id: uuid.UUID | None = None
                  ) -> Customer:
    """Create a customer or change an existing one."""
    if data.group_id:
        group = ctx.get(CustomerGroup, data.group_id, with_deleted=ctx.offline)
        if group.is_deleted:
            # The group was deleted while the phone had no internet. The customer is still real.
            data = data.model_copy(update={"group_id": None})
    if customer_id is None:
        fields = data.model_dump(exclude={"id", "happened_at"})
        customer = new_row(ctx, Customer, data, **fields)
        audit("customer.add", ctx.user, customer.id)
        return customer
    customer = ctx.get(Customer, customer_id)
    save_fields(ctx, customer, data)
    audit("customer.edit", ctx.user, customer.id)
    return customer


def _has_records(ctx: Context, customer_id: uuid.UUID) -> bool:
    """True if anything was ever written about the customer. Cancelled records count too."""
    return any(ctx.db.scalar(ctx.query(model, with_deleted=True)
                             .where(model.customer_id == customer_id).limit(1))
               for model in (Sale, Payment))


def delete_customer(ctx: Context, customer_id: uuid.UUID) -> None:
    """Hide a customer added by mistake.

    One with records can only go to the archive: the history of money, also of cancelled records,
    would disappear from the screens together with the customer.
    """
    ctx.require_owner()
    customer = ctx.get(Customer, customer_id)
    if _has_records(ctx, customer_id):
        raise AppError(409, "customer_has_records")
    customer.mark_deleted(ctx.user.id)
    audit("customer.delete", ctx.user, customer_id)


def mark_reminded(ctx: Context, customer_id: uuid.UUID, when: datetime | None = None) -> Customer:
    """Remember when the customer was reminded, so the list does not repeat them that day."""
    customer = ctx.get(Customer, customer_id)
    reminded_at = safe_time(when)
    # A later reminder from another phone stays.
    if customer.reminded_at is None or customer.reminded_at < reminded_at:
        customer.reminded_at = reminded_at
    return customer


def _row(customer: Customer, money: CustomerDebt, branch_id: uuid.UUID | None,
         reminder_days: int) -> dict:
    """Customer fields plus calculated debt (of one branch, if it is given)."""
    branches = [money.in_branch(branch_id)] if branch_id else list(money.branches.values())
    days = [part.day for branch in branches for part in branch.ordinary.open]
    days += [month.due for branch in branches for plan in branch.plans
             for month in plan.state.rows if month.status == "late"]
    return {**CustomerOut.model_validate(customer).model_dump(),
            "debt": sum(branch.debt for branch in branches),
            "overpaid": sum(branch.overpaid for branch in branches),
            "oldest_debt": min(days, default=None), "rating": money.rating(reminder_days)}


def _is_found(customer: Customer, text: str) -> bool:
    """True if the name, the note or the phone number contains the search text."""
    digits = "".join(filter(str.isdigit, text))
    return (text in f"{customer.name} {customer.note}".casefold()
            or (len(digits) >= 2 and digits in customer.phone))


def list_customers(ctx: Context, search: str = "", sort: str = "debt",
                   branch_id: uuid.UUID | None = None, group_id: uuid.UUID | None = None,
                   archived: bool = False, only_debtors: bool = False) -> list[dict]:
    """Customers with debts. Search finds archived customers too.

    A deleted customer appears again if an offline phone added a debt to them.
    """
    debts, reminder_days = load_debts(ctx), ctx.settings().reminder_days
    text = search.casefold().strip()
    rows = []
    for customer in ctx.db.scalars(ctx.query(Customer, with_deleted=True)):
        if group_id and customer.group_id != group_id:
            continue
        if text and not _is_found(customer, text):
            continue
        if not text and customer.is_archived != archived:
            continue
        row = _row(customer, debts.get(customer.id) or CustomerDebt(), branch_id, reminder_days)
        if customer.is_deleted and not (row["debt"] or row["overpaid"]):
            continue
        if only_debtors and not row["debt"]:
            continue
        rows.append(row)
    orders = {
        "debt": lambda row: (-row["debt"], row["name"].casefold()),
        "name": lambda row: row["name"].casefold(),
        "oldest": lambda row: (row["oldest_debt"] is None, row["oldest_debt"] or 0, -row["debt"]),
    }
    return sorted(rows, key=orders[sort])


def _branch_card(branch_id: uuid.UUID, money: BranchDebt) -> dict:
    """Debt of one branch for the customer card."""
    plans = []
    for plan_debt in money.plans:
        plan, state = plan_debt.plan, plan_debt.state
        plans.append({"id": plan.id, "number": plan.number, "title": plan.title,
                      "left": state.left, "late": state.late, "today": state.today,
                      "rows": state.rows})
    return {"branch_id": branch_id, "debt": money.debt, "ordinary_debt": money.ordinary.debt,
            "overpaid": money.overpaid, "plans": plans}


def customer_card(ctx: Context, customer_id: uuid.UUID) -> dict:
    """One customer with debts by branch and instalment plans."""
    customer = ctx.get(Customer, customer_id, with_deleted=True)
    money = customer_debt(ctx, customer_id)
    row = _row(customer, money, None, ctx.settings().reminder_days)
    branches = [_branch_card(branch_id, debt) for branch_id, debt in money.branches.items()]
    return {**row, "branches": branches}


def _credit_records(ctx: Context, customer_id: uuid.UUID) -> list[dict]:
    """Credit sales, payments and returns of a customer, oldest first."""
    sales = ctx.db.scalars(ctx.query(Sale).where(Sale.customer_id == customer_id,
                                                 Sale.credit > 0))
    payments = ctx.db.scalars(ctx.query(Payment).where(Payment.customer_id == customer_id))
    returns = ctx.db.scalars(ctx.query(Return).where(Return.customer_id == customer_id,
                                                     Return.off_debt > 0))
    found = [(sale, "sale", sale.credit, ", ".join(line.name for line in sale.lines))
             for sale in sales]
    # Notes are written for the shop itself, so the customer never gets them.
    found += [(payment, "payment", -payment.amount, "") for payment in payments]
    found += [(returned, "return", -returned.off_debt, "") for returned in returns]
    rows = [{"id": record.id, "happened_at": record.happened_at, "branch_id": record.branch_id,
             "kind": kind, "amount": amount, "details": details}
            for record, kind, amount, details in found]
    # At the same moment the sale comes before the payment.
    return sorted(rows, key=lambda row: (row["happened_at"], row["amount"] < 0))


def statement(ctx: Context, customer_id: uuid.UUID) -> dict:
    """All credit records of a customer with the balance after each one, to share with them."""
    customer = ctx.get(Customer, customer_id, with_deleted=True)
    rows = _credit_records(ctx, customer_id)
    balance = 0
    for row in rows:
        balance += row["amount"]
        row["balance"] = balance
    money = customer_debt(ctx, customer_id)
    return {"customer_name": customer.name, "customer_phone": customer.phone, "rows": rows,
            "debt": money.debt, "overpaid": money.overpaid}
