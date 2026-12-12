/**
 * İKİ DURUMLU RİSK MODELİ (prototip expected_stockout() ile aynı)
 * Beklenen değerler prototipten (py, repr) alındı.
 */
import { describe, it, expect } from 'vitest';
import { scenario1, extensions } from '../data';
import { expectedStockoutDays, riskScenarios, maxRouteRisk } from '../risk';

const C = (id: string) => scenario1.components.find((c) => c.id === id)!;
const S = (id: string) => scenario1.suppliers.find((s) => s.id === id)!;
const M = extensions.risk_model.delay_multiplier;

describe('expectedStockoutDays', () => {
  it('prototip değerleri (bit düzeyinde aynı)', () => {
    const l105 = [{ supplier: S('SUP-02'), qty: 40 }, { supplier: S('SUP-04'), qty: 25 }, { supplier: S('SUP-06'), qty: 12 }];
    expect(expectedStockoutDays(C('CMP-105'), l105, 14, M)).toBe(0.0096);
    expect(expectedStockoutDays(C('CMP-102'), [{ supplier: S('SUP-03'), qty: 85 }], 14, M)).toBe(0.55);
    expect(expectedStockoutDays(C('CMP-101'), [{ supplier: S('SUP-06'), qty: 45 }], 14, M)).toBe(5.31);
    expect(expectedStockoutDays(C('CMP-101'), [], 14, M)).toBe(10);
  });

  it('3 satırda 8 durum, olasılıklar toplamı 1, sıra product([0,1]) ile aynı', () => {
    const lines = [{ supplier: S('SUP-02'), qty: 40 }, { supplier: S('SUP-04'), qty: 25 }, { supplier: S('SUP-06'), qty: 12 }];
    const sc = riskScenarios(C('CMP-105'), lines, 14, M);
    expect(sc).toHaveLength(8);
    expect(sc.reduce((a, s) => a + s.probability, 0)).toBeCloseTo(1, 12);
    expect(sc[0].delayed).toEqual([false, false, false]);
    expect(sc[1].delayed).toEqual([false, false, true]);
    expect(sc[7].delayed).toEqual([true, true, true]);
    expect(sc[0].probability).toBeCloseTo(0.88 * 0.92 * 0.69, 12);
  });

  it('risk 0 ise E[SO] zamanında teslim senaryosuna eşit; risk 1 ise gecikmeli senaryoya', () => {
    const s0 = { ...S('SUP-04'), route_disruption_risk: 0 };
    const s1 = { ...S('SUP-04'), route_disruption_risk: 1 };
    const sc = riskScenarios(C('CMP-105'), [{ supplier: S('SUP-04'), qty: 25 }], 14, M);
    expect(expectedStockoutDays(C('CMP-105'), [{ supplier: s0, qty: 25 }], 14, M)).toBeCloseTo(sc[0].stockoutDays, 12);
    expect(expectedStockoutDays(C('CMP-105'), [{ supplier: s1, qty: 25 }], 14, M)).toBeCloseTo(sc[1].stockoutDays, 12);
  });

  it('maxRouteRisk', () => {
    expect(maxRouteRisk([])).toBe(0);
    expect(maxRouteRisk([S('SUP-02'), S('SUP-06')])).toBe(0.31);
  });
});
