# DalalTerminal

**Open-source, zero-cost Bloomberg-style financial workstation for the Indian Stock Market (NSE / BSE).**

[![CI](https://github.com/Yashshu16/dalal-terminal/actions/workflows/ci.yml/badge.svg)](https://github.com/Yashshu16/dalal-terminal/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-ff9900.svg)](LICENSE)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-00d4ff.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-00d66f.svg)](https://fastapi.tiangolo.com/)
[![React + TypeScript](https://img.shields.io/badge/Frontend-React%20%2B%20TS-61dafb.svg)](https://react.dev/)
[![Spend: ₹0](https://img.shields.io/badge/API%20Cost-%E2%82%B90%20Free-ff9900.svg)](#free-data-sources--fallback-design)

DalalTerminal combines a keyboard-first, dark monospace Bloomberg-inspired terminal UI with real quantitative finance engines—built to run locally at **₹0 spend** with zero paid API keys.

> **Educational & Portfolio Use Only:** DalalTerminal does not provide investment advice and does not redistribute commercial NSE/BSE market data feeds. Optional broker adapters are provided strictly as bring-your-own-key stubs for personal experimentation.

![DalalTerminal Market Overview](docs/overview.png)

---

## Features

| Module | Command | Description |
| :--- | :--- | :--- |
| **Market Overview** | `TOP <GO>` (`F1`) | Benchmark indices (NIFTY 50, SENSEX, BANKNIFTY, NIFTY IT, Midcap, India VIX, USD/INR, Gold), breadth bar, sector map, top gainers/losers/active, and live news wire |
| **Equity Terminal** | `<SYMBOL> GP` (`F2`) | Interactive TradingView `lightweight-charts` candlestick + volume chart, SMA20/SMA50/EMA20/Bollinger overlays, RSI(14) & MACD(12,26,9) oscillator panel, fundamentals & 52-week range |
| **F&O Option Chain** | `<SYMBOL> OPT` (`F3`) | Call/Put chain with OI heatbars, IV smile, Put-Call Ratio (PCR), **Max Pain**, ATM straddle implied range, **Black-Scholes-Merton Greeks** (Δ, Γ, Θ, Vega), and interactive BSM pricer |
| **FII / DII Flows** | `FII <GO>` (`F4`) | Daily & cumulative institutional cash flows in ₹ Crore with grouped net flow visualization |
| **Sector Heatmap** | `MAP <GO>` (`F5`) | Proportional NIFTY 50 sector treemap sized by index weight and colored by daily % move |
| **Equity Screener** | `SCR <GO>` (`F6`) | Filterable & sortable screener (sector, search, max P/E, min ROE, RSI zone) with one-click CSV export |
| **Portfolio Risk Engine** | `PORT <GO>` (`F7`) | Editable holdings (`localStorage`), P&L, sector exposure, **Sharpe, Sortino, Beta vs NIFTY 50, Annualized Volatility, Max Drawdown, 95% Daily VaR**, normalized equity curve & correlation matrix |
| **Mutual Funds Explorer** | `MF <GO>` (`F8`) | Search Indian AMFI schemes via free `api.mfapi.in`, interactive NAV area chart, and 1Y/3Y CAGR calculations |
| **Indian Market News** | `NEWS <GO>` (`F9`) | Aggregated RSS wire from Economic Times, LiveMint, and Moneycontrol with source filtering |
| **India Macro / RBI** | `MACRO <GO>` | Live World Bank API charts (GDP growth, CPI inflation, FX reserves, unemployment) + RBI policy rates & catalyst calendar |
| **DCF Valuation Lab** | `<SYMBOL> DCF` | Interactive Discounted Cash Flow model with 5Y FCF schedule, Enterprise/Equity bridge, and **5×5 WACC vs Terminal Growth sensitivity matrix** |
| **Strategy Backtester** | `<SYMBOL> BT` | No-look-ahead backtest lab (SMA Golden Cross, RSI Mean Reversion, MACD, Bollinger) vs Buy & Hold with slippage bps, Sharpe, Max DD & trade log |
| **Multi-Stock Compare** | `CMP <GO>` | Overlay up to 4 Indian tickers/indices indexed to 100 with side-by-side valuation & beta comparison |
| **AI / Quant Analyst** | `<SYMBOL> AI` | Grounded ₹0 deterministic research brief out-of-the-box, with optional BYOK Gemini / OpenAI / Groq or free local **Ollama** |
| **BYO Paid / Live API Hub** | `SET <GO>` (`F10`) | Local-only, masked, gitignored provider manager to plug in your own broker, paid real-time data API, custom REST feed, or LLM key |
| **Command Palette** | `/` or `Ctrl+K` | Autocomplete `<SYMBOL> <FUNC> <GO>` parser supporting aliases (`RIL`, `SBI`, `HDFC`, `NIFTY BANK`) |

### DCF Valuation & Sensitivity Lab
![DalalTerminal DCF Valuation Lab](docs/dcf.png)

---

## Bring Your Own Paid / Real-Time API (`F10 SET`)

DalalTerminal ships at **₹0 spend** using free public feeds by default. If you ever want **institutional or real-time licensed feeds**, open **`SET <GO>` (`F10`)** to configure your own credentials locally—no code changes required:

- **Indian Broker APIs:** Zerodha Kite Connect, Upstox Developer API v2, DhanHQ API, Angel One SmartAPI, Shoonya (Finvasia)
- **Paid / Global Data Feeds:** Twelve Data, Alpha Vantage, Finnhub, TrueData / Global Datafeeds, or **any Custom REST Endpoint** (base URL + auth header + API key)
- **Optional AI / LLM Engines:** Ollama (free local), Google Gemini API, OpenAI API, Groq Cloud API
- **Security by Design:** Keys are saved **exclusively** to gitignored `backend/data/providers.local.json`, masked in all API responses, and never committed to Git. Live fallback priority chains gracefully degrade back to `public_free → SQLite Cache → Deterministic Snapshot` if an external provider fails.

---

## Architecture

```mermaid
flowchart LR
    UI["React + TypeScript + Vite\n(TradingView Lightweight Charts)"]
    WS["WebSocket /ws/ticker"]
    API["FastAPI REST API\n(Pydantic v2)"]
    Cache["SQLite TTL Cache\n(WAL Mode)"]
    Quant["Quant Engines\n• Black-Scholes Greeks\n• Max Pain & PCR\n• Sharpe / Sortino / Beta / VaR\n• SMA / EMA / BB / RSI / MACD"]
    Sources["Zero-Key Free Data Sources\n• yfinance (.NS / .BO)\n• NSE Public Endpoints\n• api.mfapi.in (AMFI)\n• ET / LiveMint / Moneycontrol RSS"]
    Fallback["Deterministic Offline\nSnapshot Fallback"]

    UI <-->|"JSON REST"| API
    WS -->|"Periodic Index Tape"| UI
    API --> Quant
    API <--> Cache
    API --> Sources
    Sources -.->|"Rate-limit / Offline"| Fallback
```

### Engineering Highlights
- **Transparent Data Modes (`LIVE` / `HYBRID` / `SNAPSHOT`):** Every view displays a live badge indicating whether data came from public endpoints or the deterministic offline snapshot fallback.
- **SQLite WAL TTL Cache:** Shields public endpoints from rate limits and keeps repeat navigation fast.
- **Zero Fragile C Dependencies:** Black-Scholes-Merton Greeks (`erf`), Max Pain, PCR, and risk metrics run cleanly on standard library + NumPy/Pandas.
- **Pluggable Broker Stubs:** `backend/app/services/broker_stubs.py` defines an abstract `BrokerFeedAdapter` for optional personal BYO-key extensions (Shoonya, Angel One, Upstox, Dhan, Zerodha).
- **Automated Tests & CI:** `pytest` unit + API smoke tests paired with TypeScript type-checking and Vite production build checks in GitHub Actions.

---

## Quick Start (Local, ₹0 Spend)

### Prerequisites
- **Python 3.12+**
- **Node.js 20+ (LTS)** and npm
- **Git**

### Clone the Repository
```bash
git clone https://github.com/Yashshu16/dalal-terminal.git
cd dalal-terminal
```

### Option 1: One-Command Launch (Windows PowerShell)
```powershell
.\start.ps1
```

### Option 1b: One-Command Launch (macOS / Linux)
```bash
chmod +x start.sh && ./start.sh
```

### Option 2: Manual Setup
```bash
# 1. Backend (http://127.0.0.1:8000)
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate   |   macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# 2. Frontend (http://localhost:5173) — in a second terminal
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** for the terminal UI and **http://127.0.0.1:8000/docs** for interactive OpenAPI documentation.

### Option 3: Docker Compose
```bash
docker compose up --build
```
Then open **http://localhost:3000**.

---

## Configuration (`.env`)

Copy `.env.example` to `.env` if you want to customize settings:

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `DATA_MODE` | `auto` | `auto` (live + cache + fallback), `live`, or `demo` (100% offline instant mode) |
| `CACHE_TTL_QUOTES` | `45` | Quote cache lifetime in seconds |
| `CACHE_TTL_HISTORY` | `900` | Historical OHLCV cache lifetime in seconds |
| `BROKER_PROVIDER` | *(empty)* | Optional BYO-key future broker stub |

---

## Key API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Status, IST session state, cache stats, broker stub list |
| `GET` | `/api/overview` | Indices, market breadth, top gainers/losers/active |
| `GET` | `/api/quote/{symbol}` | Quote + fundamentals snapshot |
| `GET` | `/api/history/{symbol}?range=6M` | OHLCV candles + SMA/EMA/BB/RSI/MACD |
| `GET` | `/api/options/{symbol}` | Option chain, Greeks, PCR, Max Pain |
| `GET` | `/api/options/greeks/calc` | Interactive Black-Scholes-Merton calculator |
| `GET` | `/api/fii-dii` | Daily & cumulative FII/DII institutional flows |
| `GET` | `/api/heatmap` | Weight-sized NIFTY 50 sector hierarchy |
| `GET` | `/api/screener` | Multi-filter & sortable equity screener |
| `POST` | `/api/portfolio/analyze` | P&L, Sharpe, Sortino, Beta, VaR 95%, correlation matrix |
| `GET` | `/api/mf/search?q=...` | Search AMFI mutual funds (`api.mfapi.in`) |
| `GET` | `/api/mf/{scheme_code}` | NAV history + 1Y/3Y CAGR |
| `GET` | `/api/news` | Filtered Indian financial RSS news wire |
| `GET` | `/api/macro` | Live World Bank India macro series + RBI policy rates |
| `GET` / `POST` | `/api/dcf/{symbol}/defaults` · `/api/dcf/calc` | DCF intrinsic valuation & 5×5 sensitivity matrix |
| `POST` | `/api/backtest` | No-look-ahead strategy backtester vs Buy & Hold |
| `GET` | `/api/compare` | Normalized multi-asset comparison & factor matrix |
| `POST` | `/api/ai/analyze` | Grounded ₹0 Quant Brief or configured BYOK / Ollama LLM |
| `GET` / `PUT` / `POST` / `DELETE` | `/api/providers` | Local-only BYO Paid/Broker API & LLM registry with masking & live ping tests |
| `WS` | `/ws/ticker` | Periodic live/snapshot benchmark ticker ribbon stream |

---

## Running Tests & Checks

```bash
# Backend unit & API smoke tests
cd backend && pytest -v

# Frontend strict TypeScript check & production build
cd frontend && npm run build
```

---

## Free Data Sources & Fallback Design

- **Equities & Indices:** [`yfinance`](https://github.com/ranaroussi/yfinance) (`.NS` / `.BO` tickers)
- **F&O / FII-DII:** Public NSE JSON endpoints (cookie-handshake session)
- **Mutual Funds:** [`api.mfapi.in`](https://www.mfapi.in/) (no-key AMFI mirror)
- **Financial News:** Economic Times, LiveMint, and Moneycontrol public RSS feeds
- **Charting:** [`lightweight-charts`](https://github.com/tradingview/lightweight-charts) (Apache 2.0)

*Because free public exchange endpoints can rate-limit requests or change format, DalalTerminal gracefully degrades to cached entries or deterministic offline reference snapshots (`SNAPSHOT` badge) so the UI remains fully testable at any time.*

---

## Author

**Abhigyan Shukla** — [@Yashshu16](https://github.com/Yashshu16)

---

## License

Released under the [MIT License](LICENSE) © 2026 Abhigyan Shukla.
