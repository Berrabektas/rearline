/**
 * KURAL-KOD TEST MATRİSİ (K testleri) ve yetki motoru birim testleri
 *
 * Kaynak: docs/test-matrisi.md (B tarafı). Dosya henüz yok.
 *  - K-04, K-09, K-11: tanımı İrem'den (kesin).
 *  - K-01, K-02, K-03, K-05, K-06, K-07, K-08: TASLAK, rapordaki yetki matrisinden (bölüm 4.2) türetildi.
 *    B'nin test-matrisi.md'si gelince tanımlar oradakiyle eşitlenecek.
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

describe('Kural-kod test matrisi', () => {
  it('K-01 (taslak) R-01: 103 SUP-04 satırı 43.700 $, risk 0,08, sapma %5,4 -> Otonom', () => {
    const r = run();
    expect(r.authority.line_rule_ids!['CMP-103:SUP-04']).toBe('R-01');
    expect(r.authority.line_levels['CMP-103:SUP-04']).toBe(0);
    const h = hitsOf(r, 'CMP-103:SUP-04').find((x) => x.rule_id === 'R-01')!;
    expect(h.explanation).toContain('43.700');
  });

  it('K-02 (taslak) R-02: 102 SUP-03 satırı 96.900 $ otonom limiti aşar, yönetici limiti içinde -> Yönetici', () => {
    const r = run();
    expect(r.authority.line_rule_ids!['CMP-102:SUP-03']).toBe('R-02');
    expect(r.authority.line_levels['CMP-102:SUP-03']).toBe(1);
  });

  it('K-03 (taslak) R-03: SUP-06 rota riski 0,60 (> 0,55) -> planda SUP-06 satırı varsa Kriz Masası', () => {
    const r = run({ 'SUP-06.route_disruption_risk': 0.6 });
    const sup06 = Object.keys(r.authority.line_levels).filter((k) => k.endsWith(':SUP-06'));
    expect(sup06.length).toBeGreaterThan(0);
    for (const k of sup06) {
      expect(r.authority.line_rule_ids![k]).toBe('R-03');
      expect(r.authority.line_base_levels![k]).toBe(2);
    }
  });

  it('K-04 R-03: yönetici limiti 100.000 $ -> 105 SUP-02 satırı (113.200 $) Kriz Masası', () => {
    const r = run({ 'governance_rules.manager_approve_budget_limit': 100000 });
    expect(r.authority.line_levels['CMP-105:SUP-02']).toBe(2);
    expect(r.authority.line_rule_ids!['CMP-105:SUP-02']).toBe('R-03');
  });

  it('K-05 (taslak) R-04: TEST-1A, 105 E[SO] >= 1 -> tüm satırlar Kriz Masası; satırın kendi seviyesi saklanır', () => {
    const r = run(preset('TEST-1A'));
    expect(ids(r, 'CMP-105')).toContain('R-04');
    for (const l of r.components.find((c) => c.component_id === 'CMP-105')!.chosen.lines) {
      expect(r.authority.line_levels[`CMP-105:${l.supplier_id}`]).toBe(2);
    }
    expect(r.authority.line_base_levels!['CMP-105:SUP-04']).toBe(0); // "satır Otonom olurdu"
    expect(r.authority.line_raised_by!['CMP-105:SUP-04']).toBe('R-04');
    expect(r.authority.line_raised_by!['CMP-105:SUP-06']).toBe('R-04'); // Yönetici -> Kriz Masası
  });

  it('K-06 (taslak) R-05: 350.000 $ bütçede ek bütçe talebi var, 500.000 $ bütçede yok', () => {
    const base = run();
    const h = hitsOf(base, 'PORTFOLIO').find((x) => x.rule_id === 'R-05')!;
    expect(h.flag).toBe('BUDGET_REQUEST');
    expect(h.explanation).toContain('482.300');
    expect(ids(run({ 'governance_rules.total_emergency_budget_usd': 500000 }), 'PORTFOLIO')).not.toContain('R-05');
  });

  it('K-07 (taslak) R-06: 105 üçlü bölme, her satırda split_reason CAPACITY ve R-06 kaydı; tek satırlı 103\'te yok', () => {
    const r = run();
    for (const s of ['SUP-02', 'SUP-04', 'SUP-06']) {
      expect(ids(r, `CMP-105:${s}`)).toContain('R-06');
      expect(hitsOf(r, `CMP-105:${s}`).find((h) => h.rule_id === 'R-06')!.flag).toBe('SPLIT_LOG');
    }
    expect(ids(r, 'CMP-103:SUP-04')).not.toContain('R-06');
  });

  it('K-08 (taslak) R-01 sapma: SUP-04 CMP-103 birim fiyatı 330 $ (referans 280, sapma %17,9 > %15) -> Otonom olamaz', () => {
    const r = run({ 'SUP-04.capabilities.CMP-103.unit_cost': 330 });
    const k = 'CMP-103:SUP-04';
    expect(r.authority.line_levels[k]).toBeDefined();
    const line = r.components.find((c) => c.component_id === 'CMP-103')!.chosen.lines.find((l) => l.supplier_id === 'SUP-04')!;
    expect(line.price_deviation_pct).toBeCloseTo(100 * (330 / 280 - 1), 6);
    expect(line.cost_usd).toBeLessThanOrEqual(50000);
    expect(r.authority.line_rule_ids![k]).toBe('R-02');
  });

  it('K-09 R-07: otonom limit 45.000 $ -> 103 satırı (43.700 $) eşiğe %5 içinde, "eşik sınırında" uyarısı', () => {
    const r = run({ 'governance_rules.auto_approve_budget_limit': 45000 });
    const h = hitsOf(r, 'CMP-103:SUP-04').find((x) => x.rule_id === 'R-07');
    expect(h).toBeDefined();
    expect(h!.flag).toBe('THRESHOLD_PROXIMITY');
    expect(r.authority.line_levels['CMP-103:SUP-04']).toBe(0); // hâlâ otonom, ama bildirim var
    expect(ids(run(), 'CMP-103:SUP-04')).not.toContain('R-07'); // 50.000 $'da yakın değil
  });

  it('K-11: bütçe 0 -> çökme yok, hepsi siparişsiz, R-05', () => {
    const r = run({ 'governance_rules.total_emergency_budget_usd': 0 });
    expect(r.components.every((c) => c.chosen.strategy === 'NONE')).toBe(true);
    expect(r.portfolio.total_cost_usd).toBe(0);
    expect(ids(r, 'PORTFOLIO')).toContain('R-05');
    expect(r.authority.portfolio_level).toBe(2);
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
