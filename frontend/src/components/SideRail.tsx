import React from 'react';
import {
  Activity,
  BarChart3,
  Briefcase,
  Calculator,
  Filter,
  GitCompare,
  Globe,
  Grid,
  KeyRound,
  LayoutDashboard,
  Newspaper,
  PieChart,
  PlaySquare,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { StockQuote, ViewKey } from '../types/terminal';
import { deltaColor, fmtNum, fmtSignedPct } from '../utils/format';

interface SideRailProps {
  activeView: ViewKey;
  activeSymbol: string;
  watchlist: StockQuote[];
  onNavigate: (view: ViewKey) => void;
  onSelectSymbol: (symbol: string) => void;
}

const GROUPS: {
  title: string;
  items: { view: ViewKey; code: string; label: string; icon: React.ComponentType<{ className?: string }> }[];
}[] = [
  {
    title: 'MARKETS',
    items: [
      { view: 'overview', code: 'TOP', label: 'Overview', icon: LayoutDashboard },
      { view: 'equity', code: 'GP', label: 'Chart', icon: TrendingUp },
      { view: 'options', code: 'OPT', label: 'F&O Chain', icon: Activity },
      { view: 'fii', code: 'FII', label: 'FII / DII', icon: BarChart3 },
      { view: 'heatmap', code: 'MAP', label: 'Heatmap', icon: Grid },
      { view: 'screener', code: 'SCR', label: 'Screener', icon: Filter },
      { view: 'mf', code: 'MF', label: 'Mutual Funds', icon: PieChart },
      { view: 'news', code: 'NEWS', label: 'News Wire', icon: Newspaper },
    ],
  },
  {
    title: 'QUANT & MACRO',
    items: [
      { view: 'portfolio', code: 'PORT', label: 'Portfolio', icon: Briefcase },
      { view: 'macro', code: 'MACRO', label: 'Macro / RBI', icon: Globe },
      { view: 'dcf', code: 'DCF', label: 'DCF Lab', icon: Calculator },
      { view: 'backtest', code: 'BT', label: 'Backtester', icon: PlaySquare },
      { view: 'compare', code: 'CMP', label: 'Compare', icon: GitCompare },
      { view: 'ai', code: 'AI', label: 'AI Analyst', icon: Sparkles },
    ],
  },
  {
    title: 'SYSTEM',
    items: [{ view: 'providers', code: 'SET', label: 'API Keys', icon: KeyRound }],
  },
];

export const SideRail: React.FC<SideRailProps> = ({
  activeView,
  activeSymbol,
  watchlist,
  onNavigate,
  onSelectSymbol,
}) => {
  return (
    <aside className="hidden lg:flex w-48 shrink-0 flex-col border-r border-terminal-border bg-[#090d13] overflow-hidden">
      {/* Grouped Modules */}
      <div className="border-b border-terminal-border p-1.5 overflow-y-auto max-h-[60%] space-y-2">
        {GROUPS.map((group) => (
          <div key={group.title}>
            <div className="num px-2 py-0.5 text-[8.5px] font-bold tracking-[0.18em] text-terminal-dim">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map(({ view, code, label, icon: Icon }) => {
                const active = activeView === view;
                return (
                  <button
                    key={view}
                    onClick={() => onNavigate(view)}
                    className={`flex w-full items-center justify-between px-2 py-1 text-[10.5px] transition-colors border-l-2 ${
                      active
                        ? 'border-terminal-amber bg-terminal-amber/10 text-terminal-amber font-semibold'
                        : 'border-transparent text-terminal-muted hover:bg-terminal-hover hover:text-terminal-text'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </span>
                    <span className={`num text-[8.5px] ${active ? 'text-terminal-amber' : 'text-terminal-dim'}`}>
                      {code}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Live Watchlist */}
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-terminal-border/70">
          <span className="num text-[9px] font-bold tracking-[0.18em] text-terminal-dim">NIFTY WATCH</span>
          <span className="num text-[9px] text-terminal-amber">NSE</span>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-terminal-border/40">
          {watchlist.map((s) => {
            const selected = activeView === 'equity' && activeSymbol === s.symbol;
            return (
              <button
                key={s.symbol}
                onClick={() => onSelectSymbol(s.symbol)}
                className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left transition-colors ${
                  selected ? 'bg-terminal-amber/15 border-l-2 border-terminal-amber' : 'hover:bg-terminal-hover'
                }`}
              >
                <div className="min-w-0">
                  <div className="num text-[11px] font-semibold text-terminal-text truncate">{s.symbol}</div>
                  <div className="text-[9px] text-terminal-dim truncate">{s.sector}</div>
                </div>
                <div className="text-right shrink-0 ml-1">
                  <div className="num text-[11px] text-terminal-text">{fmtNum(s.price, 1)}</div>
                  <div className={`num text-[9px] font-medium ${deltaColor(s.change_pct)}`}>
                    {fmtSignedPct(s.change_pct)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
