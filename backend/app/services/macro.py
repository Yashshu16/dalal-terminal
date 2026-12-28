"""India & Global Macroeconomics data service (free World Bank API + RBI reference snapshot)."""

from __future__ import annotations

from typing import Any

import httpx

from app.config import settings
from app.db.cache import SQLiteTTLCache

WORLD_BANK_BASE = "https://api.worldbank.org/v2/country/IND/indicator"

WB_INDICATORS: list[tuple[str, str, str]] = [
    ("NY.GDP.MKTP.KD.ZG", "gdp_growth", "GDP Growth (YoY %)"),
    ("FP.CPI.TOTL.ZG", "cpi_inflation", "CPI Inflation (YoY %)"),
    ("FI.RES.TOTL.CD", "fx_reserves_usd", "FX Reserves (USD Bn)"),
    ("SL.UEM.TOTL.ZS", "unemployment", "Unemployment Rate (%)"),
]

# Reference Indian monetary policy & bond snapshot (clearly labeled)
POLICY_RATES: list[dict[str, str]] = [
    {"label": "RBI Repo Rate", "value": "6.25%", "delta": "Policy Anchor", "group": "RBI"},
    {"label": "Standing Deposit (SDF)", "value": "6.00%", "delta": "Floor Rate", "group": "RBI"},
    {"label": "MSF / Bank Rate", "value": "6.50%", "delta": "Ceiling Rate", "group": "RBI"},
    {"label": "CRR", "value": "4.00%", "delta": "NDTL Reserve", "group": "RBI"},
    {"label": "SLR", "value": "18.00%", "delta": "Liquid Assets", "group": "RBI"},
    {"label": "India 10Y G-Sec Yield", "value": "6.72%", "delta": "Benchmark Bond", "group": "RATES"},
    {"label": "91-Day T-Bill Yield", "value": "6.45%", "delta": "Risk-Free Proxy", "group": "RATES"},
    {"label": "US 10Y Treasury Yield", "value": "4.28%", "delta": "Spread +244 bps", "group": "GLOBAL"},
]

FALLBACK_SERIES: dict[str, list[dict[str, Any]]] = {
    "gdp_growth": [
        {"year": "2019", "value": 3.87},
        {"year": "2020", "value": -5.78},
        {"year": "2021", "value": 9.69},
        {"year": "2022", "value": 6.99},
        {"year": "2023", "value": 8.15},
        {"year": "2024", "value": 6.50},
        {"year": "2025", "value": 6.40},
    ],
    "cpi_inflation": [
        {"year": "2019", "value": 3.73},
        {"year": "2020", "value": 6.62},
        {"year": "2021", "value": 5.13},
        {"year": "2022", "value": 6.70},
        {"year": "2023", "value": 5.65},
        {"year": "2024", "value": 4.95},
        {"year": "2025", "value": 4.30},
    ],
    "fx_reserves_usd": [
        {"year": "2019", "value": 463.5},
        {"year": "2020", "value": 590.2},
        {"year": "2021", "value": 638.5},
        {"year": "2022", "value": 564.1},
        {"year": "2023", "value": 627.8},
        {"year": "2024", "value": 658.4},
        {"year": "2025", "value": 681.2},
    ],
    "unemployment": [
        {"year": "2019", "value": 5.27},
        {"year": "2020", "value": 7.86},
        {"year": "2021", "value": 6.38},
        {"year": "2022", "value": 4.82},
        {"year": "2023", "value": 4.17},
        {"year": "2024", "value": 4.20},
        {"year": "2025", "value": 4.10},
    ],
}

CALENDAR_EVENTS = [
    {"event": "RBI Monetary Policy Committee (MPC)", "country": "IND", "impact": "HIGH", "frequency": "Bi-monthly"},
    {"event": "India CPI Retail Inflation (MOSPI)", "country": "IND", "impact": "HIGH", "frequency": "Monthly (12th)"},
    {"event": "Index of Industrial Production (IIP)", "country": "IND", "impact": "MEDIUM", "frequency": "Monthly (12th)"},
    {"event": "India Quarterly GDP Release", "country": "IND", "impact": "HIGH", "frequency": "Quarterly"},
    {"event": "US FOMC Rate Decision", "country": "USA", "impact": "HIGH", "frequency": "8x / Year"},
    {"event": "Union Budget of India", "country": "IND", "impact": "HIGH", "frequency": "Annual (Feb 1)"},
    {"event": "Monthly F&O Expiry (NSE)", "country": "IND", "impact": "MEDIUM", "frequency": "Last Thursday"},
]


class MacroService:
    def __init__(self, cache: SQLiteTTLCache) -> None:
        self.cache = cache

    def get_india_macro(self) -> dict[str, Any]:
        cache_key = "macro:india:wb"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached[0]

        series: dict[str, dict[str, Any]] = {}
        live_hits = 0

        if settings.data_mode.lower() != "demo":
            with httpx.Client(timeout=4.5) as client:
                for code, key, label in WB_INDICATORS:
                    try:
                        resp = client.get(
                            f"{WORLD_BANK_BASE}/{code}",
                            params={"format": "json", "per_page": 10},
                        )
                        if resp.status_code == 200:
                            body = resp.json()
                            if isinstance(body, list) and len(body) > 1 and isinstance(body[1], list):
                                pts = []
                                for row in body[1]:
                                    if row.get("value") is not None and row.get("date"):
                                        val = float(row["value"])
                                        if key == "fx_reserves_usd":
                                            val = val / 1e9  # USD Billions
                                        pts.append({"year": str(row["date"]), "value": round(val, 2)})
                                pts.sort(key=lambda p: p["year"])
                                if len(pts) >= 3:
                                    series[key] = {"label": label, "points": pts[-8:], "data_source": "live"}
                                    live_hits += 1
                                    continue
                    except Exception:
                        pass
                    series[key] = {"label": label, "points": FALLBACK_SERIES[key], "data_source": "snapshot"}
        else:
            for _, key, label in WB_INDICATORS:
                series[key] = {"label": label, "points": FALLBACK_SERIES[key], "data_source": "snapshot"}

        source = "live" if live_hits == len(WB_INDICATORS) else ("hybrid" if live_hits > 0 else "snapshot")
        payload = {
            "country": "India (IND)",
            "source_provider": "World Bank Open Data API + RBI Reference Snapshot",
            "data_source": source,
            "policy_rates": POLICY_RATES,
            "series": series,
            "calendar": CALENDAR_EVENTS,
        }
        self.cache.set(cache_key, payload, 21600, source=source)
        return payload
