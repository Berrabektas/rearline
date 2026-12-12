/**
 * YANITSIZLIK KOŞULLARI
 * Karar sahibi yanıt vermezse bekleyen karara ne olur? Cevap şirketin kurulumda belirlediği koşullardan gelir.
 * Saat ya da dakika kullanılmaz. Korumalar (şirket ayarından bağımsız):
 *  - Kriz Masası kararı ve ek bütçe hiçbir koşulda sistem tarafından onaylanmaz.
 *  - Tutar bileşenin bekleyen satırlarının TOPLAMIDIR; sipariş bölünerek sınırın altına inilemez.
 *  - Yetki yalnızca eşit ya da daha yüksek seviyeye devredilir.
 * Saf fonksiyonlar; React ve depo içermez.
 */
import type { AuditRecord, DecisionResult, NoResponseAction, NoResponsePolicy } from '../types/contract';
import { decisionQueue, type DecisionItem } from './selectors';
import { days, pct, usd } from './format';

export interface NoResponseCheck { label: string; value: string; limit: string; ok: boolean }
export interface NoResponseCase {
  /** Bileşen kimliği ya da PORTFOLIO */
  key: string;
  level: 1 | 2;
  plan_id: string;
  items: DecisionItem[];
  action: NoResponseAction;
  /** Kararın yeni sahibi (Sistem, vekil ya da Kriz Masası) */
  handler: string;
  reason: string;
  checks: NoResponseCheck[];
  /** Aynı plan için daha önce işlenmiş devir / bekletme kaydı */
  last: AuditRecord | null;
}

export const NO_RESPONSE_LABEL: Record<NoResponseAction, string> = {
  APPLY: 'Sistem uygular', DEPUTY: 'Vekile geçer', CRISIS: 'Kriz Masası’na çıkar', HOLD: 'Bekletilir',
};
const risk = (r: number) => pct(r * 100, 1);

/** Kayıtlı ayarı doğrular: eksik ya da bozuk alan başlangıç önerisiyle tamamlanır */
export function resolvePolicy(raw: unknown, def: NoResponsePolicy): NoResponsePolicy {
  const x = (raw && typeof raw === 'object' ? raw : {}) as Partial<NoResponsePolicy>;
  const n = (v: unknown, d: number, max = Infinity) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : d);
  const s = (v: unknown, d: string) => (typeof v === 'string' && v.trim() ? v : d);
  return {
    auto_enabled: typeof x.auto_enabled === 'boolean' ? x.auto_enabled : def.auto_enabled,
    max_amount_usd: n(x.max_amount_usd, def.max_amount_usd), max_route_risk: n(x.max_route_risk, def.max_route_risk, 1),
    max_price_deviation_pct: n(x.max_price_deviation_pct, def.max_price_deviation_pct), wait_if_slack_over_days: n(x.wait_if_slack_over_days, def.wait_if_slack_over_days),
    manager_else: x.manager_else === 'DEPUTY' || x.manager_else === 'CRISIS' || x.manager_else === 'HOLD' ? x.manager_else : def.manager_else,
    crisis_else: x.crisis_else === 'DEPUTY' || x.crisis_else === 'HOLD' ? x.crisis_else : def.crisis_else,
    manager_deputy: s(x.manager_deputy, def.manager_deputy), crisis_deputy: s(x.crisis_deputy, def.crisis_deputy),
  };
}

/** Bekleyen her karar için yanıt gelmezse uygulanacak sonuç ve nedeni */
export function noResponseCases(r: DecisionResult, audit: AuditRecord[], p: NoResponsePolicy): NoResponseCase[] {
  const groups = new Map<string, DecisionItem[]>();
  for (const i of decisionQueue(r, audit)) {
    if (i.level === 0 || i.record) continue;
    const k = i.component_id ?? i.key;
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }
  return [...groups].map(([key, items]): NoResponseCase => {
    const last = items[0].escalation;
    // Yetki geri düşmez: Kriz Masası'na çıkarılmış karar, sonraki devirlerde de Kriz Masası koşullarına tabidir
    const level = Math.max(last?.level ?? 1, ...items.map((i) => i.level)) as 1 | 2;
    const base = { key, level, items, plan_id: items[0].plan_id, last };
    if (level === 2) {
      const why = key === 'PORTFOLIO' ? 'Ek bütçe kararını sistem veremez' : 'Kriz Masası kararını sistem veremez';
      return p.crisis_else === 'DEPUTY'
        ? { ...base, action: 'DEPUTY', handler: p.crisis_deputy, checks: [], reason: `${why}; karar ${p.crisis_deputy} görevine geçer.` }
        : { ...base, action: 'HOLD', handler: 'Kriz Masası', checks: [], reason: `${why}; karar Kriz Masası yanıt verene kadar bekler.` };
    }
    const comp = r.components.find((c) => c.component_id === key)!;
    const lines = comp.chosen.lines.filter((l) => items.some((i) => i.key === `${l.component_id}:${l.supplier_id}`));
    const amount = lines.reduce((a, l) => a + l.cost_usd, 0);
    const slack = comp.dos_days - Math.max(0, ...lines.map((l) => l.lead_time_days));
    if (p.auto_enabled && slack > p.wait_if_slack_over_days + 1e-9) {
      return { ...base, action: 'HOLD', handler: 'Yönetici', checks: [], reason: `Stok beklemeye yetiyor: en geç teslimattan sonra ${days(slack, 1)} pay kalıyor (sınır ${days(p.wait_if_slack_over_days, 1)}).` };
    }
    const maxRisk = Math.max(0, ...lines.map((l) => l.route_risk));
    const maxDev = Math.max(0, ...lines.map((l) => l.price_deviation_pct));
    const checks: NoResponseCheck[] = [
      { label: 'Toplam tutar', value: usd(amount), limit: usd(p.max_amount_usd), ok: amount <= p.max_amount_usd + 1e-9 },
      { label: 'Rota riski', value: risk(maxRisk), limit: risk(p.max_route_risk), ok: maxRisk <= p.max_route_risk + 1e-9 },
      { label: 'Fiyat sapması', value: pct(maxDev, 1), limit: pct(p.max_price_deviation_pct, 1), ok: maxDev <= p.max_price_deviation_pct + 1e-9 },
    ];
    const bad = checks.filter((c) => !c.ok);
    if (p.auto_enabled && bad.length === 0) {
      return { ...base, action: 'APPLY', handler: 'Sistem', checks, reason: `Bütün koşullar sağlandı: ${checks.map((c) => `${c.label.toLocaleLowerCase('tr-TR')} ${c.value} ≤ ${c.limit}`).join(', ')}.` };
    }
    const why = p.auto_enabled ? `Koşul sağlanmadı: ${bad.map((c) => `${c.label.toLocaleLowerCase('tr-TR')} ${c.value} > ${c.limit}`).join(', ')}` : 'Sistem uygulaması kapalı';
    if (p.manager_else === 'DEPUTY') return { ...base, action: 'DEPUTY', handler: p.manager_deputy, checks, reason: `${why}; karar ${p.manager_deputy} görevine geçer.` };
    if (p.manager_else === 'CRISIS') return { ...base, action: 'CRISIS', handler: 'Kriz Masası', checks, reason: `${why}; karar Kriz Masası’na çıkar.` };
    return { ...base, action: 'HOLD', handler: 'Yönetici', checks, reason: `${why}; karar yönetici yanıt verene kadar bekler.` };
  });
}

const FIELDS: [keyof NoResponsePolicy, string, (v: never) => string][] = [
  ['auto_enabled', 'Sistem uygulaması', (v: boolean) => (v ? 'Açık' : 'Kapalı')], ['max_amount_usd', 'En yüksek tutar', (v: number) => usd(v)],
  ['max_route_risk', 'En yüksek rota riski', (v: number) => risk(v)], ['max_price_deviation_pct', 'En yüksek fiyat sapması', (v: number) => pct(v, 1)],
  ['wait_if_slack_over_days', 'Bekletme için stok payı', (v: number) => days(v, 1)],
  ['manager_else', 'Yönetici yanıt vermezse', (v: NoResponseAction) => NO_RESPONSE_LABEL[v]], ['crisis_else', 'Kriz Masası yanıt vermezse', (v: NoResponseAction) => NO_RESPONSE_LABEL[v]],
  ['manager_deputy', 'Yönetici vekili', (v: string) => v], ['crisis_deputy', 'Kriz Masası vekili', (v: string) => v],
];
/** Ayar farkı: denetim izine yazılan okunur liste */
export function policyChanges(a: NoResponsePolicy, b: NoResponsePolicy): { path: string; label: string; from: string; to: string }[] {
  return FIELDS.filter(([k]) => a[k] !== b[k]).map(([k, label, f]) => ({ path: `no_response.${k}`, label, from: f(a[k] as never), to: f(b[k] as never) }));
}
