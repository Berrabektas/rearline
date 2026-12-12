/** Paket verisini ve ekleri tek yerden yükler. Motor başka yerden veri okumaz. */
import raw from '../data/senaryo-1-tedarik-verisi.json';
import ext from '../data/extensions.json';
import rules from '../data/governance.rules.json';
import type { Scenario1Data, Extensions, GovernanceRuleFile } from '../types/contract';

export const scenario1 = raw as unknown as Scenario1Data;
export const extensions = ext as unknown as Extensions;
export const governanceRules = rules as unknown as GovernanceRuleFile;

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
