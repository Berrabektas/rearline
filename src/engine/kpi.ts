/**
 * KPI HESAPLARI
 * Adlar ve hedefler kpi.definitions.json'dan (B tarafı), hesaplar burada (formula_key ile eşleşir).
 */
import type { DecisionResult, KpiValue } from '../types/contract';

/** TODO(A5) */
export function computeKpis(result: Omit<DecisionResult, 'kpis'>): KpiValue[] {
  return [];
}
