import { describe, it, expect } from 'vitest';
import { runEngine } from '../index';
import { cloneScenario, applyChange } from '../data';
import { diffResults, planSummary } from '../selectors';

const base = runEngine(cloneScenario());
const comp = (r: typeof base, id: string) => r.components.find((c) => c.component_id === id)!;

describe('KPI (kpi.definitions.json)', () => {
  it('5 KPI, başlangıç değerleri', () => {
    const k = Object.fromEntries(base.kpis.map((x) => [x.id, x]));
    expect(base.kpis).toHaveLength(5);
    const eso = base.components.reduce((a, c) => a + c.chosen.expected_stockout_days, 0);
    expect(k['KPI-01'].value).toBeCloseTo(eso, 9);
    expect(k['KPI-02'].value).toBeCloseTo(100 / 3, 9); // 3 kritik bileşenden 101 korunamıyor
    expect(k['KPI-02'].status).toBe('BAD');
    expect(k['KPI-03']).toBeUndefined(); // karar süresi kaldırıldı
    expect(k['KPI-06'].basis).toBe('no_data');
    expect(k['KPI-05'].value).toBeGreaterThan(0);
  });
  it('bütçe 500.000: kritik koruma -> KPI-02 = 0 (hedefte)', () => {
    const d = cloneScenario();
    applyChange(d, 'governance_rules.total_emergency_budget_usd', 500000);
    const k = runEngine(d).kpis.find((x) => x.id === 'KPI-02')!;
    expect(k.value).toBe(0);
    expect(k.status).toBe('OK');
  });
});

describe('ExplainCard verisi: ikinci en iyi plan ve bağlayıcı kısıt', () => {
  it('CMP-101: daha iyi plan bütçeye sığmıyor (BUDGET), bütçe içinde başka plan yok', () => {
    const c = comp(base, 'CMP-101');
    expect(c.binding_constraints).toContain('BUDGET');
    expect(c.blocked_better).toBeTruthy();
    expect(c.runner_up).toBeNull();
  });
  it('CMP-105: bölünmüş sipariş -> CAPACITY; ikinci plan aynı satır kümesi değil', () => {
    const c = comp(base, 'CMP-105');
    expect(c.binding_constraints).toContain('CAPACITY');
    expect(c.runner_up).toBeTruthy();
    expect(planSummary(c.runner_up!, false).split(' + ').sort()).not.toEqual(planSummary(c.chosen, false).split(' + ').sort());
  });
  it('ikinci plan amaçta seçilenden kötü ya da eşit', () => {
    for (const c of base.components) {
      if (!c.runner_up) continue;
      expect(c.runner_up.cost_usd + c.runner_up.expected_penalty_usd).toBeGreaterThanOrEqual(c.chosen.cost_usd + c.chosen.expected_penalty_usd - 1e-6);
    }
  });
  it('bütçe 500.000: koruma zorunlu, bütçe kritiklere gidiyor; CMP-103 siparişsiz ve kısıtı BUDGET', () => {
    const d = cloneScenario();
    applyChange(d, 'governance_rules.total_emergency_budget_usd', 500000);
    const r = runEngine(d);
    expect(r.portfolio.protection_enforced).toBe(true);
    const c = comp(r, 'CMP-103');
    expect(c.chosen.strategy).toBe('NONE');
    expect(c.binding_constraints).toEqual(['BUDGET']);
  });
});

describe('StockChart verisi', () => {
  it('0-17 gün gösterim projeksiyonu, planlama ufku 14', () => {
    const c = comp(base, 'CMP-105');
    expect(c.chart!.horizon_days).toBe(17);
    expect(c.chart!.no_order.slice(-1)[0]!.day).toBeCloseTo(17, 9);
    expect(c.chart!.planning_horizon_days).toBe(14);
    for (const a of c.alternatives ?? []) if (a.plan) expect(c.chart!.plans[a.plan.id]).toBeDefined();
  });
});

describe('ChangeSummary verisi', () => {
  it('TEST-1C: maliyet aynı, 103 satırı Otonom -> Yönetici', () => {
    const d = cloneScenario();
    applyChange(d, 'governance_rules.auto_approve_budget_limit', 30000);
    const df = diffResults(base, runEngine(d));
    expect(df.plans).toEqual([]);
    expect(df.levels).toContainEqual({ target: 'CMP-103:SUP-04', from: 0, to: 1 });
    expect(Math.abs(df.cost_delta)).toBeLessThan(0.5);
  });
  it('bütçe 500.000: planlar değişir, R-05 kalkar, maliyet artar', () => {
    const d = cloneScenario();
    applyChange(d, 'governance_rules.total_emergency_budget_usd', 500000);
    const df = diffResults(base, runEngine(d));
    expect(df.plans.length).toBeGreaterThan(0);
    expect(df.r05).toEqual({ from: true, to: false });
    expect(df.cost_delta).toBeGreaterThan(0);
  });
});
