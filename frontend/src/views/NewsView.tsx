import React, { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { DataBadge } from '../components/DataBadge';
import { api } from '../services/api';
import type { NewsResponse } from '../types/terminal';

export const NewsView: React.FC = () => {
  const [source, setSource] = useState('All');
  const [news, setNews] = useState<NewsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = (src: string) => {
    setLoading(true);
    api
      .getNews(src)
      .then(setNews)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load(source);
  }, [source]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h1 className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">
            NEWS · LIVE INDIAN MARKET RSS WIRE
          </h1>
          {news && <DataBadge source={news.data_source} />}
        </div>
        <div className="flex items-center gap-1.5">
          {(news?.sources ?? ['All', 'Economic Times', 'LiveMint', 'Moneycontrol']).map((src) => (
            <button
              key={src}
              onClick={() => setSource(src)}
              className={`num border px-2 py-0.5 text-[10px] font-semibold ${
                source === src
                  ? 'border-terminal-amber bg-terminal-amber text-black'
                  : 'border-terminal-border bg-terminal-panel text-terminal-muted hover:text-terminal-text'
              }`}
            >
              {src.toUpperCase()}
            </button>
          ))}
          <button
            onClick={() => load(source)}
            className="border border-terminal-border bg-terminal-panel p-1 text-terminal-muted hover:text-terminal-amber"
            title="Refresh News"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="terminal-panel divide-y divide-terminal-border/60">
        {loading && !news ? (
          <div className="num p-6 text-xs text-terminal-amber">Fetching RSS market wire...</div>
        ) : (
          news?.items.map((item, idx) => (
            <div key={idx} className="p-3 hover:bg-terminal-hover transition-colors">
              <div className="num flex flex-wrap items-center gap-2 text-[9px]">
                <span className="font-bold text-terminal-amber">{item.source.toUpperCase()}</span>
                <span className="rounded border border-terminal-cyan/40 bg-terminal-cyan/10 px-1.5 py-0.2 text-terminal-cyan">
                  {item.tag}
                </span>
                <span className="text-terminal-dim">{item.published}</span>
              </div>
              <div className="mt-1 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[13px] font-semibold text-terminal-text leading-snug">{item.title}</h3>
                  {item.summary && <p className="mt-1 text-[11px] text-terminal-muted leading-relaxed">{item.summary}</p>}
                </div>
                {item.link && (
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 border border-terminal-border p-1.5 text-terminal-cyan hover:border-terminal-cyan"
                    title="Open article"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
