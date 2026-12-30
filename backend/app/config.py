from __future__ import annotations

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or optional .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "MintGrid"
    app_version: str = "2.1.0"
    app_env: str = "development"  # "development" (enables /docs) or "production" (hides /docs & errors)
    debug: bool = False  # Always False by default
    app_host: str = "127.0.0.1"
    app_port: int = 8000
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Security settings (safe defaults for local single-user PC AND hardened self-hosting)
    auth_enabled: bool = False  # Set True when hosting for multiple users / beyond localhost
    force_https: bool = False  # Set True behind TLS / public internet deployments
    session_secret: str = ""  # Optional env override; otherwise generated locally into gitignored file
    session_ttl_seconds: int = 86400  # 24 hours
    rate_limit_login_per_min: int = 5
    rate_limit_api_per_min: int = 180

    # auto = try live public endpoints with SQLite cache & deterministic snapshot fallback
    # live = force live requests (falls back only on hard errors)
    # demo = always return deterministic offline snapshot (zero network traffic, instant)
    data_mode: str = "auto"

    cache_db_path: str = str(Path(__file__).resolve().parent.parent / "data" / "cache.db")
    auth_db_path: str = str(Path(__file__).resolve().parent.parent / "data" / "mintgrid.db")
    backup_dir: str = str(Path(__file__).resolve().parent.parent / "data" / "backups")
    backup_retention_days: int = 7

    cache_ttl_quotes: int = 60
    cache_ttl_history: int = 900
    cache_ttl_fundamentals: int = 3600
    cache_ttl_news: int = 600
    cache_ttl_options: int = 180
    cache_ttl_fii_dii: int = 1800
    cache_ttl_mf: int = 3600

    # Optional BYO broker API credentials (unused unless configured locally)
    broker_provider: str = ""
    broker_api_key: str = ""
    broker_api_secret: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def docs_enabled(self) -> bool:
        return self.app_env.lower() != "production" or self.debug


settings = Settings()
