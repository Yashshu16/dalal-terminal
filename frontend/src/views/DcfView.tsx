import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import type { DcfDefaults, DcfResponse } from '../types/terminal';
import { deltaColor, fmtCr, fmtInr, fmtSignedPct } from '../utils/format';

const QUICK = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ITC', 'SUNPHARMA', 'LT'];

export const DcfView: React.FC<{ initialSymbol?: string }> = ({ initialSymbol = 'RELIANCE' }) => {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [inputs, setInputs] = useState<DcfDefaults | null>(null);
  const [result, setResult] = useState<DcfResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    api.getDcfDefaults(symbol).then(setInputs).catch((e) => setError(String(e)));
  }, [symbol]);

  useEffect(() => {
    if (!inputs) return;
    const t = setTimeout(() => {
      api
        .calcDcf({ ...inputs, projection_years: 5 })
        .then((res) => {
          setResult(res);
          setError(null);
        })
        .catch((e) => setError(String(e)));
    }, 100);
    return () => clearTimeout(t);
  }, [inputs]);

  const setNum = (k: keyof DcfDefaults, val: number) => {
    setInputs((prev) => (prev ? { ...prev, [k]: val } : prev));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
          DCF · INTRINSIC VALUATION & SENSITIVITY LAB
        </h1>
        <div className="flex flex-wrap gap-1">
          {QUICK.map((s) => (
            <button
              key={s}
              onClick={() => setSymbol(s)}
              className={`num border px-2 py-0.5 text-[10px] font-semibold ${
                s === symbol ? 'border-terminal-amber bg-terminal-amber text-black' : 'border-terminal-border bg-terminal-panel text-terminal-muted'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="terminal-panel p-3 num text-[11px] text-terminal-red">{error}</div>}

      {inputs && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-2.5">
          {/* Assumptions Panel */}
          <div className="terminal-panel p-3 space-y-3">
            <div className="num text-[10px] font-bold tracking-[0.14em] text-terminal-cyan">
              ASSUMPTIONS · {inputs.symbol} ({inputs.sector})
            </div>
            <div className="grid grid-cols-2 gap-2 text-[10.5px]">
              {[
                ['current_price', 'Current Price (₹)'],
                ['base_fcf_cr', 'Base FCF (₹ Cr)'],
                ['shares_cr', 'Shares (Cr)'],
                ['net_debt_cr', 'Net Debt (₹ Cr)'],
              ].map(([k, label]) => (
                <label key={k} className="space-y-0.5">
                  <span className="num text-[9px] text-terminal-dim">{label}</span>
                  <input
                    type="number"
                    value={inputs[k as keyof DcfDefaults] as number}
                    onChange={(e) => setNum(k as keyof DcfDefaults, Number(e.target.value))}
                    className="num w-full border border-terminal-border bg-[#06090e] px-2 py-1 text-terminal-text focus:border-terminal-amber focus:outline-none"
                  />
                </label>
              ))}
            </div>

            <div className="space-y-2.5 pt-2 border-t border-terminal-border/60">
              {[
                { key: 'fcf_growth_pct' as const, label: '5Y FCF Growth', min: 0, max: 35, step: 0.5 },
                { key: 'wacc_pct' as const, label: 'Discount Rate (WACC)', min: 6, max: 20, step: 0.1 },
                { key: 'terminal_growth_pct' as const, label: 'Terminal Growth', min: 1, max: 8, step: 0.25 },
              ].map((s) => (
                <div key={s.key} className="space-y-1">
                  <div className="num flex justify-between text-[10px]">
                    <span className="text-terminal-muted">{s.label}</span>
                    <span className="text-terminal-amber font-bold">{(inputs[s.key] as number).toFixed(2)}%</span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={inputs[s.key] as number}
                    onChange={(e) => setNum(s.key, Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Results + Bridge */}
          <div className="xl:col-span-2 space-y-2.5">
            {result && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  <div className="terminal-panel p-2.5">
                    <div className="num text-[9px] text-terminal-dim">FAIR VALUE / SHARE</div>
                    <div className="num mt-0.5 text-lg font-bold text-terminal-amber">{fmtInr(result.valuation.fair_value)}</div>
                  </div>
                  <div className="terminal-panel p-2.5">
                    <div className="num text-[9px] text-terminal-dim">UPSIDE / DOWNSIDE</div>
                    <div className={`num mt-0.5 text-lg font-bold ${deltaColor(result.valuation.upside_pct)}`}>
                      {fmtSignedPct(result.valuation.upside_pct)}
                    </div>
                  </div>
                  <div className="terminal-panel p-2.5">
                    <div className="num text-[9px] text-terminal-dim">ENTERPRISE VALUE</div>
                    <div className="num mt-0.5 text-sm font-bold text-terminal-cyan">{fmtCr(result.valuation.enterprise_value_cr)}</div>
                  </div>
                  <div className="terminal-panel p-2.5">
                    <div className="num text-[9px] text-terminal-dim">MODEL VERDICT</div>
                    <div
                      className={`num mt-1 text-sm font-bold ${
                        result.valuation.verdict === 'UNDERVALUED'
                          ? 'text-terminal-green'
                          : result.valuation.verdict === 'OVERVALUED'
                            ? 'text-terminal-red'
                            : 'text-terminal-amber'
                      }`}
                    >
                      {result.valuation.verdict}
                    </div>
                  </div>
                </div>

                {/* 5-Year Projections */}
                <div className="terminal-panel overflow-x-auto">
                  <div className="terminal-header px-3 py-1.5 flex justify-between num text-[10px]">
                    <span className="font-bold text-terminal-amber">5-YEAR DISCOUNTED FCF SCHEDULE</span>
                    <span className="text-terminal-dim">Terminal Share: {result.valuation.terminal_share_pct}%</span>
                  </div>
                  <table className="w-full num text-[11px]">
                    <thead>
                      <tr className="border-b border-terminal-border text-[9px] text-terminal-dim">
                        <th className="px-3 py-1.5 text-left">YEAR</th>
                        <th className="px-3 py-1.5 text-right">PROJECTED FCF</th>
                        <th className="px-3 py-1.5 text-right">DISCOUNT FACTOR</th>
                        <th className="px-3 py-1.5 text-right text-terminal-cyan">PV OF FCF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-terminal-border/40">
                      {result.projections.map((p) => (
                        <tr key={p.year}>
                          <td className="px-3 py-1.5 text-terminal-text">Y+{p.year}</td>
                          <td className="px-3 py-1.5 text-right text-terminal-muted">{fmtCr(p.projected_fcf_cr)}</td>
                          <td className="px-3 py-1.5 text-right text-terminal-dim">{p.discount_factor.toFixed(4)}</td>
                          <td className="px-3 py-1.5 text-right text-terminal-cyan font-semibold">{fmtCr(p.pv_fcf_cr)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* 5x5 Sensitivity Matrix */}
                <div className="terminal-panel p-3 overflow-x-auto">
                  <div className="num text-[10px] font-bold tracking-[0.14em] text-terminal-amber mb-2">
                    5×5 SENSITIVITY MATRIX — FAIR VALUE (₹): WACC vs TERMINAL GROWTH
                  </div>
                  <table className="w-full num text-[11px] border-collapse">
                    <thead>
                      <tr>
                        <th className="p-1.5 text-left text-[9px] text-terminal-dim">WACC \ g</th>
                        {result.sensitivity.tg_axis.map((tg) => (
                          <th key={tg} className="p-1.5 text-center text-[10px] text-terminal-cyan">
                            {tg.toFixed(1)}%
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.sensitivity.wacc_axis.map((w, i) => (
                        <tr key={w}>
                          <td className="p-1.5 font-bold text-terminal-amber text-[10px]">{w.toFixed(1)}%</td>
                          {result.sensitivity.matrix[i].map((val, j) => {
                            const isCenter = i === 2 && j === 2;
                            const above = val >= inputs.current_price;
                            return (
                              <td
                                key={`${i}-${j}`}
                                className={`p-2 text-center border border-black/40 ${
                                  isCenter ? 'ring-1 ring-amber-400 font-bold' : ''
                                } ${
                                  val === 0
                                    ? 'bg-terminal-panel2 text-terminal-dim'
                                    : above
                                      ? 'bg-emerald-900/45 text-emerald-200'
                                      : 'bg-rose-900/45 text-rose-200'
                                }`}
                              >
                                {val === 0 ? 'N/A' : `₹${val.toFixed(0)}`}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
