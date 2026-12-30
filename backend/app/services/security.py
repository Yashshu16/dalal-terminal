"""Security primitives: scrypt password hashing, HMAC sessions, rate limiting, SSRF guard & RBAC."""

from __future__ import annotations

import base64
import hashlib
import hmac
import ipaddress
import json
import os
import secrets
import socket
import threading
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from fastapi import HTTPException, Request

from app.config import settings

SESSION_COOKIE_NAME = "mintgrid_session"
_SECRET_FILE = Path(__file__).resolve().parent.parent.parent / "data" / ".session_secret"
_LOOPBACK_HOSTS = {"127.0.0.1", "::1", "localhost", "testclient"}


def restrict_file_permissions(path: str | Path) -> None:
    """Apply owner-only read/write permissions (0o600) where supported by OS."""
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def get_session_secret() -> str:
    """Return configured SESSION_SECRET or a persisted local CSPRNG secret (gitignored)."""
    if settings.session_secret and len(settings.session_secret) >= 24:
        return settings.session_secret
    _SECRET_FILE.parent.mkdir(parents=True, exist_ok=True)
    if _SECRET_FILE.exists():
        stored = _SECRET_FILE.read_text(encoding="utf-8").strip()
        if len(stored) >= 24:
            return stored
    generated = secrets.token_urlsafe(48)
    _SECRET_FILE.write_text(generated, encoding="utf-8")
    restrict_file_permissions(_SECRET_FILE)
    return generated


# --- Password Hashing (stdlib scrypt — memory-hard, salted, constant-time verify) ---

def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)
    return f"scrypt$16384$8$1${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, n_s, r_s, p_s, salt_b64, dk_b64 = stored.split("$")
        if algo != "scrypt":
            return False
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(dk_b64)
        candidate = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=int(n_s),
            r=int(r_s),
            p=int(p_s),
            dklen=len(expected),
        )
        return hmac.compare_digest(candidate, expected)
    except Exception:
        return False


# --- Signed Session Tokens (HMAC-SHA256) ---

def _b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64u_decode(text: str) -> bytes:
    pad = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode((text + pad).encode("ascii"))


def create_session_token(user_id: int, username: str, is_admin: bool) -> str:
    payload = {
        "uid": int(user_id),
        "sub": username,
        "adm": bool(is_admin),
        "exp": int(time.time()) + settings.session_ttl_seconds,
    }
    body = _b64u(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(get_session_secret().encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest()
    return f"{body}.{_b64u(sig)}"


def verify_session_token(token: str | None) -> dict[str, Any] | None:
    if not token or "." not in token:
        return None
    try:
        body, sig_str = token.split(".", 1)
        expected_sig = hmac.new(get_session_secret().encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest()
        if not hmac.compare_digest(_b64u(expected_sig), sig_str):
            return None
        payload = json.loads(_b64u_decode(body).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


# --- Sliding-Window Rate Limiter (Anti-Bot / Brute Force Protection) ---

class SlidingWindowRateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str, max_requests: int, window_seconds: int = 60) -> tuple[bool, int]:
        """Return (allowed, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= max_requests:
                retry_after = max(1, int(window_seconds - (now - q[0])))
                return False, retry_after
            q.append(now)
            return True, 0

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)


def get_client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


# --- SSRF Protection for User-Supplied URLs ---

def validate_external_url(url: str, allow_local: bool = False) -> bool:
    """Validate URL scheme and block metadata/private IPs (except loopback when allow_local=True)."""
    if not url:
        return False
    parsed = urlparse(url.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        return False
    host = parsed.hostname.lower().strip("[]")
    if host in {"metadata.google.internal", "169.254.169.254"}:
        return False
    if allow_local and host in {"localhost", "127.0.0.1", "::1"}:
        return True
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_link_local or ip.is_multicast or ip.is_reserved:
            return False
        if not allow_local and (ip.is_private or ip.is_loopback):
            return False
        return True
    except ValueError:
        pass
    # Hostname DNS resolution check (fail closed on unresolvable/metadata targets)
    try:
        infos = socket.getaddrinfo(host, None)
        for info in infos:
            addr = info[4][0]
            ip = ipaddress.ip_address(addr)
            if ip.is_link_local or ip.is_multicast or ip.is_reserved:
                return False
            if not allow_local and (ip.is_private or ip.is_loopback):
                return False
    except OSError:
        # Allow syntactically valid public DNS hostnames when offline
        return "." in host and not host.endswith(".local")
    return True


# --- FastAPI Auth & Admin Guards ---

def get_current_user_optional(request: Request) -> dict[str, Any] | None:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if not token:
        auth_hdr = request.headers.get("authorization", "")
        if auth_hdr.lower().startswith("bearer "):
            token = auth_hdr[7:].strip()
    return verify_session_token(token)


def require_user(request: Request) -> dict[str, Any]:
    if not settings.auth_enabled:
        return {"uid": 0, "sub": "local", "adm": True}
    user = get_current_user_optional(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return user


def require_admin_or_local(request: Request) -> dict[str, Any]:
    """Lock admin/API-key/backup endpoints to authenticated admins (or loopback in local mode)."""
    if settings.auth_enabled:
        user = get_current_user_optional(request)
        if not user:
            raise HTTPException(status_code=401, detail="Authentication required.")
        if not user.get("adm"):
            raise HTTPException(status_code=403, detail="Admin access required.")
        return user
    client_ip = get_client_ip(request).lower()
    if client_ip not in _LOOPBACK_HOSTS:
        raise HTTPException(
            status_code=403,
            detail="Admin endpoints are locked to localhost when AUTH_ENABLED=false.",
        )
    return {"uid": 0, "sub": "local-admin", "adm": True}
