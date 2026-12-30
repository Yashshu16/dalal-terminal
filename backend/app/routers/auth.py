"""Authentication, per-user portfolio isolation, and locked admin backup endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from app.config import settings
from app.services.backup import backup_sqlite_db, list_backups
from app.services.security import (
    SESSION_COOKIE_NAME,
    create_session_token,
    get_client_ip,
    get_current_user_optional,
    require_admin_or_local,
    require_user,
)

router = APIRouter(prefix="/api", tags=["auth-security"])


class AuthCredentials(BaseModel):
    username: str = Field(..., min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(..., min_length=8, max_length=128)


class PortfolioPositionInput(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=20, pattern=r"^[A-Za-z0-9&._-]+$")
    qty: float = Field(..., gt=0, le=1_000_000)
    avg_price: float = Field(..., gt=0, le=10_000_000)


class SavePortfolioRequest(BaseModel):
    positions: list[PortfolioPositionInput] = Field(default_factory=list, max_length=100)


def _set_session_cookie(response: Response, token: str, request: Request) -> None:
    is_https = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="strict",
        secure=is_https or settings.force_https,
        max_age=settings.session_ttl_seconds,
        path="/",
    )


@router.get("/auth/status")
def auth_status(request: Request) -> dict[str, object]:
    user = get_current_user_optional(request) if settings.auth_enabled else {"uid": 0, "sub": "local", "adm": True}
    return {
        "auth_enabled": settings.auth_enabled,
        "force_https": settings.force_https,
        "debug": settings.debug,
        "needs_setup": settings.auth_enabled and request.app.state.users.count_users() == 0,
        "user": {"id": user["uid"], "username": user["sub"], "is_admin": user["adm"]} if user else None,
    }


@router.post("/auth/register")
def register(body: AuthCredentials, request: Request, response: Response) -> dict[str, object]:
    ip = get_client_ip(request)
    allowed, retry_after = request.app.state.rate_limiter.check(
        f"register:{ip}", max_requests=settings.rate_limit_login_per_min, window_seconds=60
    )
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Too many attempts. Please wait before trying again.",
            headers={"Retry-After": str(retry_after)},
        )
    try:
        user = request.app.state.users.create_user(body.username, body.password)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    token = create_session_token(user["id"], user["username"], user["is_admin"])
    _set_session_cookie(response, token, request)
    return {"user": user, "message": "Account created."}


@router.post("/auth/login")
def login(body: AuthCredentials, request: Request, response: Response) -> dict[str, object]:
    ip = get_client_ip(request)
    allowed, retry_after = request.app.state.rate_limiter.check(
        f"login:{ip}", max_requests=settings.rate_limit_login_per_min, window_seconds=60
    )
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Too many login attempts. Please wait before retrying.",
            headers={"Retry-After": str(retry_after)},
        )

    user = request.app.state.users.authenticate(body.username, body.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    request.app.state.rate_limiter.reset(f"login:{ip}")
    token = create_session_token(user["id"], user["username"], user["is_admin"])
    _set_session_cookie(response, token, request)
    return {"user": user}


@router.post("/auth/logout")
def logout(response: Response) -> dict[str, str]:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {"message": "Signed out."}


@router.get("/auth/me/portfolio")
def my_portfolio(request: Request, user: dict[str, object] = Depends(require_user)) -> dict[str, object]:
    uid = int(user["uid"])
    if uid == 0:
        return {"user": user["sub"], "positions": []}
    return {"user": user["sub"], "positions": request.app.state.users.get_portfolio(uid)}


@router.put("/auth/me/portfolio")
def save_my_portfolio(
    body: SavePortfolioRequest,
    request: Request,
    user: dict[str, object] = Depends(require_user),
) -> dict[str, object]:
    uid = int(user["uid"])
    if uid == 0:
        raise HTTPException(status_code=400, detail="Enable AUTH_ENABLED=true for server-side per-user portfolios.")
    rows = request.app.state.users.replace_portfolio(uid, [p.model_dump() for p in body.positions])
    return {"user": user["sub"], "positions": rows}


@router.get("/admin/backups")
def admin_list_backups(_: dict[str, object] = Depends(require_admin_or_local)) -> dict[str, object]:
    return {"backups": list_backups(settings.backup_dir)}


@router.post("/admin/backup")
def admin_run_backup(_: dict[str, object] = Depends(require_admin_or_local)) -> dict[str, object]:
    created = []
    for prefix, path in (("mintgrid", settings.auth_db_path), ("cache", settings.cache_db_path)):
        res = backup_sqlite_db(path, settings.backup_dir, prefix=prefix, retention_days=settings.backup_retention_days)
        if res:
            created.append(res)
    return {"created": created, "backups": list_backups(settings.backup_dir)}
