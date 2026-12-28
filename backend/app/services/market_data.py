from __future__ import annotations

import hashlib
import math
import random
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeout
from datetime import date, datetime, timedelta, timezone
from typing import Any

import numpy as np
import pandas as pd

from app.config import settings
from app.data.indian_universe import (
    BENCHMARK_INDICES,
    INDEX_MAP,
    NIFTY_STOCKS,
    STOCK_MAP,
    StockMeta,
    resolve_symbol,
)
from app.db.cache import SQLiteTTLCache

IST = timezone(timedelta(hours=5, minutes=30))
_EXECUTOR = ThreadPoolExecutor(max_workers=4)

RANGE_CONFIG: dict[str, tuple[str, str, int]] = {
    "1D": ("5d", "15m", 26),
    "1W": ("5d", "30m", 45),
    "1M": ("1mo", "1d", 22),
    "3M": ("3mo", "1d", 63),
    "6M": ("6mo", "1d", 126),
    "1Y": ("1y", "1d", 252),
    "2Y": ("2y", "1wk", 104),
    "5Y": ("5y", "1wk", 260),
}


def get_market_session() -> dict[str, Any]:
    """Compute NSE/BSE session status from current IST wall clock."""
    now_ist = datetime.now(IST)
    weekday = now_ist.weekday()  # 0=Mon, 6=Sun
    hhmm = now_ist.hour * 100 + now_ist.minute

    if weekday >= 5:
        status = "CLOSED"
        label = "WEEKEND CLOSED"
    elif 900 <= hhmm < 915:
        status = "PRE_OPEN"
        label = "PRE-OPEN"
    elif 915 <= hhmm < 1530:
        status = "OPEN"
        label = "NSE LIVE"
    elif 1530 <= hhmm < 1600:
        status = "POST_CLOSE"
        label = "POST-CLOSE"
    else:
        status = "CLOSED"
        label = "MARKET CLOSED"

    return {
        "status": status,
        "label": label,
        "ist_time": now_ist.strftime("%Y-%m-%d %H:%M:%S IST"),
        "exchange": "NSE / BSE",
    }


def _seeded_rng(tag: str) -> random.Random:
    digest = hashlib.sha256(tag.encode("utf-8")).hexdigest()
    return random.Random(int(digest[:16], 16))


def _yf_ticker_for(symbol: str) -> str:
    resolved = resolve_symbol(symbol)
    if resolved in INDEX_MAP:
        return INDEX_MAP[resolved].yf_symbol
    if resolved in STOCK_MAP:
        return STOCK_MAP[resolved].yf_symbol
    if symbol.startswith("^") or symbol.endswith(".NS") or symbol.endswith(".BO") or "=" in symbol:
        return symbol
    return f"{resolved}.NS"


def _deterministic_series(
    symbol: str,
    base_price: float,
    num_bars: int,
    intraday: bool = False,
    annual_vol: float = 0.22,
    drift: float = 0.08,
) -> list[dict[str, Any]]:
    """Generate realistic, reproducible OHLCV candles ending near base_price."""
    rng = _seeded_rng(f"{symbol}:{num_bars}:{intraday}")
    dt = (1 / (252 * 25)) if intraday else (1 / 252)
    sigma = annual_vol * math.sqrt(dt)
    mu = (drift - 0.5 * annual_vol * annual_vol) * dt

    # Build backward-anchored random walk so last close lands near base_price
    log_returns = [rng.gauss(mu, sigma) for _ in range(num_bars)]
    cum = 0.0
    levels: list[float] = []
    for r in log_returns:
        cum += r
        levels.append(math.exp(cum))
    scale = base_price / levels[-1]
    closes = [round(lv * scale, 2) for lv in levels]

    candles: list[dict[str, Any]] = []
    now_ist = datetime.now(IST).replace(second=0, microsecond=0)

    if intraday:
        start_ts = int((now_ist - timedelta(minutes=15 * num_bars)).timestamp())
        for i, close in enumerate(closes):
            prev = closes[i - 1] if i > 0 else close * (1 - rng.uniform(-0.002, 0.002))
            open_p = round(prev, 2)
            spread = max(abs(close - open_p), close * rng.uniform(0.001, 0.0045))
            high = round(max(open_p, close) + spread * rng.uniform(0.15, 0.7), 2)
            low = round(max(0.05, min(open_p, close) - spread * rng.uniform(0.15, 0.7)), 2)
            vol = int(rng.uniform(18000, 145000) * (1 + abs(close - open_p) / max(open_p, 1) * 120))
            candles.append(
                {
                    "time": start_ts + i * 900,
                    "open": open_p,
                    "high": high,
                    "low": low,
                    "close": close,
                    "volume": vol,
                }
            )
    else:
        today = date.today()
        trading_days: list[date] = []
        cursor = today
        while len(trading_days) < num_bars:
            if cursor.weekday() < 5:
                trading_days.append(cursor)
            cursor -= timedelta(days=1)
        trading_days.reverse()

        for i, (d, close) in enumerate(zip(trading_days, closes)):
            prev = closes[i - 1] if i > 0 else close * (1 - rng.uniform(-0.006, 0.006))
            open_p = round(prev * (1 + rng.uniform(-0.004, 0.004)), 2)
            wick = max(abs(close - open_p), close * rng.uniform(0.005, 0.018))
            high = round(max(open_p, close) + wick * rng.uniform(0.2, 0.85), 2)
            low = round(max(0.05, min(open_p, close) - wick * rng.uniform(0.2, 0.85)), 2)
            base_v = 1_200_000 if symbol in STOCK_MAP else 22_000_000
            if symbol in STOCK_MAP:
                base_v = int(STOCK_MAP[symbol].avg_vol_lakh * 100_000)
            vol = int(base_v * rng.uniform(0.55, 1.85))
            candles.append(
                {
                    "time": d.isoformat(),
                    "open": open_p,
                    "high": high,
                    "low": low,
                    "close": close,
                    "volume": vol,
                }
            )
    return candles


def compute_technicals(candles: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute SMA20, SMA50, EMA20, Bollinger Bands(20,2), RSI14, and MACD(12,26,9)."""
    if not candles:
        return {"sma20": [], "sma50": [], "ema20": [], "bb_upper": [], "bb_lower": [], "rsi14": [], "macd": []}

    closes = pd.Series([float(c["close"]) for c in candles])
    times = [c["time"] for c in candles]

    sma20 = closes.rolling(20).mean()
    sma50 = closes.rolling(50).mean()
    ema20 = closes.ewm(span=20, adjust=False).mean()
    std20 = closes.rolling(20).std()
    bb_upper = sma20 + 2 * std20
    bb_lower = sma20 - 2 * std20

    delta = closes.diff()
    gain = delta.clip(lower=0.0).rolling(14).mean()
    loss = (-delta.clip(upper=0.0)).rolling(14).mean()
    rs = gain / loss.replace(0, np.nan)
    rsi = 100 - (100 / (1 + rs))
    rsi = rsi.fillna(50.0)

    ema12 = closes.ewm(span=12, adjust=False).mean()
    ema26 = closes.ewm(span=26, adjust=False).mean()
    macd_line = ema12 - ema26
    signal_line = macd_line.ewm(span=9, adjust=False).mean()
    hist = macd_line - signal_line

    def _pack(series: pd.Series) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        for t, v in zip(times, series.tolist()):
            if v is not None and not (isinstance(v, float) and (math.isnan(v) or math.isinf(v))):
                out.append({"time": t, "value": round(float(v), 2)})
        return out

    macd_pts: list[dict[str, Any]] = []
    for t, m, s, h in zip(times, macd_line.tolist(), signal_line.tolist(), hist.tolist()):
        if not any(math.isnan(x) for x in (m, s, h)):
            macd_pts.append(
                {
                    "time": t,
                    "macd": round(float(m), 2),
                    "signal": round(float(s), 2),
                    "hist": round(float(h), 2),
                }
            )

    last_rsi = round(float(rsi.iloc[-1]), 1) if len(rsi) >= 14 else 50.0
    last_sma20 = round(float(sma20.iloc[-1]), 2) if len(sma20) >= 20 and not math.isnan(sma20.iloc[-1]) else None
    last_sma50 = round(float(sma50.iloc[-1]), 2) if len(sma50) >= 50 and not math.isnan(sma50.iloc[-1]) else None

    return {
        "sma20": _pack(sma20),
        "sma50": _pack(sma50),
        "ema20": _pack(ema20),
        "bb_upper": _pack(bb_upper),
        "bb_lower": _pack(bb_lower),
        "rsi14": _pack(rsi),
        "macd": macd_pts,
        "summary": {
            "rsi14": last_rsi,
            "rsi_zone": "OVERBOUGHT" if last_rsi >= 70 else ("OVERSOLD" if last_rsi <= 30 else "NEUTRAL"),
            "sma20": last_sma20,
            "sma50": last_sma50,
            "trend": (
                "BULLISH"
                if (last_sma20 and last_sma50 and last_sma20 > last_sma50)
                else ("BEARISH" if (last_sma20 and last_sma50) else "SIDEWAYS")
            ),
        },
    }


def _fetch_yf_history_sync(yf_symbol: str, period: str, interval: str) -> pd.DataFrame:
    import yfinance as yf

    ticker = yf.Ticker(yf_symbol)
    df = ticker.history(period=period, interval=interval, auto_adjust=False)
    return df


def _fetch_yf_info_sync(yf_symbol: str) -> dict[str, Any]:
    import yfinance as yf

    ticker = yf.Ticker(yf_symbol)
    fast = dict(ticker.fast_info) if getattr(ticker, "fast_info", None) else {}
    return {
        "last_price": fast.get("last_price") or fast.get("lastPrice"),
        "prev_close": fast.get("previous_close") or fast.get("previousClose"),
        "open": fast.get("open"),
        "day_high": fast.get("day_high") or fast.get("dayHigh"),
        "day_low": fast.get("day_low") or fast.get("dayLow"),
        "year_high": fast.get("year_high") or fast.get("yearHigh"),
        "year_low": fast.get("year_low") or fast.get("yearLow"),
        "last_volume": fast.get("last_volume") or fast.get("lastVolume"),
        "market_cap": fast.get("market_cap") or fast.get("marketCap"),
    }


def _stock_snapshot_quote(meta: StockMeta) -> dict[str, Any]:
    prev_close = round(meta.base_price / (1 + meta.base_chg_pct / 100), 2)
    chg = round(meta.base_price - prev_close, 2)
    rng = _seeded_rng(f"quote:{meta.symbol}")
    return {
        "symbol": meta.symbol,
        "yf_symbol": meta.yf_symbol,
        "name": meta.name,
        "exchange": meta.exchange,
        "sector": meta.sector,
        "price": round(meta.base_price, 2),
        "prev_close": prev_close,
        "change": chg,
        "change_pct": round(meta.base_chg_pct, 2),
        "open": round(prev_close * (1 + rng.uniform(-0.004, 0.005)), 2),
        "high": round(meta.base_price * (1 + rng.uniform(0.003, 0.012)), 2),
        "low": round(min(meta.base_price, prev_close) * (1 - rng.uniform(0.002, 0.009)), 2),
        "volume": int(meta.avg_vol_lakh * 100_000 * rng.uniform(0.75, 1.35)),
        "market_cap_cr": meta.market_cap_cr,
        "pe_ratio": meta.pe_ratio,
        "pb_ratio": meta.pb_ratio,
        "roe_pct": meta.roe_pct,
        "div_yield_pct": meta.div_yield_pct,
        "week52_high": meta.week52_high,
        "week52_low": meta.week52_low,
        "beta": meta.beta,
        "weight_pct": meta.weight_pct,
        "data_source": "snapshot",
    }


class MarketDataService:
    """Fetches Indian market data with SQLite caching and deterministic offline fallback."""

    def __init__(self, cache: SQLiteTTLCache) -> None:
        self.cache = cache

    def _allow_live(self) -> bool:
        return settings.data_mode.lower() != "demo"

    def get_indices(self) -> tuple[list[dict[str, Any]], str]:
        cache_key = "indices:all"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached[0], cached[1]

        results: list[dict[str, Any]] = []
        live_hits = 0

        if self._allow_live():
            for idx in BENCHMARK_INDICES:
                try:
                    fut = _EXECUTOR.submit(_fetch_yf_info_sync, idx.yf_symbol)
                    info = fut.result(timeout=2.5)
                    lp = info.get("last_price")
                    pc = info.get("prev_close")
                    if lp and pc and float(pc) > 0:
                        price = round(float(lp), 2)
                        prev = round(float(pc), 2)
                        chg = round(price - prev, 2)
                        chg_pct = round((chg / prev) * 100, 2)
                        results.append(
                            {
                                "symbol": idx.symbol,
                                "yf_symbol": idx.yf_symbol,
                                "name": idx.name,
                                "short_name": idx.short_name,
                                "price": price,
                                "prev_close": prev,
                                "change": chg,
                                "change_pct": chg_pct,
                                "unit": idx.unit,
                                "data_source": "live",
                            }
                        )
                        live_hits += 1
                        continue
                except (FuturesTimeout, Exception):
                    pass

                prev = round(idx.base_price / (1 + idx.base_chg_pct / 100), 2)
                results.append(
                    {
                        "symbol": idx.symbol,
                        "yf_symbol": idx.yf_symbol,
                        "name": idx.name,
                        "short_name": idx.short_name,
                        "price": idx.base_price,
                        "prev_close": prev,
                        "change": round(idx.base_price - prev, 2),
                        "change_pct": idx.base_chg_pct,
                        "unit": idx.unit,
                        "data_source": "snapshot",
                    }
                )
        else:
            for idx in BENCHMARK_INDICES:
                prev = round(idx.base_price / (1 + idx.base_chg_pct / 100), 2)
                results.append(
                    {
                        "symbol": idx.symbol,
                        "yf_symbol": idx.yf_symbol,
                        "name": idx.name,
                        "short_name": idx.short_name,
                        "price": idx.base_price,
                        "prev_close": prev,
                        "change": round(idx.base_price - prev, 2),
                        "change_pct": idx.base_chg_pct,
                        "unit": idx.unit,
                        "data_source": "snapshot",
                    }
                )

        source = "live" if live_hits == len(BENCHMARK_INDICES) else ("hybrid" if live_hits > 0 else "snapshot")
        self.cache.set(cache_key, results, settings.cache_ttl_quotes, source=source)
        return results, source

    def get_quote(self, symbol: str) -> dict[str, Any]:
        resolved = resolve_symbol(symbol)
        cache_key = f"quote:{resolved}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            data = dict(cached[0])
            data["cache_status"] = "hit"
            return data

        if resolved in INDEX_MAP:
            idx = INDEX_MAP[resolved]
            prev = round(idx.base_price / (1 + idx.base_chg_pct / 100), 2)
            base_quote: dict[str, Any] = {
                "symbol": idx.symbol,
                "yf_symbol": idx.yf_symbol,
                "name": idx.name,
                "exchange": "INDEX",
                "sector": "Benchmark Index",
                "price": idx.base_price,
                "prev_close": prev,
                "change": round(idx.base_price - prev, 2),
                "change_pct": idx.base_chg_pct,
                "open": prev,
                "high": round(idx.base_price * 1.004, 2),
                "low": round(prev * 0.996, 2),
                "volume": 0,
                "market_cap_cr": 0,
                "pe_ratio": 22.8 if idx.symbol == "NIFTY50" else 23.4,
                "pb_ratio": 3.6,
                "roe_pct": 15.2,
                "div_yield_pct": 1.24,
                "week52_high": round(idx.base_price * 1.08, 2),
                "week52_low": round(idx.base_price * 0.85, 2),
                "beta": 1.0,
                "weight_pct": 100.0,
                "data_source": "snapshot",
            }
        elif resolved in STOCK_MAP:
            base_quote = _stock_snapshot_quote(STOCK_MAP[resolved])
        else:
            yf_sym = _yf_ticker_for(resolved)
            base_quote = {
                "symbol": resolved,
                "yf_symbol": yf_sym,
                "name": f"{resolved} (NSE)",
                "exchange": "NSE",
                "sector": "Equity",
                "price": 1000.0,
                "prev_close": 990.0,
                "change": 10.0,
                "change_pct": 1.01,
                "open": 992.0,
                "high": 1012.0,
                "low": 985.0,
                "volume": 500000,
                "market_cap_cr": 0,
                "pe_ratio": 0,
                "pb_ratio": 0,
                "roe_pct": 0,
                "div_yield_pct": 0,
                "week52_high": 1150.0,
                "week52_low": 780.0,
                "beta": 1.0,
                "weight_pct": 0.0,
                "data_source": "snapshot",
            }

        if self._allow_live():
            try:
                fut = _EXECUTOR.submit(_fetch_yf_info_sync, base_quote["yf_symbol"])
                info = fut.result(timeout=3.0)
                lp = info.get("last_price")
                pc = info.get("prev_close")
                if lp and pc and float(pc) > 0:
                    price = round(float(lp), 2)
                    prev = round(float(pc), 2)
                    base_quote["price"] = price
                    base_quote["prev_close"] = prev
                    base_quote["change"] = round(price - prev, 2)
                    base_quote["change_pct"] = round(((price - prev) / prev) * 100, 2)
                    if info.get("day_high"):
                        base_quote["high"] = round(float(info["day_high"]), 2)
                    if info.get("day_low"):
                        base_quote["low"] = round(float(info["day_low"]), 2)
                    if info.get("open"):
                        base_quote["open"] = round(float(info["open"]), 2)
                    else:
                        base_quote["open"] = round(min(max(base_quote["open"], base_quote["low"]), base_quote["high"]), 2)
                    base_quote["high"] = round(max(base_quote["high"], base_quote["open"], price), 2)
                    base_quote["low"] = round(min(base_quote["low"], base_quote["open"], price), 2)
                    if info.get("last_volume"):
                        base_quote["volume"] = int(float(info["last_volume"]))
                    if info.get("year_high"):
                        base_quote["week52_high"] = round(float(info["year_high"]), 2)
                    if info.get("year_low"):
                        base_quote["week52_low"] = round(float(info["year_low"]), 2)
                    if info.get("market_cap"):
                        # Convert INR to Crore (1 Cr = 1e7)
                        base_quote["market_cap_cr"] = round(float(info["market_cap"]) / 1e7, 0)
                    base_quote["data_source"] = "live"
            except (FuturesTimeout, Exception):
                pass

        self.cache.set(cache_key, base_quote, settings.cache_ttl_quotes, source=base_quote["data_source"])
        base_quote["cache_status"] = "miss"
        return base_quote

    def get_history(self, symbol: str, range_key: str = "6M") -> dict[str, Any]:
        resolved = resolve_symbol(symbol)
        rkey = range_key.upper() if range_key.upper() in RANGE_CONFIG else "6M"
        period, interval, fallback_bars = RANGE_CONFIG[rkey]
        intraday = rkey in {"1D", "1W"}

        cache_key = f"history:{resolved}:{rkey}"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached[0]

        candles: list[dict[str, Any]] = []
        source = "snapshot"

        if self._allow_live():
            try:
                yf_sym = _yf_ticker_for(resolved)
                fut = _EXECUTOR.submit(_fetch_yf_history_sync, yf_sym, period, interval)
                df = fut.result(timeout=4.0)
                if df is not None and not df.empty:
                    for ts, row in df.iterrows():
                        try:
                            o, h, l, c = float(row["Open"]), float(row["High"]), float(row["Low"]), float(row["Close"])
                            if any(math.isnan(x) for x in (o, h, l, c)):
                                continue
                            v = int(row["Volume"]) if "Volume" in row and not math.isnan(float(row["Volume"])) else 0
                            t_val: Any = int(ts.timestamp()) if intraday else ts.strftime("%Y-%m-%d")
                            candles.append(
                                {
                                    "time": t_val,
                                    "open": round(o, 2),
                                    "high": round(h, 2),
                                    "low": round(l, 2),
                                    "close": round(c, 2),
                                    "volume": v,
                                }
                            )
                        except Exception:
                            continue
                    # Deduplicate timestamps for lightweight-charts strict ordering
                    seen: set[Any] = set()
                    deduped = []
                    for bar in candles:
                        if bar["time"] not in seen:
                            seen.add(bar["time"])
                            deduped.append(bar)
                    candles = sorted(deduped, key=lambda b: b["time"])
                    if len(candles) >= 5:
                        source = "live"
            except (FuturesTimeout, Exception):
                candles = []

        if len(candles) < 5:
            quote_base = (
                INDEX_MAP[resolved].base_price
                if resolved in INDEX_MAP
                else (STOCK_MAP[resolved].base_price if resolved in STOCK_MAP else 1000.0)
            )
            beta = STOCK_MAP[resolved].beta if resolved in STOCK_MAP else 1.0
            vol = 0.16 if resolved in INDEX_MAP else max(0.16, min(0.38, 0.21 * beta))
            candles = _deterministic_series(
                resolved, base_price=quote_base, num_bars=fallback_bars, intraday=intraday, annual_vol=vol
            )
            source = "snapshot"

        indicators = compute_technicals(candles)
        payload = {
            "symbol": resolved,
            "range": rkey,
            "interval": interval,
            "data_source": source,
            "candles": candles,
            "indicators": indicators,
        }
        self.cache.set(cache_key, payload, settings.cache_ttl_history, source=source)
        return payload

    def get_all_stocks(self) -> list[dict[str, Any]]:
        """Return all universe constituents enriched with cached or baseline snapshot values."""
        cache_key = "universe:stocks"
        cached = self.cache.get(cache_key)
        if cached is not None:
            return cached[0]

        stocks = [_stock_snapshot_quote(meta) for meta in NIFTY_STOCKS]
        # Compute deterministic RSI14 proxy for screener speed without 40 sequential HTTP requests
        for item in stocks:
            rng = _seeded_rng(f"rsi:{item['symbol']}")
            base_rsi = 50 + item["change_pct"] * 7.5 + rng.uniform(-9, 9)
            item["rsi14"] = round(max(18.0, min(84.0, base_rsi)), 1)
            dist_52h = ((item["price"] - item["week52_high"]) / item["week52_high"]) * 100
            item["from_52w_high_pct"] = round(dist_52h, 2)

        self.cache.set(cache_key, stocks, settings.cache_ttl_quotes, source="snapshot")
        return stocks

    def get_heatmap(self) -> dict[str, Any]:
        stocks = self.get_all_stocks()
        by_sector: dict[str, list[dict[str, Any]]] = {}
        for s in stocks:
            by_sector.setdefault(s["sector"], []).append(s)

        sectors = []
        for sector, items in by_sector.items():
            total_w = sum(i["weight_pct"] for i in items)
            weighted_chg = sum(i["change_pct"] * i["weight_pct"] for i in items) / max(total_w, 0.001)
            sectors.append(
                {
                    "sector": sector,
                    "weight_pct": round(total_w, 2),
                    "change_pct": round(weighted_chg, 2),
                    "stocks": sorted(items, key=lambda x: x["weight_pct"], reverse=True),
                }
            )
        sectors.sort(key=lambda s: s["weight_pct"], reverse=True)
        return {"sectors": sectors, "total_weight": round(sum(s["weight_pct"] for s in sectors), 2)}

    def get_overview(self) -> dict[str, Any]:
        indices, idx_source = self.get_indices()
        stocks = self.get_all_stocks()
        advancers = sum(1 for s in stocks if s["change_pct"] > 0)
        decliners = sum(1 for s in stocks if s["change_pct"] < 0)
        unchanged = len(stocks) - advancers - decliners

        sorted_by_chg = sorted(stocks, key=lambda s: s["change_pct"], reverse=True)
        sorted_by_vol = sorted(stocks, key=lambda s: s["volume"] * s["price"], reverse=True)
        return {
            "session": get_market_session(),
            "indices": indices,
            "breadth": {
                "advancers": advancers,
                "decliners": decliners,
                "unchanged": unchanged,
                "ratio": round(advancers / max(decliners, 1), 2),
            },
            "top_gainers": sorted_by_chg[:6],
            "top_losers": list(reversed(sorted_by_chg[-6:])),
            "most_active": sorted_by_vol[:6],
            "data_source": idx_source,
            "updated_at": datetime.now(IST).isoformat(),
        }
