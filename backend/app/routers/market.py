from __future__ import annotations

from fastapi import APIRouter, Query, Request

from app.config import settings
from app.services.broker_stubs import SUPPORTED_BROKER_STUBS
from app.services.command_parser import get_command_suggestions, parse_command
from app.services.market_data import get_market_session

router = APIRouter(prefix="/api", tags=["market"])


@router.get("/health")
def health(request: Request) -> dict[str, object]:
    cache = request.app.state.cache
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.app_version,
        "data_mode": settings.data_mode,
        "session": get_market_session(),
        "cache": cache.stats(),
        "broker_stubs": SUPPORTED_BROKER_STUBS,
    }


@router.get("/overview")
def overview(request: Request) -> dict[str, object]:
    return request.app.state.market.get_overview()


@router.get("/indices")
def indices(request: Request) -> dict[str, object]:
    items, source = request.app.state.market.get_indices()
    return {"indices": items, "data_source": source, "session": get_market_session()}


@router.get("/quote/{symbol}")
def quote(symbol: str, request: Request) -> dict[str, object]:
    return request.app.state.market.get_quote(symbol)


@router.get("/history/{symbol}")
def history(
    symbol: str,
    request: Request,
    range: str = Query(default="6M", pattern="^(1D|1W|1M|3M|6M|1Y|2Y|5Y|1d|1w|1m|3m|6m|1y|2y|5y)$"),
) -> dict[str, object]:
    return request.app.state.market.get_history(symbol, range_key=range.upper())


@router.get("/heatmap")
def heatmap(request: Request) -> dict[str, object]:
    return request.app.state.market.get_heatmap()


@router.get("/screener")
def screener(
    request: Request,
    sector: str = Query(default=""),
    search: str = Query(default=""),
    max_pe: float | None = Query(default=None, ge=0),
    min_roe: float | None = Query(default=None),
    sort_by: str = Query(default="weight_pct"),
    order: str = Query(default="desc", pattern="^(asc|desc)$"),
) -> dict[str, object]:
    items: list[dict[str, object]] = list(request.app.state.market.get_all_stocks())
    sectors = sorted({str(i["sector"]) for i in items})

    if sector and sector.lower() != "all":
        items = [i for i in items if str(i["sector"]).lower() == sector.lower()]
    if search.strip():
        q = search.strip().lower()
        items = [i for i in items if q in str(i["symbol"]).lower() or q in str(i["name"]).lower()]
    if max_pe is not None:
        items = [i for i in items if float(i.get("pe_ratio") or 0) <= max_pe]
    if min_roe is not None:
        items = [i for i in items if float(i.get("roe_pct") or 0) >= min_roe]

    allowed_sort = {
        "symbol", "price", "change_pct", "market_cap_cr", "pe_ratio",
        "pb_ratio", "roe_pct", "div_yield_pct", "weight_pct", "rsi14", "from_52w_high_pct",
    }
    key = sort_by if sort_by in allowed_sort else "weight_pct"
    reverse = order == "desc"
    if key == "symbol":
        items.sort(key=lambda x: str(x.get(key, "")), reverse=reverse)
    else:
        items.sort(key=lambda x: float(x.get(key) or 0), reverse=reverse)

    return {"count": len(items), "sectors": ["All"] + sectors, "items": items}


@router.get("/command")
def command(q: str = Query(default="")) -> dict[str, object]:
    return parse_command(q).to_dict()


@router.get("/command/suggest")
def command_suggest(q: str = Query(default="")) -> dict[str, object]:
    return {"suggestions": get_command_suggestions(q)}
