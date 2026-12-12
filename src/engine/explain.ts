/**
 * AÇIKLAMA ŞABLONLARI
 * explain.templates.json (B tarafı) içindeki metinleri yer tutucularla doldurur.
 * Şablon boşsa kural ID'si ve etiketiyle sade bir cümle üretir (A, B'yi beklemez).
 */
import templates from '../data/explain.templates.json';

export function fillTemplate(ruleId: string, vars: Record<string, string | number>, fallback: string): string {
  const t = (templates as Record<string, string>)[ruleId];
  if (!t) return fallback;
  return t.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}
