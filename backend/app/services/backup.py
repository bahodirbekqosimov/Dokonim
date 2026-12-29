"""Encrypted backup of one shop, and restoring it without touching other shops."""
import gzip
import json
import logging
import os
import uuid
from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path

from cryptography.fernet import Fernet
from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.clock import now, today
from app.core.config import settings
from app.core.db import SessionLocal
from app.core.logs import audit
from app.models import Account, Base, ShopRow, SyncReject, User
from app.models.shop import DELETED
from app.services.auth import new_epoch
from app.services.context import writing

KEEP_DAYS = 30
SUFFIX = ".json.gz.enc"
# A restore adds these rows only if they are missing: people keep their current PIN and
# rights, and refused offline records stay visible.
ONLY_ADD = {User, SyncReject}
log = logging.getLogger("app.backup")


def shop_models() -> list[type[ShopRow]]:
    """All shop tables, parents before children."""
    order = {table: number for number, table in enumerate(Base.metadata.sorted_tables)}
    models = [mapper.class_ for mapper in Base.registry.mappers
              if issubclass(mapper.class_, ShopRow)]
    return sorted(models, key=lambda model: order[model.__table__])


def _to_json(value):
    """Write dates, ids and decimals as text."""
    if isinstance(value, (date, uuid.UUID, Decimal)):
        return value.isoformat() if isinstance(value, date) else str(value)
    raise TypeError(type(value).__name__)


def _from_json(column, value):
    """Turn text back into the type of its column."""
    if value is None or isinstance(value, (list, dict, bool)):
        return value
    kind = column.type.python_type
    if kind in (datetime, date):
        return kind.fromisoformat(value)
    return kind(value)


def dump_shop(db: Session, account: Account) -> bytes:
    """Collect all rows of one shop into an encrypted file body."""
    db.flush()
    tables = {}
    for model in shop_models():
        table = model.__table__
        rows = db.execute(select(table).where(table.c.account_id == account.id)).mappings()
        tables[table.name] = [dict(row) for row in rows]
    body = {"account_id": account.id, "name": account.name, "made_at": now(), "tables": tables}
    packed = gzip.compress(json.dumps(body, default=_to_json).encode())
    return Fernet(settings.backup_key).encrypt(packed)


def read_backup(path: Path) -> dict:
    """Decrypt and read a backup file. A damaged file raises an error."""
    return json.loads(gzip.decompress(Fernet(settings.backup_key).decrypt(path.read_bytes())))


def _write_checked(path: Path, body: bytes, account_id: uuid.UUID) -> None:
    """Write a file, read it back, and only then give it its final name."""
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    draft = path.with_suffix(".tmp")
    draft.write_bytes(body)
    draft.chmod(0o600)
    if read_backup(draft)["account_id"] != str(account_id):
        raise RuntimeError("Backup check failed")
    os.replace(draft, path)


def save_backup(db: Session, account: Account, note: str = "") -> Path:
    """Save one shop to the backup folder and, if it is set, to the second folder."""
    name = today().isoformat()
    if note:
        # A file with a note must not replace the file of the night, so its name has the time.
        name = f"{now().astimezone(settings.timezone):%Y-%m-%d_%H%M%S_%f}_{note}"
    file = Path(str(account.id)) / f"{name}{SUFFIX}"
    body = dump_shop(db, account)
    for folder in filter(None, (settings.backup_dir, settings.backup_copy_dir)):
        _write_checked(folder / file, body, account.id)
    return settings.backup_dir / file


def _remove_old(account_id: uuid.UUID) -> None:
    """Remove files older than 30 days. Called only after a new good backup."""
    oldest = (today() - timedelta(days=KEEP_DAYS)).isoformat()
    for folder in filter(None, (settings.backup_dir, settings.backup_copy_dir)):
        for file in (folder / str(account_id)).glob(f"*{SUFFIX}"):
            if file.name[:10] < oldest:
                file.unlink()


def backup_all() -> int:
    """Back up every shop. One failed shop does not stop the others. Returns failures.

    A deleted shop does not change any more, so it is left out. Its last files stay: only a new
    backup removes old ones.
    """
    failed = 0
    with SessionLocal() as db:
        ids = list(db.scalars(select(Account.id).where(Account.status != DELETED)))
    for account_id in ids:
        try:
            with SessionLocal() as db:
                # All tables are read as they were at one moment.
                db.connection(execution_options={"isolation_level": "REPEATABLE READ"})
                save_backup(db, db.get(Account, account_id))
            with SessionLocal() as db, writing(db, account_id, None) as account:
                account.last_backup_at = now()
            _remove_old(account_id)
        except Exception:
            failed += 1
            log.exception("backup failed account=%s", account_id)
    log.info("backup finished shops=%d failed=%d", len(ids), failed)
    return failed


def _put_back(db: Session, model: type[ShopRow], rows: list[dict], account_id: uuid.UUID) -> None:
    """Write saved rows. Existing rows get their old content back."""
    table = model.__table__
    for row in rows:
        values = {name: _from_json(table.c[name], value) for name, value in row.items()
                  if name in table.c}
        if values["account_id"] != account_id:
            raise ValueError("The backup has a row of another shop")
        query = insert(table).values(values)
        if model in ONLY_ADD:
            query = query.on_conflict_do_nothing()
        else:
            query = query.on_conflict_do_update(
                index_elements=["id"],
                set_={column: value for column, value in values.items() if column != "id"},
                where=table.c.account_id == account_id)
        db.execute(query)


def restore_shop(db: Session, path: Path) -> uuid.UUID:
    """Return one shop to the saved state.

    The current state is saved first. Records made after the backup are marked as
    deleted, not removed. Phones download everything again because the epoch changes.
    """
    saved = read_backup(path)
    account_id = uuid.UUID(saved["account_id"])
    if db.get(Account, account_id) is None:
        db.add(Account(id=account_id, name=saved["name"], epoch=new_epoch()))
        db.flush()
    with writing(db, account_id, None) as account:
        save_backup(db, account, "before-restore")
        for model in shop_models():
            rows = saved["tables"].get(model.__tablename__, [])
            _put_back(db, model, rows, account_id)
            if model in ONLY_ADD:
                continue
            saved_ids = {uuid.UUID(row["id"]) for row in rows}
            db.expire_all()
            for row in db.scalars(select(model).where(model.account_id == account_id,
                                                      model.is_deleted.is_(False))):
                if row.id not in saved_ids:
                    row.mark_deleted(None)
            db.flush()
        _fix_counters(db, account)
        account.epoch = new_epoch()
    audit("shop.restore", target=account_id)
    return account_id


def _fix_counters(db: Session, account: Account) -> None:
    """Numbers must stay above every number already used (needed on an empty server)."""
    for table, column, counter in (("sales", "number", "last_sale_number"),
                                   ("stock_ins", "number", "last_stock_in_number"),
                                   ("plans", "substr(number, 3)::int", "last_plan_number")):
        used = db.scalar(text(f"SELECT coalesce(max({column}), 0) FROM {table} "
                              "WHERE account_id = :id"), {"id": account.id})
        setattr(account, counter, max(used, getattr(account, counter)))
    for model in shop_models():
        if "rev" in model.__table__.c:
            newest = db.scalar(select(model.rev).where(model.account_id == account.id)
                               .order_by(model.rev.desc()).limit(1))
            account.rev = max(account.rev, newest or 0)
