import type {
  AiResponse,
  BacktestResponse,
  BacktestStrategy,
  CommandSuggestion,
  CompareResponse,
  DcfDefaults,
  DcfResponse,
  FiiDiiResponse,
  HeatmapResponse,
  HistoryResponse,
  MacroResponse,
  MfDetailResponse,
  MfSearchItem,
  NewsResponse,
  OptionChainResponse,
  OverviewResponse,
  ParsedCommandResponse,
  PortfolioPosition,
  PortfolioResponse,
  ProviderTestResult,
  ProvidersState,
  ScreenerResponse,
  StockQuote,
} from '../types/terminal';

let onLatencyMeasured: ((ms: number) => void) | null = null;

export function setLatencyListener(cb: (ms: number) => void): void {
  onLatencyMeasured = cb;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const start = performance.now();
  const res = await fetch(url, { credentials: 'same-origin', ...init });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = (await res.json()) as { detail?: string };
      if (errBody.detail) detail = errBody.detail;
    } catch {
      // keep status text
    }
    throw new Error(detail);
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
  getProviders: () => fetchJson<ProvidersState>('/api/providers'),
  saveProvider: (id: string, body: { values: Record<string, string>; enabled: boolean; set_active: boolean }) =>
    fetchJson<ProvidersState>(`/api/providers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  activateProvider: (category: 'market_data' | 'ai_llm', provider_id: string) =>
    fetchJson<ProvidersState>('/api/providers/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category, provider_id }),
    }),
  testProvider: (id: string) =>
    fetchJson<ProviderTestResult>(`/api/providers/${encodeURIComponent(id)}/test`, { method: 'POST' }),
  clearProvider: (id: string) =>
    fetchJson<ProvidersState>(`/api/providers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getMacro: () => fetchJson<MacroResponse>('/api/macro'),
  getDcfDefaults: (symbol: string) => fetchJson<DcfDefaults>(`/api/dcf/${encodeURIComponent(symbol)}/defaults`),
  calcDcf: (payload: DcfDefaults & { projection_years?: number }) =>
    fetchJson<DcfResponse>('/api/dcf/calc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getBacktestStrategies: () => fetchJson<{ strategies: BacktestStrategy[] }>('/api/backtest/strategies'),
  runBacktest: (payload: {
    symbol: string;
    strategy: string;
    range: string;
    initial_capital: number;
    slippage_bps: number;
  }) =>
    fetchJson<BacktestResponse>('/api/backtest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getCompare: (symbols: string[], range: string) =>
    fetchJson<CompareResponse>(
      `/api/compare?symbols=${encodeURIComponent(symbols.join(','))}&range=${encodeURIComponent(range)}`
    ),
  askAi: (symbol: string, question: string) =>
    fetchJson<AiResponse>('/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol, question }),
    }),
  getAuthStatus: () =>
    fetchJson<{
      auth_enabled: boolean;
      force_https: boolean;
      debug: boolean;
      needs_setup: boolean;
      user: { id: number; username: string; is_admin: boolean } | null;
    }>('/api/auth/status'),
  login: (username: string, password: string) =>
    fetchJson<{ user: { id: number; username: string; is_admin: boolean } }>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),
  register: (username: string, password: string) =>
    fetchJson<{ user: { id: number; username: string; is_admin: boolean } }>('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),
  logout: () => fetchJson<{ message: string }>('/api/auth/logout', { method: 'POST' }),
  listBackups: () =>
    fetchJson<{ backups: { file: string; size_bytes: number; created_at: string }[] }>('/api/admin/backups'),
  runBackup: () =>
    fetchJson<{
      created: { file: string; size_bytes: number }[];
      backups: { file: string; size_bytes: number; created_at: string }[];
    }>('/api/admin/backup', { method: 'POST' }),
};
