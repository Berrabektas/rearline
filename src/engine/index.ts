/**
 * MOTOR GİRİŞ NOKTASI
 * runEngine(veri) -> DecisionResult. Ekran yalnızca bunu çağırır; hesap ekranda yapılmaz.
 * Akış: projeksiyon -> aday planlar -> risk -> portföy optimumu -> yetki kuralları -> açıklama -> KPI
 */
import type { Scenario1Data, DecisionResult, GovernanceRuleFile } from '../types/contract';
import { extensions, governanceRules } from './data';
import { daysOfSupply, stockStatus } from './projection';
import { needLevels } from './candidates';

export function runEngine(d: Scenario1Data, rules: GovernanceRuleFile = governanceRules): DecisionResult {
  // TODO(A2-A5): aday planlar, optimizasyon, yetki, KPI. Şimdilik yalnızca stok durumu.
  const components = d.components.map((c) => {
    const n = needLevels(c, c.target_coverage_days ?? extensions.planning_horizon_fallback_days);
    const none = {
      id: `${c.id}|NONE`, component_id: c.id, strategy: 'NONE' as const, coverage: 0 as const,
      lines: [], cost_usd: 0, expected_stockout_days: 0, expected_penalty_usd: 0, max_route_risk: 0,
    };
    return {
      component_id: c.id,
      dos_days: daysOfSupply(c),
      status: stockStatus(c, d.governance_rules),
      stockout_day: daysOfSupply(c),
      need_bridge: n.bridge,
      need_full: n.full,
      candidates: [none],
      chosen: none,
      unmet_qty: n.bridge,
      projection_no_order: [],
      projection_chosen: [],
    };
  });
  return {
    components,
    portfolio: {
      total_cost_usd: 0, budget_usd: d.governance_rules.total_emergency_budget_usd,
      expected_penalty_usd: 0, objective_usd: 0, critical_protected: false, combinations_evaluated: 0,
    },
    authority: { line_levels: {}, component_levels: {}, portfolio_level: 0, hits: [] },
    budget_curve: [],
    kpis: [],
    fallback_used: rules.fallback_used ?? { rules: [], params: [] },
  };
}
