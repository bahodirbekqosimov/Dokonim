"""Backup files, restoring one shop, and starting over."""
import os
from datetime import timedelta
from pathlib import Path

import pytest

from app.core.clock import today
from tests.helpers import log_in, open_shop


def files(phone) -> list[Path]:
    """Find and return all encrypted backup files for this shop as a sorted list."""
    folder = Path(os.environ["BACKUP_DIR"]) / phone.tokens["account"]["id"]
    return sorted(folder.glob("*.enc"))


def lend(phone, customer, amount):
    """Record a new credit sale with one item to a customer."""
    phone.post("/sales", branch_id=phone.branch, customer_id=customer,
               lines=[{"name": "Mol", "price": amount}])


def restore(path):
    """Load and restore shop data from a backup file into the database."""
    from app.core.db import SessionLocal
    from app.services.backup import restore_shop
    with SessionLocal() as db:
        restore_shop(db, path)


@pytest.fixture
def saved(shop):
    """A shop with one debt of 5000 and a backup of that state."""
    from app.jobs import nightly
    ali = shop.post("/customers", name="Ali Valiyev")["id"]
    lend(shop, ali, 5000)
    assert nightly.run() == 0
    return shop, ali, files(shop)[0]


def test_file_is_encrypted_and_time_is_shown(saved):
    """Backups do not leak customer names and update the account backup time."""
    shop, _, path = saved
    assert b"Valiyev" not in path.read_bytes()
    assert shop.get("/me")["account"]["last_backup_at"] is not None


def test_restore_one_shop(client, saved):
    """Restoring one shop rolls back its state without touching other shops."""
    shop, ali, path = saved
    other = open_shop(client, "934445566")
    vali = other.post("/customers", name="Vali")["id"]
    lend(other, vali, 700)

    before = shop.get("/sync/pull")
    shop.put(f"/customers/{ali}", name="Wrong name")
    lend(shop, ali, 1000)
    late = shop.post("/customers", name="Made later")["id"]
    restore(path)

    card = shop.get(f"/customers/{ali}")
    assert (card["name"], card["debt"]) == ("Ali Valiyev", 5000)
    # The later record is hidden, not lost.
    assert shop.get(f"/customers/{late}")["is_deleted"] is True
    assert shop.get("/sync/pull", since=before["rev"], key=before["key"])["reset"] is True
    assert len(files(shop)) == 2
    assert other.get(f"/customers/{vali}")["debt"] == 700
    lend(shop, ali, 1)
    assert max(sale["number"] for sale in shop.get("/sync/pull")["rows"]["sales"]) == 3


def test_restore_to_empty_server(client, saved):
    """A backup can recreate shop data on a completely wiped server."""
    from sqlalchemy import text

    from app.core.db import engine
    shop, ali, path = saved
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE accounts CASCADE"))
    restore(path)
    again = log_in(client, "901112233", "4321")
    assert again.get(f"/customers/{ali}")["debt"] == 5000
    lend(again, ali, 1)
    assert max(sale["number"] for sale in again.get("/sync/pull")["rows"]["sales"]) == 2


def test_damaged_file_changes_nothing(saved):
    """A corrupted backup fails to load and leaves existing shop data untouched."""
    shop, ali, path = saved
    path.write_bytes(path.read_bytes()[:-20])
    with pytest.raises(Exception):
        restore(path)
    assert shop.get(f"/customers/{ali}")["debt"] == 5000


def test_old_files_are_removed(saved):
    """Nightly cleanup deletes backup files that are older than thirty days."""
    from app.jobs import nightly
    shop, _, path = saved
    for days in (30, 31):
        day = today() - timedelta(days=days)
        path.with_name(f"{day}.json.gz.enc").write_bytes(b"old")
    nightly.run()
    names = [file.name[:10] for file in files(shop)]
    assert names == [str(today() - timedelta(days=30)), str(today())]


def test_wipe(saved):
    """Wiping with a valid PIN clears shop data while keeping a backup to recover."""
    shop, ali, _ = saved
    shop.post("/shop/wipe", expect=403, pin="0000")
    shop.post("/shop/wipe", pin="4321")
    assert shop.get("/customers") == []
    assert len(shop.get("/me")["branches"]) == 1
    restore(files(shop)[-1])
    assert shop.get(f"/customers/{ali}")["debt"] == 5000
