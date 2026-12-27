"""Debt rules without database access. Examples: contract/debt.json."""
from collections import deque
from dataclasses import dataclass, field
from datetime import date, timedelta

GRACE_DAYS = 7


@dataclass(frozen=True)
class Event:
    """One change of debt: positive = took on credit, negative = paid or returned."""

    day: date
    amount: int
    due: date | None = None


@dataclass
class DebtPart:
    """One credit sale and how much of it is still open."""

    day: date
    left: int
    due: date | None = None
    closed_on: date | None = None


@dataclass
class DebtState:
    """Result of putting all events in order."""

    open: list[DebtPart] = field(default_factory=list)
    closed: list[DebtPart] = field(default_factory=list)
    overpaid: int = 0

    @property
    def debt(self) -> int:
        """Sum that is not paid yet."""
        return sum(part.left for part in self.open)


def split_debt(events: list[Event]) -> DebtState:
    """Close the oldest debts first. Extra money waits for the next debt.

    Events must be sorted by time.
    """
    waiting: deque[DebtPart] = deque()
    state = DebtState()
    for event in events:
        if event.amount > 0:
            waiting.append(DebtPart(event.day, event.amount, event.due))
        else:
            state.overpaid -= event.amount
        while waiting and state.overpaid > 0:
            part = waiting[0]
            used = min(part.left, state.overpaid)
            part.left -= used
            state.overpaid -= used
            if part.left == 0:
                part.closed_on = event.day
                state.closed.append(waiting.popleft())
    state.open = list(waiting)
    return state


def pay_by(part: DebtPart, reminder_days: int) -> date:
    """The day when the debt should be paid. Without a due date: sale day + reminder days."""
    return part.due or part.day + timedelta(days=reminder_days)


def rate_customer(states: list[DebtState], today: date, reminder_days: int) -> str:
    """Return none, green, yellow or red. Shown only on the shop's own screens."""

    def is_late(part: DebtPart) -> bool:
        """True if this part was not paid in time."""
        last_day = pay_by(part, reminder_days) + timedelta(days=GRACE_DAYS)
        return (part.closed_on or today) > last_day

    closed = [part for state in states for part in state.closed]
    late_open = [part for state in states for part in state.open if is_late(part)]
    late = len(late_open) + sum(is_late(part) for part in closed)
    total = len(closed) + len(late_open)
    if total == 0:
        return "none"
    if late == 0:
        return "green"
    return "yellow" if late * 3 <= total else "red"
