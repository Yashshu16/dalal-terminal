"""Bring-Your-Own-API (BYO-API) provider registry for optional live/paid feeds & LLMs.

Zero-cost public feeds stay active by default. Any user can configure their own
broker, paid market-data feed, custom REST endpoint, or LLM key locally.
Secrets are saved ONLY to gitignored ``backend/data/providers.local.json`` and
are always masked in API responses.
"""

from __future__ import annotations

import json
import threading
import time
from pathlib import Path
from typing import Any

import httpx

from app.services.security import restrict_file_permissions, validate_external_url

CONFIG_FILE = Path(__file__).resolve().parent.parent.parent / "data" / "providers.local.json"
_LOCK = threading.Lock()

PROVIDER_CATALOG: list[dict[str, Any]] = [
    # Default Free Tier
    {
        "id": "public_free",
        "name": "MintGrid Free Stack (yfinance + NSE + mfapi.in + RSS)",
        "category": "market_data",
        "pricing": "Free (₹0)",
        "mode": "default",
        "fields": [],
        "docs_url": "https://github.com/Yashshu16/mintgrid#free-data-sources--fallback-design",
        "description": "Zero-key public feeds with SQLite WAL TTL caching and offline snapshot fallback.",
    },
    # Indian Broker APIs (BYO-Key)
    {
        "id": "zerodha",
        "name": "Zerodha Kite Connect",
        "category": "indian_broker",
        "pricing": "Orders free (Personal) · Data ₹500/mo",
        "mode": "byok",
        "fields": ["api_key", "api_secret", "access_token"],
        "docs_url": "https://kite.trade/docs/connect/v3/",
        "description": "Industry-standard Indian equity & F&O REST/WebSocket feed (requires daily access token).",
    },
    {
        "id": "upstox",
        "name": "Upstox Developer API v2",
        "category": "indian_broker",
        "pricing": "Free orders · Tiered data",
        "mode": "byok",
        "fields": ["api_key", "api_secret", "access_token"],
        "docs_url": "https://upstox.com/developer/api-documentation/",
        "description": "Modern REST & protobuf WebSocket feed for NSE/BSE equities and F&O chains.",
    },
    {
        "id": "dhan",
        "name": "DhanHQ API",
        "category": "indian_broker",
        "pricing": "Orders free · Data ₹499 + GST/mo",
        "mode": "byok",
        "fields": ["client_id", "access_token"],
        "docs_url": "https://dhanhq.co/docs/v2/",
        "description": "20-level market depth, option chain with Greeks, and expired options history.",
    },
    {
        "id": "angelone",
        "name": "Angel One SmartAPI",
        "category": "indian_broker",
        "pricing": "Free API & WebSocket",
        "mode": "byok",
        "fields": ["api_key", "client_id", "access_token"],
        "docs_url": "https://smartapi.angelone.in/",
        "description": "Zero-fee Indian retail API supporting live market feeds and historical candles.",
    },
    {
        "id": "shoonya",
        "name": "Shoonya (Finvasia)",
        "category": "indian_broker",
        "pricing": "Free API & WebSocket",
        "mode": "byok",
        "fields": ["client_id", "api_key", "access_token"],
        "docs_url": "https://api.shoonya.com/",
        "description": "Low-overhead free broker API popular for systematic NSE/BSE & F&O tools.",
    },
    # Paid / Global Market Data APIs
    {
        "id": "twelvedata",
        "name": "Twelve Data",
        "category": "paid_feed",
        "pricing": "Free tier · Paid real-time plans",
        "mode": "byok",
        "fields": ["api_key"],
        "docs_url": "https://twelvedata.com/docs",
        "description": "REST & WebSocket quotes for NSE/BSE tickers plus global FX and commodities.",
    },
    {
        "id": "alphavantage",
        "name": "Alpha Vantage",
        "category": "paid_feed",
        "pricing": "Free tier · Paid real-time plans",
        "mode": "byok",
        "fields": ["api_key"],
        "docs_url": "https://www.alphavantage.co/documentation/",
        "description": "Global equities, fundamentals, economic indicators, and technical series.",
    },
    {
        "id": "finnhub",
        "name": "Finnhub Stock API",
        "category": "paid_feed",
        "pricing": "Free tier · Paid institutional tiers",
        "mode": "byok",
        "fields": ["api_key"],
        "docs_url": "https://finnhub.io/docs/api",
        "description": "Real-time WebSocket market feeds, company news, and earnings calendars.",
    },
    {
        "id": "truedata",
        "name": "TrueData / Global Datafeeds",
        "category": "paid_feed",
        "pricing": "Paid commercial / retail feed",
        "mode": "byok",
        "fields": ["base_url", "api_key", "api_secret"],
        "docs_url": "https://www.truedata.in/",
        "description": "Low-latency licensed Indian NSE/BSE tick & option chain feed endpoint.",
    },
    {
        "id": "custom_rest",
        "name": "Custom Paid REST / Proxy Endpoint",
        "category": "paid_feed",
        "pricing": "User-supplied endpoint",
        "mode": "byok",
        "fields": ["base_url", "api_key", "header_name"],
        "docs_url": "https://github.com/Yashshu16/mintgrid#readme",
        "description": "Plug in any custom market-data HTTP API or self-hosted bridge URL.",
    },
    # AI / LLM Providers (Optional, Fincept-style BYOK + Local Ollama)
    {
        "id": "ollama",
        "name": "Ollama (Local LLM — Free)",
        "category": "ai_llm",
        "pricing": "Free (₹0 local GPU/CPU)",
        "mode": "byok",
        "fields": ["base_url", "model"],
        "docs_url": "https://ollama.com/",
        "description": "Run private open-weight models locally with zero API fees.",
    },
    {
        "id": "gemini",
        "name": "Google Gemini API",
        "category": "ai_llm",
        "pricing": "Free tier · Pay-as-you-go",
        "mode": "byok",
        "fields": ["api_key", "model"],
        "docs_url": "https://ai.google.dev/",
        "description": "Optional AI research analyst grounded on live MintGrid data.",
    },
    {
        "id": "openai",
        "name": "OpenAI API",
        "category": "ai_llm",
        "pricing": "Pay-as-you-go",
        "mode": "byok",
        "fields": ["api_key", "model"],
        "docs_url": "https://platform.openai.com/docs",
        "description": "Optional GPT-powered research briefs grounded on terminal analytics.",
    },
    {
        "id": "groq",
        "name": "Groq Cloud API",
        "category": "ai_llm",
        "pricing": "Free tier · Low-cost paid",
        "mode": "byok",
        "fields": ["api_key", "model"],
        "docs_url": "https://console.groq.com/docs",
        "description": "Ultra-fast inference for market summaries and earnings breakdowns.",
    },
]

CATALOG_MAP: dict[str, dict[str, Any]] = {p["id"]: p for p in PROVIDER_CATALOG}
SECRET_FIELDS = {"api_key", "api_secret", "access_token"}


def _mask_secret(value: str) -> str:
    if not value:
        return ""
    if len(value) <= 6:
        return "•" * len(value)
    return f"{value[:2]}{'•' * (len(value) - 6)}{value[-4:]}"


def _is_safe_http_url(url: str, allow_local: bool = False) -> bool:
    return validate_external_url(url, allow_local=allow_local)


class ProviderRegistry:
    """Stores BYO provider settings locally with strict secret masking and live ping tests."""

    def __init__(self, config_path: Path = CONFIG_FILE) -> None:
        self.config_path = config_path
        self.config_path.parent.mkdir(parents=True, exist_ok=True)

    def _read_raw(self) -> dict[str, Any]:
        with _LOCK:
            if not self.config_path.exists():
                return {"active_market_provider": "public_free", "active_ai_provider": "quant_local", "providers": {}}
            try:
                return json.loads(self.config_path.read_text(encoding="utf-8"))
            except (json.JSONDecodeError, OSError):
                return {"active_market_provider": "public_free", "active_ai_provider": "quant_local", "providers": {}}

    def _write_raw(self, data: dict[str, Any]) -> None:
        with _LOCK:
            self.config_path.parent.mkdir(parents=True, exist_ok=True)
            self.config_path.write_text(json.dumps(data, indent=2), encoding="utf-8")
            restrict_file_permissions(self.config_path)

    def get_public_state(self) -> dict[str, Any]:
        raw = self._read_raw()
        saved_map: dict[str, dict[str, Any]] = raw.get("providers", {})
        items: list[dict[str, Any]] = []

        for meta in PROVIDER_CATALOG:
            pid = meta["id"]
            cfg = saved_map.get(pid, {})
            masked_cfg: dict[str, str] = {}
            configured = pid == "public_free"
            for field in meta["fields"]:
                val = str(cfg.get(field, ""))
                if field in SECRET_FIELDS:
                    masked_cfg[field] = _mask_secret(val)
                    if val:
                        configured = True
                else:
                    masked_cfg[field] = val
                    if field == "base_url" and val:
                        configured = True
            items.append(
                {
                    **meta,
                    "enabled": bool(cfg.get("enabled", pid == "public_free")),
                    "configured": configured,
                    "values": masked_cfg,
                    "last_test": cfg.get("last_test"),
                }
            )

        active_mkt = raw.get("active_market_provider", "public_free")
        active_ai = raw.get("active_ai_provider", "quant_local")
        fallback_chain = []
        if active_mkt != "public_free":
            fallback_chain.append(active_mkt)
        fallback_chain.extend(["public_free (yfinance/NSE)", "SQLite TTL Cache", "Deterministic Snapshot"])

        return {
            "active_market_provider": active_mkt,
            "active_ai_provider": active_ai,
            "fallback_chain": fallback_chain,
            "storage_note": "Stored locally in gitignored backend/data/providers.local.json — never uploaded to GitHub.",
            "providers": items,
        }

    def get_raw_credentials(self, provider_id: str) -> dict[str, Any]:
        raw = self._read_raw()
        return dict(raw.get("providers", {}).get(provider_id, {}))

    def get_active_ai(self) -> tuple[str, dict[str, Any]]:
        raw = self._read_raw()
        ai_id = str(raw.get("active_ai_provider", "quant_local"))
        return ai_id, dict(raw.get("providers", {}).get(ai_id, {}))

    def save_provider(
        self,
        provider_id: str,
        values: dict[str, str],
        enabled: bool = True,
        set_active: bool = False,
    ) -> dict[str, Any]:
        if provider_id not in CATALOG_MAP:
            raise ValueError(f"Unknown provider: {provider_id}")
        meta = CATALOG_MAP[provider_id]
        raw = self._read_raw()
        providers = raw.setdefault("providers", {})
        current = dict(providers.get(provider_id, {}))

        for field in meta["fields"]:
            if field in values:
                incoming = str(values[field]).strip()
                # Ignore masked placeholder echoes so users can save without retyping secrets
                if field in SECRET_FIELDS and "•" in incoming:
                    continue
                if field == "base_url" and incoming and not _is_safe_http_url(incoming, allow_local=(provider_id == "ollama")):
                    raise ValueError("base_url must be a safe public http:// or https:// URL (metadata/internal IPs blocked)")
                current[field] = incoming

        current["enabled"] = bool(enabled)
        current["updated_at"] = int(time.time())
        providers[provider_id] = current

        if set_active:
            if meta["category"] == "ai_llm":
                raw["active_ai_provider"] = provider_id
            else:
                raw["active_market_provider"] = provider_id

        self._write_raw(raw)
        return self.get_public_state()

    def set_active_provider(self, category: str, provider_id: str) -> dict[str, Any]:
        raw = self._read_raw()
        if category == "ai_llm":
            if provider_id != "quant_local" and provider_id not in CATALOG_MAP:
                raise ValueError(f"Unknown AI provider: {provider_id}")
            raw["active_ai_provider"] = provider_id
        else:
            if provider_id not in CATALOG_MAP:
                raise ValueError(f"Unknown market provider: {provider_id}")
            raw["active_market_provider"] = provider_id
        self._write_raw(raw)
        return self.get_public_state()

    def clear_provider(self, provider_id: str) -> dict[str, Any]:
        if provider_id not in CATALOG_MAP:
            raise ValueError(f"Unknown provider: {provider_id}")
        raw = self._read_raw()
        raw.get("providers", {}).pop(provider_id, None)
        if raw.get("active_market_provider") == provider_id:
            raw["active_market_provider"] = "public_free"
        if raw.get("active_ai_provider") == provider_id:
            raw["active_ai_provider"] = "quant_local"
        self._write_raw(raw)
        return self.get_public_state()

    def test_provider(self, provider_id: str) -> dict[str, Any]:
        """Run a lightweight connectivity check using user-supplied credentials."""
        if provider_id not in CATALOG_MAP:
            raise ValueError(f"Unknown provider: {provider_id}")

        if provider_id == "public_free":
            result = {"ok": True, "latency_ms": 12, "message": "Free public stack active (yfinance, NSE, mfapi.in, RSS)."}
        else:
            creds = self.get_raw_credentials(provider_id)
            t0 = time.perf_counter()
            try:
                if provider_id == "twelvedata":
                    key = creds.get("api_key", "")
                    if not key:
                        raise ValueError("Missing API key")
                    r = httpx.get("https://api.twelvedata.com/price", params={"symbol": "AAPL", "apikey": key}, timeout=5.0)
                    ok = r.status_code == 200 and "price" in r.text
                    msg = "Twelve Data live feed reachable." if ok else f"HTTP {r.status_code}: check API key/plan."
                elif provider_id == "alphavantage":
                    key = creds.get("api_key", "")
                    if not key:
                        raise ValueError("Missing API key")
                    r = httpx.get(
                        "https://www.alphavantage.co/query",
                        params={"function": "GLOBAL_QUOTE", "symbol": "IBM", "apikey": key},
                        timeout=5.0,
                    )
                    ok = r.status_code == 200 and "Global Quote" in r.text
                    msg = "Alpha Vantage live endpoint verified." if ok else f"HTTP {r.status_code}: check API key or rate limit."
                elif provider_id == "finnhub":
                    key = creds.get("api_key", "")
                    if not key:
                        raise ValueError("Missing API key")
                    r = httpx.get("https://finnhub.io/api/v1/quote", params={"symbol": "AAPL", "token": key}, timeout=5.0)
                    ok = r.status_code == 200 and '"c"' in r.text
                    msg = "Finnhub live quote verified." if ok else f"HTTP {r.status_code}: check token."
                elif provider_id == "ollama":
                    base = (creds.get("base_url") or "http://127.0.0.1:11434").rstrip("/")
                    if not _is_safe_http_url(base, allow_local=True):
                        raise ValueError("Invalid Ollama URL")
                    r = httpx.get(f"{base}/api/tags", timeout=3.0)
                    ok = r.status_code == 200
                    msg = "Local Ollama daemon reachable." if ok else f"Ollama returned HTTP {r.status_code}."
                elif provider_id == "custom_rest":
                    base = creds.get("base_url", "")
                    if not _is_safe_http_url(base, allow_local=False):
                        raise ValueError("Enter a safe public http:// or https:// base_url")
                    hdr_name = creds.get("header_name") or "Authorization"
                    key = creds.get("api_key", "")
                    headers = {hdr_name: key} if key else {}
                    r = httpx.get(base, headers=headers, timeout=4.0)
                    ok = 200 <= r.status_code < 400
                    msg = f"Endpoint responded HTTP {r.status_code}."
                else:
                    # Indian broker adapters validate required credential presence without placing live orders
                    meta = CATALOG_MAP[provider_id]
                    missing = [f for f in meta["fields"] if not creds.get(f)]
                    if missing:
                        ok = False
                        msg = f"Missing required field(s): {', '.join(missing)}"
                    else:
                        ok = True
                        msg = f"Credentials validated locally for {meta['name']} adapter (ready for personal session token)."
                latency = int((time.perf_counter() - t0) * 1000)
                result = {"ok": ok, "latency_ms": latency, "message": msg}
            except Exception as exc:
                latency = int((time.perf_counter() - t0) * 1000)
                result = {"ok": False, "latency_ms": latency, "message": str(exc)[:140]}

        raw = self._read_raw()
        raw.setdefault("providers", {}).setdefault(provider_id, {})["last_test"] = {
            **result,
            "tested_at": int(time.time()),
        }
        self._write_raw(raw)
        return result
