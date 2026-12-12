/**
 * YETKİ KARAR AĞACI (kural motoru)
 * Kuralları SADECE governance.rules.json'dan okur. Koda eşik yazılmaz.
 * Sıra: satır kuralları (R-01 -> R-02 -> R-03, ilk eşleşen seviye), sonra R-06/R-07 bayrakları,
 * bileşen kuralı R-04 satırları yukarı çeker, portföy kuralı R-05 ek bütçe talebi üretir.
 * Her karar için tetiklenen kural ID'leri ve aktif yol (ekranda vurgulanacak) döner.
 * disabled: true kurallar değerlendirilmez: kurallar her zaman defaultRules.activeRules() ile alınır.
 */
import type { GovernanceRuleFile, RuleCondition, AuthorityResult, CandidatePlan } from '../types/contract';

export function evalCondition(cond: RuleCondition, fields: Record<string, unknown>, params: Record<string, number>): boolean {
  const left = fields[cond.field];
  const right = cond.param !== undefined ? params[cond.param] : cond.value;
  switch (cond.op) {
    case '<=': return (left as number) <= (right as number);
    case '<': return (left as number) < (right as number);
    case '>=': return (left as number) >= (right as number);
    case '>': return (left as number) > (right as number);
    case '==': return left === right;
    case '!=': return left !== right && left !== undefined;
  }
}

/** TODO(A3): satır / bileşen / portföy değerlendirmesi, R-07 eşik yakınlığı (%5) kontrolü. */
export function evaluateAuthority(rules: GovernanceRuleFile, chosen: CandidatePlan[], portfolio: { total_cost_usd: number; budget_usd: number; critical_protected: boolean }): AuthorityResult {
  return { line_levels: {}, component_levels: {}, portfolio_level: 0, hits: [] };
}
