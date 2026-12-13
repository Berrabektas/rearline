/**
 * KURAL-KOD TEST MATRİSİ (K testleri) ve yetki motoru birim testleri
 * Kaynak: docs/test-matrisi.md (Taraf B). Test adları dosyadaki K numaralarıyla aynıdır.
 * K-10 (override) store testidir: src/store/__tests__/audit.test.ts
 * K-12 beklenen sonucu güncel prototipten doğrulandı (fixtures/prototype-candidates.json, JURI-ORNEK).
 */
import { describe, it, expect } from 'vitest';
import { scenario1, cloneScenario, applyChange, governanceRules, extensions } from '../data';
import { runEngine } from '..';
import { resolveRules } from '../defaultRules';
import { effectiveParams } from '../governance';
import type { DecisionResult, GovernanceRuleFile } from '../../types/contract';

const run = (changes: Record<string, number> = {}, rules?: GovernanceRuleFile) => {
  const d = cloneScenario();
  for (const [k, v] of Object.entries(changes)) applyChange(d, k, v);
  return runEngine(d, rules);
};
const hitsOf = (r: DecisionResult, target: string) => r.authority.hits.filter((h) => h.target_id === target);
const ids = (r: DecisionResult, target: string) => hitsOf(r, target).map((h) => h.rule_id);
const preset = (id: string) => scenario1.stress_test_presets.find((p) => p.id === id)!.changes;

describe('Kural-kod test matrisi (docs/test-matrisi.md)', () => {
  it('K-01 R-01: başlangıç, 103 satırı (SUP-04 x140, 43.700 $) Otonom', () => {
    const r = run();
    expect(r.authority.line_rule_ids!['CMP-103:SUP-04']).toBe('R-01');
    expect(r.authority.line_levels['CMP-103:SUP-04']).toBe(0);
    expect(hitsOf(r, 'CMP-103:SUP-04').find((x) => x.rule_id === 'R-01')!.explanation).toContain('43.700');
  });

  it('K-02 R-01 -> R-02: otonom limit 30.000 $ (TEST-1C), 103 satırı Yönetici, geri kalan her şey aynı', () => {
    const base = run();
    const r = run(preset('TEST-1C'));
    expect(r.authority.line_rule_ids!['CMP-103:SUP-04']).toBe('R-02');
    expect(r.authority.line_levels['CMP-103:SUP-04']).toBe(1);
    expect(r.components.map((c) => c.chosen.id)).toEqual(base.components.map((c) => c.chosen.id));
    const others = (x: DecisionResult) => Object.entries(x.authority.line_levels).filter(([key]) => key !== 'CMP-103:SUP-04');
    expect(others(r)).toEqual(others(base));
  });

  it('K-03 R-02: başlangıç, 105 satırları (SUP-02 x40, SUP-04 x25, SUP-06 x12) ve 102 SUP-03 satırı Yönetici', () => {
    const r = run();
    const l105 = r.components.find((c) => c.component_id === 'CMP-105')!.chosen.lines.map((l) => [l.supplier_id, l.qty]);
    expect(l105).toEqual([['SUP-02', 40], ['SUP-04', 25], ['SUP-06', 12]]);
    for (const s of ['SUP-02', 'SUP-04', 'SUP-06']) {
      expect(r.authority.line_rule_ids![`CMP-105:${s}`]).toBe('R-02');
      expect(r.authority.line_levels[`CMP-105:${s}`]).toBe(1);
    }
    expect(r.authority.line_rule_ids!['CMP-102:SUP-03']).toBe('R-02');
  });

  it('K-04 R-03: yönetici limiti 100.000 $ -> 105 SUP-02 satırı (113.200 $) Kriz Masası', () => {
    const r = run({ 'governance_rules.manager_approve_budget_limit': 100000 });
    expect(r.authority.line_levels['CMP-105:SUP-02']).toBe(2);
    expect(r.authority.line_rule_ids!['CMP-105:SUP-02']).toBe('R-03');
  });

  it('K-05 R-04: tüketim +%40 (TEST-1A), 105 Kriz Masası (E[SO] 3,83); SUP-04 satırının kendi seviyesi Otonom saklanır', () => {
    const r = run(preset('TEST-1A'));
    const c105 = r.components.find((c) => c.component_id === 'CMP-105')!;
    expect(c105.chosen.expected_stockout_days).toBeCloseTo(3.83, 2);
    expect(ids(r, 'CMP-105')).toContain('R-04');
    expect(r.authority.component_levels['CMP-105']).toBe(2);
    for (const l of c105.chosen.lines) expect(r.authority.line_levels[`CMP-105:${l.supplier_id}`]).toBe(2);
    expect(r.authority.line_base_levels!['CMP-105:SUP-04']).toBe(0);
    expect(r.authority.line_raised_by!['CMP-105:SUP-04']).toBe('R-04');
    expect(r.authority.line_raised_by!['CMP-105:SUP-06']).toBe('R-04');
  });

  it('K-06 R-05: başlangıç, ek bütçe talebi; koruma bütçesi 482.300 $; bütçe eğrisi dolu', () => {
    const r = run();
    const h = hitsOf(r, 'PORTFOLIO').find((x) => x.rule_id === 'R-05')!;
    expect(h.flag).toBe('BUDGET_REQUEST');
    expect(h.explanation).toContain('482.300');
    expect(r.portfolio.protection_budget_usd).toBe(482300);
    // R-05 seviye 2 (Kriz Masası): portföy seviyesi de 2 olmalı
    expect(h.level).toBe(2);
    expect(r.authority.portfolio_level).toBe(2);
    expect(r.budget_curve.length).toBeGreaterThan(1);
    expect(r.budget_curve.some((p) => p.kind === 'PROTECTION' && p.budget_usd === 482300)).toBe(true);
  });

  it('K-07 R-05 kalkar: acil bütçe 500.000 $, koruma zorunlu kısıt, R-05 yok, toplam 492.060 $', () => {
    const r = run({ 'governance_rules.total_emergency_budget_usd': 500000 });
    expect(r.portfolio.protection_enforced).toBe(true);
    expect(ids(r, 'PORTFOLIO')).not.toContain('R-05');
    expect(Math.abs(r.portfolio.total_cost_usd - 492060)).toBeLessThanOrEqual(1);
  });

  it('K-08 R-06: 105 üçlü bölme, her satırda split_reason CAPACITY ve R-06 kaydı; tek satırlı 103\'te yok', () => {
    const r = run();
    for (const l of r.components.find((c) => c.component_id === 'CMP-105')!.chosen.lines) {
      expect(l.split_reason).toBe('CAPACITY');
      const h = hitsOf(r, `CMP-105:${l.supplier_id}`).find((x) => x.rule_id === 'R-06');
      expect(h?.flag).toBe('SPLIT_LOG');
    }
    expect(ids(r, 'CMP-103:SUP-04')).not.toContain('R-06');
  });

  it('K-09 R-07: otonom limit 45.000 $ -> 103 satırı (43.700 $) "eşik sınırında" uyarısı', () => {
    const r = run({ 'governance_rules.auto_approve_budget_limit': 45000 });
    const h = hitsOf(r, 'CMP-103:SUP-04').find((x) => x.rule_id === 'R-07');
    expect(h?.flag).toBe('THRESHOLD_PROXIMITY');
    expect(r.authority.line_levels['CMP-103:SUP-04']).toBe(0); // hâlâ otonom, bildirim var
    expect(ids(run(), 'CMP-103:SUP-04')).not.toContain('R-07'); // 50.000 $'da yakın değil
  });

  it('K-11 uç durum: acil bütçe 0 -> çökme yok, hepsi siparişsiz, R-05', () => {
    const r = run({ 'governance_rules.total_emergency_budget_usd': 0 });
    expect(r.components.every((c) => c.chosen.strategy === 'NONE')).toBe(true);
    expect(r.portfolio.total_cost_usd).toBe(0);
    expect(ids(r, 'PORTFOLIO')).toContain('R-05');
    expect(r.authority.portfolio_level).toBe(2);
  });

  it('K-12 jüri sorusu: otonom limit 40.000 $ + SUP-04 teslim süresi +3 gün', () => {
    const r = run({ 'governance_rules.auto_approve_budget_limit': 40000, 'SUP-04.lead_time_days': 6 });
    const plan = (id: string) => r.components.find((c) => c.component_id === id)!.chosen;
    const lines = (id: string) => plan(id).lines.map((l) => [l.supplier_id, l.qty]);
    // Prototip (JURI-ORNEK): toplam 350.000 $, koruma bütçesi 474.900 $
    expect(Math.abs(r.portfolio.total_cost_usd - 350000)).toBeLessThanOrEqual(1);
    expect(r.portfolio.protection_budget_usd).toBe(474900);
    expect(lines('CMP-105')).toEqual([['SUP-02', 40], ['SUP-06', 37]]); // SUP-04 yavaşladı, plandan çıktı
    expect(lines('CMP-101')).toEqual([['SUP-06', 45]]); // kısmi sipariş (köprü 90)
    expect(plan('CMP-103').strategy).toBe('NONE'); // bütçe dışı
    expect(lines('CMP-102')).toEqual([['SUP-03', 64]]);
    expect(lines('CMP-104')).toEqual([['SUP-04', 8]]);
    // yeni seviyeler
    expect(r.authority.line_levels['CMP-105:SUP-02']).toBe(1);
    expect(r.authority.line_levels['CMP-105:SUP-06']).toBe(1);
    expect(r.authority.component_levels['CMP-101']).toBe(2); // R-04, E[SO] 5,31
    expect(r.authority.component_levels['CMP-102']).toBe(2); // R-04, E[SO] 2,19
    expect(r.authority.line_levels['CMP-104:SUP-04']).toBe(0); // 6.080 $ < 40.000 $
    expect(ids(r, 'PORTFOLIO')).toContain('R-05');
    for (const h of r.authority.hits) expect(h.explanation.length).toBeGreaterThan(10);
  });

  it('K-13 R-03 (risk): SUP-06 rota riski 0,60 -> SUP-06 satırları Kriz Masası', () => {
    const r = run({ 'SUP-06.route_disruption_risk': 0.6 });
    const sup06 = Object.keys(r.authority.line_levels).filter((key) => key.endsWith(':SUP-06'));
    expect(sup06.length).toBeGreaterThan(0);
    for (const key of sup06) {
      expect(r.authority.line_rule_ids![key]).toBe('R-03');
      expect(r.authority.line_base_levels![key]).toBe(2);
    }
  });

  it('K-14 R-01 (sapma): SUP-04 CMP-103 birim fiyatı 330 $ (referans 280, sapma %17,9 > %15) -> Otonom olamaz', () => {
    const r = run({ 'SUP-04.capabilities.CMP-103.unit_cost': 330 });
    const line = r.components.find((c) => c.component_id === 'CMP-103')!.chosen.lines.find((l) => l.supplier_id === 'SUP-04')!;
    expect(line.price_deviation_pct).toBeCloseTo(100 * (330 / 280 - 1), 6);
    expect(line.cost_usd).toBeLessThanOrEqual(50000); // tutar ve risk otonom sınırında; tek engel sapma
    expect(r.authority.line_rule_ids!['CMP-103:SUP-04']).toBe('R-02');
  });

  it('K-17 R-08: acil bütçe 500.000 $ -> CMP-103 (önemi Yüksek) 7 gün stoksuz, yöneticiye bildirim; seviye değişmez. Başlangıçta yok', () => {
    const r = run({ 'governance_rules.total_emergency_budget_usd': 500000 });
    const h = hitsOf(r, 'CMP-103').find((x) => x.rule_id === 'R-08')!;
    expect(h.flag).toBe('NOTIFY_MANAGER');
    expect(h.level).toBeUndefined();
    expect(h.explanation).toContain('7 gün');
    expect(r.authority.component_levels['CMP-103']).toBe(0);
    expect(r.authority.hits.filter((x) => x.rule_id === 'R-08').map((x) => x.target_id)).toEqual(['CMP-103']);
    expect(run().authority.hits.some((x) => x.rule_id === 'R-08')).toBe(false);
  });

  it('K-18 R-09: otonom limit 100.000 $ -> 105 SUP-04 satırı (58.650 $) kendi başına Otonom, toplam 203.250 $ olduğu için Yönetici', () => {
    const r = run({ 'governance_rules.auto_approve_budget_limit': 100000 });
    expect(r.authority.line_base_levels!['CMP-105:SUP-04']).toBe(0);
    expect(r.authority.line_levels['CMP-105:SUP-04']).toBe(1);
    expect(r.authority.line_raised_by!['CMP-105:SUP-04']).toBe('R-09');
    expect(hitsOf(r, 'CMP-105').map((x) => x.rule_id)).toEqual(['R-09']);
    expect(hitsOf(r, 'CMP-105')[0].explanation).toContain('203.250');
    // tek satırlı sipariş etkilenmez
    expect(r.authority.line_levels['CMP-102:SUP-03']).toBe(0);
    // başlangıçta bütün satırlar zaten Yönetici: kural bir şey değiştirmez, kayıt da üretmez
    expect(ids(run(), 'CMP-105')).not.toContain('R-09');
  });

  it('K-19 R-10: yönetici limiti 200.000 $ -> 105 satırları tek tek Yönetici, toplam 203.250 $ Kriz Masası', () => {
    const r = run({ 'governance_rules.manager_approve_budget_limit': 200000 });
    for (const s of ['SUP-02', 'SUP-04', 'SUP-06']) {
      expect(r.authority.line_base_levels![`CMP-105:${s}`]).toBe(1);
      expect(r.authority.line_levels[`CMP-105:${s}`]).toBe(2);
      expect(r.authority.line_raised_by![`CMP-105:${s}`]).toBe('R-10');
    }
    expect(r.authority.component_levels['CMP-105']).toBe(2);
    expect(ids(r, 'CMP-105')).not.toContain('R-09');
  });
});

describe('Yetki motoru: ek kontroller', () => {
  it('effectiveParams: What-If ile değişen senaryo alanı kurallara yansır, kural dosyası ek eşikleri ekler', () => {
    const d = cloneScenario();
    applyChange(d, 'governance_rules.auto_approve_budget_limit', 30000);
    const p = effectiveParams(d.governance_rules, governanceRules);
    expect(p.auto_approve_budget_limit).toBe(30000);
    expect(p.crisis_risk_threshold).toBe(0.55);
    expect('override_requires_reason' in p).toBe(false); // sayısal olmayan alan alınmaz
  });

  it('disabled kural değerlendirilmez (R-07 kapalıyken K-09 uyarısı çıkmaz)', () => {
    const file = resolveRules(
      { ...governanceRules, rules: governanceRules.rules.map((r) => (r.id === 'R-07' ? { ...r, disabled: true } : r)) },
      scenario1.governance_rules, extensions,
    );
    const r = run({ 'governance_rules.auto_approve_budget_limit': 45000 }, file);
    expect(r.authority.hits.some((h) => h.rule_id === 'R-07')).toBe(false);
  });

  it('uç durum: tüm tedarikçiler kesintide -> uygun plan yok, R-05, çökme yok', () => {
    const d = cloneScenario();
    for (const s of d.suppliers) s.status = 'DISRUPTED';
    const r = runEngine(d);
    expect(r.components.every((c) => c.chosen.strategy === 'NONE')).toBe(true);
    expect(r.portfolio.protection_budget_usd).toBeNull();
    expect(r.authority.hits.some((h) => h.rule_id === 'R-05')).toBe(true);
  });

  it('uç durum: negatif bütçe ve tüketim 0 çökmez', () => {
    expect(() => run({ 'governance_rules.total_emergency_budget_usd': -1 })).not.toThrow();
    expect(() => run({ 'CMP-104.daily_consumption': 0 })).not.toThrow();
  });

  it('her RuleHit açıklama metni dolu, yer tutucu kalmamış ve uzun tire yok', () => {
    for (const r of [run(), run(preset('TEST-1A')), run(preset('TEST-1B')), run({ 'governance_rules.auto_approve_budget_limit': 45000 })]) {
      for (const h of r.authority.hits) {
        expect(h.explanation.length).toBeGreaterThan(10);
        expect(h.explanation).not.toMatch(/\{\w+\}/);
        expect(h.explanation).not.toContain('—');
      }
    }
  });
});
