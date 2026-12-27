"""Reads all credit records and turns them into debts. The only place that knows debts."""
import uuid
from collections import defaultdict
from dataclasses import dataclass, field

from sqlalchemy import select

from app.core.clock import local_day, today
from app.models import Payment, Plan, Return, Sale
from app.rules.debt import DebtState, Event, rate_customer, split_debt
from app.rules.plan import PlanState, plan_state
from app.services.context import Context


@dataclass
class PlanDebt:
    """A plan together with its calculated state."""

    plan: Plan
    state: PlanState


@dataclass
class BranchDebt:
    """What one customer owes in one branch."""

    ordinary: DebtState = field(default_factory=DebtState)
    plans: list[PlanDebt] = field(default_factory=list)

    @property
    def debt(self) -> int:
        """Ordinary debt and instalment plans together."""
        return self.ordinary.debt + sum(plan_debt.state.left for plan_debt in self.plans)

    @property
    def overpaid(self) -> int:
        """Money the customer gave above the debt."""
        return self.ordinary.overpaid + sum(plan_debt.state.overpaid for plan_debt in self.plans)


@dataclass
class CustomerDebt:
    """What one customer owes in the whole shop."""

    branches: dict[uuid.UUID, BranchDebt] = field(default_factory=dict)

    @property
    def debt(self) -> int:
        """Debt in all branches together."""
        return sum(branch.debt for branch in self.branches.values())

    @property
    def overpaid(self) -> int:
        """Extra money in all branches together."""
        return sum(branch.overpaid for branch in self.branches.values())

    def in_branch(self, branch_id: uuid.UUID) -> BranchDebt:
        """Debt in one branch. Empty if the customer has never bought there."""
        return self.branches.get(branch_id) or BranchDebt()

    def rating(self, reminder_days: int) -> str:
        """Payment habit. Instalment plans do not change it."""
        states = [branch.ordinary for branch in self.branches.values()]
        return rate_customer(states, today(), reminder_days)


def _credit_events(ctx: Context, customer_id: uuid.UUID | None):
    """Yield (time, customer, branch, plan, amount, due) for all credit records."""

    def rows(model, amount, due, plan):
        """Query for one kind of record with the same columns."""
        query = select(model.happened_at, model.customer_id, model.branch_id, plan, amount, due
                       ).where(model.account_id == ctx.account_id, model.is_deleted.is_(False))
        if customer_id:
            query = query.where(model.customer_id == customer_id)
        return query

    plan_of_sale = select(Plan.id).where(Plan.sale_id == Sale.id).scalar_subquery()
    # Money paid for a cancelled plan stays with the customer as an ordinary payment.
    plan_of_payment = select(Plan.id).where(Plan.id == Payment.plan_id,
                                            Plan.is_deleted.is_(False)).scalar_subquery()
    yield from ctx.db.execute(rows(Sale, Sale.credit, Sale.due_date, plan_of_sale)
                              .where(Sale.credit > 0))
    yield from ctx.db.execute(rows(Payment, -Payment.amount, None, plan_of_payment))
    yield from ctx.db.execute(rows(Return, -Return.off_debt, None, None)
                              .where(Return.off_debt > 0))


def load_debts(ctx: Context, customer_id: uuid.UUID | None = None
               ) -> dict[uuid.UUID, CustomerDebt]:
    """Debts of all customers, or of one. Customers without credit records are missing."""
    ctx.db.flush()
    ordinary = defaultdict(list)
    plan_paid: dict[uuid.UUID, int] = defaultdict(int)
    for time, customer, branch, plan, amount, due in _credit_events(ctx, customer_id):
        if plan is None:
            ordinary[customer, branch].append((time, Event(local_day(time), amount, due)))
        elif amount < 0:
            plan_paid[plan] -= amount

    debts: dict[uuid.UUID, CustomerDebt] = defaultdict(CustomerDebt)

    def branch_debt(customer, branch) -> BranchDebt:
        """Debt of a customer in one branch. Creates an empty one if needed."""
        return debts[customer].branches.setdefault(branch, BranchDebt())

    for (customer, branch), events in ordinary.items():
        # At the same moment the sale comes before the payment.
        events.sort(key=lambda pair: (pair[0], pair[1].amount < 0))
        branch_debt(customer, branch).ordinary = split_debt([event for _, event in events])

    plans = ctx.query(Plan)
    if customer_id:
        plans = plans.where(Plan.customer_id == customer_id)
    for plan in ctx.db.scalars(plans.order_by(Plan.created_at)):
        state = plan_state(plan.rows(), plan_paid[plan.id], today())
        branch_debt(plan.customer_id, plan.branch_id).plans.append(PlanDebt(plan, state))
    return dict(debts)


def customer_debt(ctx: Context, customer_id: uuid.UUID) -> CustomerDebt:
    """Debt of one customer."""
    return load_debts(ctx, customer_id).get(customer_id) or CustomerDebt()
