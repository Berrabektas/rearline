/**
 * EKRAN İÇİN HAZIR SEÇİMLER (saf fonksiyonlar)
 * Ekran hesap yapmaz: karşılaştırma planlarının seçimi ve varsayılan bileşen burada belirlenir.
 */
import type { CandidatePlan, Scenario1Data, DecisionResult, StressTestPreset } from '../types/contract';
import { usd, numAuto, days, int, pct, PARAM_LABEL } from './format';
import { coverageKey } from './candidates';

const STRATEGIES = ['FAST', 'ECONOMIC', 'SAFE'] as const;

function hasId(p: CandidatePlan, id: string): boolean {
  return p.id === id || (p.aliases ?? []).includes(id);
}

/**
 * Strateji başına karşılaştırma planı: seçilen planın kapsama seviyesinde (sipariş yoksa köprü seviyesi = 1).
 * O seviyede strateji kapasiteyle dolamıyorsa daha düşük seviyelere inilir; hiçbiri yoksa null.
 */
export function strategyPlans(
  componentId: string,
  candidates: CandidatePlan[],
  chosen: CandidatePlan,
  coverageLevels: Array<number | 'FULL'>,
): Record<(typeof STRATEGIES)[number], CandidatePlan | null> {
  const target: number | 'FULL' = chosen.strategy === 'NONE' || chosen.coverage === 0 ? 1 : chosen.coverage;
  const idx = coverageLevels.indexOf(target);
  const order = [...coverageLevels.slice(0, idx + 1)].reverse(); // hedef seviye, sonra daha düşükler
  const out = {} as Record<(typeof STRATEGIES)[number], CandidatePlan | null>;
  for (const s of STRATEGIES) {
    out[s] = null;
    for (const lv of order) {
      const id = `${componentId}|${s}|${coverageKey(lv)}`;
      const p = candidates.find((c) => hasId(c, id));
      if (p) { out[s] = p; break; }
    }
  }
  return out;
}

/** Varsayılan seçili bileşen: kritik bileşenler arasında stok ömrü en kısa olan (yoksa tüm bileşenlerde). */
export function mostCriticalComponentId(d: Scenario1Data, r: DecisionResult): string {
  const crit = new Set(d.components.filter((c) => c.criticality_level === 'CRITICAL').map((c) => c.id));
  const pool = r.components.filter((c) => crit.has(c.component_id));
  const list = pool.length ? pool : r.components;
  return [...list].sort((a, b) => a.dos_days - b.dos_days)[0]?.component_id ?? d.components[0]?.id ?? '';
}

// ---------------------------------------------------------------------------
// AKTİF DEĞİŞİKLİKLER: paket verisine göre farklı olan her parametre (ekrandaki değişiklik şeridi için)
// ---------------------------------------------------------------------------

export interface ActiveChange {
  path: string;
  label: string;
  from: string;
  to: string;
  /** Bu değeri getiren hazır senaryo (TEST-1C, JURI...) ; elle değiştirildiyse yok */
  preset?: string;
}

const cap = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);

function fmtByKey(key: string, v: number): string {
  if (key.endsWith('_usd') || key.endsWith('_limit') || key === 'unit_cost') return usd(v);
  if (key.endsWith('percent_for_auto')) return pct(v, 1);
  if (key.endsWith('_days')) return days(v);
  if (key === 'max_capacity' || key === 'current_stock') return int(v);
  return numAuto(v, 2);
}

const COMPONENT_LABEL: Record<string, string> = { daily_consumption: 'günlük tüketim', current_stock: 'mevcut stok', safety_stock: 'güvenlik stoğu' };
const SUPPLIER_LABEL: Record<string, string> = {
  lead_time_days: 'teslim süresi', route_disruption_risk: 'rota riski', fixed_shipping_cost_usd: 'sabit nakliye',
  reliability_score: 'güvenilirlik', max_capacity: 'kapasite', unit_cost: 'birim fiyat',
};

export function activeChanges(d: Scenario1Data, base: Scenario1Data, preset?: StressTestPreset | null): ActiveChange[] {
  const out: ActiveChange[] = [];
  const push = (path: string, label: string, key: string, a: unknown, b: unknown) => {
    if (typeof a !== 'number' || typeof b !== 'number' || Math.abs(a - b) <= 1e-9) return;
    const pv = preset?.changes[path];
    out.push({ path, label, from: fmtByKey(key, a), to: fmtByKey(key, b), preset: pv !== undefined && Math.abs(pv - b) <= 1e-9 ? preset!.id : undefined });
  };
  for (const [k, v] of Object.entries(d.governance_rules)) {
    push(`governance_rules.${k}`, cap(PARAM_LABEL[k] ?? k), k, (base.governance_rules as unknown as Record<string, unknown>)[k], v);
  }
  for (const c of d.components) {
    const c0 = base.components.find((x) => x.id === c.id);
    if (!c0) continue;
    for (const [k, v] of Object.entries(c)) push(`${c.id}.${k}`, `${c.id} ${COMPONENT_LABEL[k] ?? k}`, k, (c0 as unknown as Record<string, unknown>)[k], v);
  }
  for (const s of d.suppliers) {
    const s0 = base.suppliers.find((x) => x.id === s.id);
    if (!s0) continue;
    for (const [k, v] of Object.entries(s)) push(`${s.id}.${k}`, `${s.id} ${SUPPLIER_LABEL[k] ?? k}`, k, (s0 as unknown as Record<string, unknown>)[k], v);
    for (const [cid, cp] of Object.entries(s.capabilities)) {
      const cp0 = s0.capabilities[cid];
      if (!cp0) continue;
      for (const [k, v] of Object.entries(cp)) {
        push(`${s.id}.capabilities.${cid}.${k}`, `${s.id} ${cid} ${SUPPLIER_LABEL[k] ?? k}`, k, (cp0 as unknown as Record<string, unknown>)[k], v);
      }
    }
  }
  return out;
}
