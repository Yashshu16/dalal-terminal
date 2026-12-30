from __future__ import annotations

import asyncio
import logging
import random
import uuid
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse

from app.config import settings
from app.db.cache import SQLiteTTLCache
from app.db.users import UserStore
from app.routers import analytics, auth, funds_news, market, pro
from app.services.backup import run_daily_backup_if_due
from app.services.fii_dii import FiiDiiService
from app.services.macro import MacroService
from app.services.market_data import MarketDataService, get_market_session
from app.services.mutual_funds import MutualFundService
from app.services.news_rss import NewsService
from app.services.options_analytics import OptionsService
from app.services.providers import ProviderRegistry
from app.services.security import SlidingWindowRateLimiter, get_client_ip

logger = logging.getLogger("mintgrid")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    cache = SQLiteTTLCache(settings.cache_db_path)
    users = UserStore(settings.auth_db_path)
    app.state.cache = cache
    app.state.users = users
    app.state.rate_limiter = SlidingWindowRateLimiter()
    app.state.providers = ProviderRegistry()
    app.state.market = MarketDataService(cache)
    app.state.options = OptionsService(cache)
    app.state.fii_dii = FiiDiiService(cache)
    app.state.mf = MutualFundService(cache)
    app.state.news = NewsService(cache)
    app.state.macro = MacroService(cache)

    # Automatic daily online SQLite backup on startup (7-day retention)
    run_daily_backup_if_due(
        [("mintgrid", settings.auth_db_path), ("cache", settings.cache_db_path)],
        backup_dir=settings.backup_dir,
        retention_days=settings.backup_retention_days,
    )
    yield
    cache.purge_expired()


app = FastAPI(
    title="MintGrid API",
    description="Open-source Bloomberg-style Indian Market (NSE/BSE) analytics workstation backend.",
    version=settings.app_version,
    debug=settings.debug,
    docs_url="/docs" if settings.docs_enabled else None,
    redoc_url="/redoc" if settings.docs_enabled else None,
    openapi_url="/openapi.json" if settings.docs_enabled else None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.middleware("http")
async def security_and_rate_limit_middleware(request: Request, call_next):
    # Optional HTTPS enforcement for public deployments
    if settings.force_https:
        proto = request.headers.get("x-forwarded-proto", request.url.scheme)
        if proto != "https":
            https_url = request.url.replace(scheme="https")
            return RedirectResponse(url=str(https_url), status_code=307)

    # General per-IP rate limiting (anti-spam)
    path = request.url.path
    if not settings.docs_enabled and path in {"/docs", "/redoc", "/openapi.json"}:
        return JSONResponse(status_code=404, content={"detail": "Not found"})
    if path.startswith("/api/") and path != "/api/health" and hasattr(request.app.state, "rate_limiter"):
        ip = get_client_ip(request)
        allowed, retry_after = request.app.state.rate_limiter.check(
            f"api:{ip}", max_requests=settings.rate_limit_api_per_min, window_seconds=60
        )
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please slow down."},
                headers={"Retry-After": str(retry_after)},
            )

    response = await call_next(request)

    # Security response headers
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["X-XSS-Protection"] = "0"
    if settings.force_https or request.url.scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


@app.exception_handler(Exception)
async def safe_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Never expose raw stack traces, SQL errors, or filesystem paths to API clients."""
    req_id = uuid.uuid4().hex[:10]
    logger.exception("Unhandled error [%s] on %s %s", req_id, request.method, request.url.path, exc_info=exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error.", "request_id": req_id},
    )


app.include_router(auth.router)
app.include_router(market.router)
app.include_router(analytics.router)
app.include_router(funds_news.router)
app.include_router(pro.router)


@app.get("/")
def root() -> dict[str, str]:
    info = {
        "name": settings.app_name,
        "version": settings.app_version,
        "health": "/api/health",
    }
    if settings.docs_enabled:
        info["docs"] = "/docs"
    return info


@app.websocket("/ws/ticker")
async def ticker_stream(websocket: WebSocket) -> None:
    """Push periodic index + heavyweight ticker updates to the terminal top ribbon."""
    await websocket.accept()
    rng = random.Random()
    try:
        while True:
            indices, source = app.state.market.get_indices()
            session = get_market_session()
            ticks = []
            for idx in indices:
                base_p = float(idx["price"])
                prev = float(idx["prev_close"]) or base_p
                if session["status"] != "OPEN" or idx.get("data_source") == "snapshot":
                    jitter = rng.uniform(-0.0004, 0.0004)
                    price = round(base_p * (1 + jitter), 2)
                    chg = round(price - prev, 2)
                    chg_pct = round((chg / prev) * 100, 2) if prev > 0 else 0.0
                    simulated = True
                else:
                    price = base_p
                    chg = float(idx["change"])
                    chg_pct = float(idx["change_pct"])
                    simulated = False
                ticks.append(
                    {
                        "symbol": idx["symbol"],
                        "short_name": idx["short_name"],
                        "price": price,
                        "change": chg,
                        "change_pct": chg_pct,
                        "simulated_tick": simulated,
                    }
                )
            await websocket.send_json(
                {
                    "type": "ticker",
                    "session": session,
                    "data_source": source,
                    "items": ticks,
                }
            )
            await asyncio.sleep(3.5)
    except WebSocketDisconnect:
        return
    except Exception:
        return
