import React from 'react';
import type { ViewKey } from '../types/terminal';

interface StatusBarProps {
  activeView: ViewKey;
  activeSymbol: string;
  latencyMs: number | null;
  dataSource: string;
}

export const StatusBar: React.FC<StatusBarProps> = ({ activeView, activeSymbol, latencyMs, dataSource }) => {
  return (
    <footer className="flex h-6 shrink-0 items-center justify-between border-t border-terminal-border bg-[#070a0f] px-3 text-[10px] select-none">
      <div className="num flex items-center gap-3 text-terminal-muted">
        <span className="text-terminal-amber font-semibold">DALAL TERMINAL v2.0</span>
        <span className="text-terminal-border">|</span>
        <span>VIEW: {activeView.toUpperCase()}</span>
        <span className="hidden sm:inline text-terminal-border">|</span>
        <span className="hidden sm:inline">SYM: {activeSymbol}</span>
        {latencyMs !== null && (
          <>
            <span className="hidden md:inline text-terminal-border">|</span>
            <span className="hidden md:inline text-terminal-cyan">API {latencyMs}ms</span>
          </>
        )}
      </div>

      <div className="num flex items-center gap-3 text-terminal-dim truncate">
        <span className="hidden lg:inline">
          MODE: {dataSource.toUpperCase()} · ZERO-KEY FREE PUBLIC DATA · MIT LICENSE
        </span>
        <span className="text-terminal-amber/80">EDUCATIONAL / NON-COMMERCIAL</span>
      </div>
    </footer>
  );
};
