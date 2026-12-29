"""Exchange between phones and the server: push offline records, pull changes."""
import json
import logging
import uuid
from datetime import timedelta

from pydantic import BaseModel, ValidationError
from sqlalchemy import Select, false, or_, select
from sqlalchemy.exc import OperationalError

from app.core.clock import now
from app.core.errors import AppError
from app.core.logs import audit
from app.models import (Account, Basket, Branch, CashCategory, CashRecord, Customer,
                        CustomerGroup, Payment, Plan, Return, Sale, ShopSettings, Supplier,
                        SupplierPayment, SyncReject, SyncRow, User)
from app.schemas.auth import BranchOut, SettingsOut, StaffOut, UserOut
from app.schemas.basket import BasketOut
from app.schemas.customer import CustomerOut, GroupOut
from app.schemas.money import CashOut, CategoryOut, SupplierOut, SupplierPaymentOut
from app.schemas.sale import PaymentOut, PlanOut
from app.schemas.sync import ActionIn
from app.services.context import Context
from app.services.sync_actions import run_action
from app.services.visible import WITH_COST, visible_schema

PAGE = 500
# Phones keep cash records of the last 3 months. This is which older ones they still need.
PHONE_DAYS = 92
SMALL_MONEY = {Sale: Sale.credit > 0, Return: Return.off_debt > 0, CashRecord: false()}
# Raise it when rows get a new field: then every phone downloads all its rows once more.
# 2 = rows say who deleted them.
ROWS_VERSION = 2
log = logging.getLogger("app.sync")


def _tables(ctx: Context) -> dict[str, tuple[type[SyncRow], type[BaseModel]]]:
    """Tables a phone receives, with the fields this user may see."""
    owner_only = {"supplier_payments": (SupplierPayment, SupplierPaymentOut)}
    return {
        **(owner_only if ctx.user.is_owner else {}),
        "suppliers": (Supplier, SupplierOut),
        "baskets": (Basket, BasketOut),
        "cash_categories": (CashCategory, CategoryOut),
        "cash_records": (CashRecord, CashOut),
        "settings": (ShopSettings, SettingsOut),
        "users": (User, StaffOut if ctx.user.is_owner else UserOut),
        "branches": (Branch, BranchOut),
        "customer_groups": (CustomerGroup, GroupOut),
        "customers": (Customer, CustomerOut),
        "plans": (Plan, PlanOut),
        "payments": (Payment, PaymentOut),
        **{model.__tablename__: (model, visible_schema(ctx, model)) for model in WITH_COST},
    }


def _changed(ctx: Context, model: type[SyncRow], since: int, newest: int) -> Select:
    """Query for changed rows of one table, with deleted ones."""
    query = ctx.query(model, with_deleted=True).where(model.rev > since, model.rev <= newest)
    if model is CashRecord and not ctx.user.is_owner:
        # A seller sees only the cash records they made.
        query = query.where(CashRecord.created_by == ctx.user.id)
    if model in SMALL_MONEY:
        # Old cash sales stay on the server, so a phone does not get full after some years.
        # Debts need all credit records, and a row changed lately is always sent.
        limit = now() - timedelta(days=PHONE_DAYS)
        query = query.where(or_(SMALL_MONEY[model], model.happened_at >= limit,
                                model.updated_at >= limit))
    return query.order_by(model.rev).limit(PAGE + 1)


def _data_key(ctx: Context, account: Account) -> str:
    """Mark of the data a phone holds. It changes after a restore, when rights change and when
    rows get a new field."""
    if ctx.user.is_owner:
        rights = "owner"
    elif ctx.user.can_see_cost:
        rights = "cost"
    else:
        rights = "seller"
    return f"{account.epoch}:{rights}:{ROWS_VERSION}"


def pull(ctx: Context, since: int, key: str) -> dict:
    """Rows changed after revision `since`, oldest change first."""
    account = ctx.db.scalars(select(Account).where(Account.id == ctx.account_id)
                             .execution_options(populate_existing=True)).one()
    # Rows saved while we read have a higher number. They wait for the next pull,
    # otherwise the phone could skip a row from a table we have already read.
    newest, current_key = account.rev, _data_key(ctx, account)
    reset = key != current_key
    since = 0 if reset else since
    tables, found = _tables(ctx), []
    for name, (model, _) in tables.items():
        rows = ctx.db.scalars(_changed(ctx, model, since, newest))
        found += [(row.rev, name, row) for row in rows]
    found.sort(key=lambda item: item[0])
    more, page = len(found) > PAGE, found[:PAGE]
    result: dict[str, list[dict]] = {}
    for _, name, row in page:
        fields = tables[name][1].model_validate(row).model_dump(mode="json")
        result.setdefault(name, []).append(fields)
    return {"key": current_key, "reset": reset, "more": more,
            "rev": page[-1][0] if more else newest, "rows": result}


def _error_code(error: Exception) -> str:
    """Short code of a problem, without any customer data."""
    if isinstance(error, AppError):
        return error.code
    if isinstance(error, ValidationError):
        return "bad_input"
    log.error("offline action failed", exc_info=error)
    return "server"


def _keep_reject(ctx: Context, item: ActionIn, error: str) -> None:
    """Save the refused action once, so a person can look at it."""
    known = ctx.db.scalar(ctx.query(SyncReject, with_deleted=True)
                          .where(SyncReject.op == item.op))
    if known is None:
        ctx.db.add(SyncReject(account_id=ctx.account_id, created_by=ctx.user.id, op=item.op,
                              action=item.action.replace("\0", ""), error=error,
                              data=json.dumps(item.data)))
        ctx.db.flush()


def _run_one(ctx: Context, item: ActionIn) -> dict:
    """Run one action. A failure undoes only this action."""
    try:
        with ctx.db.begin_nested():
            return {"op": item.op, "status": run_action(ctx, item.action, item.data)}
    except OperationalError:
        # The database has a problem, not the record. The phone will send everything again.
        raise
    except Exception as error:
        code = _error_code(error)
        _keep_reject(ctx, item, code)
        status = "stale" if code == "newer_edit_exists" else "rejected"
        return {"op": item.op, "status": status, "error": code}


def push(ctx: Context, actions: list[ActionIn]) -> dict:
    """Apply offline actions in the order they were made."""
    ctx.offline = True
    with ctx.write():
        results = [_run_one(ctx, item) for item in actions]
    bad = sum(result["status"] in ("stale", "rejected") for result in results)
    audit("sync.push", ctx.user, actions=len(actions), refused=bad)
    return {"results": results}


def list_rejects(ctx: Context) -> list[SyncReject]:
    """Refused actions nobody has looked at. A seller sees only their own."""
    query = ctx.query(SyncReject).where(SyncReject.resolved_at.is_(None))
    if not ctx.user.is_owner:
        query = query.where(SyncReject.created_by == ctx.user.id)
    return list(ctx.db.scalars(query.order_by(SyncReject.created_at)))


def resolve_reject(ctx: Context, reject_id: uuid.UUID) -> None:
    """Mark a refused action as checked. It stays in the database."""
    ctx.require_owner()
    with ctx.write():
        ctx.get(SyncReject, reject_id).resolved_at = now()
    audit("sync.resolve", ctx.user, reject_id)
