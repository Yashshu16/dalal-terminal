"""Discounted Cash Flow (DCF) intrinsic valuation & 5x5 sensitivity matrix engine."""

from __future__ import annotations

from typing import Any

from app.data.indian_universe import STOCK_MAP, resolve_symbol


def compute_dcf(
    current_price: float,
    base_fcf_cr: float,
    shares_cr: float,
    net_debt_cr: float = 0.0,
    fcf_growth_pct: float = 12.0,
    wacc_pct: float = 11.5,
    terminal_growth_pct: float = 5.0,
    projection_years: int = 5,
) -> dict[str, Any]:
    """Compute intrinsic equity value per share and 5x5 WACC vs terminal growth sensitivity grid."""
    if wacc_pct <= terminal_growth_pct + 0.5:
        raise ValueError("WACC must exceed terminal growth rate by at least 0.5%.")
    if shares_cr <= 0 or base_fcf_cr <= 0 or current_price <= 0:
        raise ValueError("Price, base FCF, and diluted shares must be positive.")

    g = fcf_growth_pct / 100.0
    w = wacc_pct / 100.0
    tg = terminal_growth_pct / 100.0

    projections: list[dict[str, float]] = []
    fcf = base_fcf_cr
    pv_fcf_total = 0.0
    for yr in range(1, projection_years + 1):
        fcf = fcf * (1.0 + g)
        df = 1.0 / ((1.0 + w) ** yr)
        pv = fcf * df
        pv_fcf_total += pv
        projections.append(
            {
                "year": float(yr),
                "projected_fcf_cr": round(fcf, 2),
                "discount_factor": round(df, 4),
                "pv_fcf_cr": round(pv, 2),
            }
        )

    terminal_value = fcf * (1.0 + tg) / (w - tg)
    pv_terminal = terminal_value / ((1.0 + w) ** projection_years)
    enterprise_value = pv_fcf_total + pv_terminal
    equity_value = enterprise_value - net_debt_cr
    fair_value = equity_value / shares_cr
    upside_pct = ((fair_value - current_price) / current_price) * 100.0

    # 5x5 Sensitivity Grid: WACC (+/- 1.0%, 2.0%) vs Terminal Growth (+/- 0.5%, 1.0%)
    wacc_axis = [round(max(tg + 1.0, wacc_pct + d), 1) for d in (-2.0, -1.0, 0.0, 1.0, 2.0)]
    tg_axis = [round(max(1.0, terminal_growth_pct + d), 1) for d in (-1.0, -0.5, 0.0, 0.5, 1.0)]
    matrix: list[list[float]] = []

    for wa in wacc_axis:
        row: list[float] = []
        w_i = wa / 100.0
        for tga in tg_axis:
            tg_i = tga / 100.0
            if w_i <= tg_i + 0.005:
                row.append(0.0)
                continue
            pv_sum = 0.0
            cf = base_fcf_cr
            for yr in range(1, projection_years + 1):
                cf *= 1.0 + g
                pv_sum += cf / ((1.0 + w_i) ** yr)
            tv = cf * (1.0 + tg_i) / (w_i - tg_i)
            ev = pv_sum + tv / ((1.0 + w_i) ** projection_years)
            fv = (ev - net_debt_cr) / shares_cr
            row.append(round(fv, 1))
        matrix.append(row)

    verdict = "UNDERVALUED" if upside_pct >= 12.0 else ("OVERVALUED" if upside_pct <= -12.0 else "FAIRLY VALUED")

    return {
        "inputs": {
            "current_price": round(current_price, 2),
            "base_fcf_cr": round(base_fcf_cr, 2),
            "shares_cr": round(shares_cr, 2),
            "net_debt_cr": round(net_debt_cr, 2),
            "fcf_growth_pct": round(fcf_growth_pct, 2),
            "wacc_pct": round(wacc_pct, 2),
            "terminal_growth_pct": round(terminal_growth_pct, 2),
            "projection_years": projection_years,
        },
        "valuation": {
            "pv_fcf_cr": round(pv_fcf_total, 2),
            "terminal_value_cr": round(terminal_value, 2),
            "pv_terminal_cr": round(pv_terminal, 2),
            "terminal_share_pct": round((pv_terminal / max(enterprise_value, 1e-6)) * 100.0, 1),
            "enterprise_value_cr": round(enterprise_value, 2),
            "equity_value_cr": round(equity_value, 2),
            "fair_value": round(fair_value, 2),
            "upside_pct": round(upside_pct, 2),
            "verdict": verdict,
        },
        "projections": projections,
        "sensitivity": {"wacc_axis": wacc_axis, "tg_axis": tg_axis, "matrix": matrix},
    }


def default_dcf_inputs(symbol: str, current_price: float) -> dict[str, Any]:
    """Derive sensible starter DCF assumptions from universe reference metrics."""
    resolved = resolve_symbol(symbol)
    meta = STOCK_MAP.get(resolved)
    if meta:
        mcap = meta.market_cap_cr
        shares_cr = max(1.0, round(mcap / max(current_price, 1.0), 2))
        est_earnings = mcap / max(meta.pe_ratio, 8.0)
        # Approximate FCF conversion ~82% of net earnings for Indian large-caps
        base_fcf = round(max(100.0, est_earnings * 0.82), 1)
        growth = 14.0 if meta.sector in {"IT", "Pharma", "Consumer", "Telecom"} else (11.5 if meta.sector == "Banking" else 10.5)
        wacc = round(max(9.0, min(14.5, 6.8 + meta.beta * 5.2)), 1)
        net_debt = round(mcap * 0.05, 1) if meta.sector not in {"IT", "FMCG", "Pharma"} else round(-mcap * 0.03, 1)
        return {
            "symbol": resolved,
            "name": meta.name,
            "sector": meta.sector,
            "current_price": round(current_price, 2),
            "base_fcf_cr": base_fcf,
            "shares_cr": shares_cr,
            "net_debt_cr": net_debt,
            "fcf_growth_pct": growth,
            "wacc_pct": wacc,
            "terminal_growth_pct": 5.0,
        }

    return {
        "symbol": resolved,
        "name": f"{resolved} (NSE)",
        "sector": "Equity",
        "current_price": round(current_price, 2),
        "base_fcf_cr": 15000.0,
        "shares_cr": 300.0,
        "net_debt_cr": 0.0,
        "fcf_growth_pct": 12.0,
        "wacc_pct": 11.5,
        "terminal_growth_pct": 5.0,
    }
