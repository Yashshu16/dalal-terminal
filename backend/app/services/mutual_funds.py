from __future__ import annotations

import math
import random
from datetime import date, timedelta
from typing import Any

import httpx

from app.config import settings
from app.data.indian_universe import POPULAR_MUTUAL_FUNDS
from app.db.cache import SQLiteTTLCache

MFAPI_BASE = "https://api.mfapi.in/mf"


def _compute_cagr(points: list[dict[str, Any]], years: int) -> float | None:
    if len(points) < 30:
        return None
    latest = points[-1]
    latest_date = date.fromisoformat(latest["time"])
    target_date = latest_date - timedelta(days=int(365.25 * years))
    candidate = None
    for p in points:
        pd_date = date.fromisoformat(p["time"])
        if pd_date >= target_date:
            candidate = p
            break
    if candidate is None or candidate["value"] <= 0 or latest["value"] <= 0:
        return None
    actual_years = (latest_date - date.fromisoformat(candidate["time"])).days / 365.25
    if actual_years < years * 0.75:
        return None
    return round(((latest["value"] / candidate["value"]) ** (1.0 / actual_years) - 1.0) * 100, 2)


def _snapshot_mf_history(scheme_code: int) -> dict[str, Any]:
    meta = next(
        (m for m in POPULAR_MUTUAL_FUNDS if m["scheme_code"] == scheme_code),
        {"scheme_code": scheme_code, "scheme_name": f"AMFI Scheme {scheme_code}", "category": "Equity"},
    )
    rng = random.Random(scheme_code)
    days = 760  # ~3 years
    today = date.today()
    nav = rng.uniform(52.0, 145.0)
    points: list[dict[str, Any]] = []
    start = today - timedelta(days=int(days * 1.4))
    cursor = start
    while len(points) < days and cursor <= today:
        if cursor.weekday() < 5:
            nav *= math.exp(0.00058 + rng.gauss(0, 0.0082))
            points.append({"time": cursor.isoformat(), "value": round(nav, 4)})
        cursor += timedelta(days=1)

    return {
        "scheme_code": meta["scheme_code"],
        "scheme_name": meta["scheme_name"],
        "fund_house": meta["scheme_name"].split()[0] + " Mutual Fund",
        "scheme_category": meta["category"],
        "latest_nav": points[-1]["value"],
        "latest_date": points[-1]["time"],
        "cagr_1y": _compute_cagr(points, 1),
        "cagr_3y": _compute_cagr(points, 3),
        "history": points[-500:],
        "data_source": "snapshot",
    }


class MutualFundService:
    def __init__(self, cache: SQLiteTTLCache) -> None:
        self.cache = cache

    def search(self, query: str) -> dict[str, Any]:
        q = query.strip()
        if not q:
            return {"results": POPULAR_MUTUAL_FUNDS, "data_source": "curated"}

        cache_key = f"mf:search:{q.lower()}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached[0]

        if settings.data_mode.lower() != "demo":
            try:
                with httpx.Client(timeout=4.0) as client:
                    resp = client.get(f"{MFAPI_BASE}/search", params={"q": q})
                    if resp.status_code == 200:
                        data = resp.json()
                        if isinstance(data, list) and data:
                            results = [
                                {
                                    "scheme_code": int(item["schemeCode"]),
                                    "scheme_name": str(item["schemeName"]),
                                    "category": "AMFI Scheme",
                                }
                                for item in data[:25]
                                if item.get("schemeCode") and item.get("schemeName")
                            ]
                            payload = {"results": results, "data_source": "live"}
                            self.cache.set(cache_key, payload, settings.cache_ttl_mf, source="live")
                            return payload
            except Exception:
                pass

        ql = q.lower()
        local = [m for m in POPULAR_MUTUAL_FUNDS if ql in m["scheme_name"].lower() or ql in m["category"].lower()]
        return {"results": local or POPULAR_MUTUAL_FUNDS[:4], "data_source": "snapshot"}

    def get_scheme(self, scheme_code: int) -> dict[str, Any]:
        cache_key = f"mf:scheme:{scheme_code}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached[0]

        if settings.data_mode.lower() != "demo":
            try:
                with httpx.Client(timeout=5.0) as client:
                    resp = client.get(f"{MFAPI_BASE}/{scheme_code}")
                    if resp.status_code == 200:
                        raw = resp.json()
                        meta = raw.get("meta") or {}
                        data_rows = raw.get("data") or []
                        parsed: list[dict[str, Any]] = []
                        for row in reversed(data_rows[:1250]):
                            # mfapi date format: DD-MM-YYYY
                            parts = str(row.get("date", "")).split("-")
                            if len(parts) == 3:
                                iso = f"{parts[2]}-{parts[1]}-{parts[0]}"
                                try:
                                    val = float(row["nav"])
                                    parsed.append({"time": iso, "value": round(val, 4)})
                                except (TypeError, ValueError):
                                    continue
                        if len(parsed) >= 5:
                            payload = {
                                "scheme_code": scheme_code,
                                "scheme_name": str(meta.get("scheme_name", f"Scheme {scheme_code}")),
                                "fund_house": str(meta.get("fund_house", "")),
                                "scheme_category": str(meta.get("scheme_category", "Mutual Fund")),
                                "latest_nav": parsed[-1]["value"],
                                "latest_date": parsed[-1]["time"],
                                "cagr_1y": _compute_cagr(parsed, 1),
                                "cagr_3y": _compute_cagr(parsed, 3),
                                "history": parsed[-500:],
                                "data_source": "live",
                            }
                            self.cache.set(cache_key, payload, settings.cache_ttl_mf, source="live")
                            return payload
            except Exception:
                pass

        snap = _snapshot_mf_history(scheme_code)
        self.cache.set(cache_key, snap, settings.cache_ttl_mf, source="snapshot")
        return snap
