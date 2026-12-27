"""Waits for the night and starts the night work. Run: python -m app.cli schedule"""
import logging
import time as clock
from datetime import datetime, time, timedelta

from app.core.config import settings
from app.jobs import nightly

START = time(2, 0)
log = logging.getLogger("app.scheduler")


def seconds_until_start(current: datetime) -> float:
    """Seconds until the next 02:00 in the shop's time zone."""
    start = datetime.combine(current.date(), START, current.tzinfo)
    if start <= current:
        start += timedelta(days=1)
    return (start - current).total_seconds()


def run_forever() -> None:
    """Do the night work every night. An error in one night does not stop the next one."""
    while True:
        wait = seconds_until_start(datetime.now(settings.timezone))
        log.info("next night work in %d minutes", wait // 60)
        clock.sleep(wait)
        try:
            nightly.run()
        except Exception:
            log.exception("night work failed")
