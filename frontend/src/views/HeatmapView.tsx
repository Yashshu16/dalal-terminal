import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import type { HeatmapResponse, StockQuote } from '../types/terminal';
import { fmtCr, fmtNum, fmtSignedPct, heatmapBg } from '../utils/format';

interface HeatmapViewProps {
  onSelectSymbol: (sym: string) => void;
}

export const HeatmapView: React.FC<HeatmapViewProps> = ({ onSelectSymbol }) => {
  const [data, setData] = useState<HeatmapResponse | null>(null);
  const [hovered, setHovered] = useState<StockQuote | null>(null);

  useEffect(() => {
    api.getHeatmap().then(setData).catch(() => {});
  }, []);

  if (!data) {
    return <div className="num p-6 text-xs text-terminal-amber">Building NIFTY 50 sector treemap...</div>;
  }

  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
            MAP · NIFTY 50 CONSTITUENTS HEATMAP (WEIGHT-SIZED)
          </h1>
          <span className="num text-[10px] text-terminal-dim">CLICK ANY TILE → GP CHART</span>
        </div>
        {/* Legend */}
        <div className="num flex items-center gap-1 text-[9px]">
          {[
            ['<-2%', '#a32238'],
            ['-1%', '#752030'],
            ['FLAT', '#1a2332'],
            ['+1%', '#0d5c35'],
            ['>+2%', '#0a7a42'],
          ].map(([label, bg]) => (
            <span key={label} style={{ backgroundColor: bg }} className="px-2 py-0.5 text-white/90">
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* Hover Detail Strip */}
      <div className="terminal-panel flex h-9 items-center justify-between px-3 text-[11px] num">
        {hovered ? (
          <>
            <div className="flex items-center gap-3">
              <span className="font-bold text-terminal-amber">{hovered.symbol}</span>
              <span className="text-terminal-muted hidden sm:inline">{hovered.name}</span>
              <span className="text-terminal-cyan">{hovered.sector}</span>
            </div>
            <div className="flex items-center gap-4">
              <span>₹{fmtNum(hovered.price)}</span>
              <span className={hovered.change_pct >= 0 ? 'text-terminal-green font-bold' : 'text-terminal-red font-bold'}>
                {fmtSignedPct(hovered.change_pct)}
              </span>
              <span className="hidden md:inline text-terminal-muted">Wt: {hovered.weight_pct.toFixed(2)}%</span>
              <span className="hidden md:inline text-terminal-muted">MCap: {fmtCr(hovered.market_cap_cr)}</span>
              <span className="hidden lg:inline text-terminal-muted">P/E: {fmtNum(hovered.pe_ratio, 1)}</span>
            </div>
          </>
        ) : (
          <span className="text-terminal-dim">Hover a constituent tile to inspect weight, valuation, and daily change.</span>
        )}
      </div>

      {/* Treemap Flex Grid */}
      <div className="terminal-panel flex-1 p-2 overflow-auto">
        <div className="flex flex-wrap gap-1.5 content-start">
          {data.sectors.map((sec) => {
            const grow = Math.max(12, Math.round(sec.weight_pct * 3.5));
            return (
              <div
                key={sec.sector}
                style={{ flexGrow: grow, flexBasis: `${Math.max(180, sec.weight_pct * 14)}px` }}
                className="flex flex-col border border-terminal-border bg-[#070a0f] min-h-[150px]"
              >
                <div className="flex items-center justify-between bg-[#101622] px-2 py-1 border-b border-terminal-border">
                  <span className="num text-[10px] font-bold uppercase tracking-wider text-terminal-text">
                    {sec.sector}
                  </span>
                  <span
                    className={`num text-[10px] font-bold ${
                      sec.change_pct >= 0 ? 'text-terminal-green' : 'text-terminal-red'
                    }`}
                  >
                    {fmtSignedPct(sec.change_pct)}
                  </span>
                </div>
                <div className="flex flex-1 flex-wrap gap-[2px] p-[2px]">
                  {sec.stocks.map((st) => (
                    <button
                      key={st.symbol}
                      onMouseEnter={() => setHovered(st)}
                      onClick={() => onSelectSymbol(st.symbol)}
                      style={{
                        backgroundColor: heatmapBg(st.change_pct),
                        flexGrow: Math.max(1, Math.round(st.weight_pct * 10)),
                        flexBasis: `${Math.max(66, Math.round(st.weight_pct * 18))}px`,
                      }}
                      className="flex flex-col items-center justify-center p-2 min-h-[54px] hover:brightness-125 hover:z-10 transition-all border border-black/30"
                    >
                      <span className="num text-[11px] font-bold text-white leading-tight">{st.symbol}</span>
                      <span className="num text-[10px] font-semibold text-white/95">{fmtSignedPct(st.change_pct)}</span>
                      <span className="num text-[8px] text-white/65">₹{fmtNum(st.price, 0)}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
