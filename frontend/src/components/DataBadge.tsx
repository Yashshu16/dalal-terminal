import React from 'react';

export const DataBadge: React.FC<{ source?: string; label?: string }> = ({ source, label }) => {
  const isLive = source === 'live';
  const text = label ?? (isLive ? 'LIVE FEED' : source === 'hybrid' ? 'HYBRID' : 'SNAPSHOT');
  return (
    <span
      className={`num inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[9px] font-semibold tracking-wider ${
        isLive
          ? 'border-terminal-green/40 bg-terminal-green/10 text-terminal-green'
          : 'border-terminal-amber/40 bg-terminal-amber/10 text-terminal-amber'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${isLive ? 'bg-terminal-green' : 'bg-terminal-amber'}`} />
      {text}
    </span>
  );
};
