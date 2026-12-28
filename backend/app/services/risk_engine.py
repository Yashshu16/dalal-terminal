from __future__ import annotations

import math
from typing import Any

import numpy as np

from app.data.indian_universe import STOCK_MAP, resolve_symbol
from app.services.market_data import MarketDataService

TRADING_DAYS = 252
RISK_FREE_RATE = 0.068  # India ~6.8% annual risk-free benchmark


def compute_return_metrics(
    portfolio_returns: np.ndarray,
    benchmark_returns: np.ndarray,
    risk_free_rate: float = RISK_FREE_RATE,
) -> dict[str, float]:
    """Compute quantitative portfolio risk metrics from daily simple return series."""
    if len(portfolio_returns) < 5:
        return {
            "annualized_return_pct": 0.0,
            "annualized_vol_pct": 0.0,
            "sharpe_ratio": 0.0,
            "sortino_ratio": 0.0,
            "beta": 1.0,
            "max_drawdown_pct": 0.0,
            "var_95_daily_pct": 0.0,
        }

    mean_d = float(np.mean(portfolio_returns))
    std_d = float(np.std(portfolio_returns, ddof=1))
    ann_ret = mean_d * TRADING_DAYS
    ann_vol = std_d * math.sqrt(TRADING_DAYS)

    sharpe = (ann_ret - risk_free_rate) / ann_vol if ann_vol > 1e-8 else 0.0

    downside = portfolio_returns[portfolio_returns < 0]
    down_std = float(np.std(downside, ddof=1)) * math.sqrt(TRADING_DAYS) if len(downside) > 2 else ann_vol
    sortino = (ann_ret - risk_free_rate) / down_std if down_std > 1e-8 else 0.0

    n = min(len(portfolio_returns), len(benchmark_returns))
    if n >= 5:
        p = portfolio_returns[-n:]
        b = benchmark_returns[-n:]
        var_b = float(np.var(b, ddof=1))
        beta = float(np.cov(p, b, ddof=1)[0, 1] / var_b) if var_b > 1e-12 else 1.0
    else:
        beta = 1.0

    cum = np.cumprod(1.0 + portfolio_returns)
    peak = np.maximum.accumulate(cum)
    drawdowns = (cum / peak) - 1.0
    max_dd = float(np.min(drawdowns))

    var_95 = float(np.percentile(portfolio_returns, 5))

    return {
        "annualized_return_pct": round(ann_ret * 100, 2),
        "annualized_vol_pct": round(ann_vol * 100, 2),
        "sharpe_ratio": round(sharpe, 2),
        "sortino_ratio": round(sortino, 2),
        "beta": round(beta, 2),
        "max_drawdown_pct": round(max_dd * 100, 2),
        "var_95_daily_pct": round(var_95 * 100, 2),
    }


def analyze_portfolio(positions: list[dict[str, Any]], market: MarketDataService) -> dict[str, Any]:
    """Evaluate Indian equity holdings with P&L, sector exposure, risk metrics, and correlation matrix."""
    if not positions:
        return {"holdings": [], "summary": {}, "risk": {}, "sectors": [], "correlation": {"symbols": [], "matrix": []}}

    enriched_holdings: list[dict[str, Any]] = []
    returns_by_symbol: dict[str, np.ndarray] = {}
    sector_values: dict[str, float] = {}

    total_invested = 0.0
    total_value = 0.0
    total_day_pnl = 0.0

    for pos in positions:
        sym = resolve_symbol(str(pos.get("symbol", "")))
        qty = float(pos.get("qty", 0))
        avg_price = float(pos.get("avg_price", 0))
        if not sym or qty <= 0 or avg_price <= 0:
            continue

        quote = market.get_quote(sym)
        ltp = float(quote["price"])
        invested = qty * avg_price
        current_val = qty * ltp
        pnl = current_val - invested
        pnl_pct = (pnl / invested) * 100 if invested > 0 else 0.0
        day_pnl = qty * float(quote.get("change", 0))
        sector = str(quote.get("sector") or (STOCK_MAP[sym].sector if sym in STOCK_MAP else "Other"))

        total_invested += invested
        total_value += current_val
        total_day_pnl += day_pnl
        sector_values[sector] = sector_values.get(sector, 0.0) + current_val

        enriched_holdings.append(
            {
                "symbol": sym,
                "name": quote.get("name", sym),
                "sector": sector,
                "qty": qty,
                "avg_price": round(avg_price, 2),
                "ltp": round(ltp, 2),
                "invested": round(invested, 2),
                "current_value": round(current_val, 2),
                "pnl": round(pnl, 2),
                "pnl_pct": round(pnl_pct, 2),
                "day_pnl": round(day_pnl, 2),
                "day_chg_pct": round(float(quote.get("change_pct", 0)), 2),
            }
        )

        hist = market.get_history(sym, "1Y")
        closes = np.array([float(c["close"]) for c in hist["candles"]], dtype=float)
        if len(closes) > 10:
            returns_by_symbol[sym] = np.diff(closes) / closes[:-1]

    for h in enriched_holdings:
        h["weight_pct"] = round((h["current_value"] / max(total_value, 1e-6)) * 100, 2)

    bench_hist = market.get_history("NIFTY50", "1Y")
    b_closes = np.array([float(c["close"]) for c in bench_hist["candles"]], dtype=float)
    bench_rets = np.diff(b_closes) / b_closes[:-1] if len(b_closes) > 10 else np.array([])

    corr_symbols = [h["symbol"] for h in enriched_holdings if h["symbol"] in returns_by_symbol][:8]
    if corr_symbols:
        min_len = min(len(returns_by_symbol[s]) for s in corr_symbols)
        if len(bench_rets) >= 5:
            min_len = min(min_len, len(bench_rets))
        aligned = np.vstack([returns_by_symbol[s][-min_len:] for s in corr_symbols])
        weight_vec = np.array(
            [next(h["current_value"] for h in enriched_holdings if h["symbol"] == s) for s in corr_symbols],
            dtype=float,
        )
        weight_vec = weight_vec / max(weight_vec.sum(), 1e-6)
        port_rets = weight_vec @ aligned
        risk = compute_return_metrics(port_rets, bench_rets[-min_len:] if len(bench_rets) >= min_len else bench_rets)

        corr_raw = np.corrcoef(aligned) if len(corr_symbols) > 1 else np.array([[1.0]])
        corr_matrix = [[round(float(v), 2) for v in row] for row in corr_raw.tolist()]

        equity_curve = []
        val = 100.0
        for idx_i, r_val in enumerate(port_rets[-90:]):
            val *= 1.0 + float(r_val)
            equity_curve.append({"day": idx_i + 1, "portfolio": round(val, 2)})
        # Align NIFTY benchmark indexed to 100
        if len(bench_rets) >= 90:
            b_val = 100.0
            for idx_i, br in enumerate(bench_rets[-len(equity_curve):]):
                b_val *= 1.0 + float(br)
                equity_curve[idx_i]["nifty50"] = round(b_val, 2)
    else:
        risk = compute_return_metrics(np.array([]), np.array([]))
        corr_matrix = []
        equity_curve = []

    sectors = sorted(
        [
            {"sector": sec, "value": round(val, 2), "weight_pct": round((val / max(total_value, 1e-6)) * 100, 2)}
            for sec, val in sector_values.items()
        ],
        key=lambda x: x["value"],
        reverse=True,
    )

    total_pnl = total_value - total_invested
    return {
        "holdings": sorted(enriched_holdings, key=lambda x: x["current_value"], reverse=True),
        "summary": {
            "total_invested": round(total_invested, 2),
            "current_value": round(total_value, 2),
            "total_pnl": round(total_pnl, 2),
            "total_pnl_pct": round((total_pnl / max(total_invested, 1e-6)) * 100, 2),
            "day_pnl": round(total_day_pnl, 2),
            "var_95_inr": round(abs(risk["var_95_daily_pct"] / 100.0) * total_value, 2),
        },
        "risk": risk,
        "sectors": sectors,
        "equity_curve": equity_curve,
        "correlation": {"symbols": corr_symbols, "matrix": corr_matrix},
    }
