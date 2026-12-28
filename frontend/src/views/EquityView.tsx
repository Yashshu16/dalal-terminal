import React, { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { DataBadge } from '../components/DataBadge';
import { PriceChart } from '../components/PriceChart';
import { api } from '../services/api';
import type { HistoryResponse, StockQuote } from '../types/terminal';
import { deltaColor, fmtCr, fmtInr, fmtNum, fmtSignedPct, fmtVol } from '../utils/format';

interface EquityViewProps {
  symbol: string;
  onSelectSymbol: (sym: string) => void;
  onOpenOptions: (sym: string) => void;
}

const RANGES = ['1D', '1W', '1M', '3M', '6M', '1Y', '2Y', '5Y'];
const QUICK_SYMBOLS = ['RELIANCE', 'HDFCBANK', 'TCS', 'ICICIBANK', 'INFY', 'SBIN', 'NIFTY50', 'BANKNIFTY'];

export const EquityView: React.FC<EquityViewProps> = ({ symbol, onSelectSymbol, onOpenOptions }) => {
  const [range, setRange] = useState('6M');
  const [quote, setQuote] = useState<StockQuote | null>(null);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [showSma20, setShowSma20] = useState(true);
  const [showSma50, setShowSma50] = useState(true);
  const [showEma20, setShowEma20] = useState(false);
  const [showBb, setShowBb] = useState(false);
  const [oscillator, setOscillator] = useState<'RSI' | 'MACD' | 'NONE'>('RSI');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([api.getQuote(symbol), api.getHistory(symbol, range)])
      .then(([q, h]) => {
        if (active) {
          setQuote(q);
          setHistory(h);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [symbol, range]);

  const w52Pct =
    quote && quote.week52_high > quote.week52_low
      ? Math.max(0, Math.min(100, ((quote.price - quote.week52_low) / (quote.week52_high - quote.week52_low)) * 100))
      : 50;

  return (
    <div className="flex h-full flex-col gap-2.5">
      {/* Quick Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_SYMBOLS.map((sym) => (
            <button
              key={sym}
              onClick={() => onSelectSymbol(sym)}
              className={`num border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                sym === symbol
                  ? 'border-terminal-amber bg-terminal-amber text-black'
                  : 'border-terminal-border bg-terminal-panel text-terminal-muted hover:text-terminal-text'
              }`}
            >
              {sym}
            </button>
          ))}
        </div>
        <button
          onClick={() => onOpenOptions(symbol === 'NIFTY50' ? 'NIFTY' : symbol)}
          className="num flex items-center gap-1.5 border border-terminal-cyan/50 bg-terminal-cyan/10 px-2.5 py-1 text-[10px] font-semibold text-terminal-cyan hover:bg-terminal-cyan/20"
        >
          <Activity className="h-3 w-3" /> OPTION CHAIN ({symbol})
        </button>
      </div>

      {/* Main Split */}
      <div className="grid flex-1 grid-cols-1 xl:grid-cols-4 gap-2.5 min-h-0">
        {/* Left: Chart & Controls */}
        <div className="terminal-panel flex flex-col xl:col-span-3 p-2.5 gap-2">
          {/* Quote Strip */}
          {quote && (
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-terminal-border pb-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="num text-base font-bold text-terminal-amber">{quote.symbol}</span>
                  <span className="text-xs text-terminal-muted">{quote.name}</span>
                  <span className="num rounded bg-terminal-panel2 px-1.5 py-0.5 text-[9px] text-terminal-cyan">
                    {quote.exchange} · {quote.sector}
                  </span>
                  <DataBadge source={history?.data_source ?? quote.data_source} />
                </div>
              </div>
              <div className="flex items-baseline gap-3">
                <span className="num text-2xl font-bold text-terminal-text">
                  {quote.exchange === 'INDEX' ? fmtNum(quote.price) : fmtInr(quote.price)}
                </span>
                <span className={`num text-sm font-semibold ${deltaColor(quote.change_pct)}`}>
                  {quote.change >= 0 ? '+' : ''}
                  {fmtNum(quote.change)} ({fmtSignedPct(quote.change_pct)})
                </span>
              </div>
            </div>
          )}

          {/* Range + Indicator Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {RANGES.map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={`num px-2 py-0.5 text-[10px] font-semibold border ${
                    range === r
                      ? 'border-terminal-amber bg-terminal-amber/20 text-terminal-amber'
                      : 'border-terminal-border text-terminal-muted hover:text-terminal-text'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {[
                { label: 'SMA20', active: showSma20, toggle: () => setShowSma20((v) => !v), color: 'text-terminal-amber' },
                { label: 'SMA50', active: showSma50, toggle: () => setShowSma50((v) => !v), color: 'text-terminal-cyan' },
                { label: 'EMA20', active: showEma20, toggle: () => setShowEma20((v) => !v), color: 'text-purple-400' },
                { label: 'BB', active: showBb, toggle: () => setShowBb((v) => !v), color: 'text-slate-300' },
              ].map((ind) => (
                <button
                  key={ind.label}
                  onClick={ind.toggle}
                  className={`num px-2 py-0.5 text-[10px] border ${
                    ind.active
                      ? `border-terminal-borderBright bg-terminal-panel2 ${ind.color} font-bold`
                      : 'border-terminal-border text-terminal-dim hover:text-terminal-muted'
                  }`}
                >
                  {ind.label}
                </button>
              ))}
              <span className="mx-1 text-terminal-border">|</span>
              {(['RSI', 'MACD', 'NONE'] as const).map((osc) => (
                <button
                  key={osc}
                  onClick={() => setOscillator(osc)}
                  className={`num px-2 py-0.5 text-[10px] border ${
                    oscillator === osc
                      ? 'border-terminal-cyan bg-terminal-cyan/15 text-terminal-cyan font-bold'
                      : 'border-terminal-border text-terminal-dim'
                  }`}
                >
                  {osc}
                </button>
              ))}
            </div>
          </div>

          {/* TradingView Lightweight Charts */}
          <div className="flex-1 min-h-[420px]">
            {loading || !history ? (
              <div className="flex h-[420px] items-center justify-center num text-xs text-terminal-amber">
                Loading {symbol} candles ({range})...
              </div>
            ) : (
              <PriceChart
                history={history}
                showSma20={showSma20}
                showSma50={showSma50}
                showEma20={showEma20}
                showBb={showBb}
                oscillator={oscillator}
              />
            )}
          </div>
        </div>

        {/* Right: Security Description & Technicals */}
        <div className="flex flex-col gap-2.5">
          {quote && (
            <div className="terminal-panel">
              <div className="terminal-header px-3 py-1.5 num text-[10px] font-bold tracking-[0.14em] text-terminal-amber">
                DES · FUNDAMENTALS
              </div>
              <div className="divide-y divide-terminal-border/50 text-[11px]">
                {[
                  ['Open', fmtNum(quote.open)],
                  ['Day High / Low', `${fmtNum(quote.high)} / ${fmtNum(quote.low)}`],
                  ['Prev Close', fmtNum(quote.prev_close)],
                  ['Volume', fmtVol(quote.volume)],
                  ['Market Cap', fmtCr(quote.market_cap_cr)],
                  ['P/E Ratio', quote.pe_ratio ? fmtNum(quote.pe_ratio, 1) : '—'],
                  ['P/B Ratio', quote.pb_ratio ? fmtNum(quote.pb_ratio, 2) : '—'],
                  ['ROE %', quote.roe_pct ? `${fmtNum(quote.roe_pct, 1)}%` : '—'],
                  ['Dividend Yield', quote.div_yield_pct ? `${fmtNum(quote.div_yield_pct, 2)}%` : '—'],
                  ['Beta (vs NIFTY)', fmtNum(quote.beta, 2)],
                  ['Index Weight', quote.weight_pct ? `${fmtNum(quote.weight_pct, 2)}%` : '—'],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between px-3 py-1.5">
                    <span className="text-terminal-muted">{k}</span>
                    <span className="num font-semibold text-terminal-text">{v}</span>
                  </div>
                ))}
              </div>

              {/* 52-Week Range */}
              <div className="border-t border-terminal-border p-3">
                <div className="num flex justify-between text-[9px] text-terminal-muted mb-1">
                  <span>52W LOW</span>
                  <span>52W RANGE</span>
                  <span>52W HIGH</span>
                </div>
                <div className="relative h-2 w-full bg-terminal-panel2">
                  <div
                    className="h-full bg-gradient-to-r from-terminal-red via-terminal-amber to-terminal-green"
                    style={{ width: `${w52Pct}%` }}
                  />
                  <div
                    className="absolute top-1/2 h-3.5 w-1 -translate-y-1/2 bg-white shadow"
                    style={{ left: `calc(${w52Pct}% - 2px)` }}
                  />
                </div>
                <div className="num flex justify-between text-[10px] text-terminal-text mt-1">
                  <span>{fmtNum(quote.week52_low)}</span>
                  <span className="text-terminal-amber">{w52Pct.toFixed(0)}%</span>
                  <span>{fmtNum(quote.week52_high)}</span>
                </div>
              </div>
            </div>
          )}

          {/* Technical Summary */}
          {history && (
            <div className="terminal-panel">
              <div className="terminal-header px-3 py-1.5 num text-[10px] font-bold tracking-[0.14em] text-terminal-cyan">
                TA · SIGNAL SUMMARY
              </div>
              <div className="p-3 space-y-2 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-terminal-muted">Trend (SMA 20/50)</span>
                  <span
                    className={`num rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      history.indicators.summary.trend === 'BULLISH'
                        ? 'bg-terminal-green/15 text-terminal-green'
                        : history.indicators.summary.trend === 'BEARISH'
                          ? 'bg-terminal-red/15 text-terminal-red'
                          : 'bg-terminal-panel2 text-terminal-muted'
                    }`}
                  >
                    {history.indicators.summary.trend}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-terminal-muted">RSI (14)</span>
                  <span className="num font-semibold text-terminal-text">
                    {history.indicators.summary.rsi14}{' '}
                    <span className="text-[9px] text-terminal-amber">
                      ({history.indicators.summary.rsi_zone})
                    </span>
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-terminal-muted">SMA 20</span>
                  <span className="num text-terminal-amber">{fmtNum(history.indicators.summary.sma20)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-terminal-muted">SMA 50</span>
                  <span className="num text-terminal-cyan">{fmtNum(history.indicators.summary.sma50)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
