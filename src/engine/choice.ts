/**
 * SEÇİM AÇIKLAMASI (ExplainCard için, saf hesap)
 * Bir bileşen için, diğer bileşenlerin planları sabitken:
 *  - ikinci en iyi plan: uygulanabilir (bütçe + gerekiyorsa kritik koruma) planlar içinde amaç sırasında ikinci
 *  - bağlayıcı kısıt: kısıtsız en iyi plan seçilemiyorsa nedeni (BUDGET / PROTECTION), plan kapasiteyle şekillendiyse CAPACITY
 * Portföy küresel optimum olduğundan seçilen plan bu yerel problemde de en iyi uygulanabilir plandır.
 */
import type { CandidatePlan, BindingConstraint } from '../types/contract';
import { isProtecting, type PortfolioOptions } from './portfolio';

const EPS = 1e-6;
const obj = (p: CandidatePlan) => p.cost_usd + p.expected_penalty_usd;
/** Satır kümesi imzası: aynı tedarikçi/miktar kümesi farklı sırada gelse de aynı plandır */
const sig = (p: CandidatePlan) => p.lines.map((l) => `${l.supplier_id}x${l.qty}`).sort().join('+');

export interface ChoiceExplanation {
  runner_up: CandidatePlan | null;
  binding_constraints: BindingConstraint[];
  blocked_better: CandidatePlan | null;
}

export function explainChoice(
  i: number,
  cands: CandidatePlan[],
  chosen: CandidatePlan,
  totalCost: number,
  budget: number,
  protectionEnforced: boolean,
  opt: PortfolioOptions,
  capacityLimited: boolean,
): ChoiceExplanation {
  const other = totalCost - chosen.cost_usd;
  const fitsBudget = (p: CandidatePlan) => other + p.cost_usd <= budget + EPS;
  const fitsProtection = (p: CandidatePlan) => !protectionEnforced || isProtecting(p, opt, i);

  const chosenSig = sig(chosen);
  let runner: CandidatePlan | null = null;
  let best: CandidatePlan | null = null;
  for (const p of cands) {
    if (!best || obj(p) < obj(best) - EPS) best = p;
    if (p.id === chosen.id || sig(p) === chosenSig || !fitsBudget(p) || !fitsProtection(p)) continue;
    if (!runner || obj(p) < obj(runner) - EPS) runner = p;
  }

  const binding: BindingConstraint[] = [];
  let blocked: CandidatePlan | null = null;
  if (best && best.id !== chosen.id && obj(best) < obj(chosen) - EPS) {
    blocked = best;
    if (!fitsBudget(best)) binding.push('BUDGET');
    if (!fitsProtection(best)) binding.push('PROTECTION');
  }
  if (capacityLimited) binding.push('CAPACITY');
  return { runner_up: runner, binding_constraints: binding, blocked_better: blocked };
}
