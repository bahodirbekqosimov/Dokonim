"""Who must pay today, who is late, and the numbers for the home screen."""
import uuid
from datetime import timedelta

from app.core.clock import today
from app.models import Customer
from app.services.context import Context
from app.services.ledger import BranchDebt, load_debts

ORDER = {"late": 0, "today": 1, "tomorrow": 2, "no_date": 3}


def _status(days_late: int) -> str | None:
    """Name for a due date: late, today, tomorrow, or None if it is far away."""
    if days_late > 0:
        return "late"
    return {0: "today", -1: "tomorrow"}.get(days_late)


def _ordinary_reminder(money: BranchDebt, reminder_days: int) -> dict | None:
    """The most urgent ordinary debt of a customer in one branch."""
    day, parts = today(), money.ordinary.open
    dated = [part.due for part in parts if part.due]
    if dated:
        late = (day - min(dated)).days
        if _status(late):
            return {"status": _status(late), "days": max(0, late), "due_date": min(dated),
                    "amount": sum(p.left for p in parts
                                  if p.due and p.due <= day + timedelta(days=1))}
    undated = [part for part in parts if not part.due
               and (day - part.day).days >= reminder_days]
    if undated:
        return {"status": "no_date", "days": (day - min(p.day for p in undated)).days,
                "due_date": None, "amount": sum(part.left for part in undated)}
    return None


def _plan_reminder(state) -> dict | None:
    """The first unpaid month of a plan, if its day has come."""
    month = next((m for m in state.rows if m.status != "paid"), None)
    late = (today() - month.due).days if month else -100
    if not _status(late):
        return None
    amount = state.late + state.today or month.amount - month.paid
    return {"status": _status(late), "days": max(0, late), "due_date": month.due,
            "amount": amount}


def list_reminders(ctx: Context, branch_id: uuid.UUID | None = None,
                   debts: dict | None = None) -> list[dict]:
    """Customers to remind: late first, then today, tomorrow and old debts without a date."""
    reminder_days = ctx.settings().reminder_days
    people = {c.id: c for c in ctx.db.scalars(ctx.query(Customer, with_deleted=True))}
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
    return sorted(result, key=lambda r: (ORDER[r["status"]], -r["days"], -r["amount"]))


def debt_summary(ctx: Context, branch_id: uuid.UUID | None = None) -> dict:
    """Total debt and counters for the home screen."""
    debts = load_debts(ctx)
    money = [d.in_branch(branch_id) if branch_id else d for d in debts.values()]
    reminders = list_reminders(ctx, branch_id, debts=debts)

    def people(status: str) -> int:
        return len({r["customer_id"] for r in reminders if r["status"] == status})

    return {"total": sum(m.debt for m in money), "debtors": sum(m.debt > 0 for m in money),
            "overpaid": sum(m.overpaid for m in money),
            "late": people("late"), "today": people("today")}

