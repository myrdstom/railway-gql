export function formatGb(gb: number): string {
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = gb * 1000;
  return mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

export const formatBytes = (bytes: number) => formatGb(bytes / 1e9);
export const formatMb = (mb: number) => formatGb(mb / 1000);

export function formatUsd(usd: number): string {
  return usd > 0 && usd < 0.01 ? "<$0.01" : `$${usd.toFixed(2)}`;
}

export function formatVcpu(v: number): string {
  return `${v < 0.01 ? v.toFixed(3) : v.toFixed(2)} vCPU`;
}
