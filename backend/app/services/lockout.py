"""Protection against guessing PINs. Counters live in Redis. A phone number is locked after
5 wrong PINs: 15 minutes, then twice as long each time, at most 24 hours. An IP address is
locked after 30 wrong attempts in an hour."""
import math

import redis

from app.core.cache import cache
from app.core.errors import AppError
from app.core.logs import audit

PHONE_LIMIT = 5
IP_LIMIT = 30
IP_WINDOW = 3600
FIRST_LOCK = 15 * 60
LONGEST_LOCK = 24 * 3600
MEMORY = 7 * 24 * 3600


def _phone_key(phone: str) -> str:
    """Name of the counters of one phone number."""
    return f"phone:{phone}"


def _ip_key(ip: str) -> str:
    """Name of the counters of one internet address."""
    return f"ip:{ip}"


def _refuse_if_locked(key: str) -> None:
    """Stop with the remaining minutes if this key is locked."""
    seconds = cache.ttl(f"lock:{key}")
    if seconds > 0:
        raise AppError(429, "locked", wait_minutes=math.ceil(seconds / 60))


def _lock(key: str) -> None:
    """Lock a key. Every next lock is twice as long."""
    count = cache.incr(f"locks:{key}")
    cache.expire(f"locks:{key}", MEMORY)
    cache.set(f"lock:{key}", 1, ex=min(LONGEST_LOCK, FIRST_LOCK * 2 ** min(count - 1, 10)))
    cache.delete(f"fails:{key}")
    audit("login.locked", kind=key.split(":")[0])


def _count(key: str, seconds: int) -> int:
    """Add one attempt and return the total since the first one, for at most `seconds`."""
    total = cache.incr(f"fails:{key}")
    cache.expire(f"fails:{key}", seconds, nx=True)
    return total


def start_attempt(phone: str | None, ip: str) -> int:
    """Count the attempt BEFORE the PIN is checked and return its number.

    Counting first means many requests sent at once cannot get extra guesses.
    """
    try:
        _refuse_if_locked(_ip_key(ip))
        if phone is None:
            return 0
        _refuse_if_locked(_phone_key(phone))
        attempt = _count(_phone_key(phone), LONGEST_LOCK)
        if attempt > PHONE_LIMIT:
            _lock(_phone_key(phone))
            _refuse_if_locked(_phone_key(phone))
        return attempt
    except redis.RedisError as error:
        # Without Redis we cannot limit guesses, so nobody may log in.
        raise AppError(503, "try_later") from error


def attempt_failed(phone: str | None, ip: str, attempt: int) -> int:
    """Handle a wrong PIN or code. Returns how many tries are left for the phone."""
    # Many phones share one address of a mobile operator, so old mistakes must not add up.
    if _count(_ip_key(ip), IP_WINDOW) >= IP_LIMIT:
        _lock(_ip_key(ip))
    if phone is None:
        return 0
    if attempt >= PHONE_LIMIT:
        _lock(_phone_key(phone))
        _refuse_if_locked(_phone_key(phone))
    return PHONE_LIMIT - attempt


def attempt_passed(phone: str) -> None:
    """Forget old mistakes after a correct PIN."""
    clear_phone(phone)


def clear_phone(phone: str) -> None:
    """Remove the lock and counters of a phone number."""
    key = _phone_key(phone)
    cache.delete(f"fails:{key}", f"locks:{key}", f"lock:{key}")
