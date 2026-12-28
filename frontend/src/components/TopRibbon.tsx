import React from 'react';
import type { IndexQuote, MarketSession } from '../types/terminal';
import { deltaColor, fmtNum, fmtSignedPct } from '../utils/format';

interface TopRibbonProps {
  ticks: IndexQuote[];
  session: MarketSession | null;
  dataSource: string;
  wsConnected: boolean;
  onSelectSymbol: (sym: string) => void;
}

export const TopRibbon: React.FC<TopRibbonProps> = ({
  ticks,
  session,
  dataSource,
  wsConnected,
  onSelectSymbol,
}) => {
  const repeated = ticks.length > 0 ? [...ticks, ...ticks] : [];
  const isOpen = session?.status === 'OPEN';

  return (
    <div className="flex h-8 w-full items-center border-b border-terminal-border bg-[#080b10] text-[11px] select-none overflow-hidden">
      {/* Brand Badge */}
      <div className="flex h-full shrink-0 items-center gap-2 border-r border-terminal-border bg-terminal-amber px-3 font-bold tracking-wider text-black">
        <span className="num text-[11px]">DT</span>
        <span className="hidden sm:inline text-[10px] tracking-[0.16em]">DALAL TERMINAL</span>
      </div>

      {/* Market Session Pill */}
      <div className="flex h-full shrink-0 items-center gap-1.5 border-r border-terminal-border px-2.5">
        <span
          className={`h-2 w-2 rounded-full ${isOpen ? 'bg-terminal-green blink-dot' : 'bg-terminal-amber'}`}
        />
        <span className={`num text-[10px] font-semibold tracking-wider ${isOpen ? 'text-terminal-green' : 'text-terminal-amber'}`}>
          {session?.label ?? 'INIT'}
        </span>
      </div>

      {/* Scrolling Ticker Tape */}
      <div className="relative flex-1 overflow-hidden">
        {repeated.length > 0 ? (
          <div className="ticker-track">
            {repeated.map((t, idx) => (
              <button
                key={`${t.symbol}-${idx}`}
                onClick={() => onSelectSymbol(t.symbol)}
                className="flex shrink-0 items-center gap-2 border-r border-terminal-border/60 px-3.5 py-1 hover:bg-terminal-hover transition-colors"
                title={`Open ${t.short_name} GP`}
              >
                <span className="font-semibold tracking-wide text-terminal-text">{t.short_name}</span>
                <span className="num text-terminal-text">{fmtNum(t.price, t.symbol === 'USDINR' ? 2 : 2)}</span>
                <span className={`num font-medium ${deltaColor(t.change_pct)}`}>{fmtSignedPct(t.change_pct)}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="num px-3 text-terminal-muted">Connecting to NSE/BSE market tape...</div>
        )}
      </div>

      {/* Source & IST Clock */}
      <div className="hidden md:flex h-full shrink-0 items-center gap-3 border-l border-terminal-border px-3">
        <span
          className={`num rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider border ${
            dataSource === 'live'
              ? 'border-terminal-green/40 bg-terminal-green/10 text-terminal-green'
              : dataSource === 'hybrid'
                ? 'border-terminal-cyan/40 bg-terminal-cyan/10 text-terminal-cyan'
                : 'border-terminal-amber/40 bg-terminal-amber/10 text-terminal-amber'
          }`}
          title={
            dataSource === 'live'
              ? 'Streaming public market endpoints'
              : 'Deterministic/cached snapshot (zero-key offline-safe fallback)'
          }
        >
          {dataSource === 'live' ? 'LIVE' : dataSource === 'hybrid' ? 'HYBRID' : 'SNAPSHOT'}
        </span>
        <span className={`num text-[10px] ${wsConnected ? 'text-terminal-green' : 'text-terminal-dim'}`}>
          WS:{wsConnected ? 'ON' : 'OFF'}
        </span>
        <span className="num text-[10px] text-terminal-muted">{session?.ist_time ?? ''}</span>
      </div>
    </div>
  );
};
