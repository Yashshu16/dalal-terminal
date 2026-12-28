import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import type { PortfolioPosition, PortfolioResponse } from '../types/terminal';
import { deltaColor, fmtInr, fmtNum, fmtSignedPct } from '../utils/format';

const STORAGE_KEY = 'dalal_terminal_portfolio_v1';

const DEFAULT_POSITIONS: PortfolioPosition[] = [
  { symbol: 'RELIANCE', qty: 40, avg_price: 1210 },
  { symbol: 'HDFCBANK', qty: 35, avg_price: 1615 },
  { symbol: 'TCS', qty: 12, avg_price: 3890 },
  { symbol: 'ICICIBANK', qty: 50, avg_price: 1145 },
  { symbol: 'INFY', qty: 28, avg_price: 1720 },
  { symbol: 'SUNPHARMA', qty: 22, avg_price: 1590 },
  { symbol: 'LT', qty: 14, avg_price: 3420 },
  { symbol: 'ITC', qty: 80, avg_price: 438 },
];

function corrColor(val: number): string {
  if (val >= 0.85) return 'rgba(0, 214, 111, 0.52)';
  if (val >= 0.45) return 'rgba(0, 212, 255, 0.35)';
  if (val >= 0.1) return 'rgba(100, 116, 139, 0.25)';
  if (val >= -0.2) return 'rgba(255, 153, 0, 0.20)';
  return 'rgba(255, 59, 92, 0.42)';
}

interface PortfolioViewProps {
  onSelectSymbol: (sym: string) => void;
}

export const PortfolioView: React.FC<PortfolioViewProps> = ({ onSelectSymbol }) => {
  const [positions, setPositions] = useState<PortfolioPosition[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as PortfolioPosition[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_POSITIONS;
  });
  const [result, setResult] = useState<PortfolioResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [newSym, setNewSym] = useState('');
  const [newQty, setNewQty] = useState('10');
  const [newAvg, setNewAvg] = useState('');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(positions));
    setLoading(true);
    api
      .analyzePortfolio(positions)
      .then(setResult)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [positions]);

  const addPosition = (e: React.FormEvent) => {
    e.preventDefault();
    const sym = newSym.trim().toUpperCase();
    const qty = Number(newQty);
    const avg = Number(newAvg);
    if (!sym || !(qty > 0) || !(avg > 0)) return;
    setPositions((prev) => [...prev.filter((p) => p.symbol !== sym), { symbol: sym, qty, avg_price: avg }]);
    setNewSym('');
    setNewAvg('');
  };

  const removePosition = (sym: string) => {
    setPositions((prev) => prev.filter((p) => p.symbol !== sym));
  };

  const resetPortfolio = () => setPositions(DEFAULT_POSITIONS);

  const curvePts = result?.equity_curve ?? [];
  const allVals = curvePts.flatMap((p) => [p.portfolio, p.nifty50 ?? p.portfolio]);
  const minVal = allVals.length ? Math.min(...allVals) * 0.99 : 90;
  const maxVal = allVals.length ? Math.max(...allVals) * 1.01 : 110;
  const span = Math.max(maxVal - minVal, 1);

  const poly = (selector: (p: { portfolio: number; nifty50?: number }) => number | undefined) =>
    curvePts
      .map((p, idx) => {
        const v = selector(p);
        if (v === undefined) return '';
        const x = 20 + (idx / Math.max(curvePts.length - 1, 1)) * 680;
        const y = 165 - ((v - minVal) / span) * 140;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .filter(Boolean)
      .join(' ');

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
            PORT · PORTFOLIO & QUANT RISK ANALYTICS
          </h1>
          <span className="num text-[9px] text-terminal-dim">SAVED LOCALLY · 1Y DAILY RETURNS · Rf = 6.8%</span>
        </div>
        <button
          onClick={resetPortfolio}
          className="num flex items-center gap-1 border border-terminal-border bg-terminal-panel px-2.5 py-1 text-[10px] text-terminal-muted hover:text-terminal-amber"
        >
          <RotateCcw className="h-3 w-3" /> RESET SAMPLE
        </button>
      </div>

      {loading && !result ? (
        <div className="terminal-panel p-6 num text-xs text-terminal-amber">
          Computing portfolio risk metrics (Sharpe, Sortino, Beta, VaR 95%, Correlation Matrix)...
        </div>
      ) : result && (
        <>
          {/* Summary + Quant Risk KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-1.5">
            {[
              ['CURRENT VALUE', fmtInr(result.summary.current_value, 0), 'text-terminal-text'],
              [
                'TOTAL P&L',
                `${result.summary.total_pnl >= 0 ? '+' : ''}${fmtInr(result.summary.total_pnl, 0)} (${fmtSignedPct(result.summary.total_pnl_pct)})`,
                deltaColor(result.summary.total_pnl),
              ],
              ['SHARPE RATIO', result.risk.sharpe_ratio.toFixed(2), result.risk.sharpe_ratio >= 1 ? 'text-terminal-green' : 'text-terminal-amber'],
              ['SORTINO RATIO', result.risk.sortino_ratio.toFixed(2), 'text-terminal-cyan'],
              ['BETA (NIFTY50)', result.risk.beta.toFixed(2), 'text-terminal-text'],
              ['ANN. VOLATILITY', `${result.risk.annualized_vol_pct.toFixed(1)}%`, 'text-terminal-amber'],
              ['MAX DRAWDOWN', `${result.risk.max_drawdown_pct.toFixed(1)}%`, 'text-terminal-red'],
              ['DAILY VaR (95%)', fmtInr(result.summary.var_95_inr, 0), 'text-terminal-red'],
            ].map(([label, val, cls]) => (
              <div key={String(label)} className="terminal-panel p-2">
                <div className="num text-[9px] text-terminal-dim">{label}</div>
                <div className={`num mt-0.5 text-xs font-bold ${cls}`}>{val}</div>
              </div>
            ))}
          </div>

          {/* Charts Split: Equity Curve + Sector Allocation + Correlation */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-2.5">
            {/* Normalized Equity Curve vs NIFTY 50 */}
            <div className="terminal-panel xl:col-span-2 p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="num text-[10px] font-bold tracking-[0.14em] text-terminal-amber">
                  90-DAY PERFORMANCE (INDEXED TO 100) vs NIFTY 50
                </span>
                <div className="num flex items-center gap-3 text-[9px]">
                  <span className="text-terminal-amber">━ PORTFOLIO</span>
                  <span className="text-terminal-cyan">━ NIFTY 50</span>
                </div>
              </div>
              <svg viewBox="0 0 720 185" className="w-full h-[185px]">
                <line x1="20" y1="25" x2="700" y2="25" stroke="#1e2736" strokeDasharray="2,3" />
                <line x1="20" y1="95" x2="700" y2="95" stroke="#1e2736" strokeDasharray="2,3" />
                <line x1="20" y1="165" x2="700" y2="165" stroke="#1e2736" />
                <polyline fill="none" stroke="#00d4ff" strokeWidth="1.5" strokeDasharray="4,2" points={poly((p) => p.nifty50)} />
                <polyline fill="none" stroke="#ff9900" strokeWidth="2.2" points={poly((p) => p.portfolio)} />
                <text x="20" y="20" fontSize="9" fill="#64748b" fontFamily="JetBrains Mono">{maxVal.toFixed(1)}</text>
                <text x="20" y="179" fontSize="9" fill="#64748b" fontFamily="JetBrains Mono">{minVal.toFixed(1)}</text>
              </svg>
            </div>

            {/* Sector Exposure */}
            <div className="terminal-panel p-3 flex flex-col">
              <div className="num text-[10px] font-bold tracking-[0.14em] text-terminal-cyan mb-2.5">
                SECTOR EXPOSURE
              </div>
              <div className="space-y-2 flex-1">
                {result.sectors.map((sec) => (
                  <div key={sec.sector} className="space-y-1">
                    <div className="num flex justify-between text-[10px]">
                      <span className="text-terminal-text">{sec.sector}</span>
                      <span className="text-terminal-amber">{sec.weight_pct.toFixed(1)}%</span>
                    </div>
                    <div className="h-2 w-full bg-terminal-panel2">
                      <div style={{ width: `${sec.weight_pct}%` }} className="h-full bg-gradient-to-r from-terminal-amber to-terminal-cyan" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Add Position Form + Correlation Matrix */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-2.5">
            {/* Holdings Table */}
            <div className="terminal-panel xl:col-span-2 flex flex-col">
              <div className="terminal-header flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="num text-[10px] font-bold tracking-[0.14em] text-terminal-amber">
                  HOLDINGS ({result.holdings.length})
                </span>
                <form onSubmit={addPosition} className="flex flex-wrap items-center gap-1.5">
                  <input
                    value={newSym}
                    onChange={(e) => setNewSym(e.target.value.toUpperCase())}
                    placeholder="SYMBOL (SBIN)"
                    className="num w-32 border border-terminal-border bg-[#06090e] px-2 py-0.5 text-[10px] text-terminal-amber focus:border-terminal-amber focus:outline-none"
                  />
                  <input
                    type="number"
                    value={newQty}
                    onChange={(e) => setNewQty(e.target.value)}
                    placeholder="QTY"
                    className="num w-16 border border-terminal-border bg-[#06090e] px-2 py-0.5 text-[10px] text-terminal-text focus:border-terminal-amber focus:outline-none"
                  />
                  <input
                    type="number"
                    value={newAvg}
                    onChange={(e) => setNewAvg(e.target.value)}
                    placeholder="AVG ₹"
                    className="num w-20 border border-terminal-border bg-[#06090e] px-2 py-0.5 text-[10px] text-terminal-text focus:border-terminal-amber focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="num flex items-center gap-1 bg-terminal-amber px-2 py-0.5 text-[10px] font-bold text-black hover:bg-[#ffaa2b]"
                  >
                    <Plus className="h-3 w-3" /> ADD
                  </button>
                </form>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full num text-[10.5px]">
                  <thead>
                    <tr className="border-b border-terminal-border text-[9px] text-terminal-dim">
                      <th className="px-2.5 py-1.5 text-left">SYMBOL</th>
                      <th className="px-2.5 py-1.5 text-right">QTY</th>
                      <th className="px-2.5 py-1.5 text-right">AVG</th>
                      <th className="px-2.5 py-1.5 text-right">LTP</th>
                      <th className="px-2.5 py-1.5 text-right">VALUE</th>
                      <th className="px-2.5 py-1.5 text-right">P&L</th>
                      <th className="px-2.5 py-1.5 text-right">WT%</th>
                      <th className="px-2 py-1.5"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-terminal-border/40">
                    {result.holdings.map((h) => (
                      <tr key={h.symbol} className="hover:bg-terminal-hover">
                        <td className="px-2.5 py-1.5">
                          <button
                            onClick={() => onSelectSymbol(h.symbol)}
                            className="font-bold text-terminal-amber hover:underline"
                          >
                            {h.symbol}
                          </button>
                          <div className="text-[9px] text-terminal-dim font-sans">{h.sector}</div>
                        </td>
                        <td className="px-2.5 py-1.5 text-right text-terminal-text">{h.qty}</td>
                        <td className="px-2.5 py-1.5 text-right text-terminal-muted">{fmtNum(h.avg_price)}</td>
                        <td className="px-2.5 py-1.5 text-right text-terminal-text">{fmtNum(h.ltp)}</td>
                        <td className="px-2.5 py-1.5 text-right text-terminal-text">{fmtInr(h.current_value, 0)}</td>
                        <td className={`px-2.5 py-1.5 text-right font-semibold ${deltaColor(h.pnl)}`}>
                          {h.pnl >= 0 ? '+' : ''}
                          {fmtNum(h.pnl, 0)} ({fmtSignedPct(h.pnl_pct)})
                        </td>
                        <td className="px-2.5 py-1.5 text-right text-terminal-cyan">{h.weight_pct.toFixed(1)}%</td>
                        <td className="px-2 py-1.5 text-right">
                          <button
                            onClick={() => removePosition(h.symbol)}
                            className="text-terminal-dim hover:text-terminal-red"
                            title="Remove position"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Correlation Matrix */}
            <div className="terminal-panel p-3 overflow-x-auto">
              <div className="num text-[10px] font-bold tracking-[0.14em] text-terminal-amber mb-2">
                RETURN CORRELATION MATRIX
              </div>
              {result.correlation.symbols.length > 0 ? (
                <table className="w-full num text-[9px] border-collapse">
                  <thead>
                    <tr>
                      <th></th>
                      {result.correlation.symbols.map((s) => (
                        <th key={s} className="p-1 text-terminal-muted font-semibold">
                          {s.slice(0, 4)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.correlation.symbols.map((sym, i) => (
                      <tr key={sym}>
                        <td className="pr-1.5 py-1 text-terminal-muted font-semibold">{sym.slice(0, 5)}</td>
                        {result.correlation.matrix[i].map((val, j) => (
                          <td
                            key={`${i}-${j}`}
                            style={{ backgroundColor: corrColor(val) }}
                            className="p-1 text-center text-white border border-black/40"
                          >
                            {val.toFixed(2)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="num text-[10px] text-terminal-dim">Add positions to compute return correlations.</div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
