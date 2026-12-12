/**
 * MOTOR GİRİŞ NOKTASI
 * runEngine(veri) -> DecisionResult. Ekran yalnızca bunu çağırır; hesap ekranda yapılmaz.
 * Akış: aday planlar (projeksiyon + risk) -> portföy optimumu -> yetki kuralları -> strateji karşılaştırması -> bütçe eğrisi
 * Deterministik: aynı girdi her zaman aynı çıktı (süre ölçümleri hariç).
 */
import type { Scenario1Data, DecisionResult, GovernanceRuleFile, ComponentResult, CandidatePlan, StrategyAlternative, ProjectionPoint } from '../types/contract';
import { extensions, governanceRules, kpiDefinitions, tueWeights } from './data';
import { computeTue, planTue } from './tue';
import { explainChoice } from './choice';
import { computeKpis } from './kpi';
import { daysOfSupply, stockStatus, simulate, horizonOf } from './projection';
import { needLevels, generateCandidates } from './candidates';
import { optimizePortfolio, budgetCurve, protectionBudget, type PortfolioOptions } from './portfolio';
import { evaluateAuthority, effectiveParams } from './governance';
import { strategyPlans } from './selectors';

export interface RunOptions {
  /** Bütçe eğrisini hesapla (duyarlılık analizinde kapatılır). Varsayılan true. */
  budgetCurve?: boolean;
  /** Hafif koşu (kararlılık testi): plan ve yetki aynı; strateji karşılaştırması, seçim açıklaması, grafik ve eğri atlanır. */
  lite?: boolean;
}

export function runEngine(d: Scenario1Data, rules: GovernanceRuleFile = governanceRules, options: RunOptions = {}): DecisionResult {
  const ext = extensions;
  const g = d.governance_rules;
  const params = effectiveParams(g, rules);
  const budget = g.total_emergency_budget_usd;

  // 1) aday planlar
  const cands: CandidatePlan[][] = d.components.map((c) => generateCandidates(d, c, ext));

  // 2) portföy
  const opt: PortfolioOptions = {
    critical: d.components.map((c) => c.criticality_level === 'CRITICAL'),
    criticalMaxStockoutDays: params.critical_max_expected_stockout_days,
  };
  // TUE (açıklama + eşitlik bozucu). Eşitlik bozucu ana model EW ile, eşik extensions.tue_tiebreak_pct'den
  const tue = computeTue(d, tueWeights, ext.planning_horizon_fallback_days);
  if (typeof ext.tue_tiebreak_pct === 'number') {
    opt.tieBreak = { pct: ext.tue_tiebreak_pct, score: (i, p) => planTue(p, tue[i], 'ew') };
  }
  const sol = optimizePortfolio(cands, budget, opt);
  // Uygun plan yoksa (ör. negatif bütçe) her bileşen "sipariş yok": ekran boş kalmaz, R-05 üretilir
  const chosen = sol ? sol.chosen : cands.map((l) => l[0]);
  const pb = sol ? sol.protectionBudget : protectionBudget(cands, opt);
  const criticalProtected = sol ? sol.criticalProtected : false;

  // 3) bileşen sonuçları
  const components: ComponentResult[] = d.components.map((c, i) => {
    const H = horizonOf(c, ext.planning_horizon_fallback_days);
    const n = needLevels(c, H);
    const plan = chosen[i];
    const noOrder = simulate(c, [], H, ext.sim_step_days);
    const withPlan = simulate(
      c,
      plan.lines.map((l) => ({ supplier: d.suppliers.find((s) => s.id === l.supplier_id)!, qty: l.qty, delayFactor: 1 })),
      H,
      ext.sim_step_days,
    );
    const ordered = plan.lines.reduce((a, l) => a + l.qty, 0);
    return {
      component_id: c.id,
      dos_days: daysOfSupply(c),
      status: stockStatus(c, g),
      stockout_day: noOrder.firstStockoutDay,
      need_bridge: n.bridge,
      need_full: n.full,
      candidates: cands[i],
      chosen: plan,
      unmet_qty: Math.max(0, n.bridge - ordered),
      projection_no_order: noOrder.points,
      projection_chosen: withPlan.points,
    };
  });

  const totalCost = chosen.reduce((a, p) => a + p.cost_usd, 0);
  const penalty = chosen.reduce((a, p) => a + p.expected_penalty_usd, 0);

  // 4) yetki
  const authority = evaluateAuthority(
    rules,
    g,
    components.map((cr, i) => ({ component: d.components[i], plan: cr.chosen, dos_days: cr.dos_days, unmet_qty: cr.unmet_qty })),
    { total_cost_usd: totalCost, budget_usd: budget, critical_protected: criticalProtected, protection_budget_usd: pb },
  );

  // 5) strateji karşılaştırması (PlanComparison): her alternatifin satır seviyeleri aynı kurallarla
  const portfolioFacts = { total_cost_usd: totalCost, budget_usd: budget, critical_protected: criticalProtected, protection_budget_usd: pb };
  if (!options.lite) components.forEach((cr, i) => {
    const sp = strategyPlans(cr.component_id, cands[i], cr.chosen, ext.coverage_levels);
    cr.alternatives = (['FAST', 'ECONOMIC', 'SAFE'] as const).map((strategy): StrategyAlternative => {
      const plan = sp[strategy];
      if (!plan) {
        return { strategy, plan: null, same_as_chosen: false, line_levels: {}, line_base_levels: {}, line_raised_by: {}, component_level: 0 };
      }
      const a = evaluateAuthority(rules, g, [{ component: d.components[i], plan, dos_days: cr.dos_days, unmet_qty: Math.max(0, cr.need_bridge - plan.lines.reduce((s, l) => s + l.qty, 0)) }], portfolioFacts);
      return {
        strategy, plan, same_as_chosen: plan.id === cr.chosen.id,
        line_levels: a.line_levels, line_base_levels: a.line_base_levels ?? {}, line_raised_by: a.line_raised_by ?? {},
        component_level: a.component_levels[cr.component_id] ?? 0,
      };
    });
  });

  // 6) seçim açıklaması (ikinci en iyi plan, bağlayıcı kısıt) ve gösterim projeksiyonları
  const protectionEnforced = sol ? sol.protectionEnforced : false;
  const chartH = ext.chart_horizon_days ?? ext.planning_horizon_fallback_days;
  if (!options.lite) components.forEach((cr, i) => {
    const c = d.components[i];
    const capacityLimited = cr.chosen.lines.some((l) => l.split_reason === 'CAPACITY') || (cr.alternatives ?? []).some((a) => a.plan === null);
    Object.assign(cr, explainChoice(i, cands[i], cr.chosen, totalCost, budget, protectionEnforced, opt, capacityLimited));
    const proj = (p: CandidatePlan) =>
      simulate(c, p.lines.map((l) => ({ supplier: d.suppliers.find((s) => s.id === l.supplier_id)!, qty: l.qty, delayFactor: 1 })), chartH, ext.sim_step_days).points;
    const plans: Record<string, ProjectionPoint[]> = {};
    for (const p of [...(cr.alternatives ?? []).map((a) => a.plan), cr.runner_up]) if (p && !plans[p.id]) plans[p.id] = proj(p);
    cr.chart = {
      horizon_days: chartH,
      planning_horizon_days: horizonOf(c, ext.planning_horizon_fallback_days),
      no_order: simulate(c, [], chartH, ext.sim_step_days).points,
      chosen: proj(cr.chosen),
      plans,
    };
  });

  // 7) bütçe eğrisi
  const curve = options.budgetCurve === false || options.lite ? [] : budgetCurve(cands, budget, ext.budget_curve_steps_usd ?? [0], opt);

  const out: Omit<DecisionResult, 'kpis'> = {
    components,
    portfolio: {
      total_cost_usd: sol ? sol.totalCost : totalCost,
      budget_usd: budget,
      expected_penalty_usd: sol ? sol.expectedPenalty : penalty,
      objective_usd: sol ? sol.objective : totalCost + penalty,
      critical_protected: criticalProtected,
      combinations_evaluated: sol ? sol.combinationsEvaluated : 0,
      combinations_total: sol ? sol.combinationsTotal : cands.reduce((m, l) => m * l.length, 1),
      protection_budget_usd: pb,
      protection_enforced: sol ? sol.protectionEnforced : false,
      extra_budget_needed_usd: pb === null ? null : Math.max(0, pb - budget),
      solve_ms: sol ? sol.solveMs : 0,
      tie_break: sol?.tieBreak
        ? {
            pct: sol.tieBreak.pct,
            pure_objective_usd: sol.tieBreak.pureObjective,
            pure_plan_ids: sol.tieBreak.pureChosenIds,
            candidates_in_band: sol.tieBreak.candidatesInBand,
            changed: sol.tieBreak.changed,
            tue_chosen: sol.tieBreak.tueChosen,
            tue_pure: sol.tieBreak.tuePure,
          }
        : undefined,
    },
    authority,
    budget_curve: curve,
    fallback_used: rules.fallback_used ?? { rules: [], params: [] },
    tue,
  };
  return { ...out, kpis: computeKpis(out, d, kpiDefinitions, ext) };
}
