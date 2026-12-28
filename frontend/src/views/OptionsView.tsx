import React, { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { DataBadge } from '../components/DataBadge';
import { api } from '../services/api';
import type { OptionChainResponse } from '../types/terminal';
import { fmtNum, fmtVol } from '../utils/format';

interface OptionsViewProps {
  initialSymbol?: string;
}

const UNDERLYINGS = ['NIFTY', 'BANKNIFTY', 'RELIANCE', 'TCS', 'HDFCBANK'];

export const OptionsView: React.FC<OptionsViewProps> = ({ initialSymbol = 'NIFTY' }) => {
  const [symbol, setSymbol] = useState(
    UNDERLYINGS.includes(initialSymbol.toUpperCase()) ? initialSymbol.toUpperCase() : 'NIFTY'
  );
  const [chain, setChain] = useState<OptionChainResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Interactive Black-Scholes Calculator State
  const [calcType, setCalcType] = useState<'CE' | 'PE'>('CE');
  const [calcStrike, setCalcStrike] = useState(24400);
  const [calcDays, setCalcDays] = useState(7);
  const [calcIv, setCalcIv] = useState(14.0);
  const [calcRate, setCalcRate] = useState(6.8);
  const [calcResult, setCalcResult] = useState<{
    price: number;
    delta: number;
    gamma: number;
    theta: number;
    vega: number;
  } | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getOptionChain(symbol)
      .then((res) => {
        setChain(res);
        setCalcStrike(res.atm_strike);
        setCalcDays(res.days_to_expiry);
      })
      .finally(() => setLoading(false));
  }, [symbol]);

  useEffect(() => {
    if (!chain) return;
    api
      .calcGreeks({
        spot: chain.spot_price,
        strike: calcStrike,
        days: Math.max(1, calcDays),
        iv_pct: Math.max(0.5, calcIv),
        rate_pct: Math.max(0, calcRate),
        option_type: calcType,
      })
      .then(setCalcResult)
      .catch(() => {});
  }, [chain, calcStrike, calcDays, calcIv, calcRate, calcType]);

  const maxOi = chain
    ? Math.max(...chain.rows.flatMap((r) => [r.ce.oi, r.pe.oi]), 1)
    : 1;

  return (
    <div className="space-y-2.5">
      {/* Header + Underlying Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
            OPT · F&O OPTION CHAIN & BLACK-SCHOLES GREEKS
          </h1>
          {chain && <DataBadge source={chain.data_source} />}
        </div>
        <div className="flex items-center gap-1">
          {UNDERLYINGS.map((u) => (
            <button
              key={u}
              onClick={() => setSymbol(u)}
              className={`num border px-2.5 py-1 text-[10px] font-bold transition-colors ${
                u === symbol
                  ? 'border-terminal-amber bg-terminal-amber text-black'
                  : 'border-terminal-border bg-terminal-panel text-terminal-muted hover:text-terminal-text'
              }`}
            >
              {u}
            </button>
          ))}
        </div>
      </div>

      {loading || !chain ? (
        <div className="num p-6 text-xs text-terminal-amber">Loading {symbol} option chain...</div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-1.5">
            {[
              ['SPOT', fmtNum(chain.spot_price), 'text-terminal-text'],
              ['ATM STRIKE', fmtNum(chain.atm_strike, 0), 'text-terminal-amber'],
              ['EXPIRY', `${chain.expiry} (${chain.days_to_expiry}d)`, 'text-terminal-cyan'],
              ['PCR (OI)', chain.pcr_oi.toFixed(2), chain.pcr_oi >= 1 ? 'text-terminal-green' : 'text-terminal-red'],
              ['MAX PAIN', fmtNum(chain.max_pain, 0), 'text-terminal-amber'],
              ['ATM STRADDLE', `₹${fmtNum(chain.atm_straddle)}`, 'text-terminal-text'],
              ['IMPLIED RANGE', `${fmtNum(chain.implied_range_lower, 0)}–${fmtNum(chain.implied_range_upper, 0)}`, 'text-terminal-muted'],
              [
                'SENTIMENT',
                chain.sentiment,
                chain.sentiment === 'BULLISH'
                  ? 'text-terminal-green'
                  : chain.sentiment === 'BEARISH'
                    ? 'text-terminal-red'
                    : 'text-terminal-amber',
              ],
            ].map(([label, val, cls]) => (
              <div key={label} className="terminal-panel p-2">
                <div className="num text-[9px] text-terminal-dim">{label}</div>
                <div className={`num mt-0.5 text-xs font-bold ${cls}`}>{val}</div>
              </div>
            ))}
          </div>

          {/* OI Distribution Chart + BSM Calculator */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-2.5">
            {/* SVG OI Bar Chart */}
            <div className="terminal-panel xl:col-span-2 p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="num text-[10px] font-bold tracking-[0.14em] text-terminal-amber">
                  OPEN INTEREST PROFILE (CALLS vs PUTS)
                </span>
                <div className="num flex items-center gap-3 text-[9px]">
                  <span className="text-terminal-red">■ CALL OI ({fmtVol(chain.total_ce_oi)})</span>
                  <span className="text-terminal-green">■ PUT OI ({fmtVol(chain.total_pe_oi)})</span>
                  <span className="text-terminal-amber">│ MAX PAIN {fmtNum(chain.max_pain, 0)}</span>
                </div>
              </div>
              <svg viewBox="0 0 760 155" className="w-full h-[155px]">
                {chain.rows.map((row, idx) => {
                  const slot = 720 / chain.rows.length;
                  const x = 20 + idx * slot;
                  const ceH = (row.ce.oi / maxOi) * 112;
                  const peH = (row.pe.oi / maxOi) * 112;
                  const barW = Math.max(4, slot * 0.36);
                  const isMp = row.strike === chain.max_pain;
                  return (
                    <g key={row.strike}>
                      {isMp && (
                        <line x1={x + slot / 2} y1={4} x2={x + slot / 2} y2={132} stroke="#ff9900" strokeDasharray="3,2" strokeWidth="1" />
                      )}
                      <rect x={x + 2} y={130 - ceH} width={barW} height={ceH} fill="#ff3b5c" opacity={0.85} />
                      <rect x={x + 3 + barW} y={130 - peH} width={barW} height={peH} fill="#00d66f" opacity={0.85} />
                      {idx % 2 === 0 && (
                        <text x={x + slot / 2} y={145} fill={row.is_atm ? '#ff9900' : '#64748b'} fontSize="8" textAnchor="middle" fontFamily="JetBrains Mono">
                          {row.strike.toFixed(0)}
                        </text>
                      )}
                    </g>
                  );
                })}
                <line x1="15" y1="130" x2="745" y2="130" stroke="#1e2736" strokeWidth="1" />
              </svg>
            </div>

            {/* Interactive Black-Scholes Greeks Calculator */}
            <div className="terminal-panel p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="num flex items-center gap-1.5 text-[10px] font-bold tracking-[0.14em] text-terminal-cyan">
                  <Calculator className="h-3 w-3" /> BSM GREEKS PRICER
                </span>
                <div className="flex border border-terminal-border">
                  {(['CE', 'PE'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setCalcType(t)}
                      className={`num px-2 py-0.5 text-[9px] font-bold ${
                        calcType === t ? (t === 'CE' ? 'bg-terminal-green text-black' : 'bg-terminal-red text-white') : 'text-terminal-muted'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <label className="space-y-0.5">
                  <span className="num text-terminal-dim">STRIKE</span>
                  <input
                    type="number"
                    value={calcStrike}
                    onChange={(e) => setCalcStrike(Number(e.target.value))}
                    className="num w-full border border-terminal-border bg-[#06090e] px-2 py-1 text-terminal-text focus:border-terminal-amber focus:outline-none"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="num text-terminal-dim">DAYS TO EXP</span>
                  <input
                    type="number"
                    value={calcDays}
                    min={1}
                    onChange={(e) => setCalcDays(Number(e.target.value))}
                    className="num w-full border border-terminal-border bg-[#06090e] px-2 py-1 text-terminal-text focus:border-terminal-amber focus:outline-none"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="num text-terminal-dim">IV (%)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={calcIv}
                    onChange={(e) => setCalcIv(Number(e.target.value))}
                    className="num w-full border border-terminal-border bg-[#06090e] px-2 py-1 text-terminal-text focus:border-terminal-amber focus:outline-none"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="num text-terminal-dim">RATE (%)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={calcRate}
                    onChange={(e) => setCalcRate(Number(e.target.value))}
                    className="num w-full border border-terminal-border bg-[#06090e] px-2 py-1 text-terminal-text focus:border-terminal-amber focus:outline-none"
                  />
                </label>
              </div>
              {calcResult && (
                <div className="mt-auto grid grid-cols-5 gap-1 border-t border-terminal-border pt-2 text-center">
                  {[
                    ['PRICE', `₹${calcResult.price.toFixed(1)}`, 'text-terminal-amber'],
                    ['DELTA', calcResult.delta.toFixed(3), 'text-terminal-cyan'],
                    ['GAMMA', calcResult.gamma.toFixed(4), 'text-terminal-text'],
                    ['THETA', calcResult.theta.toFixed(1), 'text-terminal-red'],
                    ['VEGA', calcResult.vega.toFixed(2), 'text-terminal-green'],
                  ].map(([k, v, cls]) => (
                    <div key={k} className="bg-terminal-panel2 p-1.5">
                      <div className="num text-[8px] text-terminal-dim">{k}</div>
                      <div className={`num text-[10px] font-bold ${cls}`}>{v}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Option Chain Table */}
          <div className="terminal-panel overflow-x-auto">
            <table className="w-full text-[10px] num whitespace-nowrap">
              <thead>
                <tr className="bg-terminal-panel2 border-b border-terminal-border text-[9px] text-terminal-muted">
                  <th colSpan={6} className="py-1.5 px-2 text-center text-terminal-red border-r border-terminal-border">
                    CALLS (CE)
                  </th>
                  <th className="py-1.5 px-2 text-center text-terminal-amber border-r border-terminal-border">STRIKE</th>
                  <th colSpan={6} className="py-1.5 px-2 text-center text-terminal-green">
                    PUTS (PE)
                  </th>
                </tr>
                <tr className="border-b border-terminal-border text-[9px] text-terminal-dim">
                  <th className="px-2 py-1 text-right">OI</th>
                  <th className="px-2 py-1 text-right">IV%</th>
                  <th className="px-2 py-1 text-right">Δ</th>
                  <th className="px-2 py-1 text-right">Θ</th>
                  <th className="px-2 py-1 text-right">Vega</th>
                  <th className="px-2 py-1 text-right border-r border-terminal-border">LTP</th>
                  <th className="px-2 py-1 text-center border-r border-terminal-border">K</th>
                  <th className="px-2 py-1 text-left">LTP</th>
                  <th className="px-2 py-1 text-left">Vega</th>
                  <th className="px-2 py-1 text-left">Θ</th>
                  <th className="px-2 py-1 text-left">Δ</th>
                  <th className="px-2 py-1 text-left">IV%</th>
                  <th className="px-2 py-1 text-left">OI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-terminal-border/40">
                {chain.rows.map((r) => {
                  const ceItm = r.strike < chain.spot_price;
                  const peItm = r.strike > chain.spot_price;
                  const ceWidth = `${Math.round((r.ce.oi / maxOi) * 100)}%`;
                  const peWidth = `${Math.round((r.pe.oi / maxOi) * 100)}%`;
                  return (
                    <tr
                      key={r.strike}
                      className={`${r.is_atm ? 'bg-terminal-amber/15 font-bold' : 'hover:bg-terminal-hover'}`}
                    >
                      <td className={`relative px-2 py-1 text-right ${ceItm ? 'bg-emerald-950/20' : ''}`}>
                        <span
                          className="absolute right-0 top-0 bottom-0 bg-terminal-red/15 pointer-events-none"
                          style={{ width: ceWidth }}
                        />
                        <span className="relative">{fmtVol(r.ce.oi)}</span>
                      </td>
                      <td className={`px-2 py-1 text-right text-terminal-muted ${ceItm ? 'bg-emerald-950/20' : ''}`}>
                        {r.ce.iv.toFixed(1)}
                      </td>
                      <td className={`px-2 py-1 text-right text-terminal-cyan ${ceItm ? 'bg-emerald-950/20' : ''}`}>
                        {r.ce.delta.toFixed(2)}
                      </td>
                      <td className={`px-2 py-1 text-right text-terminal-red/80 ${ceItm ? 'bg-emerald-950/20' : ''}`}>
                        {r.ce.theta.toFixed(1)}
                      </td>
                      <td className={`px-2 py-1 text-right text-terminal-dim ${ceItm ? 'bg-emerald-950/20' : ''}`}>
                        {r.ce.vega.toFixed(2)}
                      </td>
                      <td className={`px-2 py-1 text-right font-semibold text-terminal-text border-r border-terminal-border ${ceItm ? 'bg-emerald-950/20' : ''}`}>
                        {fmtNum(r.ce.ltp)}
                      </td>
                      <td className={`px-2 py-1 text-center font-bold border-r border-terminal-border ${r.is_atm ? 'text-terminal-amber' : 'text-terminal-text bg-[#0f1520]'}`}>
                        {r.strike.toFixed(0)}
                      </td>
                      <td className={`px-2 py-1 text-left font-semibold text-terminal-text ${peItm ? 'bg-rose-950/20' : ''}`}>
                        {fmtNum(r.pe.ltp)}
                      </td>
                      <td className={`px-2 py-1 text-left text-terminal-dim ${peItm ? 'bg-rose-950/20' : ''}`}>
                        {r.pe.vega.toFixed(2)}
                      </td>
                      <td className={`px-2 py-1 text-left text-terminal-red/80 ${peItm ? 'bg-rose-950/20' : ''}`}>
                        {r.pe.theta.toFixed(1)}
                      </td>
                      <td className={`px-2 py-1 text-left text-terminal-cyan ${peItm ? 'bg-rose-950/20' : ''}`}>
                        {r.pe.delta.toFixed(2)}
                      </td>
                      <td className={`px-2 py-1 text-left text-terminal-muted ${peItm ? 'bg-rose-950/20' : ''}`}>
                        {r.pe.iv.toFixed(1)}
                      </td>
                      <td className={`relative px-2 py-1 text-left ${peItm ? 'bg-rose-950/20' : ''}`}>
                        <span
                          className="absolute left-0 top-0 bottom-0 bg-terminal-green/15 pointer-events-none"
                          style={{ width: peWidth }}
                        />
                        <span className="relative">{fmtVol(r.pe.oi)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
