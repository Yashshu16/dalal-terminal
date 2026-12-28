import React, { useEffect, useState } from 'react';
import { ArrowUpRight, TrendingDown, TrendingUp } from 'lucide-react';
import { DataBadge } from '../components/DataBadge';
import { api } from '../services/api';
import type { HeatmapResponse, NewsResponse, OverviewResponse, StockQuote, ViewKey } from '../types/terminal';
import { deltaColor, fmtNum, fmtSignedPct, fmtVol, heatmapBg } from '../utils/format';

interface OverviewViewProps {
  onSelectSymbol: (sym: string) => void;
  onNavigate: (view: ViewKey) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ onSelectSymbol, onNavigate }) => {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [heatmap, setHeatmap] = useState<HeatmapResponse | null>(null);
  const [news, setNews] = useState<NewsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getOverview(), api.getHeatmap(), api.getNews('All')])
      .then(([ov, hm, nw]) => {
        setOverview(ov);
        setHeatmap(hm);
        setNews(nw);
      })
      .catch((e) => setError(String(e)));
  }, []);

  if (error) {
    return (
      <div className="terminal-panel p-6 num text-xs text-terminal-red">
        Failed to load market overview: {error}. Ensure the FastAPI backend is running on port 8000.
      </div>
    );
  }

  if (!overview) {
    return <div className="num p-6 text-xs text-terminal-amber">Loading Dalal Street market pulse...</div>;
  }

  const totalBreadth = overview.breadth.advancers + overview.breadth.decliners + overview.breadth.unchanged;
  const advPct = (overview.breadth.advancers / Math.max(totalBreadth, 1)) * 100;
  const decPct = (overview.breadth.decliners / Math.max(totalBreadth, 1)) * 100;

  const renderMovers = (title: string, rows: StockQuote[], accent: 'green' | 'red' | 'cyan') => (
    <div className="terminal-panel flex flex-col">
      <div className="terminal-header flex items-center justify-between px-3 py-1.5">
        <span
          className={`num text-[10px] font-bold tracking-[0.14em] ${
            accent === 'green' ? 'text-terminal-green' : accent === 'red' ? 'text-terminal-red' : 'text-terminal-cyan'
          }`}
        >
          {title}
        </span>
        <span className="num text-[9px] text-terminal-dim">NSE</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="num border-b border-terminal-border/70 text-[9px] text-terminal-dim uppercase">
              <th className="px-2.5 py-1.5 text-left">Symbol</th>
              <th className="px-2.5 py-1.5 text-right">LTP</th>
              <th className="px-2.5 py-1.5 text-right">Chg %</th>
              <th className="px-2.5 py-1.5 text-right">{accent === 'cyan' ? 'Vol' : 'P/E'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-terminal-border/40">
            {rows.map((s) => (
              <tr
                key={s.symbol}
                onClick={() => onSelectSymbol(s.symbol)}
                className="cursor-pointer hover:bg-terminal-hover transition-colors"
              >
                <td className="px-2.5 py-1.5">
                  <div className="num font-semibold text-terminal-text">{s.symbol}</div>
                  <div className="text-[9px] text-terminal-dim truncate max-w-[120px]">{s.sector}</div>
                </td>
                <td className="num px-2.5 py-1.5 text-right text-terminal-text">{fmtNum(s.price)}</td>
                <td className={`num px-2.5 py-1.5 text-right font-semibold ${deltaColor(s.change_pct)}`}>
                  {fmtSignedPct(s.change_pct)}
                </td>
                <td className="num px-2.5 py-1.5 text-right text-terminal-muted">
                  {accent === 'cyan' ? fmtVol(s.volume) : fmtNum(s.pe_ratio, 1)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-2.5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
            TOP · INDIA MARKET OVERVIEW
          </h1>
          <DataBadge source={overview.data_source} />
        </div>
        <div className="num flex items-center gap-2 text-[10px] text-terminal-muted">
          <span>BREADTH (NIFTY 40):</span>
          <span className="text-terminal-green font-semibold">▲ {overview.breadth.advancers}</span>
          <span className="text-terminal-red font-semibold">▼ {overview.breadth.decliners}</span>
          <span className="text-terminal-cyan">A/D {overview.breadth.ratio}</span>
        </div>
      </div>

      {/* Benchmark Index Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-1.5">
        {overview.indices.map((idx) => (
          <button
            key={idx.symbol}
            onClick={() => onSelectSymbol(idx.symbol)}
            className="terminal-panel p-2.5 text-left hover:border-terminal-amber/60 transition-colors group"
          >
            <div className="flex items-center justify-between">
              <span className="num text-[9px] font-bold tracking-wider text-terminal-muted group-hover:text-terminal-amber">
                {idx.short_name}
              </span>
              {idx.change_pct >= 0 ? (
                <TrendingUp className="h-3 w-3 text-terminal-green" />
              ) : (
                <TrendingDown className="h-3 w-3 text-terminal-red" />
              )}
            </div>
            <div className="num mt-1 text-sm font-bold text-terminal-text">{fmtNum(idx.price)}</div>
            <div className={`num mt-0.5 text-[10px] font-semibold ${deltaColor(idx.change_pct)}`}>
              {idx.change >= 0 ? '+' : ''}
              {fmtNum(idx.change)} ({fmtSignedPct(idx.change_pct)})
            </div>
          </button>
        ))}
      </div>

      {/* Market Breadth Bar */}
      <div className="terminal-panel p-2">
        <div className="flex h-2 w-full overflow-hidden bg-terminal-panel2">
          <div style={{ width: `${advPct}%` }} className="bg-terminal-green transition-all" />
          <div style={{ width: `${decPct}%` }} className="bg-terminal-red ml-auto transition-all" />
        </div>
      </div>

      {/* Main Split: Heatmap + News */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-2.5">
        {/* Mini Sector Heatmap */}
        <div className="terminal-panel xl:col-span-2 flex flex-col">
          <div className="terminal-header flex items-center justify-between px-3 py-1.5">
            <span className="num text-[10px] font-bold tracking-[0.14em] text-terminal-amber">
              SECTOR WEIGHT & PERFORMANCE MAP
            </span>
            <button
              onClick={() => onNavigate('heatmap')}
              className="num flex items-center gap-1 text-[10px] text-terminal-cyan hover:underline"
            >
              FULL MAP <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1 p-2">
            {heatmap?.sectors.slice(0, 12).map((sec) => (
              <button
                key={sec.sector}
                onClick={() => onNavigate('heatmap')}
                style={{ backgroundColor: heatmapBg(sec.change_pct) }}
                className="flex flex-col justify-between border border-black/40 p-2.5 text-left hover:brightness-125 transition-all min-h-[72px]"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-[11px] font-bold text-white/95 truncate">{sec.sector}</span>
                  <span className="num text-[9px] text-white/70">{sec.weight_pct.toFixed(1)}%</span>
                </div>
                <div className="num text-base font-bold text-white mt-2">{fmtSignedPct(sec.change_pct)}</div>
                <div className="num text-[9px] text-white/75 truncate">
                  {sec.stocks.slice(0, 2).map((st) => st.symbol).join(' · ')}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Live News Wire Preview */}
        <div className="terminal-panel flex flex-col">
          <div className="terminal-header flex items-center justify-between px-3 py-1.5">
            <span className="num text-[10px] font-bold tracking-[0.14em] text-terminal-amber">
              INDIAN MARKET WIRE
            </span>
            <button
              onClick={() => onNavigate('news')}
              className="num flex items-center gap-1 text-[10px] text-terminal-cyan hover:underline"
            >
              ALL NEWS <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
          <div className="flex-1 divide-y divide-terminal-border/50 max-h-[268px] overflow-y-auto">
            {news?.items.slice(0, 4).map((item, idx) => (
              <div key={idx} className="px-3 py-2 hover:bg-terminal-hover transition-colors">
                <div className="flex items-center justify-between gap-2 text-[9px] num">
                  <span className="text-terminal-amber font-semibold">{item.source.toUpperCase()}</span>
                  <span className="text-terminal-cyan">{item.tag}</span>
                </div>
                {item.link ? (
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 block text-[11px] leading-snug text-terminal-text hover:text-terminal-amber"
                  >
                    {item.title}
                  </a>
                ) : (
                  <p className="mt-0.5 text-[11px] leading-snug text-terminal-text">{item.title}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Movers Tables */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {renderMovers('TOP GAINERS', overview.top_gainers, 'green')}
        {renderMovers('TOP LOSERS', overview.top_losers, 'red')}
        {renderMovers('MOST ACTIVE (VALUE)', overview.most_active, 'cyan')}
      </div>
    </div>
  );
};
