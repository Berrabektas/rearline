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

// ---------------------------------------------------------------------------
// PLAN ÖZETİ ve SONUÇ KARŞILAŞTIRMASI (ChangeSummary)
// ---------------------------------------------------------------------------

/** "SUP-02 x40 + SUP-06 x37 · 203.250 $" ; siparişsiz plan "Sipariş yok" */
export function planSummary(p: CandidatePlan | null | undefined, withCost = true): string {
  if (!p) return '-';
  if (p.lines.length === 0) return 'Sipariş yok';
  const lines = p.lines.map((l) => `${l.supplier_id} x${l.qty}`).join(' + ');
  return withCost ? `${lines} · ${usd(p.cost_usd)}` : lines;
}

export interface ResultDiff {
  plans: Array<{ component_id: string; from: string; to: string }>;
  levels: Array<{ target: string; from: number; to: number }>;
  portfolio_level: { from: number; to: number } | null;
  cost_delta: number;
  penalty_delta: number;
  objective_delta: number;
  r05: { from: boolean; to: boolean } | null;
  any: boolean;
}

/** Önceki ve yeni sonuç arasındaki farklar; ekran yalnızca gösterir */
export function diffResults(prev: DecisionResult, cur: DecisionResult): ResultDiff {
  const plans: ResultDiff['plans'] = [];
  const levels: ResultDiff['levels'] = [];
  for (const c of cur.components) {
    const p = prev.components.find((x) => x.component_id === c.component_id);
    if (!p) continue;
    const a = planSummary(p.chosen, false);
    const b = planSummary(c.chosen, false);
    if (a !== b) plans.push({ component_id: c.component_id, from: a, to: b });
  }
  const keys = new Set([...Object.keys(prev.authority.line_levels), ...Object.keys(cur.authority.line_levels)]);
  for (const k of keys) {
    const a = prev.authority.line_levels[k];
    const b = cur.authority.line_levels[k];
    if (a !== undefined && b !== undefined && a !== b) levels.push({ target: k, from: a, to: b });
  }
  const pl = prev.authority.portfolio_level !== cur.authority.portfolio_level
    ? { from: prev.authority.portfolio_level, to: cur.authority.portfolio_level } : null;
  const r05a = prev.authority.hits.some((h) => h.rule_id === 'R-05');
  const r05b = cur.authority.hits.some((h) => h.rule_id === 'R-05');
  const cost_delta = cur.portfolio.total_cost_usd - prev.portfolio.total_cost_usd;
  const penalty_delta = cur.portfolio.expected_penalty_usd - prev.portfolio.expected_penalty_usd;
  const objective_delta = cur.portfolio.objective_usd - prev.portfolio.objective_usd;
  const r05 = r05a !== r05b ? { from: r05a, to: r05b } : null;
  const any = plans.length > 0 || levels.length > 0 || pl !== null || r05 !== null || Math.abs(cost_delta) > 0.5 || Math.abs(penalty_delta) > 0.5;
  return { plans, levels, portfolio_level: pl, cost_delta, penalty_delta, objective_delta, r05, any };
}
