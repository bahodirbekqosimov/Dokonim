"""Subscription rules. Data is never deleted: an unpaid shop becomes read-only."""
from dataclasses import dataclass
from datetime import date

WARN_DAYS = 3
GRACE_DAYS = 5


@dataclass(frozen=True)
class Subscription:
    """State: free, active, ending, grace or read_only.

    `days` is how many days are left, or how many have passed after the end.
    """

    state: str
    paid_until: date | None
    days: int


def subscription(paid_until: date | None, today: date) -> Subscription:
    """Find the state of a shop. No date means the shop uses the app for free."""
    if paid_until is None:
        return Subscription("free", None, 0)
    left = (paid_until - today).days
    if left < 0:
        return Subscription("grace" if -left <= GRACE_DAYS else "read_only", paid_until, -left)
    return Subscription("ending" if left <= WARN_DAYS else "active", paid_until, left)
