export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

const dateFormatter = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });
export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

const relativeFormatter = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['week', 604_800],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];
export function formatRelative(iso: string): string {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return relativeFormatter.format(Math.round(seconds / size), unit);
  }
  return relativeFormatter.format(Math.round(seconds), 'second');
}

export function confidencePercent(score: number): number {
  return Math.round(score * 100);
}

export type ConfidenceBand = 'high' | 'medium' | 'low';
export function confidenceBand(score: number): ConfidenceBand {
  if (score >= 0.8) return 'high';
  if (score >= 0.5) return 'medium';
  return 'low';
}

export function toSafeFilename(original: string): string {
  let base = original.toLowerCase().replace(/\.pdf$/i, '');
  base = base.replace(/[^a-z0-9.-]/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
  base = base.slice(0, 96).replace(/-+$/g, '');
  return `${base || 'contract'}.pdf`;
}

export function nameFromFilename(filename: string): string {
  const name = filename.replace(/\.pdf$/i, '').trim();
  return (name || 'Untitled contract').slice(0, 200);
}
