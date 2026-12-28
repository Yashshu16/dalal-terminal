"""Event-driven strategy backtester with slippage, benchmark comparison, and trade log."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd

SUPPORTED_STRATEGIES: list[dict[str, str]] = [
    {"id": "SMA_CROSS", "name": "SMA 20 / 50 Golden Cross", "desc": "Long when SMA(20) > SMA(50); flat on death cross."},
    {"id": "RSI_MR", "name": "RSI(14) Mean Reversion", "desc": "Buy oversold (RSI < 35); exit overbought (RSI > 68)."},
    {"id": "MACD_CROSS", "name": "MACD Signal Momentum", "desc": "Long when MACD(12,26) crosses above Signal(9)."},
    {"id": "BB_BREAKOUT", "name": "Bollinger Mean Reversion", "desc": "Buy below lower band (-2σ); exit above mid band."},
]


def run_backtest(
    candles: list[dict[str, Any]],
    strategy: str = "SMA_CROSS",
    initial_capital: float = 100000.0,
    slippage_bps: float = 10.0,
) -> dict[str, Any]:
    """Simulate a long-only Indian equity strategy against Buy & Hold with brokerage/STT bps."""
    if len(candles) < 60:
        raise ValueError("Need at least 60 historical candles to run a backtest.")

    strat = strategy.upper()
    valid_ids = {s["id"] for s in SUPPORTED_STRATEGIES}
    if strat not in valid_ids:
        raise ValueError(f"Unsupported strategy '{strategy}'. Choose from {sorted(valid_ids)}")

    closes = pd.Series([float(c["close"]) for c in candles], dtype=float)
    times = [str(c["time"]) for c in candles]

    # Generate desired position signal (0 = cash, 1 = long) based on t-1 close to avoid look-ahead bias
    signal = np.zeros(len(closes), dtype=int)

    if strat == "SMA_CROSS":
        sma20 = closes.rolling(20).mean()
        sma50 = closes.rolling(50).mean()
        pos = 0
        for i in range(50, len(closes)):
            if sma20.iloc[i] > sma50.iloc[i]:
                pos = 1
            else:
                pos = 0
            signal[i] = pos
    elif strat == "RSI_MR":
        delta = closes.diff()
        gain = delta.clip(lower=0.0).rolling(14).mean()
        loss = (-delta.clip(upper=0.0)).rolling(14).mean()
        rs = gain / loss.replace(0, np.nan)
        rsi = (100 - (100 / (1 + rs))).fillna(50.0)
        pos = 0
        for i in range(15, len(closes)):
            if rsi.iloc[i] < 35:
                pos = 1
            elif rsi.iloc[i] > 68:
                pos = 0
            signal[i] = pos
    elif strat == "MACD_CROSS":
        ema12 = closes.ewm(span=12, adjust=False).mean()
        ema26 = closes.ewm(span=26, adjust=False).mean()
        macd = ema12 - ema26
        sig_line = macd.ewm(span=9, adjust=False).mean()
        for i in range(26, len(closes)):
            signal[i] = 1 if macd.iloc[i] > sig_line.iloc[i] else 0
    elif strat == "BB_BREAKOUT":
        mid = closes.rolling(20).mean()
        std = closes.rolling(20).std()
        lower = mid - 2.0 * std
        pos = 0
        for i in range(20, len(closes)):
            if closes.iloc[i] < lower.iloc[i]:
                pos = 1
            elif closes.iloc[i] > mid.iloc[i]:
                pos = 0
            signal[i] = pos

    cost_rate = max(0.0, slippage_bps) / 10000.0
    equity = initial_capital
    bh_shares = initial_capital / closes.iloc[0]
    in_pos = False
    entry_price = 0.0
    entry_date = ""
    trades: list[dict[str, Any]] = []
    curve: list[dict[str, Any]] = []
    strat_rets: list[float] = []

    for i in range(1, len(closes)):
        prev_price = float(closes.iloc[i - 1])
        cur_price = float(closes.iloc[i])
        ret = (cur_price - prev_price) / prev_price if prev_price > 0 else 0.0
        target_pos = int(signal[i - 1])  # act on previous close's signal

        prev_equity = equity
        if target_pos == 1 and not in_pos:
            in_pos = True
            entry_price = prev_price * (1.0 + cost_rate)
            entry_date = times[i]
            equity *= 1.0 - cost_rate
        elif target_pos == 0 and in_pos:
            exit_price = prev_price * (1.0 - cost_rate)
            pnl_pct = ((exit_price - entry_price) / entry_price) * 100.0
            equity *= 1.0 - cost_rate
            trades.append(
                {
                    "entry_date": entry_date,
                    "exit_date": times[i],
                    "entry_price": round(entry_price, 2),
                    "exit_price": round(exit_price, 2),
                    "return_pct": round(pnl_pct, 2),
                    "win": pnl_pct > 0,
                }
            )
            in_pos = False

        if in_pos:
            equity *= 1.0 + ret

        strat_rets.append((equity - prev_equity) / max(prev_equity, 1e-6))
        curve.append(
            {
                "time": times[i],
                "strategy": round(equity, 2),
                "buy_hold": round(bh_shares * cur_price, 2),
            }
        )

    # Close open trade at end of window for reporting
    if in_pos:
        last_price = float(closes.iloc[-1])
        pnl_pct = ((last_price - entry_price) / entry_price) * 100.0
        trades.append(
            {
                "entry_date": entry_date,
                "exit_date": times[-1] + " (OPEN)",
                "entry_price": round(entry_price, 2),
                "exit_price": round(last_price, 2),
                "return_pct": round(pnl_pct, 2),
                "win": pnl_pct > 0,
            }
        )

    ret_arr = np.array(strat_rets, dtype=float)
    years = max(len(ret_arr) / 252.0, 0.25)
    total_ret_pct = ((equity / initial_capital) - 1.0) * 100.0
    bh_ret_pct = ((curve[-1]["buy_hold"] / initial_capital) - 1.0) * 100.0
    cagr_pct = ((equity / initial_capital) ** (1.0 / years) - 1.0) * 100.0
    ann_vol = float(np.std(ret_arr, ddof=1)) * math.sqrt(252) if len(ret_arr) > 2 else 0.0
    ann_ret = float(np.mean(ret_arr)) * 252
    sharpe = (ann_ret - 0.068) / ann_vol if ann_vol > 1e-8 else 0.0

    eq_vals = np.array([c["strategy"] for c in curve], dtype=float)
    peaks = np.maximum.accumulate(eq_vals)
    max_dd_pct = float(np.min((eq_vals / peaks) - 1.0)) * 100.0

    wins = [t for t in trades if t["win"]]
    losses = [t for t in trades if not t["win"]]
    win_rate = (len(wins) / len(trades)) * 100.0 if trades else 0.0
    gross_win = sum(t["return_pct"] for t in wins)
    gross_loss = abs(sum(t["return_pct"] for t in losses))
    profit_factor = round(gross_win / gross_loss, 2) if gross_loss > 0 else (9.99 if gross_win > 0 else 0.0)

    return {
        "strategy": strat,
        "initial_capital": round(initial_capital, 2),
        "final_equity": round(equity, 2),
        "slippage_bps": slippage_bps,
        "metrics": {
            "total_return_pct": round(total_ret_pct, 2),
            "buy_hold_return_pct": round(bh_ret_pct, 2),
            "alpha_pct": round(total_ret_pct - bh_ret_pct, 2),
            "cagr_pct": round(cagr_pct, 2),
            "sharpe_ratio": round(sharpe, 2),
            "max_drawdown_pct": round(max_dd_pct, 2),
            "num_trades": len(trades),
            "win_rate_pct": round(win_rate, 1),
            "profit_factor": profit_factor,
        },
        "curve": curve,
        "trades": list(reversed(trades))[:25],
    }
