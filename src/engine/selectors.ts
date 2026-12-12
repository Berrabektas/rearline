/**
 * EKRAN İÇİN HAZIR SEÇİMLER (saf fonksiyonlar)
 * Ekran hesap yapmaz: karşılaştırma planlarının seçimi ve varsayılan bileşen burada belirlenir.
 */
import type { CandidatePlan, Scenario1Data, DecisionResult } from '../types/contract';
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
