import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react';
import { api } from '../services/api';
import type { ScreenerResponse, StockQuote } from '../types/terminal';
import { deltaColor, fmtCr, fmtNum, fmtSignedPct } from '../utils/format';

interface ScreenerViewProps {
  onSelectSymbol: (sym: string) => void;
}

const COLUMNS: { key: keyof StockQuote; label: string; align: 'left' | 'right' }[] = [
  { key: 'symbol', label: 'SYMBOL', align: 'left' },
  { key: 'sector', label: 'SECTOR', align: 'left' },
  { key: 'price', label: 'LTP (₹)', align: 'right' },
  { key: 'change_pct', label: 'CHG %', align: 'right' },
  { key: 'market_cap_cr', label: 'MCAP', align: 'right' },
  { key: 'pe_ratio', label: 'P/E', align: 'right' },
  { key: 'pb_ratio', label: 'P/B', align: 'right' },
  { key: 'roe_pct', label: 'ROE %', align: 'right' },
  { key: 'div_yield_pct', label: 'DIV %', align: 'right' },
  { key: 'from_52w_high_pct', label: 'VS 52W HI', align: 'right' },
  { key: 'rsi14', label: 'RSI 14', align: 'right' },
  { key: 'weight_pct', label: 'WT %', align: 'right' },
];

export const ScreenerView: React.FC<ScreenerViewProps> = ({ onSelectSymbol }) => {
  const [data, setData] = useState<ScreenerResponse | null>(null);
  const [sector, setSector] = useState('All');
  const [search, setSearch] = useState('');
  const [maxPe, setMaxPe] = useState('');
  const [minRoe, setMinRoe] = useState('');
  const [sortBy, setSortBy] = useState('weight_pct');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    const t = setTimeout(() => {
      api
        .getScreener({ sector, search, max_pe: maxPe, min_roe: minRoe, sort_by: sortBy, order })
        .then(setData)
        .catch(() => {});
    }, 120);
    return () => clearTimeout(t);
  }, [sector, search, maxPe, minRoe, sortBy, order]);

  const toggleSort = (col: string) => {
    if (col === 'sector') return;
    if (sortBy === col) {
      setOrder((o) => (o === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setOrder(col === 'symbol' ? 'asc' : 'desc');
    }
  };

  const exportCsv = () => {
    if (!data) return;
    const headers = ['Symbol', 'Name', 'Sector', 'Price', 'Change%', 'MCapCr', 'PE', 'PB', 'ROE%', 'DivYield%', 'RSI14'];
    const rows = data.items.map((i) => [
      i.symbol,
      `"${i.name}"`,
      i.sector,
      i.price,
      i.change_pct,
      i.market_cap_cr,
      i.pe_ratio,
      i.pb_ratio,
      i.roe_pct,
      i.div_yield_pct,
      i.rsi14 ?? '',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dalal-terminal-screener.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
            SCR · INDIAN EQUITY SCREENER
          </h1>
          <span className="num text-[10px] text-terminal-cyan">{data?.count ?? 0} MATCHES</span>
        </div>
        <button
          onClick={exportCsv}
          className="num flex items-center gap-1.5 border border-terminal-border bg-terminal-panel px-2.5 py-1 text-[10px] text-terminal-text hover:border-terminal-amber hover:text-terminal-amber"
        >
          <Download className="h-3 w-3" /> EXPORT CSV
        </button>
      </div>

      {/* Filters */}
      <div className="terminal-panel flex flex-wrap items-center gap-2 p-2.5 text-[11px]">
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-terminal-dim" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search symbol or company..."
            className="num w-full border border-terminal-border bg-[#06090e] pl-7 pr-2 py-1 text-[11px] text-terminal-text focus:border-terminal-amber focus:outline-none"
          />
        </div>
        <select
          value={sector}
          onChange={(e) => setSector(e.target.value)}
          className="num border border-terminal-border bg-[#06090e] px-2 py-1 text-[11px] text-terminal-text focus:border-terminal-amber focus:outline-none"
        >
          {(data?.sectors ?? ['All']).map((sec) => (
            <option key={sec} value={sec}>
              Sector: {sec}
            </option>
          ))}
        </select>
        <input
          type="number"
          value={maxPe}
          onChange={(e) => setMaxPe(e.target.value)}
          placeholder="Max P/E (e.g. 30)"
          className="num w-36 border border-terminal-border bg-[#06090e] px-2 py-1 text-[11px] text-terminal-text focus:border-terminal-amber focus:outline-none"
        />
        <input
          type="number"
          value={minRoe}
          onChange={(e) => setMinRoe(e.target.value)}
          placeholder="Min ROE %"
          className="num w-36 border border-terminal-border bg-[#06090e] px-2 py-1 text-[11px] text-terminal-text focus:border-terminal-amber focus:outline-none"
        />
        <button
          onClick={() => {
            setSector('All');
            setSearch('');
            setMaxPe('');
            setMinRoe('');
          }}
          className="num border border-terminal-border px-2.5 py-1 text-[10px] text-terminal-muted hover:text-terminal-amber"
        >
          RESET
        </button>
      </div>

      {/* Results Table */}
      <div className="terminal-panel overflow-x-auto">
        <table className="w-full num text-[11px] whitespace-nowrap">
          <thead>
            <tr className="bg-terminal-panel2 border-b border-terminal-border text-[9px] text-terminal-dim">
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  onClick={() => toggleSort(c.key)}
                  className={`px-2.5 py-2 cursor-pointer select-none hover:text-terminal-amber ${
                    c.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    {c.label}
                    {sortBy === c.key &&
                      (order === 'desc' ? <ArrowDown className="h-2.5 w-2.5 text-terminal-amber" /> : <ArrowUp className="h-2.5 w-2.5 text-terminal-amber" />)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-terminal-border/40">
            {data?.items.map((s) => (
              <tr
                key={s.symbol}
                onClick={() => onSelectSymbol(s.symbol)}
                className="cursor-pointer hover:bg-terminal-hover transition-colors"
              >
                <td className="px-2.5 py-1.5">
                  <div className="font-bold text-terminal-amber">{s.symbol}</div>
                  <div className="text-[9px] text-terminal-dim font-sans max-w-[160px] truncate">{s.name}</div>
                </td>
                <td className="px-2.5 py-1.5 text-terminal-cyan text-[10px]">{s.sector}</td>
                <td className="px-2.5 py-1.5 text-right text-terminal-text">{fmtNum(s.price)}</td>
                <td className={`px-2.5 py-1.5 text-right font-semibold ${deltaColor(s.change_pct)}`}>
                  {fmtSignedPct(s.change_pct)}
                </td>
                <td className="px-2.5 py-1.5 text-right text-terminal-muted">{fmtCr(s.market_cap_cr)}</td>
                <td className="px-2.5 py-1.5 text-right text-terminal-text">{fmtNum(s.pe_ratio, 1)}</td>
                <td className="px-2.5 py-1.5 text-right text-terminal-muted">{fmtNum(s.pb_ratio, 1)}</td>
                <td className="px-2.5 py-1.5 text-right text-terminal-green">{fmtNum(s.roe_pct, 1)}%</td>
                <td className="px-2.5 py-1.5 text-right text-terminal-muted">{fmtNum(s.div_yield_pct, 2)}%</td>
                <td className={`px-2.5 py-1.5 text-right ${(s.from_52w_high_pct ?? 0) > -8 ? 'text-terminal-green' : 'text-terminal-muted'}`}>
                  {fmtSignedPct(s.from_52w_high_pct)}
                </td>
                <td
                  className={`px-2.5 py-1.5 text-right font-semibold ${
                    (s.rsi14 ?? 50) >= 70
                      ? 'text-terminal-red'
                      : (s.rsi14 ?? 50) <= 30
                        ? 'text-terminal-green'
                        : 'text-terminal-text'
                  }`}
                >
                  {fmtNum(s.rsi14, 1)}
                </td>
                <td className="px-2.5 py-1.5 text-right text-terminal-dim">{fmtNum(s.weight_pct, 2)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
