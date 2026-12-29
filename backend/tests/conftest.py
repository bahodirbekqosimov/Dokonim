"""Test setup: a separate database that is built once and emptied before each test."""
import os
import tempfile

import psycopg
import pytest
from environs import Env
from psycopg import sql
from sqlalchemy import text
from sqlalchemy.engine import make_url

# Each parallel run can use its own database: TEST_NAME=a pytest ...
TEST_NAME = os.environ.get("TEST_NAME", "main")
REDIS_NUMBERS = {"main": 9, "a": 10, "b": 11, "c": 12, "d": 13}

env = Env()
env.read_env(os.path.join(os.path.dirname(__file__), "..", "..", ".env"), recurse=False)
MAIN_URL = make_url(env.str("DATABASE_URL"))
TEST_URL = MAIN_URL.set(database=f"{MAIN_URL.database}_test_{TEST_NAME}")
# These values must be set before the application is imported.
os.environ["DATABASE_URL"] = TEST_URL.render_as_string(hide_password=False)
os.environ["REDIS_URL"] = env.str("REDIS_URL").rsplit("/", 1)[0] + f"/{REDIS_NUMBERS[TEST_NAME]}"
os.environ["PIN_ITERATIONS"] = "1000"
os.environ["LOG_DIR"] = ""
os.environ["BACKUP_DIR"] = tempfile.mkdtemp(prefix="dokonim-test-")
os.environ["BACKUP_COPY_DIR"] = ""
os.environ["FRONTEND_ORIGINS"] = "https://website.test"


def _recreate_database() -> None:
    """Create an empty test database. Its name always ends with _test_..."""
    with psycopg.connect(host=MAIN_URL.host, port=MAIN_URL.port, user=MAIN_URL.username,
                         password=MAIN_URL.password, dbname="postgres", autocommit=True) as conn:
        name = sql.Identifier(TEST_URL.database)
        conn.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(name))
        conn.execute(sql.SQL("CREATE DATABASE {}").format(name))


@pytest.fixture(scope="session")
def app():
    """The application with a freshly migrated database."""
    _recreate_database()
    from alembic import command
    from alembic.config import Config
    command.upgrade(Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini")), "head")
    from app.main import app as application
    return application


@pytest.fixture
def client(app):
    """HTTP client with empty tables and no PIN locks."""
    from fastapi.testclient import TestClient

    from app.core.cache import cache
    from app.core.db import engine
    from app.models import Base
    names = ", ".join(table.name for table in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {names} CASCADE"))
    cache.flushdb()
    with TestClient(app, raise_server_exceptions=False) as test_client:
        yield test_client


@pytest.fixture
def shop(client):
    """A new shop with a logged-in owner."""
    from tests.helpers import open_shop
    return open_shop(client, "901112233")


@pytest.fixture
def admin(client):
    """The main administrator, logged in to the panel."""
    from app.cli import create_admin
    from tests.helpers import log_in_admin
    create_admin("boss", "long-test-password")
    return log_in_admin(client, "boss", "long-test-password")
