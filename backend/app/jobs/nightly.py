"""Night work: backups and cleaning of technical data. Run: python -m app.cli nightly"""
from datetime import timedelta

from sqlalchemy import delete

from app.core.clock import now
from app.core.db import SessionLocal
from app.models import LoginSession
from app.services.backup import backup_all


def clean_sessions() -> None:
    """Remove login sessions that ended more than 30 days ago. Shop data is not touched."""
    limit = now() - timedelta(days=30)
    with SessionLocal() as db:
        db.execute(delete(LoginSession).where(
            (LoginSession.expires_at < limit) | (LoginSession.closed_at < limit)))
        db.commit()


def run() -> int:
    """Do all night work. Returns the number of shops whose backup failed."""
    failed = backup_all()
    clean_sessions()
    return failed
