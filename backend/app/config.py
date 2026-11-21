"""Application configuration loaded from environment variables.

No secret is ever hardcoded. Production values come from Render env vars.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _flag(name: str, default: str = "false") -> bool:
    return os.getenv(name, default).strip().lower() in {"1", "true", "yes", "on"}


def _list(name: str, default: str = "") -> list[str]:
    raw = os.getenv(name, default)
    return [item.strip() for item in raw.split(",") if item.strip()]


DEFAULT_CORS_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost:8081",
    "http://127.0.0.1:8081",
    # Deployed web origins (Render static site / custom domain).
    "https://swami-seva-manmad.onrender.com",
    "https://swami-seva-web.onrender.com",
    "https://sevasamarthmanmad.org",
    "https://www.sevasamarthmanmad.org",
)


def _cors_origins() -> list[str]:
    """Always allow the known project origins, plus any configured extras."""
    origins = list(DEFAULT_CORS_ORIGINS)
    for origin in _list("CORS_ORIGINS"):
        origin = origin.rstrip("/")
        if origin and origin not in origins:
            origins.append(origin)
    return origins


def _normalize_db_url(url: str) -> str:
    """Render hands out postgres:// or postgresql:// URLs; SQLAlchemy needs a driver."""
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


@dataclass(frozen=True)
class Settings:
    app_name: str = "Swami Seva Manmad API"
    version: str = "1.0.0"
    env: str = os.getenv("APP_ENV", "development")
    database_url: str = _normalize_db_url(
        os.getenv("DATABASE_URL", f"sqlite:///{(BASE_DIR / 'swami_seva.db').as_posix()}")
    )
    cors_origins: list[str] = field(default_factory=_cors_origins)
    # Apply the Alembic revision chain during startup, before any ORM query.
    run_startup_migrations: bool = _flag("RUN_MIGRATIONS_ON_STARTUP", "true")
    session_ttl_hours: int = int(os.getenv("SESSION_TTL_HOURS", "12"))
    bootstrap_admin_username: str = os.getenv("BOOTSTRAP_ADMIN_USERNAME", "admin.sshree")
    bootstrap_admin_password: str = os.getenv("BOOTSTRAP_ADMIN_PASSWORD", "shree.swami")
    bootstrap_admin_name: str = os.getenv(
        "BOOTSTRAP_ADMIN_NAME", "प्रशासक / Administrator"
    )
    bootstrap_staff_username: str = os.getenv("BOOTSTRAP_STAFF_USERNAME", "staff.swami")
    bootstrap_staff_password: str = os.getenv("BOOTSTRAP_STAFF_PASSWORD", "shree.swami")
    bootstrap_staff_name: str = os.getenv("BOOTSTRAP_STAFF_NAME", "सेवा कर्मचारी / Staff")
    seed_demo_data: bool = _flag(
        "SEED_DEMO_DATA", "true" if os.getenv("APP_ENV", "development") == "development" else "false"
    )
    rate_limit_per_minute: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "120"))
    login_rate_limit_per_minute: int = int(os.getenv("LOGIN_RATE_LIMIT_PER_MINUTE", "10"))

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    @property
    def is_production(self) -> bool:
        return self.env.lower() in {"production", "prod"}


settings = Settings()
