/** Yalnızca gösterim biçimlendirmesi (hesap yok). Para: "43.700 $", sayı: "3,83" */
const usdFmt = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });

export function usd(x: number | null | undefined): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return '-';
  return `${usdFmt.format(Math.round(x))} $`;
}

export function num(x: number | null | undefined, digits = 2): string {
  if (x === null || x === undefined) return '-';
  if (!Number.isFinite(x)) return x > 0 ? 'sınırsız' : '-';
  return new Intl.NumberFormat('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x);
}

export function pct(x: number, digits = 1): string {
  return `%${num(x, digits)}`;
}

export const STRATEGY_LABEL: Record<string, string> = {
  FAST: 'Hızlı',
  ECONOMIC: 'Ekonomik',
  SAFE: 'Güvenli',
  NONE: 'Sipariş yok',
};

export function coverageLabel(c: number | 'FULL' | 0): string {
  if (c === 0) return 'Sipariş yok';
  if (c === 'FULL') return 'Tam (güvenlik stoğu dahil)';
  if (c === 1) return 'Köprü ihtiyacı';
  return `Köprünün ${pct(c * 100, 0)}`;
}

export const STATUS_LABEL: Record<string, string> = { KRITIK: 'Kritik', UYARI: 'Uyarı', NORMAL: 'Normal' };
export const CRITICALITY_LABEL: Record<string, string> = { CRITICAL: 'Kritik', HIGH: 'Yüksek', MEDIUM: 'Orta', LOW: 'Düşük' };
