"""Opening a shop, logging in and closing sessions."""
import secrets
import uuid
from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import security
from app.core.clock import now
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Account, Branch, Invite, LoginSession, ShopSettings, User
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


def signup(db: Session, data: SignupIn, ip: str) -> dict:
    """Open a new shop with an invite code. The shop starts empty."""
    lockout.start_attempt(None, ip)
    # Locking the invite stops two people from using one code at the same time.
    invite = db.scalar(select(Invite).where(Invite.code == data.invite.upper())
                       .with_for_update())
    if invite is None or invite.used_at is not None:
        lockout.attempt_failed(None, ip, 0)
        raise AppError(403, "bad_invite")
    if find_user_by_phone(db, data.phone):
        raise AppError(409, "phone_taken")

    account = Account(id=uuid.uuid4(), name=data.shop_name, epoch=new_epoch())
    owner = User(id=uuid.uuid4(), account_id=account.id, phone=data.phone, name=data.owner_name,
                 role=OWNER, pin_hash=security.hash_pin(data.pin))
    db.add(account)
    db.flush()
    try:
        with writing(db, account.id, owner.id):
            db.add_all([
                owner,
                Branch(account_id=account.id, created_by=owner.id, name=data.shop_name,
                       trade_types=data.trade_types),
                ShopSettings(account_id=account.id, created_by=owner.id),
            ])
            invite.used_at = now()
            invite.account_id = account.id
            db.flush()
            session, refresh = open_session(db, owner, data.device)
    except IntegrityError as error:
        raise AppError(409, "phone_taken") from error
    audit("shop.open", owner, account.id)
    return tokens_answer(owner, account, session, refresh)


def login(db: Session, data: LoginIn, ip: str) -> dict:
    """Check phone and PIN. Unknown phone and wrong PIN give the same answer."""
    attempt = lockout.start_attempt(data.phone, ip)
    user = find_user_by_phone(db, data.phone)
    pin_ok = security.check_pin(data.pin, user.pin_hash if user else security.FAKE_HASH)
    account = db.get(Account, user.account_id) if user else None
    if not (pin_ok and user and user.is_active and account.status == "active"):
        left = lockout.attempt_failed(data.phone, ip, attempt)
        raise AppError(401, "wrong_phone_or_pin", tries_left=left)
    lockout.attempt_passed(data.phone)
    session, refresh = open_session(db, user, data.device)
    db.commit()
    audit("login", user, session.id)
    return tokens_answer(user, account, session, refresh)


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
    if status != "active":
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
