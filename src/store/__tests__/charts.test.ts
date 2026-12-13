import { describe, expect, it } from 'vitest';
import { authorityMap, baseline, budgetOptions, evaluate, levelGroups, loadRows, noOrder, planRows, rowState, stockoutRows } from '../views';
import { cloneScenario } from '../../engine/data';

describe('grafik verileri motor sonucundan gelir', () => {
  const r = baseline();
  it('toplam yük: siparişsiz, güncel plan ve korumalı bütçe', () => {
    const [none, plan, prot] = loadRows(r);
    expect(Math.round(none.penalty)).toBe(1578000);
    expect(none.cost).toBe(0);
    expect(plan.cost + plan.penalty).toBeCloseTo(r.portfolio.objective_usd, 6);
    expect(prot.label).toBe('+185.760 $ bütçe');
    expect(prot.cost).toBe(535760);
  });
  it('yetki haritasında her sipariş satırı bir nokta, sınırlar kural değerleri', () => {
    const m = authorityMap(r);
    expect(m.points).toHaveLength(r.components.flatMap((c) => c.chosen.lines).length);
    for (const p of m.points) expect(p.level).toBe(r.authority.line_levels[p.id]);
    expect(m.limits).toEqual({ autoCost: 50000, autoRisk: 0.25, managerCost: 250000, managerRisk: 0.55 });
  });
  it('stoksuz süre plandan sonra artmaz; koruma yetiyorsa üçüncü satır yoktur', () => {
    for (const x of stockoutRows(r)) expect(x.b).toBeLessThanOrEqual(x.a + 1e-9);
    const d = cloneScenario(); d.governance_rules.total_emergency_budget_usd = 500000;
    expect(loadRows(evaluate(d))).toHaveLength(2);
  });
  it('bütçe 0 ve bütün kaynaklar kesintideyken bozulmaz', () => {
    const d = cloneScenario(); d.governance_rules.total_emergency_budget_usd = 0; d.suppliers.forEach((s) => { s.status = 'DISRUPTED'; });
    const x = evaluate(d);
    expect(authorityMap(x).points).toEqual([]);
    for (const l of loadRows(x)) expect(Number.isFinite(l.cost + l.penalty)).toBe(true);
  });
  it('ek bütçe seçenekleri: en uygun tutarla motor aynı planı gerçekten kuruyor', () => {
    const [min, best] = budgetOptions(r);
    expect(min.extra).toBe(132300);
    expect(best.extra).toBe(185760);
    const d = cloneScenario(); d.governance_rules.total_emergency_budget_usd = best.target;
    const x = evaluate(d);
    expect(x.portfolio.total_cost_usd).toBe(best.total);
    expect(x.portfolio.objective_usd).toBeCloseTo(best.total + best.penalty, 6);
    expect(budgetOptions(x)).toEqual([]);
  });
});

describe('siparişsiz bileşenin nedeni', () => {
  const at = (budget: number) => { const d = cloneScenario(); d.governance_rules.total_emergency_budget_usd = budget; return evaluate(d); };
  it('bütçe 500.000 $: CMP-103 otonom uygun değil, bütçe yetmedi', () => {
    const rows = planRows(at(500000));
    const row = rows.find((r) => r.id === 'CMP-103')!;
    expect(row.lines).toHaveLength(0);
    expect(row.noOrder?.kind).toBe('BUDGET');
    expect(rowState(row)).toEqual({ label: 'Bütçe yetmedi', tone: 'y' });
    const g = levelGroups(rows);
    expect(g[0].ids).not.toContain('CMP-103');
    expect(g[3].ids).toEqual(['CMP-103']);
    expect(g.reduce((a, x) => a + x.ids.length, 0)).toBe(5);
  });
  it('başlangıçta yalnızca üç grup var; CMP-101 Kriz Masası kalır', () => {
    const g = levelGroups(planRows(baseline()));
    expect(g).toHaveLength(3);
    expect(g[2].ids).toContain('CMP-101');
  });
  it('kaynak yoksa ve stok yetiyorsa ayrı nedenler', () => {
    const down = cloneScenario(); down.suppliers.forEach((s) => { s.status = 'DISRUPTED'; });
    for (const c of evaluate(down).components) expect(noOrder(c)?.kind).toBe('NO_SOURCE');
    const full = cloneScenario(); full.components.forEach((c) => { c.current_stock *= 20; });
    for (const c of evaluate(full).components) expect(noOrder(c)?.kind).toBe('NOT_NEEDED');
  });
});
