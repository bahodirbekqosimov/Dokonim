"""Reads all settings from the environment (.env in the project root)."""
from dataclasses import dataclass
from pathlib import Path
from zoneinfo import ZoneInfo

from environs import Env

PROJECT_ROOT = Path(__file__).resolve().parents[3]


@dataclass(frozen=True)
class Settings:
    """Values the application needs to run."""

    database_url: str
    redis_url: str
    pin_pepper: str
    jwt_secret: str
    backup_key: str
    backup_dir: Path
    backup_copy_dir: Path | None
    frontend_origins: list[str]
    timezone: ZoneInfo
    log_level: str
    log_dir: Path | None
    pin_iterations: int


def _folder(value: str) -> Path | None:
    """Turn a setting into an absolute path. Empty text means "not set"."""
    return PROJECT_ROOT / value if value else None


def load_settings() -> Settings:
    """Read the environment and stop with a clear error if a secret is too short."""
    env = Env()
    env.read_env(str(PROJECT_ROOT / ".env"), recurse=False)
    settings = Settings(
        database_url=env.str("DATABASE_URL"),
        redis_url=env.str("REDIS_URL"),
        pin_pepper=env.str("PIN_PEPPER"),
        jwt_secret=env.str("JWT_SECRET"),
        backup_key=env.str("BACKUP_KEY"),
        backup_dir=_folder(env.str("BACKUP_DIR", "backups")),
        backup_copy_dir=_folder(env.str("BACKUP_COPY_DIR", "")),
        frontend_origins=[origin.strip() for origin in env.list("FRONTEND_ORIGINS", [])
                          if origin.strip()],
        timezone=ZoneInfo(env.str("TIMEZONE", "Asia/Tashkent")),
        log_level=env.str("LOG_LEVEL", "INFO"),
        log_dir=_folder(env.str("LOG_DIR", "")),
        pin_iterations=env.int("PIN_ITERATIONS", 200_000),
    )
    for name in ("pin_pepper", "jwt_secret"):
        if len(getattr(settings, name)) < 32:
            raise RuntimeError(f"{name.upper()} must have at least 32 characters")
    return settings


settings = load_settings()
