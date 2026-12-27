"""Work of the administrator: invite codes, subscription payments, forgotten owner PINs."""
import secrets
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import security
from app.core.clock import local_day, today
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Account, Admin, Customer, Invite, Sale, ShopPayment, User
from app.models.user import OWNER
from app.rules.plan import add_months
from app.rules.subscription import subscription
from app.services import lockout
from app.services.auth import close_sessions
from app.services.context import writing

# Letters and digits that are hard to confuse on paper.
CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def admin_login(db: Session, login: str, password: str, ip: str) -> str:
    """Check the password and return a token for 12 hours. Wrong tries are limited."""
    key = f"admin-{login}"
    attempt = lockout.start_attempt(key, ip)
    admin = db.scalar(select(Admin).where(Admin.login == login))
    password_ok = security.check_pin(password,
                                     admin.password_hash if admin else security.FAKE_HASH)
    if not (password_ok and admin and admin.is_active):
        left = lockout.attempt_failed(key, ip, attempt)
        raise AppError(401, "wrong_login", tries_left=left)
    lockout.attempt_passed(key)
    audit("admin.login", target=admin.id)
    return security.make_admin_token(admin.id)


def create_invite(db: Session, note: str) -> Invite:
    """Create a one-time code that opens a new shop."""
    invite = Invite(code="DK-" + "".join(secrets.choice(CODE_LETTERS) for _ in range(8)),
                    note=note)
    db.add(invite)
    db.commit()
    audit("invite.create")
    return invite


def list_invites(db: Session) -> list[Invite]:
    """The newest 100 codes."""
    return list(db.scalars(select(Invite).order_by(Invite.created_at.desc()).limit(100)))


def list_shops(db: Session) -> list[dict]:
    """All shops with their subscription. Shops that must pay soonest come first."""

    def newest(model, column) -> dict:
        """The latest moment for every shop: {shop id: moment}."""
        rows = db.execute(select(model, func.max(column)).group_by(model)).all()
        return {shop_id: moment for shop_id, moment in rows}

    owners = {user.account_id: user for user in db.scalars(
        select(User).where(User.role == OWNER, User.is_deleted.is_(False)))}
    paid = newest(ShopPayment.shop_id, ShopPayment.taken_at)
    sales = newest(Sale.account_id, Sale.updated_at)
    people = newest(Customer.account_id, Customer.updated_at)
    shops = []
    for shop in db.scalars(select(Account).order_by(Account.paid_until.asc().nulls_last(),
                                                    Account.created_at)):
        owner, last_paid = owners.get(shop.id), paid.get(shop.id)
        changes = [moment for moment in (sales.get(shop.id), people.get(shop.id)) if moment]
        shops.append({
            "id": shop.id, "name": shop.name, "created_at": shop.created_at,
            "owner_name": owner.name if owner else "", "owner_phone": owner.phone if owner else "",
            "last_backup_at": shop.last_backup_at, "last_change_at": max(changes, default=None),
            "subscription": subscription(shop.paid_until, today()),
            "last_payment": local_day(last_paid) if last_paid else None})
    return shops


def take_payment(db: Session, admin: Admin, shop_id: uuid.UUID, months: int, amount: int) -> None:
    """Remember that a shop paid and move the end of its subscription forward."""
    shop = db.get(Account, shop_id, with_for_update=True)
    if shop is None:
        raise AppError(404, "shop_not_found")
    # A shop that pays early keeps its remaining days. A late one starts from today.
    start = max(shop.paid_until or today(), today())
    shop.paid_until = add_months(start, months)
    db.add(ShopPayment(shop_id=shop.id, months=months, amount=amount, taken_by=admin.id))
    db.commit()
    audit("admin.paid", target=shop_id, admin=admin.id, months=months)


def set_owner_pin(db: Session, admin: Admin, shop_id: uuid.UUID, pin: str) -> None:
    """Give a new PIN to an owner who forgot it. All their phones are logged out."""
    owner = db.scalar(select(User).where(User.account_id == shop_id, User.role == OWNER,
                                         User.is_deleted.is_(False)))
    if owner is None:
        raise AppError(404, "shop_not_found")
    with writing(db, shop_id, None):
        owner.pin_hash = security.hash_pin(pin)
        close_sessions(db, owner.id)
    lockout.clear_phone(owner.phone)
    audit("admin.owner_pin", target=owner.id, admin=admin.id)
