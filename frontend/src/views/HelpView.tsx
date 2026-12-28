import React from 'react';

const COMMANDS = [
  ['TOP <GO>', 'India Market Overview (Indices, Breadth, Mini-Heatmap, Movers, News)'],
  ['RELIANCE GP <GO>', 'Interactive Candlestick + Volume + SMA/EMA/BB/RSI/MACD Chart'],
  ['TCS DES <GO>', 'Company Description, Valuation Ratios & 52-Week Range'],
  ['NIFTY OPT <GO>', 'Option Chain, OI Profile, Max Pain, PCR & Black-Scholes Greeks Pricer'],
  ['BANKNIFTY OPT', 'Bank Nifty F&O Chain & Volatility Smile Snapshot'],
  ['FII <GO>', 'FII / DII Daily Institutional Cash Flow Monitor (₹ Cr)'],
  ['MAP <GO>', 'NIFTY 50 Sector Weight-Sized Treemap Heatmap'],
  ['SCR <GO>', 'Equity Screener (Filter by Sector, Max P/E, Min ROE, Export CSV)'],
  ['PORT <GO>', 'Portfolio Risk Engine (Sharpe, Sortino, Beta, VaR 95%, Correlation)'],
  ['MF <GO>', 'AMFI Mutual Fund Explorer & Historical NAV Chart (api.mfapi.in)'],
  ['NEWS <GO>', 'Indian Market RSS Wire (Economic Times, LiveMint, Moneycontrol)'],
  ['MACRO <GO>', 'India GDP, CPI, Forex Reserves (World Bank API) & RBI Rates'],
  ['DCF <GO>', 'Intrinsic DCF Valuation & 5×5 WACC vs Growth Sensitivity Matrix'],
  ['BT <GO>', 'Strategy Backtester Lab (SMA Cross, RSI MR, MACD, Bollinger)'],
  ['CMP <GO>', 'Multi-Stock Relative Performance & Factor Comparison (up to 4)'],
  ['AI <GO>', 'Grounded Quant Research Brief & Optional Ollama / BYOK LLM'],
  ['SET <GO>', 'BYO Paid / Live Broker API & LLM Key Hub (local-only, gitignored)'],
];

export const HelpView: React.FC<{ onExecute: (cmd: string) => void }> = ({ onExecute }) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
      <div className="terminal-panel">
        <div className="terminal-header px-3 py-2 num text-[10px] font-bold tracking-[0.14em] text-terminal-amber">
          COMMAND REFERENCE (CLICK TO RUN)
        </div>
        <div className="divide-y divide-terminal-border/50">
          {COMMANDS.map(([cmd, desc]) => (
            <button
              key={cmd}
              onClick={() => onExecute(cmd)}
              className="flex w-full items-start gap-3 px-3 py-2 text-left hover:bg-terminal-hover transition-colors"
            >
              <span className="num w-36 shrink-0 font-bold text-[11px] text-terminal-amber">{cmd}</span>
              <span className="text-[11px] text-terminal-muted">{desc}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="terminal-panel p-3 space-y-2">
          <div className="num text-[10px] font-bold tracking-[0.14em] text-terminal-cyan">
            KEYBOARD SHORTCUTS
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] num">
            {[
              ['/ or Ctrl+K', 'Focus Command Bar'],
              ['F1 – F9', 'Jump Between Modules'],
              ['↑ / ↓ + Enter', 'Navigate Autocomplete'],
              ['Esc', 'Close Suggestions'],
            ].map(([k, v]) => (
              <div key={k} className="bg-terminal-panel2 border border-terminal-border p-2">
                <div className="text-terminal-amber font-bold">{k}</div>
                <div className="text-[10px] text-terminal-muted font-sans">{v}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="terminal-panel p-3 space-y-2 text-[11px] text-terminal-muted leading-relaxed">
          <div className="num text-[10px] font-bold tracking-[0.14em] text-terminal-green">
            ₹0 ZERO-COST OPEN-SOURCE ARCHITECTURE
          </div>
          <p>
            DalalTerminal runs completely locally with <strong className="text-terminal-text">zero paid API keys</strong>:
            FastAPI + SQLite TTL cache + yfinance (`.NS`/`.BO`), public NSE endpoints, `api.mfapi.in`, and RSS news feeds,
            paired with deterministic offline snapshot fallbacks so every chart and analytics module works reliably even
            outside market hours or offline.
          </p>
          <p className="text-[10px] text-terminal-amber/90">
            Disclaimer: Intended strictly for educational, portfolio, and personal research use. DalalTerminal does not
            provide investment advice or redistribute licensed commercial exchange feeds.
          </p>
        </div>
      </div>
    </div>
  );
};
