import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { CommandBar } from './components/CommandBar';
import { SideRail } from './components/SideRail';
import { StatusBar } from './components/StatusBar';
import { TopRibbon } from './components/TopRibbon';
import { api, setLatencyListener } from './services/api';
import type { IndexQuote, MarketSession, StockQuote, ViewKey } from './types/terminal';
import { AiAnalystView } from './views/AiAnalystView';
import { BacktestView } from './views/BacktestView';
import { CompareView } from './views/CompareView';
import { DcfView } from './views/DcfView';
import { EquityView } from './views/EquityView';
import { FiiDiiView } from './views/FiiDiiView';
import { HeatmapView } from './views/HeatmapView';
import { HelpView } from './views/HelpView';
import { MacroView } from './views/MacroView';
import { MutualFundsView } from './views/MutualFundsView';
import { NewsView } from './views/NewsView';
import { OptionsView } from './views/OptionsView';
import { OverviewView } from './views/OverviewView';
import { PortfolioView } from './views/PortfolioView';
import { ProvidersView } from './views/ProvidersView';
import { ScreenerView } from './views/ScreenerView';

const FN_MAP: Record<string, ViewKey> = {
  F1: 'overview',
  F2: 'equity',
  F3: 'options',
  F4: 'fii',
  F5: 'heatmap',
  F6: 'screener',
  F7: 'portfolio',
  F8: 'mf',
  F9: 'news',
  F10: 'providers',
};

export default function App() {
  const [activeView, setActiveView] = useState<ViewKey>('overview');
  const [activeSymbol, setActiveSymbol] = useState('RELIANCE');
  const [optionSymbol, setOptionSymbol] = useState('NIFTY');
  const [ticks, setTicks] = useState<IndexQuote[]>([]);
  const [session, setSession] = useState<MarketSession | null>(null);
  const [dataSource, setDataSource] = useState('snapshot');
  const [wsConnected, setWsConnected] = useState(false);
  const [watchlist, setWatchlist] = useState<StockQuote[]>([]);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState('Ready · Press / for command bar');
  const cmdInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLatencyListener(setLatencyMs);
    api
      .getOverview()
      .then((ov) => {
        setTicks(ov.indices);
        setSession(ov.session);
        setDataSource(ov.data_source);
      })
      .catch(() => {});
    api
      .getScreener({ sort_by: 'weight_pct', order: 'desc' })
      .then((res) => setWatchlist(res.items.slice(0, 14)))
      .catch(() => {});
  }, []);

  // Live WebSocket ticker ribbon
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/ticker`;
    let socket: WebSocket | null = null;
    let retryTimer: number | undefined;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      try {
        socket = new WebSocket(wsUrl);
        socket.onopen = () => setWsConnected(true);
        socket.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'ticker') {
              setTicks(msg.items);
              setSession(msg.session);
              setDataSource(msg.data_source);
            }
          } catch {
            // ignore malformed frame
          }
        };
        socket.onclose = () => {
          setWsConnected(false);
          if (!disposed) {
            retryTimer = window.setTimeout(connect, 4000);
          }
        };
        socket.onerror = () => socket?.close();
      } catch {
        setWsConnected(false);
      }
    };

    connect();
    return () => {
      disposed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      socket?.close();
    };
  }, []);

  // Global keyboard shortcuts: `/` or `Ctrl+K` focuses command bar, `F1`-`F9` jump views
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        cmdInputRef.current?.focus();
        return;
      }
      if (!typing && e.key === '/') {
        e.preventDefault();
        cmdInputRef.current?.focus();
        return;
      }
      if (FN_MAP[e.key]) {
        e.preventDefault();
        setActiveView(FN_MAP[e.key]);
        setStatusMessage(`Switched to ${FN_MAP[e.key].toUpperCase()}`);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openEquity = useCallback((sym: string) => {
    setActiveSymbol(sym);
    setActiveView('equity');
    setStatusMessage(`${sym} GP`);
  }, []);

  const openOptions = useCallback((sym: string) => {
    setOptionSymbol(sym);
    setActiveView('options');
    setStatusMessage(`${sym} OPT`);
  }, []);

  const executeCommand = useCallback(async (raw: string) => {
    try {
      const parsed = await api.parseCommand(raw);
      if (parsed.symbol) {
        if (parsed.view === 'options') {
          setOptionSymbol(parsed.symbol);
        } else {
          setActiveSymbol(parsed.symbol);
        }
      }
      setActiveView(parsed.view);
      setStatusMessage(parsed.message);
    } catch {
      setStatusMessage(`Command failed: ${raw}`);
    }
  }, []);

  return (
    <AuthGate>
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-terminal-bg text-terminal-text">
      <TopRibbon
        ticks={ticks}
        session={session}
        dataSource={dataSource}
        wsConnected={wsConnected}
        onSelectSymbol={openEquity}
      />

      <CommandBar
        activeView={activeView}
        activeSymbol={activeSymbol}
        inputRef={cmdInputRef}
        onExecute={executeCommand}
        onQuickView={(v) => {
          setActiveView(v);
          setStatusMessage(`View: ${v.toUpperCase()}`);
        }}
        statusMessage={statusMessage}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <SideRail
          activeView={activeView}
          activeSymbol={activeSymbol}
          watchlist={watchlist}
          onNavigate={(v) => {
            setActiveView(v);
            setStatusMessage(`View: ${v.toUpperCase()}`);
          }}
          onSelectSymbol={openEquity}
        />

        <main className="flex-1 overflow-y-auto p-2.5">
          {activeView === 'overview' && (
            <OverviewView
              onSelectSymbol={openEquity}
              onNavigate={(v) => setActiveView(v)}
            />
          )}
          {activeView === 'equity' && (
            <EquityView
              symbol={activeSymbol}
              onSelectSymbol={openEquity}
              onOpenOptions={openOptions}
            />
          )}
          {activeView === 'options' && <OptionsView key={optionSymbol} initialSymbol={optionSymbol} />}
          {activeView === 'fii' && <FiiDiiView />}
          {activeView === 'heatmap' && <HeatmapView onSelectSymbol={openEquity} />}
          {activeView === 'screener' && <ScreenerView onSelectSymbol={openEquity} />}
          {activeView === 'portfolio' && <PortfolioView onSelectSymbol={openEquity} />}
          {activeView === 'mf' && <MutualFundsView />}
          {activeView === 'news' && <NewsView />}
          {activeView === 'macro' && <MacroView />}
          {activeView === 'dcf' && <DcfView initialSymbol={activeSymbol} />}
          {activeView === 'backtest' && <BacktestView initialSymbol={activeSymbol} />}
          {activeView === 'compare' && <CompareView />}
          {activeView === 'ai' && (
            <AiAnalystView
              initialSymbol={activeSymbol}
              onOpenSettings={() => setActiveView('providers')}
            />
          )}
          {activeView === 'providers' && <ProvidersView />}
          {activeView === 'help' && <HelpView onExecute={executeCommand} />}
        </main>
      </div>

      <StatusBar
        activeView={activeView}
        activeSymbol={activeSymbol}
        latencyMs={latencyMs}
        dataSource={dataSource}
      />
    </div>
    </AuthGate>
  );
}
