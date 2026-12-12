/**
 * PORTFÖY OPTİMİZASYONU (karar destek çekirdeği)
 * Her bileşenden bir aday plan seçilir. Amaç: min(toplam maliyet + beklenen ceza).
 * Kısıt: toplam maliyet <= acil bütçe.
 * Altın referans: prototip -> protection_budget() ve optimize()
 *
 * Politika (CLAUDE.md karar 3-4):
 *  - Koruma bütçesi = kritik bileşenlerin hepsini E[SO] < kritik eşik ile koruyan EN UCUZ planın maliyeti.
 *    Bir kritik bileşende koruyan aday yoksa null (koruma mümkün değil).
 *  - Koruma bütçesi <= acil bütçe ise kritik koruma ZORUNLU kısıttır; değilse bütçe içinde min(maliyet + ceza)
 *    seçilir ve critical_protected = false (governance R-05 üretir).
 *
 * Arama: düz döngü yerine iç içe (derinlik öncelikli) arama + iki budama:
 *  1) Bütçe: kısmi maliyet + kalan bileşenlerin en ucuz adayları > bütçe ise dal kesilir. Adaylar maliyete göre
 *     sıralı olduğundan bu noktadan sonraki adaylar da kesilir (döngü kırılır).
 *  2) Amaç: kısmi amaç + kalan bileşenlerin en küçük (maliyet + ceza) değerleri >= en iyi bulunan ise dal kesilir.
 * Sonuç tam sayımla AYNIDIR: eşit amaçta prototipin itertools.product sırasında ilk gelen kombinasyon seçilir,
 * toplamlar prototiple aynı sırayla (bileşen sırası) yapılır.
 */
import type { CandidatePlan, BudgetCurvePoint } from '../types/contract';

export interface PortfolioOptions {
  /** Bileşen sırasıyla: kritik mi (criticality_level === 'CRITICAL') */
  critical: boolean[];
  /** Kritik koruma eşiği: E[SO] < bu değer (governance params: critical_max_expected_stockout_days) */
  criticalMaxStockoutDays: number;
}

export interface PortfolioSolution {
  chosen: CandidatePlan[];
  totalCost: number;
  expectedPenalty: number;
  objective: number;
  /** Ziyaret edilen yaprak (tam değerlendirilen kombinasyon) sayısı */
  combinationsEvaluated: number;
  /** Budamasız tam sayımın kombinasyon sayısı */
  combinationsTotal: number;
  protectionBudget: number | null;
  protectionEnforced: boolean;
  /** Seçilen plan kritikleri koruyor mu (koruma bütçesi bütçeye sığıyor mu) */
  criticalProtected: boolean;
  solveMs: number;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function isProtecting(p: CandidatePlan, opt: PortfolioOptions, i: number): boolean {
  return !opt.critical[i] || p.expected_stockout_days < opt.criticalMaxStockoutDays;
}

/**
 * Koruma bütçesi. Kritik olmayan bileşenler "sipariş yok" (en ucuz) ile kalabildiği için en ucuz koruyan plan,
 * her kritik bileşenin en ucuz koruyan adayının toplamıdır (bileşenler bağımsız).
 */
export function protectionBudget(cands: CandidatePlan[][], opt: PortfolioOptions): number | null {
  let total = 0;
  for (let i = 0; i < cands.length; i++) {
    const ok = cands[i].filter((p) => isProtecting(p, opt, i));
    if (ok.length === 0) return null;
    total += Math.min(...ok.map((p) => p.cost_usd));
  }
  return total;
}

/** İndeks dizisi a, b'den product sırasında önce mi? (eşit amaçta prototiple aynı seçim için) */
function lexLess(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

export function optimizePortfolio(cands: CandidatePlan[][], budgetUsd: number, opt: PortfolioOptions): PortfolioSolution | null {
  const t0 = now();
  const n = cands.length;
  const pb = protectionBudget(cands, opt);
  const enforce = pb !== null && pb <= budgetUsd;

  // Her bileşen için izinli adaylar (orijinal indeksleriyle), maliyete göre sıralı
  type Item = { idx: number; plan: CandidatePlan; cost: number; pen: number };
  const lists: Item[][] = cands.map((list, i) =>
    list
      .map((plan, idx) => ({ idx, plan, cost: plan.cost_usd, pen: plan.expected_penalty_usd }))
      .filter((it) => !enforce || isProtecting(it.plan, opt, i))
      .sort((a, b) => a.cost - b.cost || a.idx - b.idx),
  );
  const combinationsTotal = cands.reduce((m, l) => m * l.length, 1);

  // Kalan bileşenlerin alt sınırları (sonek toplamları)
  const minCostRest = new Array(n + 1).fill(0);
  const minObjRest = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    const l = lists[i];
    minCostRest[i] = minCostRest[i + 1] + (l.length ? Math.min(...l.map((x) => x.cost)) : Infinity);
    minObjRest[i] = minObjRest[i + 1] + (l.length ? Math.min(...l.map((x) => x.cost + x.pen)) : Infinity);
  }

  const TOL = 1e-6; // budama yalnızca kesin kayıpsa (kayan nokta payı)
  let bestObj = Infinity;
  let bestIdx: number[] | null = null;
  let bestItems: Item[] = [];
  let bestCost = 0;
  let leaves = 0;
  const path: Item[] = [];

  const visit = (i: number, partCost: number, partPen: number) => {
    if (i === n) {
      leaves++;
      // Prototiple aynı toplama sırası: cost = 0 + c1 + c2 + ..., ceza ayrı, sonra obj = cost + ceza
      let cost = 0;
      let pen = 0;
      for (const it of path) cost += it.cost;
      for (const it of path) pen += it.pen;
      if (cost > budgetUsd) return;
      const obj = cost + pen;
      const idx = path.map((it) => it.idx);
      if (obj < bestObj || (obj === bestObj && bestIdx !== null && lexLess(idx, bestIdx))) {
        bestObj = obj;
        bestIdx = idx;
        bestItems = [...path];
        bestCost = cost;
      }
      return;
    }
    for (const it of lists[i]) {
      const c = partCost + it.cost;
      if (c + minCostRest[i + 1] > budgetUsd + TOL * Math.max(1, budgetUsd)) break; // sıralı: sonrakiler de aşar
      const lb = c + partPen + it.pen + minObjRest[i + 1];
      if (lb > bestObj + TOL * Math.max(1, bestObj)) continue;
      path.push(it);
      visit(i + 1, c, partPen + it.pen);
      path.pop();
    }
  };
  visit(0, 0, 0);

  if (!bestIdx) return null;
  const chosen = bestItems.map((it) => it.plan);
  return {
    chosen,
    totalCost: bestCost,
    expectedPenalty: bestObj - bestCost,
    objective: bestObj,
    combinationsEvaluated: leaves,
    combinationsTotal,
    protectionBudget: pb,
    protectionEnforced: enforce,
    criticalProtected: enforce,
    solveMs: now() - t0,
  };
}

/**
 * Ek bütçe marjinal değer eğrisi: acil bütçe + her adım, ayrıca koruma bütçesinin kendisi için yeniden çöz.
 * Adımlar extensions.budget_curve_steps_usd'den gelir (0 = acil bütçenin kendisi).
 */
export function budgetCurve(
  cands: CandidatePlan[][],
  baseBudget: number,
  steps: number[],
  opt: PortfolioOptions,
): BudgetCurvePoint[] {
  const pts: BudgetCurvePoint[] = [];
  const add = (budget: number, kind: BudgetCurvePoint['kind']) => {
    if (pts.some((p) => p.budget_usd === budget)) return;
    const s = optimizePortfolio(cands, budget, opt);
    pts.push({
      budget_usd: budget,
      expected_penalty_usd: s ? s.expectedPenalty : NaN,
      critical_protected: s ? s.criticalProtected : false,
      total_cost_usd: s ? s.totalCost : NaN,
      kind,
    });
  };
  for (const st of steps) add(baseBudget + st, st === 0 ? 'BASE' : 'STEP');
  const pb = protectionBudget(cands, opt);
  if (pb !== null) add(pb, 'PROTECTION');
  return pts.sort((a, b) => a.budget_usd - b.budget_usd);
}
