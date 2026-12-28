import React, { useEffect, useRef } from 'react';
import {
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type IChartApi,
  type Time,
} from 'lightweight-charts';
import type { HistoryResponse } from '../types/terminal';

interface PriceChartProps {
  history: HistoryResponse;
  showSma20: boolean;
  showSma50: boolean;
  showEma20: boolean;
  showBb: boolean;
  oscillator: 'RSI' | 'MACD' | 'NONE';
}

export const PriceChart: React.FC<PriceChartProps> = ({
  history,
  showSma20,
  showSma50,
  showEma20,
  showBb,
  oscillator,
}) => {
  const mainRef = useRef<HTMLDivElement>(null);
  const oscRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mainRef.current;
    if (!el || history.candles.length === 0) return;

    const chart: IChartApi = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight || 360,
      layout: {
        background: { type: ColorType.Solid, color: '#080c12' },
        textColor: '#8fa0b8',
        fontFamily: 'JetBrains Mono, Consolas, monospace',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: '#141c28' },
        horzLines: { color: '#141c28' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#ff9900', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#ff9900' },
        horzLine: { color: '#ff9900', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#ff9900' },
      },
      rightPriceScale: {
        borderColor: '#1e2736',
        scaleMargins: { top: 0.08, bottom: 0.24 },
      },
      timeScale: {
        borderColor: '#1e2736',
        timeVisible: history.range === '1D' || history.range === '1W',
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#00d66f',
      downColor: '#ff3b5c',
      borderVisible: false,
      wickUpColor: '#00d66f',
      wickDownColor: '#ff3b5c',
    });

    candleSeries.setData(
      history.candles.map((c) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    const volSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volSeries.priceScale().applyOptions({ scaleMargins: { top: 0.80, bottom: 0 } });
    volSeries.setData(
      history.candles.map((c) => ({
        time: c.time as Time,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(0, 214, 111, 0.28)' : 'rgba(255, 59, 92, 0.28)',
      }))
    );

    if (showSma20 && history.indicators.sma20.length > 0) {
      const s = chart.addLineSeries({ color: '#ff9900', lineWidth: 1, priceLineVisible: false, title: 'SMA20' });
      s.setData(history.indicators.sma20.map((p) => ({ time: p.time as Time, value: p.value })));
    }
    if (showSma50 && history.indicators.sma50.length > 0) {
      const s = chart.addLineSeries({ color: '#00d4ff', lineWidth: 1, priceLineVisible: false, title: 'SMA50' });
      s.setData(history.indicators.sma50.map((p) => ({ time: p.time as Time, value: p.value })));
    }
    if (showEma20 && history.indicators.ema20.length > 0) {
      const s = chart.addLineSeries({ color: '#c084fc', lineWidth: 1, lineStyle: LineStyle.Dashed, priceLineVisible: false, title: 'EMA20' });
      s.setData(history.indicators.ema20.map((p) => ({ time: p.time as Time, value: p.value })));
    }
    if (showBb && history.indicators.bb_upper.length > 0) {
      const up = chart.addLineSeries({ color: 'rgba(148, 163, 184, 0.55)', lineWidth: 1, priceLineVisible: false });
      const lo = chart.addLineSeries({ color: 'rgba(148, 163, 184, 0.55)', lineWidth: 1, priceLineVisible: false });
      up.setData(history.indicators.bb_upper.map((p) => ({ time: p.time as Time, value: p.value })));
      lo.setData(history.indicators.bb_lower.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (mainRef.current) {
        chart.applyOptions({
          width: mainRef.current.clientWidth,
          height: mainRef.current.clientHeight || 360,
        });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [history, showSma20, showSma50, showEma20, showBb]);

  useEffect(() => {
    const el = oscRef.current;
    if (!el || oscillator === 'NONE' || history.candles.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight || 125,
      layout: {
        background: { type: ColorType.Solid, color: '#080c12' },
        textColor: '#8fa0b8',
        fontFamily: 'JetBrains Mono, Consolas, monospace',
        fontSize: 9,
      },
      grid: {
        vertLines: { color: '#141c28' },
        horzLines: { color: '#141c28' },
      },
      rightPriceScale: { borderColor: '#1e2736' },
      timeScale: {
        borderColor: '#1e2736',
        timeVisible: history.range === '1D' || history.range === '1W',
      },
    });

    if (oscillator === 'RSI' && history.indicators.rsi14.length > 0) {
      const rsi = chart.addLineSeries({ color: '#ff9900', lineWidth: 2, title: 'RSI(14)' });
      rsi.setData(history.indicators.rsi14.map((p) => ({ time: p.time as Time, value: p.value })));
      rsi.createPriceLine({ price: 70, color: '#ff3b5c', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true });
      rsi.createPriceLine({ price: 30, color: '#00d66f', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true });
    } else if (oscillator === 'MACD' && history.indicators.macd.length > 0) {
      const hist = chart.addHistogramSeries({ priceLineVisible: false });
      hist.setData(
        history.indicators.macd.map((p) => ({
          time: p.time as Time,
          value: p.hist,
          color: p.hist >= 0 ? 'rgba(0, 214, 111, 0.55)' : 'rgba(255, 59, 92, 0.55)',
        }))
      );
      const macdLine = chart.addLineSeries({ color: '#00d4ff', lineWidth: 1, title: 'MACD' });
      macdLine.setData(history.indicators.macd.map((p) => ({ time: p.time as Time, value: p.macd })));
      const sigLine = chart.addLineSeries({ color: '#ff9900', lineWidth: 1, title: 'SIG' });
      sigLine.setData(history.indicators.macd.map((p) => ({ time: p.time as Time, value: p.signal })));
    }

    chart.timeScale().fitContent();
    const ro = new ResizeObserver(() => {
      if (oscRef.current) {
        chart.applyOptions({
          width: oscRef.current.clientWidth,
          height: oscRef.current.clientHeight || 125,
        });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [history, oscillator]);

  return (
    <div className="flex h-full min-h-[380px] flex-col gap-1.5">
      <div ref={mainRef} className="min-h-[300px] flex-1 w-full border border-terminal-border bg-[#080c12]" />
      {oscillator !== 'NONE' && (
        <div className="h-[128px] shrink-0 w-full border border-terminal-border bg-[#080c12] relative">
          <span className="num pointer-events-none absolute left-2 top-1 z-10 text-[9px] font-bold tracking-wider text-terminal-muted">
            {oscillator === 'RSI' ? 'RSI (14)' : 'MACD (12, 26, 9)'}
          </span>
          <div ref={oscRef} className="h-full w-full" />
        </div>
      )}
    </div>
  );
};
