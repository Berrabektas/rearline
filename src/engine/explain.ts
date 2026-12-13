/**
 * AÇIKLAMA ŞABLONLARI
 * explain.templates.json (B tarafı) içindeki metinleri yer tutucularla doldurur.
 * Şablon boşsa buradaki YEDEK cümleler kullanılır (A, B'yi beklemez).
 * Yedek cümleler hangi kuralın NEDEN sağlanmadığını somut değerle söyler
 * ("R-01 sağlanmadı: tutar 43.700 $ > otonom limit 30.000 $"). Aynı bilgi şablonlara {neden} ve {kosullar} ile verilir.
 * Sayı biçimlendirme yalnızca metin içindir (format.ts); motorun değerleri yuvarlanmaz.
 */
import templates from '../data/explain.templates.json';
import type { RuleCondition, RuleOp } from '../types/contract';
import { int, num, fmtField, FIELD_LABEL, PARAM_LABEL } from './format';

export function fillTemplate(ruleId: string, vars: Record<string, string | number>, fallback: string): string {
  const t = (templates as Record<string, string>)[ruleId];
  if (!t) return fallback;
  return t.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

/** Geriye uyumluluk: "43.700" (sonuna " $" şablon ekler) */
export const fmtUsd = (x: number) => int(x);
/** Geriye uyumluluk: "0,08" */
export const fmtNum = (x: number, digits = 2) => num(x, digits);

const OP_TEXT: Record<RuleOp, string> = { '<=': '≤', '<': '<', '>=': '≥', '>': '>', '==': '=', '!=': '≠' };
const NEG_OP: Record<RuleOp, RuleOp> = { '<=': '>', '<': '>=', '>=': '<', '>': '<=', '==': '!=', '!=': '==' };

/** Değerlendirilmiş koşul: sol (gerçek değer) ve sağ (eşik) ile birlikte */
export interface EvaluatedCondition {
  cond: RuleCondition;
  left: unknown;
  right: unknown;
  ok: boolean;
}

/** "tutar 43.700 $ > otonom limit 30.000 $" (ok=false ise ters operatörle, ok=true ise kendi operatörüyle) */
export function conditionText(e: EvaluatedCondition): string {
  const { cond, left, right, ok } = e;
  const op = ok ? cond.op : NEG_OP[cond.op];
  const name = FIELD_LABEL[cond.field] ?? cond.field;
  const thr = cond.param ? `${PARAM_LABEL[cond.param] ?? cond.param} ${fmtField(cond.param, right)}` : fmtField(cond.field, right);
  return `${name} ${fmtField(cond.field, left)} ${OP_TEXT[op]} ${thr}`;
}

/** Bir kuralın neden sağlanmadığı: "R-01 sağlanmadı: tutar 43.700 $ > otonom limit 30.000 $" */
export function failedRuleText(ruleId: string, failed: EvaluatedCondition[]): string {
  return `${ruleId} sağlanmadı: ${failed.map(conditionText).join(', ')}`;
}

export interface LineExplainInput {
  componentId: string;
  supplierId: string;
  qty: number;
  costText: string; // "43.700 $"
  ruleId: string;
  ruleLabel: string;
  /** Eşleşen kuralın sağlanan koşulları */
  satisfied: EvaluatedCondition[];
  /** Eşleşen kuraldan ÖNCE denenip sağlanmayan kurallar (sırasıyla) */
  failedBefore: { ruleId: string; failed: EvaluatedCondition[] }[];
}

/** {neden}: önceki kuralların neden sağlanmadığı ("R-01 sağlanmadı: ...; R-02 sağlanmadı: ...") */
export function reasonText(i: LineExplainInput): string {
  return i.failedBefore.map((f) => failedRuleText(f.ruleId, f.failed)).join('; ');
}

/** {kosullar}: eşleşen kuralın sağlanan koşulları */
export function satisfiedText(i: LineExplainInput): string {
  return i.satisfied.map(conditionText).join(', ');
}

export function lineFallback(i: LineExplainInput): string {
  const head = `${i.componentId} ${i.supplierId} x${i.qty} (${i.costText})`;
  if (i.failedBefore.length === 0) {
    return `${head}: ${i.ruleId} koşulları sağlandı (${satisfiedText(i)}). ${i.ruleLabel}: sistem siparişi açar ve denetim izine yazar.`;
  }
  return `${head}: ${reasonText(i)}. Bu yüzden ${i.ruleId} ${i.ruleLabel}.`;
}

/** R-09 / R-10 satırı yukarı çektiğinde satır açıklamasına eklenen cümle */
export function splitRaisedText(ruleId: string, label: string, totalText: string, limitText: string, baseLabel: string): string {
  return `Ancak ${ruleId}: bölünmüş siparişin toplamı ${totalText} > ${limitText}; satır ${baseLabel} seviyesinden ${label} seviyesine çekildi.`;
}

/** R-04 satırı yukarı çektiğinde satır açıklamasına eklenen cümle */
export function raisedText(ruleId: string, label: string, stockoutDays: number, limit: number | undefined, baseLabel: string): string {
  const lim = limit !== undefined ? ` ≥ ${num(limit, limit % 1 === 0 ? 0 : 2)} gün` : '';
  return `Ancak ${ruleId}: kritik bileşen bu planla korunamıyor (E[SO] ${num(stockoutDays, 2)} gün${lim}); satır ${baseLabel} seviyesinden ${label} seviyesine çekildi.`;
}
