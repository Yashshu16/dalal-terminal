import React, { useEffect, useRef, useState } from 'react';
import { ColorType, createChart, type Time } from 'lightweight-charts';
import { Search } from 'lucide-react';
import { DataBadge } from '../components/DataBadge';
import { api } from '../services/api';
import type { MfDetailResponse, MfSearchItem } from '../types/terminal';
import { fmtNum, fmtSignedPct } from '../utils/format';

export const MutualFundsView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [funds, setFunds] = useState<MfSearchItem[]>([]);
  const [selectedCode, setSelectedCode] = useState<number>(122639);
  const [detail, setDetail] = useState<MfDetailResponse | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      api.searchMf(query).then((res) => setFunds(res.results)).catch(() => {});
    }, 220);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    api.getMfScheme(selectedCode).then(setDetail).catch(() => {});
  }, [selectedCode]);

  useEffect(() => {
    const el = chartRef.current;
    if (!el || !detail || detail.history.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight || 340,
      layout: {
        background: { type: ColorType.Solid, color: '#080c12' },
        textColor: '#8fa0b8',
        fontFamily: 'JetBrains Mono, Consolas, monospace',
        fontSize: 10,
      },
      grid: { vertLines: { color: '#141c28' }, horzLines: { color: '#141c28' } },
      rightPriceScale: { borderColor: '#1e2736' },
      timeScale: { borderColor: '#1e2736' },
    });

    const area = chart.addAreaSeries({
      lineColor: '#ff9900',
      topColor: 'rgba(255, 153, 0, 0.30)',
      bottomColor: 'rgba(255, 153, 0, 0.02)',
      lineWidth: 2,
    });
    area.setData(detail.history.map((p) => ({ time: p.time as Time, value: p.value })));
    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (chartRef.current) {
        chart.applyOptions({ width: chartRef.current.clientWidth, height: chartRef.current.clientHeight || 340 });
      }
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [detail]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-2.5 h-full">
      {/* Left: Search & List */}
      <div className="terminal-panel flex flex-col max-h-[calc(100vh-145px)]">
        <div className="terminal-header p-2.5 space-y-2">
          <div className="num text-[10px] font-bold tracking-[0.14em] text-terminal-amber">
            MF · AMFI MUTUAL FUND EXPLORER
          </div>
          <div className="relative">
            <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-terminal-dim" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search via api.mfapi.in (e.g. Parag, Nifty, SBI)"
              className="num w-full border border-terminal-border bg-[#06090e] pl-7 pr-2 py-1 text-[11px] text-terminal-text focus:border-terminal-amber focus:outline-none"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-terminal-border/40">
          {funds.map((f) => (
            <button
              key={f.scheme_code}
              onClick={() => setSelectedCode(f.scheme_code)}
              className={`w-full px-3 py-2 text-left transition-colors ${
                selectedCode === f.scheme_code
                  ? 'bg-terminal-amber/15 border-l-2 border-terminal-amber'
                  : 'hover:bg-terminal-hover'
              }`}
            >
              <div className="text-[11px] font-medium text-terminal-text leading-snug">{f.scheme_name}</div>
              <div className="num mt-0.5 flex items-center justify-between text-[9px] text-terminal-dim">
                <span>CODE: {f.scheme_code}</span>
                <span className="text-terminal-cyan">{f.category}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Right: NAV Chart & Stats */}
      <div className="terminal-panel xl:col-span-2 flex flex-col p-3 gap-3">
        {detail ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-terminal-border pb-2.5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="num text-[10px] font-bold text-terminal-cyan">AMFI #{detail.scheme_code}</span>
                  <DataBadge source={detail.data_source} />
                </div>
                <h2 className="mt-1 text-sm font-bold text-terminal-text">{detail.scheme_name}</h2>
                <p className="text-[11px] text-terminal-muted">
                  {detail.fund_house} · {detail.scheme_category}
                </p>
              </div>
              <div className="text-right">
                <div className="num text-[9px] text-terminal-dim">NAV ({detail.latest_date})</div>
                <div className="num text-2xl font-bold text-terminal-amber">₹{fmtNum(detail.latest_nav, 2)}</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="bg-terminal-panel2 p-2.5 border border-terminal-border">
                <div className="num text-[9px] text-terminal-dim">1Y CAGR</div>
                <div className={`num text-base font-bold ${(detail.cagr_1y ?? 0) >= 0 ? 'text-terminal-green' : 'text-terminal-red'}`}>
                  {detail.cagr_1y !== null ? fmtSignedPct(detail.cagr_1y) : '—'}
                </div>
              </div>
              <div className="bg-terminal-panel2 p-2.5 border border-terminal-border">
                <div className="num text-[9px] text-terminal-dim">3Y CAGR</div>
                <div className={`num text-base font-bold ${(detail.cagr_3y ?? 0) >= 0 ? 'text-terminal-green' : 'text-terminal-red'}`}>
                  {detail.cagr_3y !== null ? fmtSignedPct(detail.cagr_3y) : '—'}
                </div>
              </div>
              <div className="bg-terminal-panel2 p-2.5 border border-terminal-border">
                <div className="num text-[9px] text-terminal-dim">HISTORY POINTS</div>
                <div className="num text-base font-bold text-terminal-cyan">{detail.history.length}</div>
              </div>
            </div>

            <div ref={chartRef} className="min-h-[340px] flex-1 w-full border border-terminal-border bg-[#080c12]" />
          </>
        ) : (
          <div className="num p-6 text-xs text-terminal-amber">Loading mutual fund NAV history...</div>
        )}
      </div>
    </div>
  );
};
