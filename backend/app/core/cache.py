"""Redis connection. Used for PIN locks."""
import redis

from app.core.config import settings

cache = redis.Redis.from_url(settings.redis_url, decode_responses=True, socket_timeout=3)
