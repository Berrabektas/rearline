/**
 * DUYARLILIK ANALİZİ (Tornado)
 * extensions.sensitivity'deki her parametre (tüketim, stok, teslim süresi, kapasite, fiyat, risk, otonom limit, bütçe)
 * shocks_pct şoklarıyla (-%25, -%10, +%10, +%25) oynatılır ve motor yeniden çalışır.
 * Çıktı: Tornado sıralaması (-%25 ile +%25 arasındaki amaç farkına göre) + hangi şokta plan veya yetki
 * seviyesi değişiyor (kırılma noktası).
 *
 * Ekran her değiştiğinde OTOMATİK ÇALIŞMAZ: "Duyarlılık analizini çalıştır" butonuyla tetiklenir
 * (8 x 4 = 32 motor koşusu). Bütçe eğrisi bu koşularda kapalıdır.
 */
import type { Scenario1Data, SensitivityBar, GovernanceRuleFile, Extensions, DecisionResult } from '../types/contract';
import { extensions, governanceRules, cloneScenario } from './data';
import { runEngine } from '.';

type ParamDef = NonNullable<Extensions['sensitivity']>['params'][number];

export interface SensitivityResult {
  bars: SensitivityBar[];
  base_objective_usd: number;
  runs: number;
  elapsed_ms: number;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Parametreyi (1 + pct/100) ile çarpar; kopya üzerinde çalışır. */
export function applyShock(d: Scenario1Data, p: ParamDef, pct: number): Scenario1Data {
  const x = cloneScenario(d);
  const f = 1 + pct / 100;
  const shock = (v: number) => {
    let r = v * f;
    if (p.integer) r = Math.floor(r);
    if (p.max !== undefined) r = Math.min(p.max, r);
    return Math.max(0, r);
  };
  const set = (o: Record<string, unknown>) => {
    if (typeof o[p.field] === 'number') o[p.field] = shock(o[p.field] as number);
  };
  if (p.target === 'COMPONENT') x.components.forEach((c) => set(c as unknown as Record<string, unknown>));
  else if (p.target === 'SUPPLIER') x.suppliers.forEach((s) => set(s as unknown as Record<string, unknown>));
  else if (p.target === 'CAPABILITY') x.suppliers.forEach((s) => Object.values(s.capabilities).forEach((cap) => set(cap as unknown as Record<string, unknown>)));
  else set(x.governance_rules as unknown as Record<string, unknown>);
  return x;
}

const planSig = (r: DecisionResult) => r.components.map((c) => c.chosen.id).join('|');
const authSig = (r: DecisionResult) =>
  JSON.stringify([r.authority.line_levels, r.authority.component_levels, r.authority.portfolio_level]);

export function tornado(
  d: Scenario1Data = cloneScenario(),
  rules: GovernanceRuleFile = governanceRules,
  ext: Extensions = extensions,
): SensitivityResult {
  const t0 = now();
  const cfg = ext.sensitivity;
  const base = runEngine(d, rules, { budgetCurve: false });
  let runs = 1;
  if (!cfg) return { bars: [], base_objective_usd: base.portfolio.objective_usd, runs, elapsed_ms: now() - t0 };

  const bp = planSig(base);
  const ba = authSig(base);
  const lo = Math.min(...cfg.shocks_pct);
  const hi = Math.max(...cfg.shocks_pct);

  const bars: SensitivityBar[] = cfg.params.map((p) => {
    const shocks = cfg.shocks_pct.map((pct) => {
      const r = runEngine(applyShock(d, p, pct), rules, { budgetCurve: false });
      runs++;
      return { pct, objective: r.portfolio.objective_usd, plan_changed: planSig(r) !== bp, authority_changed: authSig(r) !== ba };
    });
    const breaking = shocks.filter((s) => s.plan_changed || s.authority_changed).map((s) => Math.abs(s.pct));
    return {
      param: p.id,
      label: p.label,
      kpi_low: shocks.find((s) => s.pct === lo)!.objective,
      kpi_high: shocks.find((s) => s.pct === hi)!.objective,
      plan_changed: shocks.some((s) => s.plan_changed),
      authority_changed: shocks.some((s) => s.authority_changed),
      kpi_base: base.portfolio.objective_usd,
      shocks,
      break_pct: breaking.length ? Math.min(...breaking) : null,
    };
  });
  bars.sort((a, b) => Math.abs(b.kpi_high - b.kpi_low) - Math.abs(a.kpi_high - a.kpi_low));
  return { bars, base_objective_usd: base.portfolio.objective_usd, runs, elapsed_ms: now() - t0 };
}
