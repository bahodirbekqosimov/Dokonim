"""Debt payments and instalment plans."""
import uuid

from app.core.clock import safe_time
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Branch, Customer, Payment, Plan
from app.rules.plan import make_schedule
from app.schemas.sale import PaymentIn, PlanIn
from app.services.context import Context
from app.services.ledger import customer_debt
from app.services.records import new_row, require_same_customer, require_undo_right
from app.services.sales import add_sale


def _debt_to_pay(ctx: Context, data: PaymentIn) -> int:
    """How much can be paid: one plan, or the ordinary debt of the branch."""
    money = customer_debt(ctx, data.customer_id).in_branch(data.branch_id)
    if data.plan_id is None:
        return money.ordinary.debt
    return sum(plan_debt.state.left for plan_debt in money.plans
               if plan_debt.plan.id == data.plan_id)


def add_payment(ctx: Context, data: PaymentIn) -> Payment:
    """Take money for a debt. Online it cannot be more than the debt."""
    ctx.get(Branch, data.branch_id, with_deleted=ctx.offline)
    customer = ctx.get(Customer, data.customer_id, with_deleted=ctx.offline)
    if data.plan_id:
        plan = ctx.get(Plan, data.plan_id, with_deleted=ctx.offline)
        require_same_customer(plan, data.customer_id, data.branch_id)
    debt = _debt_to_pay(ctx, data)
    over_debt = data.amount > debt
    if over_debt and not ctx.offline:
        raise AppError(409, "more_than_debt", debt=debt)
    customer.is_archived = False
    payment = new_row(ctx, Payment, data, branch_id=data.branch_id, customer_id=data.customer_id,
                      plan_id=data.plan_id, happened_at=safe_time(data.happened_at),
                      amount=data.amount, method=data.method, note=data.note,
                      over_debt=over_debt)
    audit("payment.add", ctx.user, payment.id, offline=ctx.offline)
    return payment


def cancel_payment(ctx: Context, payment_id: uuid.UUID) -> None:
    """Cancel a payment made by mistake."""
    payment = ctx.get(Payment, payment_id)
    require_undo_right(ctx, payment)
    payment.mark_deleted(ctx.user.id)
    audit("payment.cancel", ctx.user, payment.id)


def add_plan(ctx: Context, data: PlanIn) -> Plan:
    """Sell in instalments: one credit sale plus a monthly schedule."""
    sale = add_sale(ctx, data.sale.model_copy(update={"due_date": None}))
    if not sale.credit:
        raise AppError(400, "nothing_on_credit")
    account = ctx.db.info["account"]
    account.last_plan_number += 1
    title = data.title or ", ".join(line.name for line in sale.lines)[:200]
    schedule = [[due.isoformat(), amount]
                for due, amount in make_schedule(sale.credit, data.months, data.first_due)]
    plan = new_row(ctx, Plan, data, number=f"K-{account.last_plan_number:04}", sale_id=sale.id,
                   branch_id=sale.branch_id, customer_id=sale.customer_id, title=title,
                   schedule=schedule)
    audit("plan.add", ctx.user, plan.id, offline=ctx.offline)
    return plan
