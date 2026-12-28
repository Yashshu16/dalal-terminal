import React, { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, HelpCircle, Search } from 'lucide-react';
import { api } from '../services/api';
import type { CommandSuggestion, ViewKey } from '../types/terminal';

interface CommandBarProps {
  activeView: ViewKey;
  activeSymbol: string;
  inputRef: React.RefObject<HTMLInputElement>;
  onExecute: (raw: string) => void;
  onQuickView: (view: ViewKey) => void;
  statusMessage: string;
}

const FUNCTION_KEYS: { key: string; label: string; view: ViewKey }[] = [
  { key: 'F1', label: 'TOP', view: 'overview' },
  { key: 'F2', label: 'GP', view: 'equity' },
  { key: 'F3', label: 'OPT', view: 'options' },
  { key: 'F4', label: 'FII', view: 'fii' },
  { key: 'F5', label: 'MAP', view: 'heatmap' },
  { key: 'F6', label: 'SCR', view: 'screener' },
  { key: 'F7', label: 'PORT', view: 'portfolio' },
  { key: 'F8', label: 'MF', view: 'mf' },
  { key: 'F9', label: 'NEWS', view: 'news' },
  { key: 'F10', label: 'SET', view: 'providers' },
];

export const CommandBar: React.FC<CommandBarProps> = ({
  activeView,
  activeSymbol,
  inputRef,
  onExecute,
  onQuickView,
  statusMessage,
}) => {
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<CommandSuggestion[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    let active = true;
    if (!open) return;
    api
      .suggestCommands(value)
      .then((res) => {
        if (active) {
          setSuggestions(res.suggestions);
          setSelectedIdx(0);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, open]);

  const submit = (cmd: string) => {
    if (!cmd.trim()) return;
    onExecute(cmd.trim());
    setValue('');
    setOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(i + 1, Math.max(suggestions.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (open && suggestions[selectedIdx] && value.trim() !== '') {
        submit(value);
      } else if (open && suggestions[selectedIdx]) {
        submit(suggestions[selectedIdx].command);
      } else {
        submit(value);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-terminal-border bg-[#0b0f16] px-2.5 py-1.5">
      {/* Command Input */}
      <div ref={wrapperRef} className="relative flex min-w-[260px] flex-1 max-w-xl items-center">
        <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-terminal-amber" />
        <input
          ref={inputRef}
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setValue(e.target.value.toUpperCase());
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={`Enter command (e.g. RELIANCE GP, NIFTY OPT, FII, PORT)  [ / ]`}
          className="num h-7 w-full border border-terminal-amber/50 bg-[#05070a] pl-8 pr-16 text-[11px] font-medium uppercase tracking-wide text-terminal-amber placeholder:text-terminal-dim focus:border-terminal-amber focus:outline-none focus:ring-1 focus:ring-terminal-amber/40"
        />
        <button
          onClick={() => submit(value || `${activeSymbol} GP`)}
          className="num absolute right-1 flex h-5 items-center gap-1 bg-terminal-amber px-2 text-[10px] font-bold text-black hover:bg-[#ffaa2b] transition-colors"
        >
          GO <CornerDownLeft className="h-2.5 w-2.5" />
        </button>

        {/* Autocomplete Dropdown */}
        {open && suggestions.length > 0 && (
          <div className="absolute left-0 top-8 z-50 max-h-72 w-full overflow-y-auto border border-terminal-amber/50 bg-[#0a0e15] shadow-2xl">
            {suggestions.map((item, idx) => (
              <button
                key={`${item.command}-${idx}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  submit(item.command);
                }}
                onMouseEnter={() => setSelectedIdx(idx)}
                className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-[11px] border-b border-terminal-border/40 ${
                  idx === selectedIdx ? 'bg-terminal-amber/20 text-terminal-amber' : 'text-terminal-text hover:bg-terminal-hover'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="num w-24 font-bold text-terminal-amber">{item.command.replace(' <GO>', '')}</span>
                  <span className="truncate text-terminal-muted">{item.label}</span>
                </div>
                <span className="num shrink-0 rounded border border-terminal-border px-1.5 py-0.5 text-[9px] text-terminal-dim">
                  {item.kind}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Function Key Pills */}
      <div className="flex items-center gap-1 overflow-x-auto">
        {FUNCTION_KEYS.map((fk) => {
          const active = activeView === fk.view;
          return (
            <button
              key={fk.key}
              onClick={() => onQuickView(fk.view)}
              className={`num flex items-center gap-1 border px-2 py-1 text-[10px] font-semibold tracking-wider transition-colors ${
                active
                  ? 'border-terminal-amber bg-terminal-amber text-black'
                  : 'border-terminal-border bg-terminal-panel text-terminal-muted hover:border-terminal-borderBright hover:text-terminal-text'
              }`}
            >
              <span className={active ? 'text-black/70' : 'text-terminal-dim'}>{fk.key}</span>
              <span>{fk.label}</span>
            </button>
          );
        })}
        <button
          onClick={() => onQuickView('help')}
          className={`num flex items-center gap-1 border px-2 py-1 text-[10px] font-semibold transition-colors ${
            activeView === 'help'
              ? 'border-terminal-cyan bg-terminal-cyan text-black'
              : 'border-terminal-border bg-terminal-panel text-terminal-muted hover:text-terminal-cyan'
          }`}
          title="Command Cheat-Sheet"
        >
          <HelpCircle className="h-3 w-3" />
          <span className="hidden lg:inline">HELP</span>
        </button>
      </div>

      {/* Status Echo */}
      {statusMessage && (
        <div className="hidden xl:block num ml-auto truncate max-w-[240px] text-[10px] text-terminal-cyan">
          ▸ {statusMessage}
        </div>
      )}
    </div>
  );
};
