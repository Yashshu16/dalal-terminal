"""Parameterized SQLite user & per-user isolated portfolio store."""

from __future__ import annotations

import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

from app.services.security import hash_password, restrict_file_permissions, verify_password


class UserStore:
    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        self._lock = threading.Lock()
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._init_db()
        restrict_file_permissions(db_path)

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=5.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def _init_db(self) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    is_admin INTEGER NOT NULL DEFAULT 0,
                    created_at INTEGER NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS portfolios (
                    user_id INTEGER NOT NULL,
                    symbol TEXT NOT NULL,
                    qty REAL NOT NULL CHECK(qty > 0),
                    avg_price REAL NOT NULL CHECK(avg_price > 0),
                    updated_at INTEGER NOT NULL,
                    PRIMARY KEY (user_id, symbol),
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                )
                """
            )
            conn.commit()

    def count_users(self) -> int:
        with self._lock, self._connect() as conn:
            return int(conn.execute("SELECT COUNT(*) FROM users").fetchone()[0])

    def create_user(self, username: str, password: str) -> dict[str, Any]:
        clean_user = username.strip().lower()
        pw_hash = hash_password(password)
        now = int(time.time())
        with self._lock, self._connect() as conn:
            existing = conn.execute("SELECT id FROM users WHERE username = ?", (clean_user,)).fetchone()
            if existing is not None:
                raise ValueError("Username already exists.")
            # First account created becomes admin
            user_count = int(conn.execute("SELECT COUNT(*) FROM users").fetchone()[0])
            is_admin = 1 if user_count == 0 else 0
            cur = conn.execute(
                "INSERT INTO users (username, password_hash, is_admin, created_at) VALUES (?, ?, ?, ?)",
                (clean_user, pw_hash, is_admin, now),
            )
            conn.commit()
            return {"id": int(cur.lastrowid), "username": clean_user, "is_admin": bool(is_admin)}

    def authenticate(self, username: str, password: str) -> dict[str, Any] | None:
        clean_user = username.strip().lower()
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT id, username, password_hash, is_admin FROM users WHERE username = ?",
                (clean_user,),
            ).fetchone()
        if row is None:
            # Dummy scrypt check to equalize timing and prevent username enumeration
            verify_password(password, hash_password("timing-dummy-value"))
            return None
        if not verify_password(password, str(row["password_hash"])):
            return None
        return {"id": int(row["id"]), "username": str(row["username"]), "is_admin": bool(row["is_admin"])}

    def get_portfolio(self, user_id: int) -> list[dict[str, Any]]:
        """Always strictly isolated by authenticated user_id."""
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT symbol, qty, avg_price FROM portfolios WHERE user_id = ? ORDER BY symbol ASC",
                (int(user_id),),
            ).fetchall()
        return [{"symbol": str(r["symbol"]), "qty": float(r["qty"]), "avg_price": float(r["avg_price"])} for r in rows]

    def replace_portfolio(self, user_id: int, positions: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Atomically replace only the caller's own portfolio rows."""
        now = int(time.time())
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM portfolios WHERE user_id = ?", (int(user_id),))
            for pos in positions:
                conn.execute(
                    """
                    INSERT INTO portfolios (user_id, symbol, qty, avg_price, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (int(user_id), str(pos["symbol"]).upper(), float(pos["qty"]), float(pos["avg_price"]), now),
                )
            conn.commit()
        return self.get_portfolio(user_id)
