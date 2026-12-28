from __future__ import annotations

from dataclasses import asdict, dataclass
from app.data.indian_universe import BENCHMARK_INDICES, INDEX_MAP, NIFTY_STOCKS, STOCK_MAP, resolve_symbol

FUNCTION_CODES: dict[str, dict[str, str]] = {
    "TOP": {"view": "overview", "desc": "India Market Overview (Indices, Movers, Heatmap, News)"},
    "OV": {"view": "overview", "desc": "Alias for TOP — Market Overview"},
    "GP": {"view": "equity", "desc": "Equity Price Chart & Technicals (e.g. RELIANCE GP)"},
    "DES": {"view": "equity", "desc": "Security Description & Key Ratios (e.g. TCS DES)"},
    "FA": {"view": "equity", "desc": "Financial Analysis & Valuation Snapshot"},
    "OPT": {"view": "options", "desc": "F&O Option Chain, Black-Scholes Greeks & Max Pain"},
    "OMON": {"view": "options", "desc": "Alias for OPT — Options Monitor"},
    "FII": {"view": "fii", "desc": "FII / DII Institutional Cash Flow Monitor"},
    "DII": {"view": "fii", "desc": "Alias for FII — Institutional Flow Monitor"},
    "MAP": {"view": "heatmap", "desc": "NIFTY 50 Sector Treemap Heatmap"},
    "SCR": {"view": "screener", "desc": "Equity Screener & Relative Valuation Filter"},
    "PORT": {"view": "portfolio", "desc": "Portfolio Risk Engine (Sharpe, Beta, VaR, Correlation)"},
    "MF": {"view": "mf", "desc": "AMFI Mutual Fund Explorer & NAV History (mfapi.in)"},
    "NEWS": {"view": "news", "desc": "Live Indian Market News Wire (ET / Mint / Moneycontrol)"},
    "MACRO": {"view": "macro", "desc": "India Macroeconomics (World Bank GDP, CPI, FX, RBI Rates)"},
    "DCF": {"view": "dcf", "desc": "Intrinsic DCF Valuation & 5x5 Sensitivity Matrix"},
    "BT": {"view": "backtest", "desc": "Strategy Backtester Lab (SMA / RSI / MACD / Bollinger)"},
    "CMP": {"view": "compare", "desc": "Multi-Stock Relative Performance & Factor Comparison"},
    "AI": {"view": "ai", "desc": "Grounded Quant Research Brief & BYOK/Ollama AI Analyst"},
    "SET": {"view": "providers", "desc": "Data Sources & BYO Paid/Broker API Manager"},
    "API": {"view": "providers", "desc": "Alias for SET — Configure Paid/Broker API Keys"},
    "HELP": {"view": "help", "desc": "Command Reference & Keyboard Shortcuts"},
}


@dataclass(frozen=True)
class ParsedCommand:
    raw: str
    view: str
    symbol: str | None
    function: str
    message: str

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


def parse_command(raw: str) -> ParsedCommand:
    """Parse Bloomberg-style `<SYMBOL> <FUNC> <GO>` commands into structured navigation targets."""
    cleaned = raw.strip().upper().replace("<GO>", "").replace("GO", "").strip()
    if not cleaned:
        return ParsedCommand(raw=raw, view="overview", symbol=None, function="TOP", message="Loaded Market Overview")

    tokens = [t for t in cleaned.split() if t]

    # Single token: could be a function code or a ticker symbol
    if len(tokens) == 1:
        tok = tokens[0]
        if tok in FUNCTION_CODES:
            fn = FUNCTION_CODES[tok]
            default_sym = "NIFTY" if fn["view"] == "options" else ("RELIANCE" if fn["view"] == "equity" else None)
            return ParsedCommand(raw=raw, view=fn["view"], symbol=default_sym, function=tok, message=fn["desc"])
        resolved = resolve_symbol(tok)
        if resolved in STOCK_MAP or resolved in INDEX_MAP:
            return ParsedCommand(
                raw=raw,
                view="equity",
                symbol=resolved,
                function="GP",
                message=f"Loaded {resolved} Equity Workstation",
            )
        # Unknown ticker — still route to equity so live yfinance lookup can attempt it
        return ParsedCommand(
            raw=raw,
            view="equity",
            symbol=resolved,
            function="GP",
            message=f"Searching symbol {resolved} (NSE)",
        )

    # Multi-token: `<FUNC> <SYMBOL>` or `<SYMBOL> <FUNC>`
    first, second = tokens[0], tokens[1]
    if first in FUNCTION_CODES:
        fn = FUNCTION_CODES[first]
        resolved = resolve_symbol(second)
        return ParsedCommand(
            raw=raw,
            view=fn["view"],
            symbol=resolved,
            function=first,
            message=f"{first} -> {resolved}",
        )
    if second in FUNCTION_CODES:
        fn = FUNCTION_CODES[second]
        resolved = resolve_symbol(first)
        return ParsedCommand(
            raw=raw,
            view=fn["view"],
            symbol=resolved,
            function=second,
            message=f"{resolved} {second}",
        )

    # Multi-word index alias such as "NIFTY BANK" or "NIFTY 50"
    joined = resolve_symbol(" ".join(tokens))
    if joined in INDEX_MAP or joined in STOCK_MAP:
        return ParsedCommand(raw=raw, view="equity", symbol=joined, function="GP", message=f"Loaded {joined}")

    resolved_first = resolve_symbol(first)
    return ParsedCommand(
        raw=raw,
        view="equity",
        symbol=resolved_first,
        function="GP",
        message=f"Loaded {resolved_first}",
    )


def get_command_suggestions(query: str = "") -> list[dict[str, str]]:
    """Return autocomplete suggestions for Bloomberg-style command bar."""
    q = query.strip().upper()
    items: list[dict[str, str]] = []

    for code, meta in FUNCTION_CODES.items():
        if code in {"OV", "OMON", "DII", "DES"}:
            continue
        items.append({"command": f"{code} <GO>", "label": meta["desc"], "kind": "FUNC"})

    for idx in BENCHMARK_INDICES[:5]:
        items.append({"command": f"{idx.symbol} GP", "label": f"{idx.name} Index Chart", "kind": "INDEX"})

    for sym in ("NIFTY", "BANKNIFTY", "RELIANCE", "TCS", "HDFCBANK"):
        items.append({"command": f"{sym} OPT", "label": f"{sym} Option Chain & Greeks", "kind": "F&O"})

    for s in NIFTY_STOCKS:
        items.append({"command": f"{s.symbol} GP", "label": f"{s.name} · {s.sector}", "kind": "EQUITY"})

    if not q:
        return items[:24]
    return [i for i in items if q in i["command"].upper() or q in i["label"].upper()][:20]
