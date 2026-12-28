from __future__ import annotations

import asyncio
import random
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db.cache import SQLiteTTLCache
from app.routers import analytics, funds_news, market, pro
from app.services.fii_dii import FiiDiiService
from app.services.macro import MacroService
from app.services.market_data import MarketDataService, get_market_session
from app.services.mutual_funds import MutualFundService
from app.services.news_rss import NewsService
from app.services.options_analytics import OptionsService
from app.services.providers import ProviderRegistry


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    cache = SQLiteTTLCache(settings.cache_db_path)
    app.state.cache = cache
    app.state.providers = ProviderRegistry()
    app.state.market = MarketDataService(cache)
    app.state.options = OptionsService(cache)
    app.state.fii_dii = FiiDiiService(cache)
    app.state.mf = MutualFundService(cache)
    app.state.news = NewsService(cache)
    app.state.macro = MacroService(cache)
    yield
    cache.purge_expired()


app = FastAPI(
    title="DalalTerminal API",
    description="Open-source Bloomberg-style Indian Market (NSE/BSE) analytics workstation backend.",
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(market.router)
app.include_router(analytics.router)
app.include_router(funds_news.router)
app.include_router(pro.router)


@app.get("/")
def root() -> dict[str, str]:
    return {
        "name": settings.app_name,
        "version": settings.app_version,
        "docs": "/docs",
        "health": "/api/health",
    }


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
                # Only apply subtle preview micro-tick when displaying offline/closed snapshot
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
