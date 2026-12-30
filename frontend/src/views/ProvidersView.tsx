import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, KeyRound, Play, ShieldCheck, Trash2, XCircle } from 'lucide-react';
import { api } from '../services/api';
import type { ProviderItem, ProvidersState } from '../types/terminal';

const FIELD_LABELS: Record<string, string> = {
  api_key: 'API Key',
  api_secret: 'API Secret',
  access_token: 'Access / Session Token',
  client_id: 'Client ID',
  base_url: 'Base URL (http/https)',
  header_name: 'Auth Header Name (e.g. Authorization)',
  model: 'Model Name',
};

const SECRET_FIELDS = new Set(['api_key', 'api_secret', 'access_token']);

const SECTIONS: { key: ProviderItem['category']; title: string; subtitle: string }[] = [
  { key: 'market_data', title: 'DEFAULT ZERO-COST STACK', subtitle: 'Always active at ₹0 — no keys required' },
  { key: 'indian_broker', title: 'INDIAN BROKER APIs (BYO-KEY)', subtitle: 'Optional real-time NSE/BSE & F&O feeds via your own broker account' },
  { key: 'paid_feed', title: 'PAID / GLOBAL MARKET DATA APIs', subtitle: 'Plug in Twelve Data, Alpha Vantage, Finnhub, TrueData, or any custom REST endpoint' },
  { key: 'ai_llm', title: 'AI / LLM ANALYST PROVIDERS (OPTIONAL)', subtitle: 'Fincept-style BYOK or free local Ollama — falls back to ₹0 deterministic Quant Brief' },
];

export const ProvidersView: React.FC = () => {
  const [state, setState] = useState<ProvidersState | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [backups, setBackups] = useState<{ file: string; size_bytes: number; created_at: string }[]>([]);

  const load = () => {
    api.getProviders().then((s) => {
      setState(s);
      const next: Record<string, Record<string, string>> = {};
      for (const p of s.providers) {
        next[p.id] = { ...p.values };
      }
      setDrafts(next);
    });
    api.listBackups().then((b) => setBackups(b.backups)).catch(() => {});
  };

  const handleBackupNow = async () => {
    setBusyId('backup');
    try {
      const res = await api.runBackup();
      setBackups(res.backups);
      setNotice(`Backup created (${res.created.length} database snapshot(s) saved in gitignored backend/data/backups/).`);
    } catch (err) {
      setNotice(`Backup failed: ${String(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateField = (pid: string, field: string, val: string) => {
    setDrafts((prev) => ({ ...prev, [pid]: { ...(prev[pid] ?? {}), [field]: val } }));
  };

  const handleSave = async (p: ProviderItem, setActive: boolean) => {
    setBusyId(p.id);
    setNotice(null);
    try {
      const updated = await api.saveProvider(p.id, {
        values: drafts[p.id] ?? {},
        enabled: true,
        set_active: setActive,
      });
      setState(updated);
      setNotice(`Saved ${p.name} locally${setActive ? ' and set as active primary' : ''}.`);
    } catch (err) {
      setNotice(`Error saving ${p.name}: ${String(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleTest = async (p: ProviderItem) => {
    setBusyId(p.id);
    setNotice(null);
    try {
      const res = await api.testProvider(p.id);
      setNotice(`${p.name}: ${res.ok ? 'OK' : 'CHECK'} (${res.latency_ms}ms) — ${res.message}`);
      load();
    } catch (err) {
      setNotice(`Test failed: ${String(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleActivate = async (category: 'market_data' | 'ai_llm', pid: string) => {
    setBusyId(pid);
    try {
      const updated = await api.activateProvider(category, pid);
      setState(updated);
      setNotice(`Active ${category === 'ai_llm' ? 'AI engine' : 'market data primary'} set to ${pid}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleClear = async (p: ProviderItem) => {
    setBusyId(p.id);
    try {
      const updated = await api.clearProvider(p.id);
      setState(updated);
      setDrafts((prev) => ({ ...prev, [p.id]: {} }));
      setNotice(`Cleared local credentials for ${p.name}.`);
    } finally {
      setBusyId(null);
    }
  };

  if (!state) {
    return <div className="num p-6 text-xs text-terminal-amber">Loading BYO-API provider hub...</div>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-4 w-4 text-terminal-amber" />
          <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
            SET · DATA SOURCES & BYO PAID / REAL-TIME API HUB
          </h1>
        </div>
        <span className="num flex items-center gap-1.5 rounded border border-terminal-green/40 bg-terminal-green/10 px-2 py-0.5 text-[10px] text-terminal-green">
          <ShieldCheck className="h-3 w-3" /> LOCAL-ONLY · SECRETS MASKED & GITIGNORED
        </span>
      </div>

      {/* Active Fallback Priority Chain */}
      <div className="terminal-panel p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="num text-[10px] font-bold tracking-[0.14em] text-terminal-cyan">
            ACTIVE DATA PRIORITY CHAIN
          </span>
          <div className="flex items-center gap-2 text-[10px] num">
            <span className="text-terminal-dim">AI ENGINE:</span>
            <span className="text-terminal-amber font-bold">{state.active_ai_provider.toUpperCase()}</span>
            {state.active_ai_provider !== 'quant_local' && (
              <button
                onClick={() => handleActivate('ai_llm', 'quant_local')}
                className="border border-terminal-border px-1.5 py-0.5 text-[9px] text-terminal-muted hover:text-terminal-amber"
              >
                USE ₹0 LOCAL
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 num text-[10px]">
          {state.fallback_chain.map((step, i) => (
            <React.Fragment key={step}>
              <span
                className={`border px-2.5 py-1 font-semibold ${
                  i === 0
                    ? 'border-terminal-amber bg-terminal-amber/15 text-terminal-amber'
                    : 'border-terminal-border bg-terminal-panel2 text-terminal-muted'
                }`}
              >
                {i + 1}. {step}
              </span>
              {i < state.fallback_chain.length - 1 && <span className="text-terminal-dim">→</span>}
            </React.Fragment>
          ))}
        </div>
        <p className="text-[10px] text-terminal-dim">{state.storage_note}</p>
        {notice && (
          <div className="num border border-terminal-cyan/40 bg-terminal-cyan/10 px-2.5 py-1.5 text-[10px] text-terminal-cyan">
            ▸ {notice}
          </div>
        )}
      </div>

      {/* Categorized Provider Cards */}
      {SECTIONS.map((sec) => {
        const items = state.providers.filter((p) => p.category === sec.key);
        return (
          <div key={sec.key} className="space-y-2">
            <div>
              <h2 className="num text-[10px] font-bold tracking-[0.14em] text-terminal-amber">{sec.title}</h2>
              <p className="text-[10px] text-terminal-dim">{sec.subtitle}</p>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {items.map((p) => {
                const isActive =
                  p.category === 'ai_llm'
                    ? state.active_ai_provider === p.id
                    : state.active_market_provider === p.id;
                const catGroup = p.category === 'ai_llm' ? 'ai_llm' : 'market_data';

                return (
                  <div
                    key={p.id}
                    className={`terminal-panel p-3 flex flex-col gap-2 ${isActive ? 'border-terminal-amber/70' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-terminal-text">{p.name}</span>
                          {isActive && (
                            <span className="num rounded bg-terminal-amber px-1.5 py-0.5 text-[9px] font-bold text-black">
                              ACTIVE
                            </span>
                          )}
                          {!isActive && p.configured && (
                            <span className="num rounded border border-terminal-green/40 bg-terminal-green/10 px-1.5 py-0.5 text-[9px] text-terminal-green">
                              CONFIGURED
                            </span>
                          )}
                        </div>
                        <div className="num mt-0.5 text-[9px] text-terminal-cyan">{p.pricing}</div>
                      </div>
                      <a
                        href={p.docs_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-terminal-dim hover:text-terminal-cyan"
                        title="API Docs"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>

                    <p className="text-[10.5px] text-terminal-muted leading-snug">{p.description}</p>

                    {p.fields.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                        {p.fields.map((field) => (
                          <label key={field} className="space-y-0.5">
                            <span className="num text-[9px] text-terminal-dim">{FIELD_LABELS[field] ?? field}</span>
                            <input
                              type={SECRET_FIELDS.has(field) ? 'password' : 'text'}
                              value={drafts[p.id]?.[field] ?? ''}
                              onChange={(e) => updateField(p.id, field, e.target.value)}
                              placeholder={
                                field === 'base_url'
                                  ? p.id === 'ollama'
                                    ? 'http://127.0.0.1:11434'
                                    : 'https://api.example.com/v1/quote'
                                    : field === 'model'
                                      ? p.id === 'ollama'
                                        ? 'llama3.2'
                                        : p.id === 'gemini'
                                          ? 'gemini-2.0-flash'
                                          : p.id === 'groq'
                                            ? 'llama-3.1-8b-instant'
                                            : 'gpt-4o-mini'
                                    : field === 'header_name'
                                      ? 'Authorization'
                                      : 'Paste your own key'
                              }
                              className="num w-full border border-terminal-border bg-[#06090e] px-2 py-1 text-[10px] text-terminal-text focus:border-terminal-amber focus:outline-none"
                            />
                          </label>
                        ))}
                      </div>
                    )}

                    {p.last_test && (
                      <div
                        className={`num flex items-center gap-1.5 text-[9.5px] ${
                          p.last_test.ok ? 'text-terminal-green' : 'text-terminal-red'
                        }`}
                      >
                        {p.last_test.ok ? <CheckCircle2 className="h-3 w-3 shrink-0" /> : <XCircle className="h-3 w-3 shrink-0" />}
                        <span className="truncate">
                          {p.last_test.message} ({p.last_test.latency_ms}ms)
                        </span>
                      </div>
                    )}

                    <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-terminal-border/50">
                      {p.fields.length > 0 && (
                        <>
                          <button
                            disabled={busyId === p.id}
                            onClick={() => handleSave(p, false)}
                            className="num border border-terminal-border bg-terminal-panel2 px-2 py-1 text-[10px] font-semibold text-terminal-text hover:border-terminal-amber"
                          >
                            SAVE
                          </button>
                          <button
                            disabled={busyId === p.id}
                            onClick={() => handleSave(p, true)}
                            className="num bg-terminal-amber px-2 py-1 text-[10px] font-bold text-black hover:bg-[#ffaa2b]"
                          >
                            SAVE & ACTIVATE
                          </button>
                        </>
                      )}
                      {p.fields.length === 0 && !isActive && (
                        <button
                          disabled={busyId === p.id}
                          onClick={() => handleActivate(catGroup, p.id)}
                          className="num bg-terminal-amber px-2 py-1 text-[10px] font-bold text-black"
                        >
                          SET ACTIVE
                        </button>
                      )}
                      <button
                        disabled={busyId === p.id}
                        onClick={() => handleTest(p)}
                        className="num flex items-center gap-1 border border-terminal-cyan/40 bg-terminal-cyan/10 px-2 py-1 text-[10px] text-terminal-cyan hover:bg-terminal-cyan/20"
                      >
                        <Play className="h-2.5 w-2.5" /> TEST
                      </button>
                      {p.fields.length > 0 && p.configured && (
                        <button
                          disabled={busyId === p.id}
                          onClick={() => handleClear(p)}
                          className="num ml-auto text-terminal-dim hover:text-terminal-red p-1"
                          title="Clear saved local keys"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Security & Daily Database Backups Panel */}
      <div className="terminal-panel p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="num text-[10px] font-bold tracking-[0.14em] text-terminal-green">
              SECURITY HARDENING & DAILY SQLITE BACKUPS
            </h2>
            <p className="text-[10px] text-terminal-dim">
              scrypt password hashing · HMAC HttpOnly sessions · 5/min anti-bot login limit · SSRF guard · masked secrets · 7-day auto-rotated backups
            </p>
          </div>
          <button
            disabled={busyId === 'backup'}
            onClick={handleBackupNow}
            className="num border border-terminal-green/50 bg-terminal-green/10 px-2.5 py-1 text-[10px] font-bold text-terminal-green hover:bg-terminal-green/20"
          >
            {busyId === 'backup' ? 'BACKING UP...' : 'RUN BACKUP NOW'}
          </button>
        </div>
        {backups.length > 0 ? (
          <div className="num grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-[9.5px] text-terminal-muted">
            {backups.slice(0, 6).map((b) => (
              <div key={b.file} className="border border-terminal-border bg-terminal-panel2 px-2 py-1 flex justify-between gap-2">
                <span className="truncate text-terminal-text">{b.file}</span>
                <span className="shrink-0 text-terminal-cyan">{Math.max(1, Math.round(b.size_bytes / 1024))} KB</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="num text-[10px] text-terminal-dim">No backups recorded yet. Click RUN BACKUP NOW to create a verified SQLite snapshot.</div>
        )}
      </div>
    </div>
  );
};
