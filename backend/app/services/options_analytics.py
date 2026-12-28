from __future__ import annotations

import hashlib
import math
import random
from datetime import date, timedelta
from typing import Any

import httpx

from app.config import settings
from app.data.indian_universe import INDEX_MAP, STOCK_MAP, resolve_symbol
from app.db.cache import SQLiteTTLCache

NSE_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json,text/plain,*/*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://www.nseindia.com/option-chain",
}


def norm_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def norm_pdf(x: float) -> float:
    return math.exp(-0.5 * x * x) / math.sqrt(2.0 * math.pi)


def black_scholes_greeks(
    spot: float,
    strike: float,
    time_to_expiry_years: float,
    risk_free_rate: float,
    iv: float,
    option_type: str = "CE",
) -> dict[str, float]:
    """Compute European Black-Scholes-Merton price and Greeks (Delta, Gamma, Theta/day, Vega/1% IV)."""
    t = max(time_to_expiry_years, 1e-5)
    sigma = max(iv, 1e-4)
    s = max(spot, 1e-4)
    k = max(strike, 1e-4)
    r = risk_free_rate

    sqrt_t = math.sqrt(t)
    d1 = (math.log(s / k) + (r + 0.5 * sigma * sigma) * t) / (sigma * sqrt_t)
    d2 = d1 - sigma * sqrt_t

    pdf_d1 = norm_pdf(d1)
    disc_k = k * math.exp(-r * t)
    gamma = pdf_d1 / (s * sigma * sqrt_t)
    vega = (s * pdf_d1 * sqrt_t) / 100.0  # per 1% vol change

    if option_type.upper() == "CE":
        price = s * norm_cdf(d1) - disc_k * norm_cdf(d2)
        delta = norm_cdf(d1)
        theta = (-(s * pdf_d1 * sigma) / (2 * sqrt_t) - r * disc_k * norm_cdf(d2)) / 365.0
    else:
        price = disc_k * norm_cdf(-d2) - s * norm_cdf(-d1)
        delta = norm_cdf(d1) - 1.0
        theta = (-(s * pdf_d1 * sigma) / (2 * sqrt_t) + r * disc_k * norm_cdf(-d2)) / 365.0

    return {
        "price": round(max(0.05, price), 2),
        "delta": round(delta, 3),
        "gamma": round(gamma, 5),
        "theta": round(theta, 2),
        "vega": round(vega, 2),
    }


def compute_max_pain(rows: list[dict[str, Any]]) -> float:
    """Strike price minimizing total option buyer intrinsic payout at expiry."""
    if not rows:
        return 0.0
    strikes = [float(r["strike"]) for r in rows]
    best_strike = strikes[0]
    min_payout = float("inf")

    for settle in strikes:
        payout = 0.0
        for r in rows:
            k = float(r["strike"])
            ce_oi = float(r["ce"]["oi"])
            pe_oi = float(r["pe"]["oi"])
            if settle > k:
                payout += (settle - k) * ce_oi
            elif settle < k:
                payout += (k - settle) * pe_oi
        if payout < min_payout:
            min_payout = payout
            best_strike = settle
    return best_strike


def _next_thursday_expiry() -> tuple[str, int]:
    today = date.today()
    days_ahead = (3 - today.weekday()) % 7
    if days_ahead == 0:
        days_ahead = 7
    exp = today + timedelta(days=days_ahead)
    return exp.isoformat(), days_ahead


def _step_and_spot(symbol: str) -> tuple[str, float, int]:
    resolved = resolve_symbol(symbol)
    if resolved in {"NIFTY", "NIFTY50"}:
        return "NIFTY", INDEX_MAP["NIFTY50"].base_price, 50
    if resolved == "BANKNIFTY":
        return "BANKNIFTY", INDEX_MAP["BANKNIFTY"].base_price, 100
    if resolved in STOCK_MAP:
        spot = STOCK_MAP[resolved].base_price
        step = 100 if spot >= 5000 else (50 if spot >= 2000 else (20 if spot >= 800 else 10))
        return resolved, spot, step
    return "NIFTY", INDEX_MAP["NIFTY50"].base_price, 50


def _try_fetch_nse_chain(nse_sym: str) -> dict[str, Any] | None:
    is_index = nse_sym in {"NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY"}
    url = (
        f"https://www.nseindia.com/api/option-chain-indices?symbol={nse_sym}"
        if is_index
        else f"https://www.nseindia.com/api/option-chain-equities?symbol={nse_sym}"
    )
    try:
        with httpx.Client(headers=NSE_HEADERS, timeout=4.0, follow_redirects=True) as client:
            client.get("https://www.nseindia.com")
            resp = client.get(url)
            if resp.status_code != 200:
                return None
            return resp.json()
    except Exception:
        return None


def _build_snapshot_chain(nse_sym: str, spot: float, step: int, num_each_side: int = 10) -> dict[str, Any]:
    expiry_str, days_to_exp = _next_thursday_expiry()
    t_years = days_to_exp / 365.0
    r = 0.068  # India ~91D T-bill / RBI repo proxy
    atm = round(spot / step) * step

    digest = hashlib.sha256(f"opt:{nse_sym}:{expiry_str}".encode()).hexdigest()
    rng = random.Random(int(digest[:16], 16))
    base_iv = 0.138 if nse_sym == "NIFTY" else (0.165 if nse_sym == "BANKNIFTY" else 0.24)

    rows: list[dict[str, Any]] = []
    total_ce_oi = 0
    total_pe_oi = 0

    for offset in range(-num_each_side, num_each_side + 1):
        strike = float(atm + offset * step)
        moneyness = (strike - spot) / spot
        # Realistic volatility smile (higher IV for downside puts)
        smile_iv = base_iv + 0.45 * (moneyness ** 2) - 0.18 * moneyness
        ce_iv = max(0.08, min(0.65, smile_iv + rng.uniform(-0.006, 0.006)))
        pe_iv = max(0.08, min(0.65, smile_iv + 0.008 + rng.uniform(-0.006, 0.006)))

        ce_g = black_scholes_greeks(spot, strike, t_years, r, ce_iv, "CE")
        pe_g = black_scholes_greeks(spot, strike, t_years, r, pe_iv, "PE")

        # Concentrate OI at round strikes and near ATM
        proximity = math.exp(-((offset / 5.5) ** 2))
        round_boost = 1.65 if (strike % (step * 2) == 0) else 1.0
        ce_oi_bias = 1.25 if strike >= atm else 0.45
        pe_oi_bias = 1.32 if strike <= atm else 0.42

        ce_oi = int(65_000 * proximity * round_boost * ce_oi_bias * rng.uniform(0.7, 1.45))
        pe_oi = int(68_000 * proximity * round_boost * pe_oi_bias * rng.uniform(0.7, 1.45))
        ce_chg_oi = int(ce_oi * rng.uniform(-0.14, 0.28))
        pe_chg_oi = int(pe_oi * rng.uniform(-0.12, 0.30))
        ce_vol = int(ce_oi * rng.uniform(0.35, 1.6))
        pe_vol = int(pe_oi * rng.uniform(0.35, 1.6))

        total_ce_oi += ce_oi
        total_pe_oi += pe_oi

        rows.append(
            {
                "strike": strike,
                "is_atm": strike == atm,
                "ce": {
                    "oi": ce_oi,
                    "chg_oi": ce_chg_oi,
                    "volume": ce_vol,
                    "iv": round(ce_iv * 100, 2),
                    "ltp": ce_g["price"],
                    "delta": ce_g["delta"],
                    "gamma": ce_g["gamma"],
                    "theta": ce_g["theta"],
                    "vega": ce_g["vega"],
                },
                "pe": {
                    "oi": pe_oi,
                    "chg_oi": pe_chg_oi,
                    "volume": pe_vol,
                    "iv": round(pe_iv * 100, 2),
                    "ltp": pe_g["price"],
                    "delta": pe_g["delta"],
                    "gamma": pe_g["gamma"],
                    "theta": pe_g["theta"],
                    "vega": pe_g["vega"],
                },
            }
        )

    pcr_oi = round(total_pe_oi / max(total_ce_oi, 1), 2)
    max_pain = compute_max_pain(rows)
    atm_row = next((x for x in rows if x["is_atm"]), rows[len(rows) // 2])
    straddle = round(atm_row["ce"]["ltp"] + atm_row["pe"]["ltp"], 2)

    return {
        "symbol": nse_sym,
        "spot_price": round(spot, 2),
        "atm_strike": atm,
        "expiry": expiry_str,
        "days_to_expiry": days_to_exp,
        "risk_free_rate_pct": round(r * 100, 2),
        "total_ce_oi": total_ce_oi,
        "total_pe_oi": total_pe_oi,
        "pcr_oi": pcr_oi,
        "max_pain": max_pain,
        "atm_straddle": straddle,
        "implied_range_upper": round(spot + straddle, 2),
        "implied_range_lower": round(max(0, spot - straddle), 2),
        "sentiment": "BULLISH" if pcr_oi >= 1.15 else ("BEARISH" if pcr_oi <= 0.85 else "NEUTRAL"),
        "data_source": "snapshot",
        "rows": rows,
    }


class OptionsService:
    def __init__(self, cache: SQLiteTTLCache) -> None:
        self.cache = cache

    def get_option_chain(self, symbol: str = "NIFTY") -> dict[str, Any]:
        nse_sym, fallback_spot, step = _step_and_spot(symbol)
        cache_key = f"options:{nse_sym}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached[0]

        if settings.data_mode.lower() != "demo":
            raw = _try_fetch_nse_chain(nse_sym)
            if raw and raw.get("records", {}).get("data"):
                try:
                    records = raw["records"]
                    spot = float(records.get("underlyingValue") or fallback_spot)
                    expiries = records.get("expiryDates") or []
                    nearest_exp = expiries[0] if expiries else ""
                    atm = round(spot / step) * step
                    days_to_exp = max(1, _next_thursday_expiry()[1])
                    t_years = days_to_exp / 365.0
                    r = 0.068

                    filtered = [
                        item for item in records["data"]
                        if item.get("expiryDate") == nearest_exp
                        and abs(float(item.get("strikePrice", 0)) - atm) <= step * 10
                    ]
                    if filtered:
                        rows: list[dict[str, Any]] = []
                        tot_ce = 0
                        tot_pe = 0
                        for item in sorted(filtered, key=lambda x: float(x["strikePrice"])):
                            k = float(item["strikePrice"])
                            ce_raw = item.get("CE") or {}
                            pe_raw = item.get("PE") or {}
                            ce_iv = float(ce_raw.get("impliedVolatility") or 14.0) / 100.0
                            pe_iv = float(pe_raw.get("impliedVolatility") or 14.5) / 100.0
                            ce_g = black_scholes_greeks(spot, k, t_years, r, max(0.05, ce_iv), "CE")
                            pe_g = black_scholes_greeks(spot, k, t_years, r, max(0.05, pe_iv), "PE")
                            ce_oi = int(ce_raw.get("openInterest") or 0)
                            pe_oi = int(pe_raw.get("openInterest") or 0)
                            tot_ce += ce_oi
                            tot_pe += pe_oi
                            rows.append(
                                {
                                    "strike": k,
                                    "is_atm": k == atm,
                                    "ce": {
                                        "oi": ce_oi,
                                        "chg_oi": int(ce_raw.get("changeinOpenInterest") or 0),
                                        "volume": int(ce_raw.get("totalTradedVolume") or 0),
                                        "iv": round(ce_iv * 100, 2),
                                        "ltp": round(float(ce_raw.get("lastPrice") or ce_g["price"]), 2),
                                        "delta": ce_g["delta"],
                                        "gamma": ce_g["gamma"],
                                        "theta": ce_g["theta"],
                                        "vega": ce_g["vega"],
                                    },
                                    "pe": {
                                        "oi": pe_oi,
                                        "chg_oi": int(pe_raw.get("changeinOpenInterest") or 0),
                                        "volume": int(pe_raw.get("totalTradedVolume") or 0),
                                        "iv": round(pe_iv * 100, 2),
                                        "ltp": round(float(pe_raw.get("lastPrice") or pe_g["price"]), 2),
                                        "delta": pe_g["delta"],
                                        "gamma": pe_g["gamma"],
                                        "theta": pe_g["theta"],
                                        "vega": pe_g["vega"],
                                    },
                                }
                            )
                        pcr_oi = round(tot_pe / max(tot_ce, 1), 2)
                        max_pain = compute_max_pain(rows)
                        atm_row = min(rows, key=lambda x: abs(x["strike"] - spot))
                        straddle = round(atm_row["ce"]["ltp"] + atm_row["pe"]["ltp"], 2)
                        payload = {
                            "symbol": nse_sym,
                            "spot_price": round(spot, 2),
                            "atm_strike": atm_row["strike"],
                            "expiry": nearest_exp,
                            "days_to_expiry": days_to_exp,
                            "risk_free_rate_pct": round(r * 100, 2),
                            "total_ce_oi": tot_ce,
                            "total_pe_oi": tot_pe,
                            "pcr_oi": pcr_oi,
                            "max_pain": max_pain,
                            "atm_straddle": straddle,
                            "implied_range_upper": round(spot + straddle, 2),
                            "implied_range_lower": round(max(0, spot - straddle), 2),
                            "sentiment": "BULLISH" if pcr_oi >= 1.15 else ("BEARISH" if pcr_oi <= 0.85 else "NEUTRAL"),
                            "data_source": "live",
                            "rows": rows,
                        }
                        self.cache.set(cache_key, payload, settings.cache_ttl_options, source="live")
                        return payload
                except Exception:
                    pass

        snapshot = _build_snapshot_chain(nse_sym, fallback_spot, step)
        self.cache.set(cache_key, snapshot, settings.cache_ttl_options, source="snapshot")
        return snapshot
