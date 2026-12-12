/** Ekran için hazır seçimler: strateji karşılaştırması, ek bütçe, varsayılan bileşen */
import { describe, it, expect } from 'vitest';
import { cloneScenario, applyChange, extensions } from '../data';
import { runEngine } from '..';
import { mostCriticalComponentId } from '../selectors';

describe('selectors ve ekran alanları', () => {
  const d = cloneScenario();
  const r = runEngine(d);
  const c = (id: string) => r.components.find((x) => x.component_id === id)!;

  it('varsayılan seçili bileşen: kritikler arasında stok ömrü en kısa (CMP-105, 3 gün)', () => {
    expect(mostCriticalComponentId(d, r)).toBe('CMP-105');
  });

  it('ek bütçe ihtiyacı = koruma bütçesi - acil bütçe = 132.300 $; 500.000 $ bütçede 0; koruma imkânsızsa null', () => {
    expect(r.portfolio.extra_budget_needed_usd).toBe(132300);
    const d2 = cloneScenario(); applyChange(d2, 'governance_rules.total_emergency_budget_usd', 500000);
    expect(runEngine(d2).portfolio.extra_budget_needed_usd).toBe(0);
    const d3 = cloneScenario();
    for (const [k, v] of Object.entries(d3.stress_test_presets.find((p) => p.id === 'TEST-1B')!.changes)) applyChange(d3, k, v);
    expect(runEngine(d3).portfolio.extra_budget_needed_usd).toBeNull();
  });

  it('105: Hızlı/Ekonomik/Güvenli köprü seviyesinde; Hızlı = seçilen plan', () => {
    const alts = c('CMP-105').alternatives!;
    expect(alts.map((a) => a.strategy)).toEqual(['FAST', 'ECONOMIC', 'SAFE']);
    const fast = alts[0];
    expect(fast.same_as_chosen).toBe(true);
    expect(fast.plan!.lines.map((l) => [l.supplier_id, l.qty])).toEqual([['SUP-02', 40], ['SUP-04', 25], ['SUP-06', 12]]);
    expect(fast.line_levels['CMP-105:SUP-02']).toBe(1);
    const eco = alts[1].plan!;
    expect(eco.lines.map((l) => [l.supplier_id, l.qty])).toEqual([['SUP-06', 70], ['SUP-04', 7]]);
  });

  it('siparişsiz 101: alternatifler köprü seviyesinde ve her biri gerçek bir plan; R-04 seviyeleri hesaplı', () => {
    const alts = c('CMP-101').alternatives!;
    for (const a of alts) {
      expect(a.plan).not.toBeNull();
      expect(a.same_as_chosen).toBe(false);
      expect(a.plan!.lines.reduce((s, l) => s + l.qty, 0)).toBe(c('CMP-101').need_bridge);
    }
  });

  it('tekilleştirilen strateji planları alias ile bulunur (103: Ekonomik köprü = Hızlı köprüden farklı veya alias)', () => {
    for (const comp of r.components) {
      for (const a of comp.alternatives!) {
        if (!a.plan) continue;
        const want = `${comp.component_id}|${a.strategy}|`;
        expect(a.plan.id.startsWith(want) || (a.plan.aliases ?? []).some((x) => x.startsWith(want))).toBe(true);
      }
    }
  });

  it('jüri sorusu demo preset extensions.json içinde', () => {
    expect(extensions.demo_presets!.find((p) => p.id === 'JURI')!.changes).toEqual({
      'governance_rules.auto_approve_budget_limit': 40000, 'SUP-04.lead_time_days': 6,
    });
  });
});
