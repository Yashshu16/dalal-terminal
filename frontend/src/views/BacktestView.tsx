import React, { useEffect, useRef, useState } from 'react';
import { ColorType, createChart, type Time } from 'lightweight-charts';
import { Play } from 'lucide-react';
import { DataBadge } from '../components/DataBadge';
import { api } from '../services/api';
import type { BacktestResponse, BacktestStrategy } from '../types/terminal';
import { deltaColor, fmtInr, fmtNum, fmtSignedPct } from '../utils/format';

export const BacktestView: React.FC<{ initialSymbol?: string }> = ({ initialSymbol = 'RELIANCE' }) => {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [strategy, setStrategy] = useState('SMA_CROSS');
  const [range, setRange] = useState('2Y');
  const [capital, setCapital] = useState(100000);
  const [slippage, setSlippage] = useState(10);
  const [strategies, setStrategies] = useState<BacktestStrategy[]>([]);
  const [result, setResult] = useState<BacktestResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const chartRef = useRef<HTMLDivElement>(null);

  const run = () => {
    setLoading(true);
    api
      .runBacktest({ symbol, strategy, range, initial_capital: capital, slippage_bps: slippage })
      .then(setResult)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    api.getBacktestStrategies().then((r) => setStrategies(r.strategies)).catch(() => {});
    run();
  }, []);

  useEffect(() => {
    const el = chartRef.current;
    if (!el || !result || result.curve.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight || 280,
      layout: {
        background: { type: ColorType.Solid, color: '#080c12' },
        textColor: '#8fa0b8',
        fontFamily: 'JetBrains Mono, Consolas, monospace',
        fontSize: 10,
      },
      grid: { vertLines: { color: '#141c28' }, horzLines: { color: '#141c28' } },
      rightPriceScale: { borderColor: '#1e2736', scaleMargins: { top: 0.1, bottom: 0.1 } },
      timeScale: { borderColor: '#1e2736' },
    });

    const stratLine = chart.addLineSeries({ color: '#ff9900', lineWidth: 2, title: 'STRATEGY' });
    stratLine.setData(result.curve.map((c) => ({ time: c.time as Time, value: c.strategy })));

    const bhLine = chart.addLineSeries({ color: '#00d4ff', lineWidth: 2, title: 'BUY & HOLD' });
    bhLine.setData(result.curve.map((c) => ({ time: c.time as Time, value: c.buy_hold })));

    chart.timeScale().fitContent();
    const ro = new ResizeObserver(() => {
      if (chartRef.current) {
        chart.applyOptions({ width: chartRef.current.clientWidth, height: chartRef.current.clientHeight || 280 });
      }
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [result]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
            BT · STRATEGY BACKTESTER LAB
          </h1>
          {result && <DataBadge source={result.data_source} />}
        </div>
        <span className="num text-[9.5px] text-terminal-dim">T-1 SIGNAL EXECUTION (NO LOOK-AHEAD BIAS)</span>
      </div>

      {/* Controls */}
      <div className="terminal-panel flex flex-wrap items-end gap-2 p-2.5 text-[10px]">
        <label className="space-y-0.5">
          <span className="num text-terminal-dim">SYMBOL</span>
          <input
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            className="num block w-28 border border-terminal-border bg-[#06090e] px-2 py-1 text-terminal-amber focus:border-terminal-amber focus:outline-none"
          />
        </label>
        <label className="space-y-0.5">
          <span className="num text-terminal-dim">STRATEGY</span>
          <select
            value={strategy}
            onChange={(e) => setStrategy(e.target.value)}
            className="num block h-7 min-w-[210px] border border-terminal-border bg-[#06090e] px-2 text-terminal-text focus:border-terminal-amber focus:outline-none"
          >
            {(strategies.length ? strategies : [{ id: 'SMA_CROSS', name: 'SMA 20 / 50 Golden Cross', desc: '' }]).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-0.5">
          <span className="num text-terminal-dim">RANGE</span>
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="num block h-7 min-w-[72px] border border-terminal-border bg-[#06090e] px-2 text-terminal-text focus:border-terminal-amber focus:outline-none"
          >
            {['1Y', '2Y', '5Y'].map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-0.5">
          <span className="num text-terminal-dim">CAPITAL (₹)</span>
          <input
            type="number"
            value={capital}
            onChange={(e) => setCapital(Number(e.target.value))}
            className="num block w-28 border border-terminal-border bg-[#06090e] px-2 py-1 text-terminal-text"
          />
        </label>
        <label className="space-y-0.5">
          <span className="num text-terminal-dim">SLIPPAGE (bps)</span>
          <input
            type="number"
            value={slippage}
            onChange={(e) => setSlippage(Number(e.target.value))}
            className="num block w-20 border border-terminal-border bg-[#06090e] px-2 py-1 text-terminal-text"
          />
        </label>
        <button
          onClick={run}
          disabled={loading}
          className="num flex items-center gap-1.5 bg-terminal-amber px-3 py-1 text-[10px] font-bold text-black hover:bg-[#ffaa2b]"
        >
          <Play className="h-3 w-3" /> {loading ? 'RUNNING...' : 'RUN BACKTEST'}
        </button>
      </div>

      {result && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-1.5">
            {[
              ['FINAL EQUITY', fmtInr(result.final_equity, 0), 'text-terminal-text'],
              ['STRATEGY RET', fmtSignedPct(result.metrics.total_return_pct), deltaColor(result.metrics.total_return_pct)],
              ['BUY & HOLD', fmtSignedPct(result.metrics.buy_hold_return_pct), deltaColor(result.metrics.buy_hold_return_pct)],
              ['ALPHA', fmtSignedPct(result.metrics.alpha_pct), deltaColor(result.metrics.alpha_pct)],
              ['SHARPE', result.metrics.sharpe_ratio.toFixed(2), 'text-terminal-cyan'],
              ['MAX DRAWDOWN', `${result.metrics.max_drawdown_pct.toFixed(1)}%`, 'text-terminal-red'],
              ['WIN RATE', `${result.metrics.win_rate_pct.toFixed(1)}% (${result.metrics.num_trades})`, 'text-terminal-amber'],
              ['PROFIT FACTOR', result.metrics.profit_factor.toFixed(2), 'text-terminal-green'],
            ].map(([label, val, cls]) => (
              <div key={String(label)} className="terminal-panel p-2">
                <div className="num text-[9px] text-terminal-dim">{label}</div>
                <div className={`num mt-0.5 text-xs font-bold ${cls}`}>{val}</div>
              </div>
            ))}
          </div>

          <div className="terminal-panel p-2.5">
            <div className="num mb-1.5 flex items-center justify-between text-[10px]">
              <span className="font-bold text-terminal-amber">
                EQUITY CURVE · {result.symbol} ({result.bars} BARS)
              </span>
              <span className="space-x-3">
                <span className="text-terminal-amber">━ STRATEGY</span>
                <span className="text-terminal-cyan">━ BUY & HOLD</span>
              </span>
            </div>
            <div ref={chartRef} className="h-[280px] w-full border border-terminal-border bg-[#080c12]" />
          </div>

          {/* Trade Log */}
          <div className="terminal-panel overflow-x-auto">
            <div className="terminal-header px-3 py-1.5 num text-[10px] font-bold text-terminal-cyan">
              TRADE LOG ({result.trades.length} RECENT)
            </div>
            <table className="w-full num text-[10.5px]">
              <thead>
                <tr className="border-b border-terminal-border text-[9px] text-terminal-dim">
                  <th className="px-3 py-1.5 text-left">ENTRY DATE</th>
                  <th className="px-3 py-1.5 text-left">EXIT DATE</th>
                  <th className="px-3 py-1.5 text-right">ENTRY ₹</th>
                  <th className="px-3 py-1.5 text-right">EXIT ₹</th>
                  <th className="px-3 py-1.5 text-right">RETURN %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-terminal-border/40">
                {result.trades.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-3 text-center text-terminal-dim">
                      No trades triggered in this window. Try a longer range or different strategy.
                    </td>
                  </tr>
                ) : (
                  result.trades.map((t, idx) => (
                    <tr key={idx} className="hover:bg-terminal-hover">
                      <td className="px-3 py-1.5 text-terminal-text">{t.entry_date}</td>
                      <td className="px-3 py-1.5 text-terminal-muted">{t.exit_date}</td>
                      <td className="px-3 py-1.5 text-right">{fmtNum(t.entry_price)}</td>
                      <td className="px-3 py-1.5 text-right">{fmtNum(t.exit_price)}</td>
                      <td className={`px-3 py-1.5 text-right font-bold ${deltaColor(t.return_pct)}`}>
                        {fmtSignedPct(t.return_pct)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
