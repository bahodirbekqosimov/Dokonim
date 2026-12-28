"""PIN hashing and login tokens."""
import hashlib
import hmac
import secrets
import uuid
from datetime import timedelta

import jwt

from app.core.clock import now
from app.core.config import settings

ACCESS_MINUTES = 15
REFRESH_DAYS = 90
# Letters and digits that are hard to confuse on paper.
CLEAR_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def hash_pin(pin: str, salt: str | None = None, iterations: int | None = None) -> str:
    """Hash a PIN. The secret pepper makes a stolen database useless without the server key."""
    salt = salt or secrets.token_urlsafe(16)
    iterations = iterations or settings.pin_iterations
    peppered = hmac.digest(settings.pin_pepper.encode(), pin.encode(), "sha256")
    digest = hashlib.pbkdf2_hmac("sha256", peppered, salt.encode(), iterations)
    return f"{iterations}${salt}${digest.hex()}"


def check_pin(pin: str, stored: str) -> bool:
    """True if the PIN matches the stored hash."""
    iterations, salt, _ = stored.split("$")
    return hmac.compare_digest(hash_pin(pin, salt, int(iterations)), stored)


def random_letters(count: int) -> str:
    """Random letters and digits for codes that people read and type."""
    return "".join(secrets.choice(CLEAR_LETTERS) for _ in range(count))


def random_pin() -> str:
    """A new 4-digit PIN. Easy ones such as 0000 or 7717 are skipped."""
    pin = ""
    while len(set(pin)) < 3:
        pin = f"{secrets.randbelow(10_000):04d}"
    return pin


def random_password() -> str:
    """A new password for an administrator, for example "k7mf-2xqp-9rtd"."""
    return "-".join(random_letters(4).lower() for _ in range(3))


# Checked when the phone number is unknown, so both cases take the same time.
FAKE_HASH = hash_pin("none")


def new_refresh_token(session_id: uuid.UUID) -> tuple[str, str]:
    """Return a long-lived token for the phone and its hash for the database."""
    token = f"{session_id}.{secrets.token_urlsafe(32)}"
    return token, hash_token(token)


def hash_token(token: str) -> str:
    """Hash of a random token. A fast hash is enough because the token is long."""
    return hashlib.sha256(token.encode()).hexdigest()


def make_access_token(user_id: uuid.UUID, session_id: uuid.UUID) -> str:
    """Short-lived JWT sent with every request."""
    issued = now()
    claims = {"sub": str(user_id), "sid": str(session_id), "iat": issued,
              "exp": issued + timedelta(minutes=ACCESS_MINUTES)}
    return jwt.encode(claims, settings.jwt_secret, algorithm="HS256")


def password_mark(password_hash: str) -> str:
    """A short mark of a password. It changes with the password, so old tokens stop working."""
    return hash_token(password_hash)[:16]


def make_admin_token(admin_id: uuid.UUID, password_hash: str) -> str:
    """Token of the service administrator, valid for 12 hours."""
    claims = {"admin": str(admin_id), "mark": password_mark(password_hash),
              "exp": now() + timedelta(hours=12)}
    return jwt.encode(claims, settings.jwt_secret, algorithm="HS256")


def read_admin_token(token: str) -> tuple[uuid.UUID, str] | None:
    """Return the administrator's id and the password mark. A shop user's token has neither."""
    try:
        claims = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"],
                            options={"require": ["exp", "admin", "mark"]})
        return uuid.UUID(claims["admin"]), claims["mark"]
    except (jwt.InvalidTokenError, ValueError):
        return None


def read_access_token(token: str) -> uuid.UUID | None:
    """Return the session id from a valid JWT, otherwise None."""
    try:
        claims = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"],
                            options={"require": ["exp", "sid"]})
        return uuid.UUID(claims["sid"])
    except (jwt.InvalidTokenError, ValueError):
        return None
