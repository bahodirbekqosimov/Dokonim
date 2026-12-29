"""Shops as the administrator sees them: who, until when it is paid, and help for the owner.

Customers, debts and sums of sales are never shown here."""
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import security
from app.core.clock import now, today
from app.core.errors import AppError
from app.models import (Account, Admin, Branch, CashRecord, Customer, Item, LoginSession, Payment,
                        PinRequest, Sale, ShopPayment, User)
from app.models.shop import ACTIVE, BLOCKED, DELETED
from app.models.user import OWNER, SELLER
from app.rules.subscription import subscription
from app.schemas.admin import OpenShopIn, ShopEditIn
from app.services import lockout
from app.services.admin.log import write_log
from app.services.auth import (close_pin_request, close_sessions, close_shop_sessions,
                               find_user_by_phone, opening_shop)
from app.services.context import writing

# A new record in any of these tables means that somebody uses the shop.
USED_TABLES = (Sale, Payment, Customer, Item, CashRecord)


def find_shop(db: Session, shop_id: uuid.UUID, lock: bool = False,
              with_deleted: bool = False) -> Account:
    """The shop, or "not found". `lock` lets two administrators change it only one by one.

    A deleted shop can only be looked at or brought back, so nothing else finds it.
    """
    shop = db.get(Account, shop_id, with_for_update=lock, populate_existing=lock)
    if shop is None:
        raise AppError(404, "shop_not_found")
    if shop.status == DELETED and not with_deleted:
        raise AppError(409, "shop_deleted")
    return shop


def _find_owner(db: Session, shop_id: uuid.UUID) -> User:
    """The owner of the shop."""
    owner = db.scalar(select(User).where(User.account_id == shop_id, User.role == OWNER,
                                         User.is_deleted.is_(False)))
    if owner is None:
        raise AppError(404, "shop_not_found")
    return owner


def _by_shop(db: Session, shop_column, value, *conditions) -> dict:
    """One value for every shop: {shop id: value}."""
    query = select(shop_column, value).where(*conditions).group_by(shop_column)
    return {shop_id: found for shop_id, found in db.execute(query)}


def _last_changes(db: Session) -> dict:
    """The moment of the newest record of every shop."""
    newest = {}
    for table in USED_TABLES:
        for shop_id, moment in _by_shop(db, table.account_id, func.max(table.updated_at)).items():
            newest[shop_id] = max(moment, newest.get(shop_id, moment))
    return newest


def list_shops(db: Session) -> list[dict]:
    """All shops with their owners and subscriptions, the newest first, also deleted ones."""
    # An owner is deleted only together with the shop, so every shop has exactly one.
    owners = {user.account_id: user for user in db.scalars(select(User).where(User.role == OWNER))}
    paid = _by_shop(db, ShopPayment.shop_id, func.count(), ShopPayment.cancelled_at.is_(None),
                    ShopPayment.amount > 0)
    changed = _last_changes(db)
    asked = {row.account_id: row.asked_at for row in db.scalars(select(PinRequest))}
    return [{"id": shop.id, "name": shop.name, "created_at": shop.created_at,
             "owner_name": owners[shop.id].name if shop.id in owners else "",
             "owner_phone": owners[shop.id].phone if shop.id in owners else "",
             "last_backup_at": shop.last_backup_at, "last_change_at": changed.get(shop.id),
             "subscription": subscription(shop.paid_until, today()),
             "has_paid": shop.id in paid, "is_blocked": shop.status != ACTIVE,
             "deleted_at": owners[shop.id].deleted_at if shop.id in owners else None,
             "pin_asked_at": asked.get(shop.id)}
            for shop in db.scalars(select(Account).order_by(Account.created_at.desc()))]


def count_people(db: Session, shop_id: uuid.UUID) -> dict:
    """How many sellers, branches and logged-in phones a shop has."""
    of_shop = select(User.id).where(User.account_id == shop_id)

    def count(table, *conditions) -> int:
        """Number of rows."""
        return db.scalar(select(func.count()).select_from(table).where(*conditions))

    return {"sellers": count(User, User.account_id == shop_id, User.role == SELLER,
                             User.is_deleted.is_(False)),
            "branches": count(Branch, Branch.account_id == shop_id, Branch.is_deleted.is_(False)),
            "phones": count(LoginSession, LoginSession.user_id.in_(of_shop),
                            LoginSession.closed_at.is_(None), LoginSession.expires_at > now())}


def open_shop(db: Session, admin: Admin, data: OpenShopIn) -> dict:
    """Open a shop for an owner. The PIN is returned once: the database keeps only its hash."""
    pin = security.random_pin()
    with opening_shop(db, name=data.name, owner_name=data.owner_name, phone=data.phone, pin=pin,
                      trade_types=data.trade_types, trial_days=data.trial_days) as (shop, _):
        write_log(db, admin, "shop.open", shop.id, trial_days=data.trial_days)
    return {"id": shop.id, "pin": pin}


def edit_shop(db: Session, admin: Admin, shop_id: uuid.UUID, data: ShopEditIn) -> None:
    """Correct the shop: its name, the owner, or the end of the subscription. Only the sent
    fields change."""
    find_shop(db, shop_id)
    owner = _find_owner(db, shop_id)
    if data.owner_phone and data.owner_phone != owner.phone \
            and find_user_by_phone(db, data.owner_phone):
        raise AppError(409, "phone_taken")
    with writing(db, shop_id, None) as shop:
        if data.name:
            shop.name = data.name
        if data.owner_name:
            owner.name = data.owner_name
        if data.owner_phone:
            owner.phone = data.owner_phone
        # An empty date is also an answer: the shop is free of charge.
        if "paid_until" in data.model_fields_set:
            shop.paid_until = data.paid_until
        write_log(db, admin, "shop.edit", shop_id,
                  **data.model_dump(mode="json", exclude_unset=True))


def set_blocked(db: Session, admin: Admin, shop_id: uuid.UUID, is_blocked: bool) -> None:
    """Stop a shop or let it work again. Its records stay as they are."""
    shop = find_shop(db, shop_id, lock=True)
    shop.status = BLOCKED if is_blocked else ACTIVE
    write_log(db, admin, "shop.block" if is_blocked else "shop.unblock", shop_id)
    db.commit()


def new_owner_pin(db: Session, admin: Admin, shop_id: uuid.UUID) -> str:
    """Give the owner a new PIN when the old one is forgotten. Their phones are logged out."""
    find_shop(db, shop_id)
    owner = _find_owner(db, shop_id)
    pin = security.random_pin()
    with writing(db, shop_id, None):
        owner.pin_hash = security.hash_pin(pin)
        close_sessions(db, owner.id)
        close_pin_request(db, shop_id)
        write_log(db, admin, "shop.pin", shop_id)
    lockout.clear_phone(owner.phone)
    return pin


def refuse_pin_request(db: Session, admin: Admin, shop_id: uuid.UUID) -> None:
    """Remove a request that the owner did not make: anybody can type somebody's phone number."""
    find_shop(db, shop_id)
    close_pin_request(db, shop_id)
    write_log(db, admin, "shop.pin_refused", shop_id)
    db.commit()


def log_out_phones(db: Session, admin: Admin, shop_id: uuid.UUID) -> None:
    """Log out the owner and all sellers, for example when a phone was stolen."""
    find_shop(db, shop_id)
    close_shop_sessions(db, shop_id)
    write_log(db, admin, "shop.logout", shop_id)
    db.commit()
