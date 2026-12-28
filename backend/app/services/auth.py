"""Opening a shop, logging in and closing sessions."""
import secrets
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import timedelta

from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import security
from app.core.clock import now, today
from app.core.errors import AppError
from app.core.logs import audit
from app.models import (Account, Branch, Invite, LoginSession, PinRequest, ShopSettings, User)
from app.models.shop import ACTIVE
from app.models.user import OWNER
from app.schemas.auth import LoginIn, SignupIn
from app.services import lockout
from app.services.context import Context, writing


def new_epoch() -> str:
    """Random mark of the shop's data version."""
    return secrets.token_hex(8)


def find_user_by_phone(db: Session, phone: str) -> User | None:
    """The current user with this phone number, in any shop."""
    return db.scalar(select(User).where(User.phone == phone, User.is_deleted.is_(False)))


def open_session(db: Session, user: User, device: str) -> tuple[LoginSession, str]:
    """Create a login session and return it with its refresh token."""
    session_id = uuid.uuid4()
    token, token_hash = security.new_refresh_token(session_id)
    row = LoginSession(id=session_id, user_id=user.id, token_hash=token_hash, device=device[:80],
                       expires_at=now() + timedelta(days=security.REFRESH_DAYS))
    db.add(row)
    return row, token


def tokens_answer(user: User, account: Account, session: LoginSession, refresh: str) -> dict:
    """Data the phone gets after signup or login."""
    return {"access_token": security.make_access_token(user.id, session.id),
            "refresh_token": refresh, "user": user, "account": account}


@contextmanager
def opening_shop(db: Session, *, name: str, owner_name: str, phone: str, pin: str,
                 trade_types: list[str], trial_days: int | None) -> Iterator[tuple[Account, User]]:
    """Add an empty shop with its owner, first branch and settings.

    What the block inside adds is saved together with the shop. Without `trial_days` the shop
    is free of charge.
    """
    if find_user_by_phone(db, phone):
        raise AppError(409, "phone_taken")
    paid_until = today() + timedelta(days=trial_days) if trial_days else None
    account = Account(id=uuid.uuid4(), name=name, epoch=new_epoch(), paid_until=paid_until)
    owner = User(id=uuid.uuid4(), account_id=account.id, phone=phone, name=owner_name,
                 role=OWNER, pin_hash=security.hash_pin(pin))
    db.add(account)
    db.flush()
    try:
        with writing(db, account.id, owner.id):
            db.add_all([
                owner,
                Branch(account_id=account.id, created_by=owner.id, name=name,
                       trade_types=trade_types),
                ShopSettings(account_id=account.id, created_by=owner.id),
            ])
            db.flush()
            yield account, owner
    except IntegrityError as error:
        raise AppError(409, "phone_taken") from error


def signup(db: Session, data: SignupIn, ip: str) -> dict:
    """Open a new shop with an invite code. The shop starts empty."""
    lockout.start_attempt(None, ip)
    # Locking the invite stops two people from using one code at the same time.
    invite = db.scalar(select(Invite).where(Invite.code == data.invite.upper())
                       .with_for_update())
    if invite is None or invite.used_at or invite.deleted_at:
        lockout.attempt_failed(None, ip, 0)
        raise AppError(403, "bad_invite")
    with opening_shop(db, name=data.shop_name, owner_name=data.owner_name, phone=data.phone,
                      pin=data.pin, trade_types=data.trade_types,
                      trial_days=invite.trial_days) as (account, owner):
        invite.used_at = now()
        invite.account_id = account.id
        session, refresh = open_session(db, owner, data.device)
    audit("shop.open", owner, account.id)
    return tokens_answer(owner, account, session, refresh)


def login(db: Session, data: LoginIn, ip: str) -> dict:
    """Check phone and PIN. Unknown phone and wrong PIN give the same answer."""
    attempt = lockout.start_attempt(data.phone, ip)
    user = find_user_by_phone(db, data.phone)
    pin_ok = security.check_pin(data.pin, user.pin_hash if user else security.FAKE_HASH)
    account = db.get(Account, user.account_id) if user else None
    if not (pin_ok and user and user.is_active):
        left = lockout.attempt_failed(data.phone, ip, attempt)
        raise AppError(401, "wrong_phone_or_pin", tries_left=left)
    lockout.attempt_passed(data.phone)
    if account.status != ACTIVE:
        raise AppError(403, "shop_disabled")
    if user.is_owner:
        close_pin_request(db, account.id)  # the owner has remembered the PIN
    session, refresh = open_session(db, user, data.device)
    db.commit()
    audit("login", user, session.id)
    return tokens_answer(user, account, session, refresh)


def ask_new_pin(db: Session, phone: str) -> None:
    """Remember that an owner forgot the PIN. The administrator calls them and gives a new one.

    Only owners get into the list: a seller gets a new PIN from the owner of the shop.
    """
    user = find_user_by_phone(db, phone)
    if user is None or not user.is_owner:
        return
    query = insert(PinRequest).values(account_id=user.account_id, asked_at=now())
    db.execute(query.on_conflict_do_update(index_elements=["account_id"],
                                           set_={"asked_at": query.excluded.asked_at}))
    db.commit()
    audit("pin.asked", user, user.id)


def close_pin_request(db: Session, account_id: uuid.UUID) -> None:
    """The owner has a PIN again. The caller commits."""
    db.execute(delete(PinRequest).where(PinRequest.account_id == account_id))


def load_session(db: Session, session_id: uuid.UUID) -> tuple[LoginSession, User]:
    """Return an open session and its user. Checked on every request."""
    found = db.execute(
        select(LoginSession, User, Account.status)
        .join(User, User.id == LoginSession.user_id)
        .join(Account, Account.id == User.account_id)
        .where(LoginSession.id == session_id)).one_or_none()
    if found is None:
        raise AppError(401, "login_again")
    session, user, status = found
    if session.closed_at or session.expires_at < now() or user.is_deleted or not user.is_active:
        raise AppError(401, "login_again")
    if status != ACTIVE:
        raise AppError(403, "shop_disabled")
    return session, user


def refresh(db: Session, token: str) -> str:
    """Give a new access token and extend the session by 90 days."""
    try:
        session_id = uuid.UUID(token.split(".")[0])
    except ValueError as error:
        raise AppError(401, "login_again") from error
    session, user = load_session(db, session_id)
    if not secrets.compare_digest(session.token_hash, security.hash_token(token)):
        raise AppError(401, "login_again")
    session.expires_at = now() + timedelta(days=security.REFRESH_DAYS)
    db.commit()
    return security.make_access_token(user.id, session.id)


def close_sessions(db: Session, user_id: uuid.UUID, keep: uuid.UUID | None = None) -> None:
    """Log a user out everywhere, except the session given in `keep`."""
    query = update(LoginSession).where(LoginSession.user_id == user_id,
                                       LoginSession.closed_at.is_(None))
    if keep:
        query = query.where(LoginSession.id != keep)
    db.execute(query.values(closed_at=now()))


def close_shop_sessions(db: Session, account_id: uuid.UUID) -> None:
    """Log out everybody of one shop."""
    people = select(User.id).where(User.account_id == account_id)
    db.execute(update(LoginSession).where(LoginSession.user_id.in_(people),
                                          LoginSession.closed_at.is_(None))
               .values(closed_at=now()).execution_options(synchronize_session=False))


def logout(ctx: Context) -> None:
    """Close the current session."""
    ctx.db.get(LoginSession, ctx.session_id).closed_at = now()
    ctx.db.commit()
    audit("logout", ctx.user, ctx.session_id)


def confirm_pin(ctx: Context, pin: str, ip: str) -> None:
    """Check the logged-in user's PIN again. Wrong tries lock it like at login."""
    attempt = lockout.start_attempt(ctx.user.phone, ip)
    if not security.check_pin(pin, ctx.user.pin_hash):
        left = lockout.attempt_failed(ctx.user.phone, ip, attempt)
        raise AppError(403, "wrong_pin", tries_left=left)
    lockout.attempt_passed(ctx.user.phone)


def change_pin(ctx: Context, old_pin: str, new_pin: str, ip: str) -> None:
    """Change the user's own PIN and log out the other phones."""
    confirm_pin(ctx, old_pin, ip)
    with ctx.write(even_if_unpaid=True):
        ctx.user.pin_hash = security.hash_pin(new_pin)
        close_sessions(ctx.db, ctx.user.id, keep=ctx.session_id)
    audit("pin.change", ctx.user, ctx.user.id)
