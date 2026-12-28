import React, { useEffect, useRef, useState } from 'react';
import { ColorType, createChart, type Time } from 'lightweight-charts';
import { api } from '../services/api';
import type { CompareResponse } from '../types/terminal';
import { deltaColor, fmtCr, fmtNum, fmtSignedPct } from '../utils/format';

const COLORS = ['#ff9900', '#00d4ff', '#00d66f', '#ff3b5c'];
const RANGES = ['3M', '6M', '1Y', '2Y', '5Y'];

export const CompareView: React.FC = () => {
  const [rawInput, setRawInput] = useState('RELIANCE, TCS, HDFCBANK, NIFTY50');
  const [symbols, setSymbols] = useState(['RELIANCE', 'TCS', 'HDFCBANK', 'NIFTY50']);
  const [range, setRange] = useState('1Y');
  const [data, setData] = useState<CompareResponse | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.getCompare(symbols, range).then(setData).catch(() => {});
  }, [symbols, range]);

  useEffect(() => {
    const el = chartRef.current;
    if (!el || !data || data.series.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight || 330,
      layout: {
        background: { type: ColorType.Solid, color: '#080c12' },
        textColor: '#8fa0b8',
        fontFamily: 'JetBrains Mono, Consolas, monospace',
        fontSize: 10,
      },
      grid: { vertLines: { color: '#141c28' }, horzLines: { color: '#141c28' } },
      rightPriceScale: { borderColor: '#1e2736', scaleMargins: { top: 0.12, bottom: 0.12 } },
      timeScale: { borderColor: '#1e2736' },
    });

    data.series.forEach((s, idx) => {
      const line = chart.addLineSeries({
        color: COLORS[idx % COLORS.length],
        lineWidth: 2,
        title: s.symbol,
      });
      line.setData(s.points.map((p) => ({ time: p.time as Time, value: p.value })));
    });

    chart.timeScale().fitContent();
    const ro = new ResizeObserver(() => {
      if (chartRef.current) {
        chart.applyOptions({ width: chartRef.current.clientWidth, height: chartRef.current.clientHeight || 330 });
      }
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [data]);

  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = rawInput
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 4);
    if (parsed.length > 0) setSymbols(parsed);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
          CMP · MULTI-ASSET RELATIVE COMPARISON (INDEXED TO 100)
        </h1>
        <div className="flex items-center gap-1">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`num border px-2 py-0.5 text-[10px] font-semibold ${
                range === r ? 'border-terminal-amber bg-terminal-amber text-black' : 'border-terminal-border bg-terminal-panel text-terminal-muted'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={apply} className="terminal-panel flex flex-wrap items-center gap-2 p-2.5">
        <input
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value.toUpperCase())}
          placeholder="Up to 4 comma-separated symbols (e.g. RELIANCE, TCS, INFY, NIFTY50)"
          className="num flex-1 min-w-[240px] border border-terminal-border bg-[#06090e] px-2.5 py-1 text-[11px] text-terminal-amber focus:border-terminal-amber focus:outline-none"
        />
        <button type="submit" className="num bg-terminal-amber px-3 py-1 text-[10px] font-bold text-black hover:bg-[#ffaa2b]">
          COMPARE
        </button>
      </form>

      {data && (
        <>
          <div className="terminal-panel p-2.5">
            <div className="mb-2 flex flex-wrap gap-3 num text-[10px]">
              {data.series.map((s, idx) => (
                <span key={s.symbol} className="flex items-center gap-1.5">
                  <span className="h-2 w-3 inline-block" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                  <span className="font-bold text-terminal-text">{s.symbol}</span>
                  <span className={deltaColor(s.total_return_pct)}>{fmtSignedPct(s.total_return_pct)}</span>
                </span>
              ))}
            </div>
            <div ref={chartRef} className="h-[330px] w-full border border-terminal-border bg-[#080c12]" />
          </div>

          <div className="terminal-panel overflow-x-auto">
            <table className="w-full num text-[11px]">
              <thead>
                <tr className="bg-terminal-panel2 border-b border-terminal-border text-[9px] text-terminal-dim">
                  <th className="px-3 py-2 text-left">SYMBOL</th>
                  <th className="px-3 py-2 text-left">SECTOR</th>
                  <th className="px-3 py-2 text-right">LTP</th>
                  <th className="px-3 py-2 text-right">{range} RETURN</th>
                  <th className="px-3 py-2 text-right">MCAP</th>
                  <th className="px-3 py-2 text-right">P/E</th>
                  <th className="px-3 py-2 text-right">P/B</th>
                  <th className="px-3 py-2 text-right">ROE %</th>
                  <th className="px-3 py-2 text-right">DIV %</th>
                  <th className="px-3 py-2 text-right">BETA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-terminal-border/40">
                {data.fundamentals.map((f, idx) => (
                  <tr key={f.symbol} className="hover:bg-terminal-hover">
                    <td className="px-3 py-1.5 font-bold" style={{ color: COLORS[idx % COLORS.length] }}>
                      {f.symbol}
                    </td>
                    <td className="px-3 py-1.5 text-terminal-muted">{f.sector}</td>
                    <td className="px-3 py-1.5 text-right">{fmtNum(f.price)}</td>
                    <td className={`px-3 py-1.5 text-right font-bold ${deltaColor(f.total_return_pct)}`}>
                      {fmtSignedPct(f.total_return_pct)}
                    </td>
                    <td className="px-3 py-1.5 text-right text-terminal-muted">{fmtCr(f.market_cap_cr)}</td>
                    <td className="px-3 py-1.5 text-right">{f.pe_ratio ? fmtNum(f.pe_ratio, 1) : '—'}</td>
                    <td className="px-3 py-1.5 text-right">{f.pb_ratio ? fmtNum(f.pb_ratio, 1) : '—'}</td>
                    <td className="px-3 py-1.5 text-right text-terminal-green">{f.roe_pct ? `${fmtNum(f.roe_pct, 1)}%` : '—'}</td>
                    <td className="px-3 py-1.5 text-right">{f.div_yield_pct ? `${fmtNum(f.div_yield_pct, 2)}%` : '—'}</td>
                    <td className="px-3 py-1.5 text-right text-terminal-cyan">{fmtNum(f.beta, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
