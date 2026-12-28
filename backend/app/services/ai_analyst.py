"""Grounded AI / Quant Research Analyst (₹0 local deterministic brief + optional BYOK LLM)."""

from __future__ import annotations

from typing import Any

import httpx

from app.services.providers import ProviderRegistry


def build_quant_brief(
    symbol: str,
    question: str,
    quote: dict[str, Any],
    history: dict[str, Any],
    options: dict[str, Any] | None = None,
    fii: dict[str, Any] | None = None,
) -> str:
    """Generate a factual, zero-cost quantitative briefing strictly grounded in terminal data."""
    ta = history.get("indicators", {}).get("summary", {})
    price = quote.get("price", 0)
    chg = quote.get("change_pct", 0)
    pe = quote.get("pe_ratio", 0)
    roe = quote.get("roe_pct", 0)
    w52_h = quote.get("week52_high", 0)
    w52_l = quote.get("week52_low", 0)
    dist_52h = ((price - w52_h) / w52_h * 100) if w52_h else 0.0

    trend = ta.get("trend", "SIDEWAYS")
    rsi = ta.get("rsi14", 50.0)
    rsi_zone = ta.get("rsi_zone", "NEUTRAL")

    lines = [
        f"## {symbol} — Grounded Quant Brief (₹0 Local Engine)",
        f"**Query:** {question or 'Executive technical, valuation & derivatives summary'}",
        "",
        f"### 1. Price & Trend Structure",
        f"- **LTP:** ₹{price:,.2f} ({chg:+.2f}% session) · **Data Mode:** `{history.get('data_source', 'snapshot').upper()}`",
        f"- **Moving Average Regime:** **{trend}** (SMA20: {ta.get('sma20') or '—'} | SMA50: {ta.get('sma50') or '—'})",
        f"- **Momentum:** RSI(14) at **{rsi}** (`{rsi_zone}`). Position vs 52W High ({w52_h:,.2f}): **{dist_52h:+.1f}%** (52W Low: {w52_l:,.2f}).",
        "",
        f"### 2. Fundamental Snapshot",
        f"- **Valuation:** P/E `{pe or '—'}x` | P/B `{quote.get('pb_ratio') or '—'}x` | ROE `{roe or '—'}%` | Div Yield `{quote.get('div_yield_pct') or '—'}%`",
        f"- **Beta vs NIFTY:** `{quote.get('beta', 1.0)}` ({'Defensive' if float(quote.get('beta', 1.0)) < 0.9 else 'High-Beta' if float(quote.get('beta', 1.0)) > 1.15 else 'Market-Inline'})",
    ]

    if options:
        lines.extend(
            [
                "",
                "### 3. Derivatives Positioning (F&O)",
                f"- **PCR (OI):** `{options.get('pcr_oi')}` ({options.get('sentiment')}) · **Max Pain:** `{options.get('max_pain')}`",
                f"- **ATM Straddle:** ₹{options.get('atm_straddle')} → Implied range **{options.get('implied_range_lower')} – {options.get('implied_range_upper')}**",
            ]
        )

    if fii:
        s = fii.get("summary", {})
        lines.extend(
            [
                "",
                "### 4. Institutional Cash Flows",
                f"- **Latest Session:** FII Net `₹{s.get('latest_fii_net_cr', 0):,.0f} Cr` | DII Net `₹{s.get('latest_dii_net_cr', 0):,.0f} Cr`",
                f"- **Rolling Net:** Combined Institutional Flow `₹{s.get('net_institutional_cr', 0):,.0f} Cr`",
            ]
        )

    lines.extend(
        [
            "",
            "> *Generated deterministically from local DalalTerminal data (₹0). Add Ollama, Gemini, OpenAI, or Groq in `F10 SET` to enable free-form LLM synthesis.*",
        ]
    )
    return "\n".join(lines)


def run_ai_query(
    providers: ProviderRegistry,
    symbol: str,
    question: str,
    quote: dict[str, Any],
    history: dict[str, Any],
    options: dict[str, Any] | None = None,
    fii: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Use active BYOK/local LLM provider if configured, otherwise return grounded quant brief."""
    quant_brief = build_quant_brief(symbol, question, quote, history, options, fii)
    ai_id, creds = providers.get_active_ai()

    prompt = (
        "You are a concise Indian equity research analyst inside DalalTerminal. "
        "Use ONLY the grounded market data below. Do not invent numbers. "
        "Include a short disclaimer that this is educational research, not investment advice.\n\n"
        f"{quant_brief}\n\nUser Question: {question}"
    )

    if ai_id == "ollama" and creds.get("base_url"):
        try:
            base = str(creds["base_url"]).rstrip("/")
            model = str(creds.get("model") or "llama3.2")
            r = httpx.post(
                f"{base}/api/generate",
                json={"model": model, "prompt": prompt, "stream": False},
                timeout=20.0,
            )
            if r.status_code == 200:
                text = r.json().get("response", "").strip()
                if text:
                    return {"engine": f"ollama ({model})", "mode": "llm", "response": text}
        except Exception:
            pass

    if ai_id == "gemini" and creds.get("api_key"):
        try:
            model = str(creds.get("model") or "gemini-2.0-flash")
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            r = httpx.post(
                url,
                params={"key": creds["api_key"]},
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=15.0,
            )
            if r.status_code == 200:
                cands = r.json().get("candidates", [])
                text = cands[0]["content"]["parts"][0]["text"] if cands else ""
                if text:
                    return {"engine": f"gemini ({model})", "mode": "llm", "response": text}
        except Exception:
            pass

    if ai_id in {"openai", "groq"} and creds.get("api_key"):
        try:
            url = (
                "https://api.openai.com/v1/chat/completions"
                if ai_id == "openai"
                else "https://api.groq.com/openai/v1/chat/completions"
            )
            default_model = "gpt-4o-mini" if ai_id == "openai" else "llama-3.1-8b-instant"
            model = str(creds.get("model") or default_model)
            r = httpx.post(
                url,
                headers={"Authorization": f"Bearer {creds['api_key']}"},
                json={"model": model, "messages": [{"role": "user", "content": prompt}], "temperature": 0.2},
                timeout=15.0,
            )
            if r.status_code == 200:
                choices = r.json().get("choices", [])
                text = choices[0]["message"]["content"] if choices else ""
                if text:
                    return {"engine": f"{ai_id} ({model})", "mode": "llm", "response": text}
        except Exception:
            pass

    return {"engine": "quant_local (₹0)", "mode": "deterministic", "response": quant_brief}
