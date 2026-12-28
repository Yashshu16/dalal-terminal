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

    app_name: str = "DalalTerminal"
    app_version: str = "2.0.0"
    app_host: str = "127.0.0.1"
    app_port: int = 8000
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # auto = try live public endpoints with SQLite cache & deterministic snapshot fallback
    # live = force live requests (falls back only on hard errors)
    # demo = always return deterministic offline snapshot (zero network traffic, instant)
    data_mode: str = "auto"

    cache_db_path: str = str(Path(__file__).resolve().parent.parent / "data" / "cache.db")
    cache_ttl_quotes: int = 60
    cache_ttl_history: int = 900
    cache_ttl_fundamentals: int = 3600
    cache_ttl_news: int = 600
    cache_ttl_options: int = 180
    cache_ttl_fii_dii: int = 1800
    cache_ttl_mf: int = 3600

    # Optional BYO broker API credentials (unused unless a broker adapter is wired in)
    broker_provider: str = ""
    broker_api_key: str = ""
    broker_api_secret: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
