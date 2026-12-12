/**
 * VARSAYILAN KURAL ÜRETİCİ
 * B tarafının governance.rules.json dosyası eksik/boşsa, paketteki governance_rules alanlarından
 * aynı formatta kural dosyası üretir. Böylece A, B'yi beklemeden çalışır.
 * TODO(A1): GovernanceRuleFile döndür (R-01..R-07, rules dosyasındaki taslakla aynı yapı).
 */
import type { GovernanceRulesRaw, GovernanceRuleFile, Extensions } from '../types/contract';

export function buildDefaultRules(g: GovernanceRulesRaw, ext: Extensions): GovernanceRuleFile {
  return { version: 'default', params: {}, rules: [] };
}
