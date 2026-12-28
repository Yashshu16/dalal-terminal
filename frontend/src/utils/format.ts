export function fmtNum(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtInr(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function fmtCr(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value) || value === 0) return '—';
  if (Math.abs(value) >= 100000) {
    return `₹${(value / 100000).toFixed(2)}L Cr`;
  }
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr`;
}

export function fmtVol(value: number | null | undefined): string {
  if (value === null || value === undefined || value === 0) return '—';
  if (value >= 1e7) return `${(value / 1e7).toFixed(2)} Cr`;
  if (value >= 1e5) return `${(value / 1e5).toFixed(2)} L`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)} K`;
  return String(Math.round(value));
}

export function fmtSignedPct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export function deltaColor(value: number): string {
  if (value > 0) return 'text-terminal-green';
  if (value < 0) return 'text-terminal-red';
  return 'text-terminal-muted';
}

export function heatmapBg(chgPct: number): string {
  if (chgPct >= 2.0) return '#0a7a42';
  if (chgPct >= 1.0) return '#0d5c35';
  if (chgPct >= 0.25) return '#113c28';
  if (chgPct > -0.25) return '#1a2332';
  if (chgPct > -1.0) return '#4b1c26';
  if (chgPct > -2.0) return '#752030';
  return '#a32238';
}
