"""Connects Alembic to the application's tables and settings."""
from alembic import context

from app.core.db import engine
from app.models import Base

if context.is_offline_mode():
    raise SystemExit("Offline migrations are not supported")

with engine.connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
