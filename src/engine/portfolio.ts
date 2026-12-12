/**
 * PORTFÖY OPTİMİZASYONU (karar destek çekirdeği)
 * Her bileşenden bir aday plan seçilir. Amaç: min(toplam maliyet + beklenen ceza).
 * Kısıt: toplam maliyet <= acil bütçe. Tam sayım (kesin optimum, 70 ile 180 bin kombinasyon).
 * Ek: bütçe +50k/+100k/+150k ile yeniden çöz -> ek bütçe marjinal değer eğrisi.
 * Altın referans: prototip -> optimize()
 */
import type { CandidatePlan, BudgetCurvePoint } from '../types/contract';

export interface PortfolioSolution {
  chosen: CandidatePlan[];
  totalCost: number;
  expectedPenalty: number;
  combinationsEvaluated: number;
}

/** TODO(A3) */
export function optimizePortfolio(candidatesPerComponent: CandidatePlan[][], budgetUsd: number): PortfolioSolution | null {
  return null;
}

/** TODO(A3) */
export function budgetCurve(candidatesPerComponent: CandidatePlan[][], baseBudget: number, steps: number[]): BudgetCurvePoint[] {
  return [];
}
