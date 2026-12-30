from __future__ import annotations

import json
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any


from app.services.security import restrict_file_permissions

class SQLiteTTLCache:
    """Lightweight thread-safe SQLite key/value cache with per-entry TTL."""

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        self._lock = threading.Lock()
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._init_db()
        restrict_file_permissions(db_path)

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=5.0, check_same_thread=False)
        conn.execute("PRAGMA journal_mode=WAL;")
        return conn

    def _init_db(self) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS cache_entries (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    source TEXT NOT NULL DEFAULT 'live',
                    expires_at REAL NOT NULL,
                    updated_at REAL NOT NULL
                )
                """
            )
            conn.commit()

    def get(self, key: str, allow_stale: bool = False) -> tuple[Any, str, float] | None:
        """Return (payload, source, updated_at) or None if missing (or expired when allow_stale=False)."""
        now = time.time()
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT value, source, expires_at, updated_at FROM cache_entries WHERE key = ?",
                (key,),
            ).fetchone()
        if row is None:
            return None
        raw_value, source, expires_at, updated_at = row
        if not allow_stale and expires_at < now:
            return None
        try:
            payload = json.loads(raw_value)
        except json.JSONDecodeError:
            return None
        return payload, source, float(updated_at)

    def set(self, key: str, value: Any, ttl_seconds: int, source: str = "live") -> None:
        now = time.time()
        expires_at = now + max(1, ttl_seconds)
        serialized = json.dumps(value, default=str)
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO cache_entries (key, value, source, expires_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET
                    value = excluded.value,
                    source = excluded.source,
                    expires_at = excluded.expires_at,
                    updated_at = excluded.updated_at
                """,
                (key, serialized, source, expires_at, now),
            )
            conn.commit()

    def stats(self) -> dict[str, int]:
        now = time.time()
        with self._lock, self._connect() as conn:
            total = conn.execute("SELECT COUNT(*) FROM cache_entries").fetchone()[0]
            fresh = conn.execute(
                "SELECT COUNT(*) FROM cache_entries WHERE expires_at >= ?", (now,)
            ).fetchone()[0]
        return {"total_entries": int(total), "fresh_entries": int(fresh)}

    def purge_expired(self) -> int:
        now = time.time()
        with self._lock, self._connect() as conn:
            cur = conn.execute("DELETE FROM cache_entries WHERE expires_at < ?", (now,))
            conn.commit()
            return int(cur.rowcount or 0)
