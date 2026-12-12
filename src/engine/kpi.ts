/**
 * KPI HESAPLARI
 * Adlar, hedefler, birim ve yön kpi.definitions.json'dan (B tarafı); hesaplar burada (formula_key ile eşleşir).
 * Denetim izine bağlı KPI'lar (KPI-03 ölçülen, KPI-06) applyAuditKpis ile store tarafında güncellenir.
 */
import type { DecisionResult, KpiValue, Scenario1Data, AuditRecord, Extensions } from '../types/contract';

export interface KpiDefinition {
  id: string;
  name: string;
  formula_key: string;
  target: number;
  direction: 'lower_better' | 'higher_better';
  unit: string;
}

export function kpiStatus(v: number, target: number, dir: KpiDefinition['direction'], bandPct: number): KpiValue['status'] {
  if (!Number.isFinite(v)) return 'WARN';
  const band = bandPct / 100;
  if (dir === 'lower_better') {
    if (v <= target + EPS) return 'OK';
    return target > 0 && v <= target * (1 + band) ? 'WARN' : 'BAD';
  }
  if (v >= target - EPS) return 'OK';
  return v >= target * (1 - band) ? 'WARN' : 'BAD';
}
const EPS = 1e-9;

type EngineResult = Omit<DecisionResult, 'kpis'>;

/** formula_key -> [değer, dayanak]. Bilinmeyen anahtar: no_data (çökme yok). */
function compute(key: string, r: EngineResult, d: Scenario1Data): [number, KpiValue['basis']] {
  const comps = r.components;
  switch (key) {
    case 'expected_stockout_total':
      return [comps.reduce((a, c) => a + c.chosen.expected_stockout_days, 0), 'computed'];
    case 'critical_stockout_rate': {
      const lim = r.authority.effective_params?.critical_max_expected_stockout_days ?? 1;
      const crit = comps.filter((c) => d.components.find((x) => x.id === c.component_id)?.criticality_level === 'CRITICAL');
      if (crit.length === 0) return [0, 'computed'];
      return [(100 * crit.filter((c) => c.chosen.expected_stockout_days >= lim).length) / crit.length, 'computed'];
    }
    case 'decision_time_minutes': {
      // Tahmin: tetiklenen seviye kurallarının en uzun SLA'sı (onaylar paralel yürür)
      const slas = r.authority.hits.filter((h) => h.level !== undefined && h.level > 0).map((h) => h.sla_minutes);
      return [slas.length ? Math.max(...slas) : 0, 'estimated'];
    }
    case 'cost_deviation_pct': {
      let paid = 0;
      let ref = 0;
      for (const c of comps) for (const l of c.chosen.lines) {
        paid += l.qty * l.unit_cost;
        ref += (l.qty * l.unit_cost) / (1 + l.price_deviation_pct / 100);
      }
      return [ref > 0 ? 100 * (paid / ref - 1) : 0, 'computed'];
    }
    case 'penalty_avoided_per_usd': {
      const noOrder = comps.reduce((a, c) => a + (c.candidates.find((p) => p.strategy === 'NONE')?.expected_penalty_usd ?? 0), 0);
      const cost = r.portfolio.total_cost_usd;
      return [cost > 0 ? (noOrder - r.portfolio.expected_penalty_usd) / cost : 0, 'computed'];
    }
    case 'auto_accuracy_pct':
      return [NaN, 'no_data'];
    default:
      return [NaN, 'no_data'];
  }
}

export function computeKpis(r: EngineResult, d: Scenario1Data, defs: KpiDefinition[], ext: Extensions): KpiValue[] {
  const band = ext.kpi_warn_band_pct ?? 20;
  return defs.map((k) => {
    const [value, basis] = compute(k.formula_key, r, d);
    return {
      id: k.id, name: k.name, unit: k.unit, direction: k.direction, target: k.target, value, basis,
      status: basis === 'no_data' ? 'WARN' : kpiStatus(value, k.target, k.direction, band),
      baseline: ext.kpi_baselines?.[k.id],
    };
  });
}

/** Satır kararı anahtarı: aynı satır ve aynı plan için verilmiş karar (plan değişirse karar geçersizleşir) */
export const decisionKey = (lineKey: string, planId: string) => `${lineKey}|${planId}`;

/**
 * Denetim izine bağlı KPI'lar:
 *  - decision_time_minutes: bir Onayla kaydı varsa son onayın ölçülen süresi ("ölçülen"), yoksa motor tahmini kalır
 *  - auto_accuracy_pct: insan geri bildirimi (Onayla/Geri al/Reddet) varsa
 *      100 x (otonom kararlar - geri alınan otonom kararlar) / otonom kararlar
 *    otonom kararlar = şu anki otonom satırlar + geri alınmış otonom satırlar; geri bildirim yoksa "veri yok"
 */
export function applyAuditKpis(kpis: KpiValue[], defs: KpiDefinition[], audit: AuditRecord[], r: DecisionResult, ext: Extensions): KpiValue[] {
  const band = ext.kpi_warn_band_pct ?? 20;
  const human = audit.filter((a) => a.event === 'APPROVE' || a.event === 'OVERRIDE');
  return kpis.map((k) => {
    const def = defs.find((x) => x.id === k.id);
    if (!def) return k;
    if (def.formula_key === 'decision_time_minutes') {
      const last = [...audit].reverse().find((a) => a.event === 'APPROVE' && a.decision_minutes !== undefined);
      if (!last) return k;
      const v = last.decision_minutes!;
      return { ...k, value: v, basis: 'measured', status: kpiStatus(v, k.target, def.direction, band) };
    }
    if (def.formula_key === 'auto_accuracy_pct') {
      if (human.length === 0) return k;
      const current = new Set<string>();
      for (const c of r.components) for (const l of c.chosen.lines) {
        const lk = `${l.component_id}:${l.supplier_id}`;
        if ((r.authority.line_levels[lk] ?? 0) === 0) current.add(decisionKey(lk, c.chosen.id));
      }
      const reverted = new Set(human.filter((a) => a.event === 'OVERRIDE' && a.level === 0).map((a) => decisionKey(a.target_id, a.recommended_plan_id ?? '')));
      const all = new Set([...current, ...reverted]);
      if (all.size === 0) return { ...k, value: NaN, basis: 'no_data', status: 'WARN' };
      const v = (100 * (all.size - [...all].filter((x) => reverted.has(x)).length)) / all.size;
      return { ...k, value: v, basis: 'measured', status: kpiStatus(v, k.target, def.direction, band) };
    }
    return k;
  });
}
