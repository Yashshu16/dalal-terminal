import React, { useState } from 'react';
import { Send, Settings, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import type { AiResponse } from '../types/terminal';

interface AiAnalystViewProps {
  initialSymbol?: string;
  onOpenSettings: () => void;
}

const PROMPTS = [
  'Executive trend, valuation & F&O brief',
  'Key technical risks & moving average signals',
  'Institutional flow & options positioning outlook',
];

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-terminal-text">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="num rounded bg-terminal-panel2 px-1 py-0.5 text-[10px] text-terminal-cyan">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function FormattedBrief({ markdown }: { markdown: string }) {
  const lines = markdown.split('\n');
  return (
    <div className="space-y-1.5 text-[11.5px] leading-relaxed text-terminal-muted">
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return <div key={i} className="h-1" />;
        if (line.startsWith('## ')) {
          return (
            <h2 key={i} className="num text-xs font-bold tracking-wider text-terminal-amber pt-0.5">
              {line.slice(3)}
            </h2>
          );
        }
        if (line.startsWith('### ')) {
          return (
            <h3 key={i} className="num text-[10.5px] font-bold tracking-wider text-terminal-cyan pt-1">
              {line.slice(4)}
            </h3>
          );
        }
        if (line.startsWith('- ')) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="text-terminal-amber">▸</span>
              <span>{renderInline(line.slice(2))}</span>
            </div>
          );
        }
        if (line.startsWith('> ')) {
          return (
            <div
              key={i}
              className="mt-2 border-l-2 border-terminal-amber/60 bg-terminal-panel2 px-3 py-1.5 text-[10px] italic text-terminal-dim"
            >
              {renderInline(line.slice(2).replace(/^\*|\*$/g, ''))}
            </div>
          );
        }
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

export const AiAnalystView: React.FC<AiAnalystViewProps> = ({ initialSymbol = 'RELIANCE', onOpenSettings }) => {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [question, setQuestion] = useState(PROMPTS[0]);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<{ sym: string; q: string; res: AiResponse }[]>([]);

  const submit = async (customQ?: string) => {
    const q = (customQ ?? question).trim();
    if (!q || !symbol.trim()) return;
    setLoading(true);
    try {
      const res = await api.askAi(symbol.trim().toUpperCase(), q);
      setHistory((prev) => [{ sym: symbol.trim().toUpperCase(), q, res }, ...prev]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-terminal-amber" />
          <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
            AI · GROUNDED QUANT & RESEARCH ANALYST
          </h1>
        </div>
        <button
          onClick={onOpenSettings}
          className="num flex items-center gap-1.5 border border-terminal-border bg-terminal-panel px-2.5 py-1 text-[10px] text-terminal-cyan hover:border-terminal-cyan"
        >
          <Settings className="h-3 w-3" /> CONFIGURE OLLAMA / GEMINI / OPENAI KEY
        </button>
      </div>

      {/* Prompt Bar */}
      <div className="terminal-panel p-3 space-y-2">
        <div className="flex flex-wrap gap-2">
          <input
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            placeholder="SYMBOL"
            className="num w-28 border border-terminal-border bg-[#06090e] px-2.5 py-1.5 text-[11px] font-bold text-terminal-amber focus:border-terminal-amber focus:outline-none"
          />
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder="Ask about technical trend, valuation, option chain PCR/Max Pain, or FII/DII flows..."
            className="flex-1 min-w-[240px] border border-terminal-border bg-[#06090e] px-3 py-1.5 text-[11px] text-terminal-text focus:border-terminal-amber focus:outline-none"
          />
          <button
            disabled={loading}
            onClick={() => submit()}
            className="num flex items-center gap-1.5 bg-terminal-amber px-3.5 py-1.5 text-[11px] font-bold text-black hover:bg-[#ffaa2b]"
          >
            <Send className="h-3 w-3" /> {loading ? 'ANALYZING...' : 'ANALYZE'}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PROMPTS.map((p) => (
            <button
              key={p}
              onClick={() => {
                setQuestion(p);
                submit(p);
              }}
              className="num border border-terminal-border bg-terminal-panel2 px-2 py-0.5 text-[9.5px] text-terminal-muted hover:text-terminal-amber"
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Responses */}
      <div className="space-y-2.5">
        {history.length === 0 ? (
          <div className="terminal-panel p-6 text-center space-y-2">
            <div className="num text-xs text-terminal-amber font-bold">
              ₹0 DEFAULT LOCAL QUANT BRIEF · OPTIONAL BYOK / OLLAMA LLM
            </div>
            <p className="text-[11px] text-terminal-muted max-w-xl mx-auto">
              Every response is grounded directly in live/cached DalalTerminal data (OHLCV trend, RSI, valuation ratios,
              F&O PCR & Max Pain, and FII/DII flows). Click <strong>ANALYZE</strong> to run instantly at zero cost, or
              add Ollama / Gemini / OpenAI / Groq in <strong>F10 SET</strong>.
            </p>
          </div>
        ) : (
          history.map((item, idx) => (
            <div key={idx} className="terminal-panel p-4 space-y-2">
              <div className="flex items-center justify-between border-b border-terminal-border pb-1.5">
                <div className="num text-[10px] font-bold text-terminal-amber">
                  {item.sym} · {item.q}
                </div>
                <span className="num rounded border border-terminal-cyan/40 bg-terminal-cyan/10 px-1.5 py-0.5 text-[9px] text-terminal-cyan">
                  ENGINE: {item.res.engine.toUpperCase()}
                </span>
              </div>
              <FormattedBrief markdown={item.res.response} />
            </div>
          ))
        )}
      </div>
    </div>
  );
};
