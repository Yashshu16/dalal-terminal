"""Automated online SQLite daily backups with retention rotation."""

from __future__ import annotations

import sqlite3
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.services.security import restrict_file_permissions


def backup_sqlite_db(src_path: str, backup_dir: str, prefix: str, retention_days: int = 7) -> dict[str, Any] | None:
    """Create a consistent online backup of a SQLite database and rotate old snapshots."""
    src = Path(src_path)
    if not src.exists():
        return None

    target_dir = Path(backup_dir)
    target_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    dst = target_dir / f"{prefix}_{stamp}.sqlite"

    with sqlite3.connect(str(src), timeout=5.0) as src_conn, sqlite3.connect(str(dst), timeout=5.0) as dst_conn:
        src_conn.backup(dst_conn)
    restrict_file_permissions(dst)

    cutoff = time.time() - max(1, retention_days) * 86400
    removed = 0
    for old in target_dir.glob(f"{prefix}_*.sqlite"):
        if old.stat().st_mtime < cutoff:
            old.unlink(missing_ok=True)
            removed += 1

    return {"file": dst.name, "size_bytes": dst.stat().st_size, "pruned": removed}


def run_daily_backup_if_due(db_paths: list[tuple[str, str]], backup_dir: str, retention_days: int = 7) -> list[dict[str, Any]]:
    """Run backup automatically on startup if the newest snapshot is older than 24 hours."""
    target_dir = Path(backup_dir)
    target_dir.mkdir(parents=True, exist_ok=True)
    created: list[dict[str, Any]] = []
    now = time.time()

    for prefix, path in db_paths:
        existing = sorted(target_dir.glob(f"{prefix}_*.sqlite"), key=lambda p: p.stat().st_mtime, reverse=True)
        if existing and (now - existing[0].stat().st_mtime) < 86400:
            continue
        result = backup_sqlite_db(path, backup_dir, prefix=prefix, retention_days=retention_days)
        if result:
            created.append(result)
    return created


def list_backups(backup_dir: str) -> list[dict[str, Any]]:
    target_dir = Path(backup_dir)
    if not target_dir.exists():
        return []
    files = sorted(target_dir.glob("*.sqlite"), key=lambda p: p.stat().st_mtime, reverse=True)
    return [
        {
            "file": f.name,
            "size_bytes": f.stat().st_size,
            "created_at": datetime.fromtimestamp(f.stat().st_mtime, tz=timezone.utc).isoformat(),
        }
        for f in files[:30]
    ]
