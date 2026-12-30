from __future__ import annotations

import os
from pathlib import Path

from fastapi.testclient import TestClient

os.environ["DATA_MODE"] = "demo"

from app.config import settings
from app.main import app
from app.services.backup import backup_sqlite_db
from app.services.security import (
    SlidingWindowRateLimiter,
    hash_password,
    validate_external_url,
    verify_password,
)


def test_scrypt_password_hashing_unique_salts() -> None:
    h1 = hash_password("StrongPass!123")
    h2 = hash_password("StrongPass!123")
    assert h1.startswith("scrypt$")
    assert h1 != h2
    assert verify_password("StrongPass!123", h1) is True
    assert verify_password("WrongPass!123", h1) is False
    assert verify_password("StrongPass!123", "invalid$hash") is False


def test_ssrf_url_guard_blocks_metadata_and_private_ips() -> None:
    assert validate_external_url("file:///etc/passwd") is False
    assert validate_external_url("ftp://example.com") is False
    assert validate_external_url("http://169.254.169.254/latest/meta-data/") is False
    assert validate_external_url("http://metadata.google.internal/") is False
    assert validate_external_url("http://127.0.0.1:8000", allow_local=False) is False
    assert validate_external_url("http://10.0.0.5/api", allow_local=False) is False
    assert validate_external_url("http://127.0.0.1:11434", allow_local=True) is True
    assert validate_external_url("https://api.twelvedata.com/price") is True


def test_rate_limiter_enforces_429_threshold() -> None:
    rl = SlidingWindowRateLimiter()
    for _ in range(5):
        allowed, _ = rl.check("login:1.2.3.4", max_requests=5, window_seconds=60)
        assert allowed is True
    allowed, retry = rl.check("login:1.2.3.4", max_requests=5, window_seconds=60)
    assert allowed is False
    assert retry >= 1


def test_auth_isolation_rbac_and_login_rate_limit(tmp_path: Path) -> None:
    prev_auth = settings.auth_enabled
    prev_db = settings.auth_db_path
    prev_cache = settings.cache_db_path
    prev_bdir = settings.backup_dir
    prev_env = settings.app_env
    settings.auth_enabled = True
    settings.app_env = "production"
    settings.auth_db_path = str(tmp_path / "users.db")
    settings.cache_db_path = str(tmp_path / "cache.db")
    settings.backup_dir = str(tmp_path / "backups")

    try:
        with TestClient(app) as client:
            # Docs hidden in production mode
            assert client.get("/docs").status_code == 404

            # Security headers present
            health = client.get("/api/health")
            assert health.status_code == 200
            assert health.headers["X-Content-Type-Options"] == "nosniff"
            assert health.headers["X-Frame-Options"] == "DENY"

            # Unauthenticated access blocked on admin/provider routes
            assert client.get("/api/providers").status_code == 401
            assert client.post("/api/admin/backup").status_code == 401
            assert client.get("/api/auth/me/portfolio").status_code == 401

            # Weak password rejected by input validation
            assert client.post("/api/auth/register", json={"username": "ab", "password": "123"}).status_code == 422

            # First registered user becomes admin
            r1 = client.post("/api/auth/register", json={"username": "alice_admin", "password": "AlicePassword!9"})
            assert r1.status_code == 200
            assert r1.json()["user"]["is_admin"] is True

            # Alice saves her own portfolio
            save_a = client.put(
                "/api/auth/me/portfolio",
                json={"positions": [{"symbol": "RELIANCE", "qty": 10, "avg_price": 1200}]},
            )
            assert save_a.status_code == 200
            assert client.get("/api/providers").status_code == 200
            assert client.post("/api/admin/backup").status_code == 200

            # Bad symbol rejected
            bad_sym = client.put(
                "/api/auth/me/portfolio",
                json={"positions": [{"symbol": "DROP TABLE; --", "qty": 10, "avg_price": 100}]},
            )
            assert bad_sym.status_code == 422

            # Logout Alice, register Bob (non-admin)
            client.post("/api/auth/logout")
            r2 = client.post("/api/auth/register", json={"username": "bob_user", "password": "BobPassword!9"})
            assert r2.status_code == 200
            assert r2.json()["user"]["is_admin"] is False

            # Per-user data isolation: Bob cannot see Alice's holdings
            bob_port = client.get("/api/auth/me/portfolio")
            assert bob_port.status_code == 200
            assert bob_port.json()["positions"] == []

            # Non-admin Bob is locked out of admin / provider API-key routes
            assert client.get("/api/providers").status_code == 403
            assert client.post("/api/admin/backup").status_code == 403

            # Brute-force login protection triggers HTTP 429
            codes = [
                client.post("/api/auth/login", json={"username": "alice_admin", "password": "wrongpassword"}).status_code
                for _ in range(6)
            ]
            assert 429 in codes
    finally:
        settings.auth_enabled = prev_auth
        settings.auth_db_path = prev_db
        settings.cache_db_path = prev_cache
        settings.backup_dir = prev_bdir
        settings.app_env = prev_env


def test_sqlite_backup_creates_snapshot(tmp_path: Path) -> None:
    db_file = tmp_path / "sample.db"
    import sqlite3
    with sqlite3.connect(str(db_file)) as conn:
        conn.execute("CREATE TABLE t (k TEXT PRIMARY KEY)")
        conn.execute("INSERT INTO t VALUES ('ok')")
        conn.commit()
    res = backup_sqlite_db(str(db_file), str(tmp_path / "bkp"), prefix="sample", retention_days=7)
    assert res is not None
    assert (tmp_path / "bkp" / res["file"]).exists()
