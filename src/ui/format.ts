/**
 * Ekran biçimlendirmesi. Sayı biçiminin TEK kaynağı engine/format.ts'dir (tr-TR); burada yalnızca yeniden dışa aktarılır
 * ve ekrana özgü etiketler tutulur. Hesap yok.
 */
export { int, usd, num, numAuto, pct, days, editable, parseTr, FIELD_LABEL, PARAM_LABEL, fmtField } from '../engine/format';
import { pct } from '../engine/format';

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
