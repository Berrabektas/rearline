/**
 * AÇIKLAMA ŞABLONLARI
 * explain.templates.json (B tarafı) içindeki metinleri yer tutucularla doldurur.
 * Şablon boşsa kural ID'si ve etiketiyle sade bir cümle üretir (A, B'yi beklemez).
 * Sayı biçimlendirme yalnızca metin içindir; motorun sayısal değerleri yuvarlanmaz.
 */
import templates from '../data/explain.templates.json';

export function fillTemplate(ruleId: string, vars: Record<string, string | number>, fallback: string): string {
  const t = (templates as Record<string, string>)[ruleId];
  if (!t) return fallback;
  return t.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

/** 43700 -> "43.700" (tam dolar, Türkçe binlik ayırıcı) */
export function fmtUsd(x: number): string {
  if (!Number.isFinite(x)) return String(x);
  const r = Math.round(x);
  return (r < 0 ? '-' : '') + Math.abs(r).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** 0.0096 -> "0,01", 3.8333 -> "3,83" */
export function fmtNum(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return String(x);
  return x.toFixed(digits).replace('.', ',');
}
