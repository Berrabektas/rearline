/** Paket verisini ve ekleri tek yerden yükler. Motor başka yerden veri okumaz. */
import raw from '../data/senaryo-1-tedarik-verisi.json';
import ext from '../data/extensions.json';
import rules from '../data/governance.rules.json';
import kpiDefs from '../data/kpi.definitions.json';
import tueW from '../data/tue.weights.json';
import regimesRaw from '../data/regimes.json';
import noResponseRaw from '../data/no-response.policy.json';
import type { KpiDefinition } from './kpi';
import type { TueWeights, TueWeightFile, TueDim } from './tue';
import type { Scenario1Data, Extensions, GovernanceRuleFile, NoResponsePolicy, Regime } from '../types/contract';
import { resolveRules } from './defaultRules';

export const scenario1 = raw as unknown as Scenario1Data;
export const extensions = ext as unknown as Extensions;
/** KPI tanımları (B tarafı); dosya boşsa liste boş, motor çökmez */
export const kpiDefinitions: KpiDefinition[] = ((kpiDefs as unknown as { kpis?: KpiDefinition[] }).kpis ?? []);
/** Küresel stres rejimleri (B tarafı). Dosya boşsa yalnızca Normal; Normal her zaman ilk sırada. */
const rawRegimes = ((regimesRaw as unknown as { regimes?: Regime[] }).regimes ?? []).filter((r) => r && r.id && Array.isArray(r.modifiers));
export const regimes: Regime[] = rawRegimes.some((r) => r.id === 'normal')
  ? [...rawRegimes.filter((r) => r.id === 'normal'), ...rawRegimes.filter((r) => r.id !== 'normal')]
  : [{ id: 'normal', label: 'Normal', modifiers: [], rationale: '' }, ...rawRegimes];

/** TUE ağırlıkları (B tarafı). Bir model eksikse eşit ağırlık (her boyut 1/4) kullanılır, motor çökmez. */
const tueRaw = tueW as unknown as Partial<Record<'EW' | 'BAP', Partial<TueWeights>>>;
const tueModel = (m?: Partial<TueWeights>): TueWeights => {
  const dims: TueDim[] = ['cost', 'time', 'risk', 'capacity'];
  const ok = m && dims.every((k) => typeof m[k] === 'number');
  return ok ? (Object.fromEntries(dims.map((k) => [k, m![k] as number])) as TueWeights) : (Object.fromEntries(dims.map((k) => [k, 1 / dims.length])) as TueWeights);
};
export const tueWeights: TueWeightFile = { EW: tueModel(tueRaw.EW), BAP: tueModel(tueRaw.BAP) };
/** Yanıtsızlık koşulları: başlangıç önerisi ve seçilebilir vekil görevleri */
export const noResponseDefaults = noResponseRaw.defaults as NoResponsePolicy;
export const noResponseDeputies = noResponseRaw.deputies;

/** B'nin kural dosyası; eksik/boş kısımlar defaultRules ile tamamlanır. */
export const governanceRules: GovernanceRuleFile = resolveRules(
  rules as unknown as Partial<GovernanceRuleFile>,
  scenario1.governance_rules,
  extensions,
);

/** What-If ve stres testleri için derin kopya (orijinal veri asla değişmez). */
export function cloneScenario(d: Scenario1Data = scenario1): Scenario1Data {
  return structuredClone(d);
}

/** 'CMP-101.daily_consumption', 'SUP-02.capabilities.CMP-101.max_capacity',
 *  'governance_rules.auto_approve_budget_limit' biçimindeki yolları uygular. */
export function applyChange(d: Scenario1Data, path: string, value: number): void {
  const parts = path.split('.');
  let target: any;
  if (parts[0].startsWith('CMP')) target = d.components.find((c) => c.id === parts[0]);
  else if (parts[0].startsWith('SUP')) target = d.suppliers.find((s) => s.id === parts[0]);
  else target = (d as any)[parts[0]];
  if (!target) throw new Error(`Bilinmeyen yol: ${path}`);
  for (const p of parts.slice(1, -1)) target = target[p];
  target[parts[parts.length - 1]] = value;
}
