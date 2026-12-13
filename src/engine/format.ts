/**
 * TEK BİÇİMLENDİRME KAYNAĞI (tr-TR)
 * Hem motorun açıklama metinleri hem ekran bu fonksiyonları kullanır. Yalnızca GÖSTERİM içindir;
 * motorun sayısal değerleri hiçbir yerde yuvarlanmaz.
 *   int(43700)      -> "43.700"
 *   usd(43700)      -> "43.700 $"
 *   num(0.08)       -> "0,08"      num(3.8333)  -> "3,83"
 *   pct(5.357, 1)   -> "%5,4"
 *   days(3.8333)    -> "3,83 gün"  days(14) -> "14 gün"
 */
const cache = new Map<string, Intl.NumberFormat>();
function nf(min: number, max: number, grouping = true): Intl.NumberFormat {
  const k = `${min}|${max}|${grouping}`;
  let f = cache.get(k);
  if (!f) {
    f = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: grouping });
    cache.set(k, f);
  }
  return f;
}

const bad = (x: unknown): x is null | undefined => x === null || x === undefined || (typeof x === 'number' && Number.isNaN(x));

/** Tam sayı, binlik ayırıcılı: "43.700" */
export function int(x: number | null | undefined): string {
  if (bad(x)) return '-';
  if (!Number.isFinite(x)) return x > 0 ? 'sınırsız' : '-';
  return nf(0, 0).format(Math.round(x));
}

/** Para: "43.700 $" */
export function usd(x: number | null | undefined): string {
  const s = int(x);
  return s === '-' || s === 'sınırsız' ? s : `${s} $`;
}

/** Ondalık, sabit hane: "0,08", "3,83" */
export function num(x: number | null | undefined, digits = 2): string {
  if (bad(x)) return '-';
  if (!Number.isFinite(x)) return x > 0 ? 'sınırsız' : '-';
  return nf(digits, digits).format(x);
}

/** Ondalık, gereksiz sıfırsız: 14 -> "14", 4.5 -> "4,5", 0.0096 -> "0,01" */
export function numAuto(x: number | null | undefined, maxDigits = 2): string {
  if (bad(x)) return '-';
  if (!Number.isFinite(x)) return x > 0 ? 'sınırsız' : '-';
  return nf(0, maxDigits).format(x);
}

/** Yüzde: "%5,4" */
export function pct(x: number | null | undefined, digits = 1): string {
  const s = numAuto(x, digits);
  return s === '-' ? s : `%${s}`;
}

/** Gün: "3,83 gün", "14 gün" */
export function days(x: number | null | undefined, maxDigits = 2): string {
  const s = numAuto(x, maxDigits);
  return s === '-' ? s : `${s} gün`;
}

/** Düzenleme kutusu için: binlik ayırıcısız, virgüllü ("50000", "0,08") */
export function editable(x: number): string {
  return Number.isFinite(x) ? nf(0, 6, false).format(x) : '';
}

/** Kullanıcı girdisini sayıya çevirir: "0,08" "50.000" "50000" "1.234,5" -> sayı; geçersizse null */
export function parseTr(s: string): number | null {
  let t = s.trim().replace(/\s|\$|%/g, '');
  if (t === '' || t === '-' ) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

/** Kural alanları için kısa Türkçe ad (açıklama cümleleri ve yetki ağacı) */
export const FIELD_LABEL: Record<string, string> = {
  'line.cost_usd': 'tutar',
  'line.route_risk': 'rota riski',
  'line.price_deviation_pct': 'fiyat sapması',
  'line.split_reason': 'bölme gerekçesi',
  'component.criticality': 'kritiklik',
  'component.dos_days': 'stok ömrü',
  'component.expected_stockout_days': 'beklenen tükenme (E[SO])',
  'component.unmet_qty': 'karşılanmayan adet',
  'component.order_cost_usd': 'siparişin toplam tutarı',
  'component.line_count': 'sipariş satırı',
  'portfolio.total_cost_usd': 'portföy maliyeti',
  'portfolio.budget_usd': 'acil bütçe',
  'portfolio.critical_protected': 'kritik koruma bütçeye sığıyor',
};

/** Eşik parametreleri için Türkçe ad */
export const PARAM_LABEL: Record<string, string> = {
  auto_approve_budget_limit: 'otonom limit',
  manager_approve_budget_limit: 'yönetici limiti',
  max_acceptable_risk_for_auto: 'otonom risk eşiği',
  max_budget_overrun_percent_for_auto: 'otonom sapma sınırı',
  crisis_risk_threshold: 'kriz risk eşiği',
  critical_max_expected_stockout_days: 'kritik tükenme sınırı',
  high_max_expected_stockout_days: 'yüksek önemde tükenme sınırı',
  threshold_proximity_percent: 'yakınlık payı',
  total_emergency_budget_usd: 'acil bütçe',
  critical_days_of_supply_threshold: 'acil stok ömrü eşiği',
  warning_days_of_supply_threshold: 'uyarı stok ömrü eşiği',
};

/** Alanın değerini türüne göre biçimler */
export function fmtField(field: string, v: unknown): string {
  if (typeof v === 'boolean') return v ? 'evet' : 'hayır';
  if (typeof v !== 'number') return v === 'CRITICAL' ? 'Kritik' : v === 'HIGH' ? 'Yüksek' : String(v ?? '-');
  if (field.endsWith('cost_usd') || field.endsWith('budget_usd') || field.endsWith('_limit')) return usd(v);
  if (field.endsWith('_pct') || field.endsWith('percent_for_auto')) return pct(v, 1);
  if (field.endsWith('days')) return days(v);
  if (field.endsWith('qty') || field.endsWith('count')) return int(v);
  return num(v, 2);
}
