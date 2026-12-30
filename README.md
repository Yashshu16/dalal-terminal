# MintGrid

**Open-source, zero-cost Bloomberg-style financial terminal for the Indian Stock Market (NSE / BSE).**

[![CI](https://github.com/Yashshu16/mintgrid/actions/workflows/ci.yml/badge.svg)](https://github.com/Yashshu16/mintgrid/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-ff9900.svg)](LICENSE)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-00d4ff.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-00d66f.svg)](https://fastapi.tiangolo.com/)
[![React + TypeScript](https://img.shields.io/badge/Frontend-React%20%2B%20TS-61dafb.svg)](https://react.dev/)
[![Spend: ₹0](https://img.shields.io/badge/API%20Cost-%E2%82%B90%20Free-ff9900.svg)](#free-data-sources--fallback-design)

MintGrid combines a keyboard-first, dark monospace institutional terminal UI with real quantitative finance engines and production-minded security hardening—built to run locally at **₹0 spend** with zero paid API keys.

> **Educational & Portfolio Use Only:** MintGrid does not provide investment advice and does not redistribute commercial NSE/BSE market data feeds. Optional broker and paid data API adapters are strictly bring-your-own-key for personal use.

![MintGrid Market Overview](docs/overview.png)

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
| **Portfolio Risk Engine** | `PORT <GO>` (`F7`) | Editable holdings, P&L, sector exposure, **Sharpe, Sortino, Beta vs NIFTY 50, Annualized Volatility, Max Drawdown, 95% Daily VaR**, normalized equity curve & correlation matrix |
| **Mutual Funds Explorer** | `MF <GO>` (`F8`) | Search Indian AMFI schemes via free `api.mfapi.in`, interactive NAV area chart, and 1Y/3Y CAGR calculations |
| **Indian Market News** | `NEWS <GO>` (`F9`) | Aggregated RSS wire from Economic Times, LiveMint, and Moneycontrol with source filtering |
| **India Macro / RBI** | `MACRO <GO>` | Live World Bank API charts (GDP growth, CPI inflation, FX reserves, unemployment) + RBI policy rates & catalyst calendar |
| **DCF Valuation Lab** | `<SYMBOL> DCF` | Interactive Discounted Cash Flow model with 5Y FCF schedule, Enterprise/Equity bridge, and **5×5 WACC vs Terminal Growth sensitivity matrix** |
| **Strategy Backtester** | `<SYMBOL> BT` | No-look-ahead backtest lab (SMA Golden Cross, RSI Mean Reversion, MACD, Bollinger) vs Buy & Hold with slippage bps, Sharpe, Max DD & trade log |
| **Multi-Stock Compare** | `CMP <GO>` | Overlay up to 4 Indian tickers/indices indexed to 100 with side-by-side valuation & beta comparison |
| **AI / Quant Analyst** | `<SYMBOL> AI` | Grounded ₹0 deterministic research brief out-of-the-box, with optional BYOK Gemini / OpenAI / Groq or free local **Ollama** |
| **BYO Paid / Live API Hub** | `SET <GO>` (`F10`) | Local-only, masked, gitignored provider manager + daily backup console |
| **Command Palette** | `/` or `Ctrl+K` | Autocomplete `<SYMBOL> <FUNC> <GO>` parser supporting aliases (`RIL`, `SBI`, `HDFC`, `NIFTY BANK`) |

### DCF Valuation & Sensitivity Lab
![MintGrid DCF Valuation Lab](docs/dcf.png)

---

## Security Hardening

MintGrid ships with production-grade defaults that work cleanly locally AND when self-hosted with `AUTH_ENABLED=true`:

| Control | Implementation |
| :--- | :--- |
| **Hide API keys & secrets off GitHub** | Stored only locally in gitignored `backend/data/providers.local.json` (`0o600` perms), masked on API read; CI secret-scan workflow blocks leaked keys |
| **Proper login & password hashing** | Optional `AUTH_ENABLED=true` gate using stdlib `scrypt` (`n=16384`, random 16B salt, constant-time `hmac.compare_digest`) + `HttpOnly; SameSite=Strict` HMAC-SHA256 sessions |
| **Locked admin / API-key routes** | `/api/providers*` and `/api/admin/*` require authenticated admin when `AUTH_ENABLED=true`, or strict loopback (`127.0.0.1`/`::1`) in local single-user mode |
| **Per-user data isolation** | SQLite `portfolios` table strictly scoped by `WHERE user_id = ?` with foreign-key enforcement |
| **Input & SSRF validation** | Strict Pydantic v2 regex/range checks on every form & symbol; external provider URL guard blocks `file://`, `ftp://`, private/internal IPs, and cloud metadata (`169.254.169.254`) |
| **Anti-bot rate limiting** | Sliding-window IP rate limiter (`5 attempts/min` on login/register, `180 req/min` general API) returning `HTTP 429` + `Retry-After` |
| **HTTPS & security headers** | `FORCE_HTTPS=true` redirect option, HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and strict Nginx CSP |
| **Database lockdown & daily backups** | Parameterized SQLite queries only (`WAL` + `FOREIGN KEY`), `0o600` file perms, non-root Docker user, and automated online daily SQLite backups (`7-day` rotation) in gitignored `backend/data/backups/` |
| **Debug off & hidden errors** | `DEBUG=false` by default; `APP_ENV=production` disables `/docs`, `/redoc`, `/openapi.json`; global exception handler hides stack traces and returns only a generic message + `request_id` |
| **Dependency audits & CI checks** | Automated `pytest` (including `test_security.py`), `npm audit --omit=dev`, TypeScript check, Vite build, and secret scanning on every push |

---

## Bring Your Own Paid / Real-Time API (`F10 SET`)

MintGrid runs at **₹0 spend** using free public feeds by default. If you ever want **institutional or real-time licensed feeds**, open **`SET <GO>` (`F10`)** to configure your own credentials locally—no code changes required:

- **Indian Broker APIs:** Zerodha Kite Connect, Upstox Developer API v2, DhanHQ API, Angel One SmartAPI, Shoonya (Finvasia)
- **Paid / Global Data Feeds:** Twelve Data, Alpha Vantage, Finnhub, TrueData / Global Datafeeds, or **any Custom REST Endpoint**
- **Optional AI / LLM Engines:** Ollama (free local), Google Gemini API, OpenAI API, Groq Cloud API
- **Fallback Priority Chain:** `Active Provider → Free Public Stack → SQLite TTL Cache → Deterministic Snapshot`

---

## Architecture

```mermaid
flowchart LR
    UI["React + TypeScript + Vite\n(TradingView Lightweight Charts)"]
    Auth["Optional AuthGate\n(scrypt + HttpOnly HMAC Cookie)"]
    WS["WebSocket /ws/ticker"]
    API["FastAPI REST API\n(Rate Limit + Headers + Safe Errors)"]
    Cache["SQLite WAL Cache & User DB\n(Daily Auto-Backup + 0o600)"]
    Quant["Quant Engines\n• Black-Scholes Greeks\n• DCF + 5×5 Sensitivity\n• No-Look-Ahead Backtester\n• Sharpe / Sortino / Beta / VaR"]
    Sources["Zero-Key Free Feeds\n• yfinance (.NS / .BO)\n• NSE Public Endpoints\n• World Bank Macro API\n• api.mfapi.in & RSS"]

    UI <--> Auth
    Auth <-->|"JSON REST"| API
    WS -->|"Ticker Tape"| UI
    API --> Quant
    API <--> Cache
    API --> Sources
```

---

## Quick Start (Local, ₹0 Spend)

### Clone the Repository
```bash
git clone https://github.com/Yashshu16/mintgrid.git
cd mintgrid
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
uvicorn app.main:app --host 127.0.0.1 --port 8000

# 2. Frontend (http://localhost:5173) — in a second terminal
cd frontend
npm install
npm run dev
```

### Option 3: Docker Compose (Hardened Non-Root Backend + Nginx CSP)
```bash
docker compose up --build
```
Then open **http://127.0.0.1:3000**.

---

## Running Tests & Security Checks

```bash
# Backend unit, API, and security tests
cd backend && pytest -v

# Frontend dependency audit, strict TypeScript check & production build
cd frontend && npm audit --omit=dev && npm run build
```

---

## Free Data Sources & Fallback Design

- **Equities & Indices:** [`yfinance`](https://github.com/ranaroussi/yfinance) (`.NS` / `.BO` tickers)
- **Macroeconomics:** [World Bank Open Data API](https://data.worldbank.org/) (India GDP, CPI, FX Reserves, Unemployment)
- **F&O / FII-DII:** Public NSE JSON endpoints (cookie-handshake session)
- **Mutual Funds:** [`api.mfapi.in`](https://www.mfapi.in/) (no-key AMFI mirror)
- **Financial News:** Economic Times, LiveMint, and Moneycontrol public RSS feeds
- **Charting:** [`lightweight-charts`](https://github.com/tradingview/lightweight-charts) (Apache 2.0)

*Because free public exchange endpoints can rate-limit requests or change format, MintGrid gracefully degrades to cached entries or deterministic offline reference snapshots (`SNAPSHOT` badge) so the UI remains fully testable at any time.*

---

## Author

**Abhigyan Shukla** — [@Yashshu16](https://github.com/Yashshu16)

---

## License

Released under the [MIT License](LICENSE) © 2026 Abhigyan Shukla.
