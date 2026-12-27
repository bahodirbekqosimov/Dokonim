"""Who must pay today, who is late, and the numbers for the home screen."""
import uuid
from datetime import timedelta

from app.core.clock import today
from app.models import Customer
from app.rules.plan import PlanState
from app.services.context import Context
from app.services.ledger import BranchDebt, load_debts

ORDER = {"late": 0, "today": 1, "tomorrow": 2, "no_date": 3}


def _status(days_late: int) -> str | None:
    """Name for a due date: late, today, tomorrow, or None if it is far away."""
    if days_late > 0:
        return "late"
    if days_late == 0:
        return "today"
    if days_late == -1:
        return "tomorrow"
    return None


def _ordinary_reminder(money: BranchDebt, reminder_days: int) -> dict | None:
    """The most urgent ordinary debt of a customer in one branch."""
    day, parts = today(), money.ordinary.open
    dated = [part for part in parts if part.due]
    if dated:
        first_due = min(part.due for part in dated)
        days_late = (day - first_due).days
        status = _status(days_late)
        if status:
            tomorrow = day + timedelta(days=1)
            return {"status": status, "days": max(0, days_late), "due_date": first_due,
                    "amount": sum(part.left for part in dated if part.due <= tomorrow)}
    old = [part for part in parts if not part.due and (day - part.day).days >= reminder_days]
    if old:
        return {"status": "no_date", "days": (day - min(part.day for part in old)).days,
                "due_date": None, "amount": sum(part.left for part in old)}
    return None


def _plan_reminder(state: PlanState) -> dict | None:
    """The first unpaid month of a plan, if its day has come."""
    unpaid = [month for month in state.rows if month.status != "paid"]
    if not unpaid:
        return None
    month = unpaid[0]
    days_late = (today() - month.due).days
    status = _status(days_late)
    if status is None:
        return None
    # Late months are asked for together with today's month.
    amount = state.late + state.today
    if status == "tomorrow":
        amount = month.amount - month.paid
    return {"status": status, "days": max(0, days_late), "due_date": month.due,
            "amount": amount}


def list_reminders(ctx: Context, branch_id: uuid.UUID | None = None,
                   debts: dict | None = None) -> list[dict]:
    """Customers to remind: late first, then today, tomorrow and old debts without a date."""
    reminder_days = ctx.settings().reminder_days
    people = {customer.id: customer
              for customer in ctx.db.scalars(ctx.query(Customer, with_deleted=True))}
    all_debts = load_debts(ctx) if debts is None else debts
    result = []
    for customer_id, money in all_debts.items():
        customer = people[customer_id]
        for branch, debt in money.branches.items():
            if branch_id and branch != branch_id:
                continue
            found = [("debt", _ordinary_reminder(debt, reminder_days))]
            found += [("plan", _plan_reminder(plan.state)) for plan in debt.plans]
            result += [{"customer_id": customer.id, "name": customer.name,
                        "phone": customer.phone, "kind": kind,
                        "reminded_at": customer.reminded_at, **reminder}
                       for kind, reminder in found if reminder]
    return sorted(result, key=lambda row: (ORDER[row["status"]], -row["days"], -row["amount"]))


def debt_summary(ctx: Context, branch_id: uuid.UUID | None = None) -> dict:
    """Total debt and counters for the home screen."""
    debts = load_debts(ctx)
    money = [debt.in_branch(branch_id) if branch_id else debt for debt in debts.values()]
    reminders = list_reminders(ctx, branch_id, debts=debts)

    def people(status: str) -> int:
        """Number of customers with this kind of reminder."""
        return len({row["customer_id"] for row in reminders if row["status"] == status})

    return {"total": sum(debt.debt for debt in money),
            "debtors": len([debt for debt in money if debt.debt > 0]),
            "overpaid": sum(debt.overpaid for debt in money),
            "late": people("late"), "today": people("today")}

