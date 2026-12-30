from __future__ import annotations

from fastapi import APIRouter, Query, Request
from pydantic import BaseModel, Field

from app.data.indian_universe import DEFAULT_PORTFOLIO
from app.services.options_analytics import black_scholes_greeks
from app.services.risk_engine import analyze_portfolio

router = APIRouter(prefix="/api", tags=["analytics"])


class PositionInput(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=20, pattern=r"^[A-Za-z0-9&._-]+$")
    qty: float = Field(..., gt=0, le=1_000_000)
    avg_price: float = Field(..., gt=0, le=10_000_000)


class PortfolioRequest(BaseModel):
    positions: list[PositionInput] = Field(..., max_length=100)


@router.get("/options/{symbol}")
def option_chain(symbol: str, request: Request) -> dict[str, object]:
    return request.app.state.options.get_option_chain(symbol)


@router.get("/options/greeks/calc")
def greeks_calc(
    spot: float = Query(..., gt=0),
    strike: float = Query(..., gt=0),
    days: int = Query(default=7, ge=1, le=3650),
    iv_pct: float = Query(default=14.0, gt=0.1, le=300.0),
    rate_pct: float = Query(default=6.8, ge=0.0, le=25.0),
    option_type: str = Query(default="CE", pattern="^(CE|PE|ce|pe)$"),
) -> dict[str, float]:
    return black_scholes_greeks(
        spot=spot,
        strike=strike,
        time_to_expiry_years=days / 365.0,
        risk_free_rate=rate_pct / 100.0,
        iv=iv_pct / 100.0,
        option_type=option_type.upper(),
    )


@router.get("/fii-dii")
def fii_dii(request: Request) -> dict[str, object]:
    return request.app.state.fii_dii.get_flows()


@router.get("/portfolio/default")
def portfolio_default(request: Request) -> dict[str, object]:
    return analyze_portfolio(DEFAULT_PORTFOLIO, request.app.state.market)


@router.post("/portfolio/analyze")
def portfolio_analyze(payload: PortfolioRequest, request: Request) -> dict[str, object]:
    raw_positions = [p.model_dump() for p in payload.positions]
    return analyze_portfolio(raw_positions, request.app.state.market)
