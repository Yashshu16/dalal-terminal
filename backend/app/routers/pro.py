from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field

from app.data.indian_universe import resolve_symbol
from app.services.ai_analyst import run_ai_query
from app.services.backtester import SUPPORTED_STRATEGIES, run_backtest
from app.services.dcf import compute_dcf, default_dcf_inputs
from app.services.security import require_admin_or_local

router = APIRouter(prefix="/api", tags=["pro-quant-byok"])


class ProviderSaveRequest(BaseModel):
    values: dict[str, str] = Field(default_factory=dict)
    enabled: bool = True
    set_active: bool = False


class ProviderActivateRequest(BaseModel):
    category: str = Field(..., pattern="^(market_data|ai_llm)$")
    provider_id: str = Field(..., min_length=1, max_length=40)


class DcfRequest(BaseModel):
    symbol: str = Field(default="RELIANCE", min_length=1, max_length=20, pattern=r"^[A-Za-z0-9&._-]+$")
    current_price: float = Field(..., gt=0, le=10_000_000)
    base_fcf_cr: float = Field(..., gt=0, le=100_000_000)
    shares_cr: float = Field(..., gt=0, le=10_000_000)
    net_debt_cr: float = Field(default=0.0, ge=-50_000_000, le=50_000_000)
    fcf_growth_pct: float = Field(..., ge=-20, le=60)
    wacc_pct: float = Field(..., ge=4, le=30)
    terminal_growth_pct: float = Field(..., ge=0, le=10)
    projection_years: int = Field(default=5, ge=3, le=10)


class BacktestRequest(BaseModel):
    symbol: str = Field(default="RELIANCE", min_length=1, max_length=20, pattern=r"^[A-Za-z0-9&._-]+$")
    strategy: str = Field(default="SMA_CROSS", min_length=1, max_length=24)
    range: str = Field(default="2Y", pattern="^(6M|1Y|2Y|5Y|6m|1y|2y|5y)$")
    initial_capital: float = Field(default=100000.0, gt=0, le=1_000_000_000)
    slippage_bps: float = Field(default=10.0, ge=0, le=200)


class AiQueryRequest(BaseModel):
    symbol: str = Field(default="NIFTY50", min_length=1, max_length=20, pattern=r"^[A-Za-z0-9&._-]+$")
    question: str = Field(default="Give me a concise executive summary.", max_length=600)


# --- BYO-API Provider Hub (locked to Admin or Loopback) ---

@router.get("/providers")
def list_providers(
    request: Request,
    _: dict[str, object] = Depends(require_admin_or_local),
) -> dict[str, object]:
    return request.app.state.providers.get_public_state()


@router.put("/providers/{provider_id}")
def save_provider(
    provider_id: str,
    body: ProviderSaveRequest,
    request: Request,
    _: dict[str, object] = Depends(require_admin_or_local),
) -> dict[str, object]:
    try:
        return request.app.state.providers.save_provider(
            provider_id=provider_id,
            values=body.values,
            enabled=body.enabled,
            set_active=body.set_active,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/providers/activate")
def activate_provider(
    body: ProviderActivateRequest,
    request: Request,
    _: dict[str, object] = Depends(require_admin_or_local),
) -> dict[str, object]:
    try:
        return request.app.state.providers.set_active_provider(body.category, body.provider_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/providers/{provider_id}/test")
def test_provider(
    provider_id: str,
    request: Request,
    _: dict[str, object] = Depends(require_admin_or_local),
) -> dict[str, object]:
    try:
        return request.app.state.providers.test_provider(provider_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/providers/{provider_id}")
def clear_provider(
    provider_id: str,
    request: Request,
    _: dict[str, object] = Depends(require_admin_or_local),
) -> dict[str, object]:
    try:
        return request.app.state.providers.clear_provider(provider_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# --- Macroeconomics ---

@router.get("/macro")
def india_macro(request: Request) -> dict[str, object]:
    return request.app.state.macro.get_india_macro()


# --- DCF Intrinsic Valuation ---

@router.get("/dcf/{symbol}/defaults")
def dcf_defaults(symbol: str, request: Request) -> dict[str, object]:
    resolved = resolve_symbol(symbol)
    quote = request.app.state.market.get_quote(resolved)
    return default_dcf_inputs(resolved, float(quote["price"]))


@router.post("/dcf/calc")
def dcf_calculate(body: DcfRequest) -> dict[str, object]:
    try:
        return compute_dcf(
            current_price=body.current_price,
            base_fcf_cr=body.base_fcf_cr,
            shares_cr=body.shares_cr,
            net_debt_cr=body.net_debt_cr,
            fcf_growth_pct=body.fcf_growth_pct,
            wacc_pct=body.wacc_pct,
            terminal_growth_pct=body.terminal_growth_pct,
            projection_years=body.projection_years,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# --- Strategy Backtester ---

@router.get("/backtest/strategies")
def backtest_strategies() -> dict[str, object]:
    return {"strategies": SUPPORTED_STRATEGIES}


@router.post("/backtest")
def backtest_run(body: BacktestRequest, request: Request) -> dict[str, object]:
    resolved = resolve_symbol(body.symbol)
    rkey = body.range.upper() if body.range.upper() in {"1Y", "2Y", "5Y", "6M"} else "2Y"
    hist = request.app.state.market.get_history(resolved, range_key=rkey)
    try:
        result = run_backtest(
            candles=hist["candles"],
            strategy=body.strategy,
            initial_capital=body.initial_capital,
            slippage_bps=body.slippage_bps,
        )
        return {
            **result,
            "symbol": resolved,
            "range": rkey,
            "data_source": hist["data_source"],
            "bars": len(hist["candles"]),
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# --- Multi-Stock Relative Comparison ---

@router.get("/compare")
def compare_symbols(
    request: Request,
    symbols: str = Query(default="RELIANCE,TCS,HDFCBANK,NIFTY50"),
    range: str = Query(default="1Y", pattern="^(3M|6M|1Y|2Y|5Y)$"),
) -> dict[str, object]:
    raw_list = [resolve_symbol(s) for s in symbols.split(",") if s.strip()][:4]
    if not raw_list:
        raw_list = ["RELIANCE", "NIFTY50"]

    series_out: list[dict[str, object]] = []
    fundamentals: list[dict[str, object]] = []

    for sym in raw_list:
        q = request.app.state.market.get_quote(sym)
        h = request.app.state.market.get_history(sym, range_key=range)
        candles = h["candles"]
        if not candles:
            continue
        base = float(candles[0]["close"]) or 1.0
        norm = [{"time": c["time"], "value": round((float(c["close"]) / base) * 100.0, 2)} for c in candles]
        total_ret = round(((float(candles[-1]["close"]) / base) - 1.0) * 100.0, 2)
        series_out.append({"symbol": sym, "total_return_pct": total_ret, "points": norm, "data_source": h["data_source"]})
        fundamentals.append(
            {
                "symbol": sym,
                "name": q.get("name", sym),
                "sector": q.get("sector", ""),
                "price": q.get("price", 0),
                "change_pct": q.get("change_pct", 0),
                "total_return_pct": total_ret,
                "pe_ratio": q.get("pe_ratio", 0),
                "pb_ratio": q.get("pb_ratio", 0),
                "roe_pct": q.get("roe_pct", 0),
                "div_yield_pct": q.get("div_yield_pct", 0),
                "beta": q.get("beta", 1.0),
                "market_cap_cr": q.get("market_cap_cr", 0),
            }
        )

    return {"range": range, "series": series_out, "fundamentals": fundamentals}


# --- Grounded AI / Quant Analyst ---

@router.post("/ai/analyze")
def ai_analyze(body: AiQueryRequest, request: Request) -> dict[str, object]:
    sym = resolve_symbol(body.symbol)
    quote = request.app.state.market.get_quote(sym)
    history = request.app.state.market.get_history(sym, range_key="6M")
    options = None
    if sym in {"NIFTY50", "NIFTY", "BANKNIFTY", "RELIANCE", "TCS", "HDFCBANK"}:
        options = request.app.state.options.get_option_chain("NIFTY" if sym == "NIFTY50" else sym)
    fii = request.app.state.fii_dii.get_flows()
    return run_ai_query(
        providers=request.app.state.providers,
        symbol=sym,
        question=body.question,
        quote=quote,
        history=history,
        options=options,
        fii=fii,
    )
