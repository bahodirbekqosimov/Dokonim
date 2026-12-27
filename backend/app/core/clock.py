"""Time helpers. The database stores UTC; days are counted in the shop's time zone."""
from datetime import date, datetime, time, timedelta, timezone

from app.core.config import settings


def now() -> datetime:
    """Current time in UTC."""
    return datetime.now(timezone.utc)


def safe_time(value: datetime | None) -> datetime:
    """Time sent by a phone. A missing or future time (wrong phone clock) becomes "now"."""
    current = now()
    if value is None:
        return current
    if value.tzinfo is None:
        value = value.replace(tzinfo=settings.timezone)
    return min(value, current)


def local_day(value: datetime) -> date:
    """Calendar day of a moment in the shop's time zone."""
    return value.astimezone(settings.timezone).date()


def today() -> date:
    """Today's date in the shop's time zone."""
    return local_day(now())


def day_start(day: date) -> datetime:
    """The moment when a local day begins."""
    return datetime.combine(day, time.min, settings.timezone)


def period(first: date, last: date) -> tuple[datetime, datetime]:
    """Start (included) and end (not included) of a range of local days."""
    return day_start(first), day_start(last + timedelta(days=1))
