import React, { useEffect, useState } from 'react';
import { DataBadge } from '../components/DataBadge';
import { api } from '../services/api';
import type { MacroResponse } from '../types/terminal';

function MiniMacroChart({
  title,
  points,
  color,
  unit,
  source,
}: {
  title: string;
  points: { year: string; value: number }[];
  color: string;
  unit: string;
  source: string;
}) {
  if (points.length === 0) return null;
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const pad = Math.max((max - min) * 0.15, 0.5);
  const lo = min - pad;
  const hi = max + pad;
  const span = Math.max(hi - lo, 1);

  const coords = points.map((p, i) => {
    const x = 32 + (i / Math.max(points.length - 1, 1)) * 310;
    const y = 110 - ((p.value - lo) / span) * 85;
    return { x, y, ...p };
  });
  const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const latest = points[points.length - 1];

  return (
    <div className="terminal-panel p-3 flex flex-col gap-2">
      <div className="flex items-start justify-between">
        <div>
          <div className="num text-[10px] font-bold tracking-[0.12em] text-terminal-muted">{title}</div>
          <div className="num mt-0.5 text-xl font-bold" style={{ color }}>
            {latest.value.toFixed(latest.value > 100 ? 1 : 2)}
            <span className="ml-1 text-xs font-normal text-terminal-dim">{unit}</span>
          </div>
        </div>
        <div className="text-right">
          <DataBadge source={source} label={source === 'live' ? 'WB LIVE' : 'REF'} />
          <div className="num text-[9px] text-terminal-dim mt-1">{latest.year}</div>
        </div>
      </div>
      <svg viewBox="0 0 365 130" className="w-full h-[130px]">
        <line x1="30" y1="25" x2="345" y2="25" stroke="#1e2736" strokeDasharray="2,3" />
        <line x1="30" y1="68" x2="345" y2="68" stroke="#1e2736" strokeDasharray="2,3" />
        <line x1="30" y1="110" x2="345" y2="110" stroke="#1e2736" />
        <polyline fill="none" stroke={color} strokeWidth="2.2" points={poly} />
        {coords.map((c) => (
          <g key={c.year}>
            <circle cx={c.x} cy={c.y} r="3" fill={color} />
            <text x={c.x} y="124" fontSize="8" fill="#64748b" textAnchor="middle" fontFamily="JetBrains Mono">
              {c.year}
            </text>
          </g>
        ))}
        <text x="26" y="28" fontSize="8" fill="#64748b" textAnchor="end" fontFamily="JetBrains Mono">{hi.toFixed(0)}</text>
        <text x="26" y="112" fontSize="8" fill="#64748b" textAnchor="end" fontFamily="JetBrains Mono">{lo.toFixed(0)}</text>
      </svg>
    </div>
  );
}

export const MacroView: React.FC = () => {
  const [data, setData] = useState<MacroResponse | null>(null);

  useEffect(() => {
    api.getMacro().then(setData).catch(() => {});
  }, []);

  if (!data) {
    return <div className="num p-6 text-xs text-terminal-amber">Fetching India macroeconomic indicators...</div>;
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
            MACRO · INDIA ECONOMICS, RBI POLICY & GLOBAL RATES
          </h1>
          <DataBadge source={data.data_source} />
        </div>
        <span className="num text-[9.5px] text-terminal-dim">{data.source_provider}</span>
      </div>

      {/* RBI Policy & Sovereign Rates Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-1.5">
        {data.policy_rates.map((r) => (
          <div key={r.label} className="terminal-panel p-2.5">
            <div className="num text-[9px] text-terminal-dim truncate">{r.label}</div>
            <div
              className={`num mt-1 text-base font-bold ${
                r.group === 'RBI' ? 'text-terminal-amber' : r.group === 'RATES' ? 'text-terminal-cyan' : 'text-terminal-green'
              }`}
            >
              {r.value}
            </div>
            <div className="num text-[9px] text-terminal-muted">{r.delta}</div>
          </div>
        ))}
      </div>

      {/* World Bank Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {data.series.gdp_growth && (
          <MiniMacroChart title="INDIA GDP GROWTH (YoY)" points={data.series.gdp_growth.points} color="#00d66f" unit="%" source={data.series.gdp_growth.data_source} />
        )}
        {data.series.cpi_inflation && (
          <MiniMacroChart title="CPI INFLATION (YoY)" points={data.series.cpi_inflation.points} color="#ff9900" unit="%" source={data.series.cpi_inflation.data_source} />
        )}
        {data.series.fx_reserves_usd && (
          <MiniMacroChart title="FOREX RESERVES (TOTAL)" points={data.series.fx_reserves_usd.points} color="#00d4ff" unit="Bn USD" source={data.series.fx_reserves_usd.data_source} />
        )}
        {data.series.unemployment && (
          <MiniMacroChart title="UNEMPLOYMENT RATE" points={data.series.unemployment.points} color="#ff3b5c" unit="%" source={data.series.unemployment.data_source} />
        )}
      </div>

      {/* Economic Calendar */}
      <div className="terminal-panel">
        <div className="terminal-header px-3 py-1.5 num text-[10px] font-bold tracking-[0.14em] text-terminal-cyan">
          KEY MACRO & POLICY CATALYST CALENDAR
        </div>
        <table className="w-full num text-[11px]">
          <thead>
            <tr className="border-b border-terminal-border text-[9px] text-terminal-dim">
              <th className="px-3 py-1.5 text-left">RELEASE / EVENT</th>
              <th className="px-3 py-1.5 text-center">REGION</th>
              <th className="px-3 py-1.5 text-center">IMPACT</th>
              <th className="px-3 py-1.5 text-right">CADENCE</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-terminal-border/40">
            {data.calendar.map((c) => (
              <tr key={c.event} className="hover:bg-terminal-hover">
                <td className="px-3 py-1.5 font-sans text-terminal-text">{c.event}</td>
                <td className="px-3 py-1.5 text-center text-terminal-cyan">{c.country}</td>
                <td className="px-3 py-1.5 text-center">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                      c.impact === 'HIGH' ? 'bg-terminal-red/20 text-terminal-red' : 'bg-terminal-amber/20 text-terminal-amber'
                    }`}
                  >
                    {c.impact}
                  </span>
                </td>
                <td className="px-3 py-1.5 text-right text-terminal-muted">{c.frequency}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
