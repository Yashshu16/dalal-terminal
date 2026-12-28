export type ViewKey =
  | 'overview'
  | 'equity'
  | 'options'
  | 'fii'
  | 'heatmap'
  | 'screener'
  | 'portfolio'
  | 'mf'
  | 'news'
  | 'help';

export interface MarketSession {
  status: string;
  label: string;
  ist_time: string;
  exchange: string;
}

export interface IndexQuote {
  symbol: string;
  yf_symbol?: string;
  name?: string;
  short_name: string;
  price: number;
  prev_close?: number;
  change: number;
  change_pct: number;
  unit?: string;
  data_source?: string;
  simulated_tick?: boolean;
}

export interface StockQuote {
  symbol: string;
  yf_symbol?: string;
  name: string;
  exchange: string;
  sector: string;
  price: number;
  prev_close: number;
  change: number;
  change_pct: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  market_cap_cr: number;
  pe_ratio: number;
  pb_ratio: number;
  roe_pct: number;
  div_yield_pct: number;
  week52_high: number;
  week52_low: number;
  beta: number;
  weight_pct: number;
  rsi14?: number;
  from_52w_high_pct?: number;
  data_source: string;
}

export interface OverviewResponse {
  session: MarketSession;
  indices: IndexQuote[];
  breadth: {
    advancers: number;
    decliners: number;
    unchanged: number;
    ratio: number;
  };
  top_gainers: StockQuote[];
  top_losers: StockQuote[];
  most_active: StockQuote[];
  data_source: string;
  updated_at: string;
}

export interface CandleBar {
  time: string | number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SeriesPoint {
  time: string | number;
  value: number;
}

export interface MacdPoint {
  time: string | number;
  macd: number;
  signal: number;
  hist: number;
}

export interface HistoryResponse {
  symbol: string;
  range: string;
  interval: string;
  data_source: string;
  candles: CandleBar[];
  indicators: {
    sma20: SeriesPoint[];
    sma50: SeriesPoint[];
    ema20: SeriesPoint[];
    bb_upper: SeriesPoint[];
    bb_lower: SeriesPoint[];
    rsi14: SeriesPoint[];
    macd: MacdPoint[];
    summary: {
      rsi14: number;
      rsi_zone: string;
      sma20: number | null;
      sma50: number | null;
      trend: string;
    };
  };
}

export interface OptionLeg {
  oi: number;
  chg_oi: number;
  volume: number;
  iv: number;
  ltp: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
}

export interface OptionChainRow {
  strike: number;
  is_atm: boolean;
  ce: OptionLeg;
  pe: OptionLeg;
}

export interface OptionChainResponse {
  symbol: string;
  spot_price: number;
  atm_strike: number;
  expiry: string;
  days_to_expiry: number;
  risk_free_rate_pct: number;
  total_ce_oi: number;
  total_pe_oi: number;
  pcr_oi: number;
  max_pain: number;
  atm_straddle: number;
  implied_range_upper: number;
  implied_range_lower: number;
  sentiment: string;
  data_source: string;
  rows: OptionChainRow[];
}

export interface FiiDiiRow {
  date: string;
  fii_buy_cr: number;
  fii_sell_cr: number;
  fii_net_cr: number;
  dii_buy_cr: number;
  dii_sell_cr: number;
  dii_net_cr: number;
  combined_net_cr: number;
}

export interface FiiDiiResponse {
  currency: string;
  period_days: number;
  summary: {
    latest_fii_net_cr: number;
    latest_dii_net_cr: number;
    cumulative_fii_net_cr: number;
    cumulative_dii_net_cr: number;
    net_institutional_cr: number;
  };
  rows: FiiDiiRow[];
  data_source: string;
}

export interface HeatmapSector {
  sector: string;
  weight_pct: number;
  change_pct: number;
  stocks: StockQuote[];
}

export interface HeatmapResponse {
  sectors: HeatmapSector[];
  total_weight: number;
}

export interface ScreenerResponse {
  count: number;
  sectors: string[];
  items: StockQuote[];
}

export interface PortfolioPosition {
  symbol: string;
  qty: number;
  avg_price: number;
}

export interface PortfolioHolding extends PortfolioPosition {
  name: string;
  sector: string;
  ltp: number;
  invested: number;
  current_value: number;
  pnl: number;
  pnl_pct: number;
  day_pnl: number;
  day_chg_pct: number;
  weight_pct: number;
}

export interface PortfolioResponse {
  holdings: PortfolioHolding[];
  summary: {
    total_invested: number;
    current_value: number;
    total_pnl: number;
    total_pnl_pct: number;
    day_pnl: number;
    var_95_inr: number;
  };
  risk: {
    annualized_return_pct: number;
    annualized_vol_pct: number;
    sharpe_ratio: number;
    sortino_ratio: number;
    beta: number;
    max_drawdown_pct: number;
    var_95_daily_pct: number;
  };
  sectors: { sector: string; value: number; weight_pct: number }[];
  equity_curve: { day: number; portfolio: number; nifty50?: number }[];
  correlation: { symbols: string[]; matrix: number[][] };
}

export interface MfSearchItem {
  scheme_code: number;
  scheme_name: string;
  category: string;
}

export interface MfDetailResponse {
  scheme_code: number;
  scheme_name: string;
  fund_house: string;
  scheme_category: string;
  latest_nav: number;
  latest_date: string;
  cagr_1y: number | null;
  cagr_3y: number | null;
  history: { time: string; value: number }[];
  data_source: string;
}

export interface NewsItem {
  source: string;
  title: string;
  summary: string;
  link: string;
  published: string;
  tag: string;
}

export interface NewsResponse {
  count: number;
  sources: string[];
  items: NewsItem[];
  data_source: string;
}

export interface CommandSuggestion {
  command: string;
  label: string;
  kind: string;
}

export interface ParsedCommandResponse {
  raw: string;
  view: ViewKey;
  symbol: string | null;
  function: string;
  message: string;
}
