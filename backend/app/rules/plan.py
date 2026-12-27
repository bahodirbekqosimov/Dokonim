"""Instalment plan rules (no interest). Examples: contract/plan.json."""
import calendar
from dataclasses import dataclass
from datetime import date


@dataclass
class MonthState:
    """One month of a plan: what is due, what is paid and its status."""

    due: date
    amount: int
    paid: int
    status: str  # paid, late, today or waiting


@dataclass
class PlanState:
    """The whole plan after payments."""

    rows: list[MonthState]
    left: int
    late: int
    today: int
    overpaid: int


def add_months(day: date, months: int) -> date:
    """Same day some months later. Short months use their last day."""
    index = day.year * 12 + day.month - 1 + months
    year, month = index // 12, index % 12 + 1
    return date(year, month, min(day.day, calendar.monthrange(year, month)[1]))


def make_schedule(amount: int, months: int, first: date) -> list[tuple[date, int]]:
    """Split a sum into months, rounded up to 1000. The last month takes the rest."""
    # Dividing a minus number rounds down, so two minuses round the monthly part up.
    monthly = -(-amount // (months * 1000)) * 1000
    rows, left = [], amount
    for number in range(months):
        if left <= 0:
            break
        part = left if number == months - 1 else min(monthly, left)
        rows.append((add_months(first, number), part))
        left -= part
    return rows


def plan_state(rows: list[tuple[date, int]], paid: int, today: date) -> PlanState:
    """Fill the months with payments in order and find late ones."""
    money, months = paid, []
    for due, amount in rows:
        got = min(amount, money)
        money -= got
        if got >= amount:
            status = "paid"
        elif due < today:
            status = "late"
        else:
            status = "today" if due == today else "waiting"
        months.append(MonthState(due, amount, got, status))

    def unpaid(status: str) -> int:
        """Unpaid sum of all months with this status."""
        return sum(month.amount - month.paid for month in months if month.status == status)

    return PlanState(months, sum(month.amount - month.paid for month in months),
                     unpaid("late"), unpaid("today"), money)
