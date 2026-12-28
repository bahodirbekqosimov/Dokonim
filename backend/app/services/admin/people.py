"""Administrators: login, their own password, and the helpers of a main administrator."""
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import security
from app.core.clock import now
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Admin
from app.services import lockout
from app.services.admin.log import write_log


def _lock_key(login: str) -> str:
    """Name of the counter of wrong passwords. It never looks like a phone number."""
    return f"admin-{login.lower()}"


def find_by_login(db: Session, login: str) -> Admin | None:
    """The administrator with this login. Phones like to write the first letter as a capital."""
    return db.scalar(select(Admin).where(func.lower(Admin.login) == login.lower()))


def admin_login(db: Session, login: str, password: str, ip: str) -> dict:
    """Check the password and return the person with a token for 12 hours. Wrong tries are limited."""
    key = _lock_key(login)
    attempt = lockout.start_attempt(key, ip)
    admin = find_by_login(db, login)
    password_ok = security.check_pin(password,
                                     admin.password_hash if admin else security.FAKE_HASH)
    if not (password_ok and admin and admin.is_active):
        left = lockout.attempt_failed(key, ip, attempt)
        raise AppError(401, "wrong_login", tries_left=left)
    lockout.attempt_passed(key)
    admin.last_login_at = now()
    db.commit()
    audit("admin.login", target=admin.id)
    return {"access_token": security.make_admin_token(admin.id, admin.password_hash),
            "admin": admin}


def change_password(db: Session, admin: Admin, old: str, new: str, ip: str) -> dict:
    """Change one's own password. All old tokens stop working, so a new one is returned."""
    key = _lock_key(admin.login)
    attempt = lockout.start_attempt(key, ip)
    if not security.check_pin(old, admin.password_hash):
        left = lockout.attempt_failed(key, ip, attempt)
        raise AppError(403, "wrong_password", tries_left=left)
    lockout.attempt_passed(key)
    admin.password_hash = security.hash_pin(new)
    write_log(db, admin, "password.change")
    db.commit()
    return {"access_token": security.make_admin_token(admin.id, admin.password_hash),
            "admin": admin}


def list_admins(db: Session) -> list[Admin]:
    """All administrators, the first one is the oldest."""
    return list(db.scalars(select(Admin).order_by(Admin.created_at)))


def add_helper(db: Session, main: Admin, login: str, name: str) -> dict:
    """Add an administrator who cannot change other administrators. The password is shown once."""
    if find_by_login(db, login):
        raise AppError(409, "login_taken")
    password = security.random_password()
    helper = Admin(id=uuid.uuid4(), login=login, name=name,
                   password_hash=security.hash_pin(password))
    db.add(helper)
    write_log(db, main, "admin.add", login=login)
    db.commit()
    return {"id": helper.id, "password": password}


def _get_other(db: Session, main: Admin, admin_id: uuid.UUID) -> Admin:
    """Another administrator. Nobody may close or reset themselves by mistake."""
    other = db.get(Admin, admin_id)
    if other is None:
        raise AppError(404, "admin_not_found")
    if other.id == main.id:
        raise AppError(409, "own_access")
    return other


def set_access(db: Session, main: Admin, admin_id: uuid.UUID, is_active: bool) -> None:
    """Close or open the access of another administrator. Their old work stays in the log."""
    other = _get_other(db, main, admin_id)
    other.is_active = is_active
    write_log(db, main, "admin.open" if is_active else "admin.close", login=other.login)
    db.commit()


def new_password(db: Session, main: Admin, admin_id: uuid.UUID) -> str:
    """Give another administrator a new password. It is returned once."""
    other = _get_other(db, main, admin_id)
    password = security.random_password()
    other.password_hash = security.hash_pin(password)
    write_log(db, main, "admin.password", login=other.login)
    db.commit()
    lockout.clear_phone(_lock_key(other.login))
    return password
