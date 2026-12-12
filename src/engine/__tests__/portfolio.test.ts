/**
 * PORTFÖY OPTİMİZASYONU
 * Prototipin optimize() sonucu (fixtures/prototype-candidates.json -> portfolio) ile karşılaştırılır:
 * seçilen planlar, toplam maliyet, beklenen ceza, koruma bütçesi, koruma zorunlu mu.
 */
import { describe, it, expect } from 'vitest';
import fixture from './fixtures/prototype-candidates.json';
import { extensions, cloneScenario, applyChange, governanceRules } from '../data';
import { generateCandidates } from '../candidates';
import { optimizePortfolio, protectionBudget, budgetCurve, type PortfolioOptions } from '../portfolio';
import type { Scenario1Data } from '../../types/contract';

interface ProtoPortfolio { chosen: string[]; cost: number; penalty: number; protection_budget: number | null; enforced: boolean }
interface ProtoScenario { name: string; changes: Record<string, number>; portfolio: ProtoPortfolio }
const scenarios = (fixture as unknown as { scenarios: ProtoScenario[] }).scenarios;

const STRAT: Record<string, string> = { HIZLI: 'FAST', EKONOMIK: 'ECONOMIC', GUVENLI: 'SAFE' };
const LEVEL: Record<string, string> = { K50: 'B50', K75: 'B75', KOPRU: 'BRIDGE', TAM: 'FULL' };
const protoId = (cid: string, label: string) => {
  if (label === 'SIPARIS YOK') return `${cid}|NONE`;
  const [s, l] = label.split('-');
  return `${cid}|${STRAT[s]}|${LEVEL[l]}`;
};

function setup(d: Scenario1Data) {
  const cands = d.components.map((c) => generateCandidates(d, c, extensions));
  const opt: PortfolioOptions = {
    critical: d.components.map((c) => c.criticality_level === 'CRITICAL'),
    criticalMaxStockoutDays: governanceRules.params.critical_max_expected_stockout_days,
  };
  return { cands, opt };
}

describe('optimizePortfolio prototiple aynı', () => {
  for (const sc of scenarios) {
    it(`${sc.name}: planlar, maliyet, ceza, koruma bütçesi`, () => {
      const d = cloneScenario();
      for (const [k, v] of Object.entries(sc.changes)) applyChange(d, k, v);
      const { cands, opt } = setup(d);
      const s = optimizePortfolio(cands, d.governance_rules.total_emergency_budget_usd, opt)!;
      expect(s.chosen.map((p) => p.id)).toEqual(sc.portfolio.chosen.map((l, i) => protoId(d.components[i].id, l)));
      expect(s.totalCost).toBeCloseTo(sc.portfolio.cost, 6);
      expect(Math.abs(s.expectedPenalty - sc.portfolio.penalty)).toBeLessThanOrEqual(1e-6 * Math.max(1, sc.portfolio.penalty));
      if (sc.portfolio.protection_budget === null) expect(s.protectionBudget).toBeNull();
      else expect(s.protectionBudget).toBeCloseTo(sc.portfolio.protection_budget, 6);
      expect(s.protectionEnforced).toBe(sc.portfolio.enforced);
    });
  }
});

describe('performans ve budama', () => {
  it('tek çözüm 50 ms altında (en büyük arama alanı: TEST-1B)', () => {
    const times: Record<string, number> = {};
    for (const name of ['BASLANGIC', 'TEST-1A', 'TEST-1B', 'BUTCE-500000']) {
      const sc = scenarios.find((s) => s.name === name)!;
      const d = cloneScenario();
      for (const [k, v] of Object.entries(sc.changes)) applyChange(d, k, v);
      const { cands, opt } = setup(d);
      optimizePortfolio(cands, d.governance_rules.total_emergency_budget_usd, opt); // ısınma (JIT)
      const runs = 5;
      let total = 0;
      let last = optimizePortfolio(cands, d.governance_rules.total_emergency_budget_usd, opt)!;
      for (let r = 0; r < runs; r++) {
        last = optimizePortfolio(cands, d.governance_rules.total_emergency_budget_usd, opt)!;
        total += last.solveMs;
      }
      times[name] = total / runs;
      console.log(`[portföy] ${name}: ${times[name].toFixed(2)} ms, yaprak ${last.combinationsEvaluated} / ${last.combinationsTotal} kombinasyon`);
      expect(last.combinationsEvaluated).toBeLessThan(last.combinationsTotal);
    }
    for (const t of Object.values(times)) expect(t).toBeLessThan(50);
  });
});

describe('koruma bütçesi ve bütçe eğrisi', () => {
  it('başlangıç koruma bütçesi 482.300 $', () => {
    const { cands, opt } = setup(cloneScenario());
    expect(protectionBudget(cands, opt)).toBe(482300);
  });

  it('eğri: acil bütçe, +50k..+200k ve koruma bütçesi; ceza azalır, koruma 482.300 $ ve üstünde', () => {
    const d = cloneScenario();
    const { cands, opt } = setup(d);
    const pts = budgetCurve(cands, 350000, extensions.budget_curve_steps_usd!, opt);
    expect(pts.map((p) => p.budget_usd)).toEqual([350000, 400000, 450000, 482300, 500000, 550000]);
    expect(pts.find((p) => p.kind === 'PROTECTION')!.budget_usd).toBe(482300);
    for (let i = 1; i < pts.length; i++) expect(pts[i].expected_penalty_usd).toBeLessThanOrEqual(pts[i - 1].expected_penalty_usd + 1e-6);
    expect(pts.map((p) => p.critical_protected)).toEqual([false, false, false, true, true, true]);
  });

  it('uç durumlar: bütçe 0 -> hepsi siparişsiz; negatif bütçe -> null; tüm tedarikçiler kesintide -> koruma null', () => {
    const d = cloneScenario();
    const { cands, opt } = setup(d);
    const z = optimizePortfolio(cands, 0, opt)!;
    expect(z.chosen.every((p) => p.strategy === 'NONE')).toBe(true);
    expect(z.criticalProtected).toBe(false);
    expect(optimizePortfolio(cands, -1, opt)).toBeNull();
    const x = cloneScenario();
    for (const s of x.suppliers) s.status = 'DISRUPTED';
    const sx = setup(x);
    const r = optimizePortfolio(sx.cands, 350000, sx.opt)!;
    expect(r.protectionBudget).toBeNull();
    expect(r.criticalProtected).toBe(false);
  });
});
