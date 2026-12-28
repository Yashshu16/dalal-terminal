import type {
  CommandSuggestion,
  FiiDiiResponse,
  HeatmapResponse,
  HistoryResponse,
  MfDetailResponse,
  MfSearchItem,
  NewsResponse,
  OptionChainResponse,
  OverviewResponse,
  ParsedCommandResponse,
  PortfolioPosition,
  PortfolioResponse,
  ScreenerResponse,
  StockQuote,
} from '../types/terminal';

let onLatencyMeasured: ((ms: number) => void) | null = null;

export function setLatencyListener(cb: (ms: number) => void): void {
  onLatencyMeasured = cb;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const start = performance.now();
  const res = await fetch(url, init);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${url}`);
  }
  const data = (await res.json()) as T;
  if (onLatencyMeasured) {
    onLatencyMeasured(Math.round(performance.now() - start));
  }
  return data;
}

export const api = {
  getOverview: () => fetchJson<OverviewResponse>('/api/overview'),
  getQuote: (symbol: string) => fetchJson<StockQuote>(`/api/quote/${encodeURIComponent(symbol)}`),
  getHistory: (symbol: string, range: string) =>
    fetchJson<HistoryResponse>(`/api/history/${encodeURIComponent(symbol)}?range=${encodeURIComponent(range)}`),
  getHeatmap: () => fetchJson<HeatmapResponse>('/api/heatmap'),
  getScreener: (params: {
    sector?: string;
    search?: string;
    max_pe?: string;
    min_roe?: string;
    sort_by?: string;
    order?: 'asc' | 'desc';
  }) => {
    const qs = new URLSearchParams();
    if (params.sector && params.sector !== 'All') qs.set('sector', params.sector);
    if (params.search) qs.set('search', params.search);
    if (params.max_pe) qs.set('max_pe', params.max_pe);
    if (params.min_roe) qs.set('min_roe', params.min_roe);
    if (params.sort_by) qs.set('sort_by', params.sort_by);
    if (params.order) qs.set('order', params.order);
    return fetchJson<ScreenerResponse>(`/api/screener?${qs.toString()}`);
  },
  getOptionChain: (symbol: string) => fetchJson<OptionChainResponse>(`/api/options/${encodeURIComponent(symbol)}`),
  calcGreeks: (params: {
    spot: number;
    strike: number;
    days: number;
    iv_pct: number;
    rate_pct: number;
    option_type: 'CE' | 'PE';
  }) => {
    const qs = new URLSearchParams({
      spot: String(params.spot),
      strike: String(params.strike),
      days: String(params.days),
      iv_pct: String(params.iv_pct),
      rate_pct: String(params.rate_pct),
      option_type: params.option_type,
    });
    return fetchJson<{ price: number; delta: number; gamma: number; theta: number; vega: number }>(
      `/api/options/greeks/calc?${qs.toString()}`
    );
  },
  getFiiDii: () => fetchJson<FiiDiiResponse>('/api/fii-dii'),
  getDefaultPortfolio: () => fetchJson<PortfolioResponse>('/api/portfolio/default'),
  analyzePortfolio: (positions: PortfolioPosition[]) =>
    fetchJson<PortfolioResponse>('/api/portfolio/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ positions }),
    }),
  searchMf: (q: string) =>
    fetchJson<{ results: MfSearchItem[]; data_source: string }>(`/api/mf/search?q=${encodeURIComponent(q)}`),
  getMfScheme: (code: number) => fetchJson<MfDetailResponse>(`/api/mf/${code}`),
  getNews: (source = 'All') =>
    fetchJson<NewsResponse>(`/api/news?source=${encodeURIComponent(source)}&limit=36`),
  parseCommand: (q: string) => fetchJson<ParsedCommandResponse>(`/api/command?q=${encodeURIComponent(q)}`),
  suggestCommands: (q: string) =>
    fetchJson<{ suggestions: CommandSuggestion[] }>(`/api/command/suggest?q=${encodeURIComponent(q)}`),
};
