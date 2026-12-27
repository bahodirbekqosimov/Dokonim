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


def make_admin_token(admin_id: uuid.UUID) -> str:
    """Token of the service administrator, valid for 12 hours."""
    claims = {"admin": str(admin_id), "exp": now() + timedelta(hours=12)}
    return jwt.encode(claims, settings.jwt_secret, algorithm="HS256")


def read_admin_token(token: str) -> uuid.UUID | None:
    """Return the administrator's id. A shop user's token has no "admin" part."""
    try:
        claims = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"],
                            options={"require": ["exp", "admin"]})
        return uuid.UUID(claims["admin"])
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
