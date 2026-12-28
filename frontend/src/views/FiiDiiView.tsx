import React, { useEffect, useState } from 'react';
import { DataBadge } from '../components/DataBadge';
import { api } from '../services/api';
import type { FiiDiiResponse } from '../types/terminal';
import { deltaColor, fmtNum } from '../utils/format';

export const FiiDiiView: React.FC = () => {
  const [data, setData] = useState<FiiDiiResponse | null>(null);

  useEffect(() => {
    api.getFiiDii().then(setData).catch(() => {});
  }, []);

  if (!data) {
    return <div className="num p-6 text-xs text-terminal-amber">Loading FII/DII institutional flows...</div>;
  }

  const chron = [...data.rows].reverse();
  const maxAbs = Math.max(...chron.flatMap((r) => [Math.abs(r.fii_net_cr), Math.abs(r.dii_net_cr)]), 100);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2.5">
        <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
          FII / DII · INSTITUTIONAL CASH FLOW MONITOR (₹ CRORE)
        </h1>
        <DataBadge source={data.data_source} />
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
        {[
          ['LATEST FII NET', data.summary.latest_fii_net_cr],
          ['LATEST DII NET', data.summary.latest_dii_net_cr],
          [`${data.period_days}D FII CUM.`, data.summary.cumulative_fii_net_cr],
          [`${data.period_days}D DII CUM.`, data.summary.cumulative_dii_net_cr],
          ['COMBINED NET', data.summary.net_institutional_cr],
        ].map(([label, val]) => {
          const n = Number(val);
          return (
            <div key={String(label)} className="terminal-panel p-2.5">
              <div className="num text-[9px] text-terminal-dim">{label}</div>
              <div className={`num mt-1 text-base font-bold ${deltaColor(n)}`}>
                {n >= 0 ? '+' : '-'}₹{fmtNum(Math.abs(n), 0)} Cr
              </div>
            </div>
          );
        })}
      </div>

      {/* Grouped Bar Chart */}
      <div className="terminal-panel p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="num text-[10px] font-bold tracking-[0.14em] text-terminal-amber">
            DAILY NET INSTITUTIONAL FLOW (₹ CR)
          </span>
          <div className="num flex items-center gap-3 text-[10px]">
            <span className="text-terminal-cyan">■ FII / FPI</span>
            <span className="text-terminal-amber">■ DII</span>
          </div>
        </div>
        <svg viewBox="0 0 780 210" className="w-full h-[210px]">
          <line x1="25" y1="95" x2="765" y2="95" stroke="#334155" strokeWidth="1" />
          {chron.map((r, i) => {
            const slot = 720 / chron.length;
            const x = 35 + i * slot;
            const bw = Math.max(8, slot * 0.32);
            const fiiH = (Math.abs(r.fii_net_cr) / maxAbs) * 78;
            const diiH = (Math.abs(r.dii_net_cr) / maxAbs) * 78;
            return (
              <g key={r.date}>
                <rect
                  x={x}
                  y={r.fii_net_cr >= 0 ? 95 - fiiH : 95}
                  width={bw}
                  height={fiiH}
                  fill="#00d4ff"
                  opacity={0.9}
                />
                <rect
                  x={x + bw + 3}
                  y={r.dii_net_cr >= 0 ? 95 - diiH : 95}
                  width={bw}
                  height={diiH}
                  fill="#ff9900"
                  opacity={0.9}
                />
                <text x={x + bw} y={196} fontSize="8.5" fill="#64748b" textAnchor="middle" fontFamily="JetBrains Mono">
                  {r.date.slice(0, 6)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Table */}
      <div className="terminal-panel overflow-x-auto">
        <table className="w-full num text-[11px]">
          <thead>
            <tr className="bg-terminal-panel2 border-b border-terminal-border text-[9px] text-terminal-dim">
              <th className="px-3 py-2 text-left">DATE</th>
              <th className="px-3 py-2 text-right">FII BUY</th>
              <th className="px-3 py-2 text-right">FII SELL</th>
              <th className="px-3 py-2 text-right text-terminal-cyan">FII NET</th>
              <th className="px-3 py-2 text-right">DII BUY</th>
              <th className="px-3 py-2 text-right">DII SELL</th>
              <th className="px-3 py-2 text-right text-terminal-amber">DII NET</th>
              <th className="px-3 py-2 text-right">COMBINED</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-terminal-border/40">
            {data.rows.map((r) => (
              <tr key={r.date} className="hover:bg-terminal-hover">
                <td className="px-3 py-1.5 text-terminal-text font-medium">{r.date}</td>
                <td className="px-3 py-1.5 text-right text-terminal-muted">{fmtNum(r.fii_buy_cr, 0)}</td>
                <td className="px-3 py-1.5 text-right text-terminal-muted">{fmtNum(r.fii_sell_cr, 0)}</td>
                <td className={`px-3 py-1.5 text-right font-bold ${deltaColor(r.fii_net_cr)}`}>
                  {r.fii_net_cr >= 0 ? '+' : ''}
                  {fmtNum(r.fii_net_cr, 0)}
                </td>
                <td className="px-3 py-1.5 text-right text-terminal-muted">{fmtNum(r.dii_buy_cr, 0)}</td>
                <td className="px-3 py-1.5 text-right text-terminal-muted">{fmtNum(r.dii_sell_cr, 0)}</td>
                <td className={`px-3 py-1.5 text-right font-bold ${deltaColor(r.dii_net_cr)}`}>
                  {r.dii_net_cr >= 0 ? '+' : ''}
                  {fmtNum(r.dii_net_cr, 0)}
                </td>
                <td className={`px-3 py-1.5 text-right font-bold ${deltaColor(r.combined_net_cr)}`}>
                  {r.combined_net_cr >= 0 ? '+' : ''}
                  {fmtNum(r.combined_net_cr, 0)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
