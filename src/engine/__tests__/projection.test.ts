/**
 * STOK SİMÜLASYONU (prototip simulate() ile aynı mantık)
 * Elle doğrulanabilen değerler; tüm adayların E[SO] karşılaştırması candidates.golden.test.ts'de.
 */
import { describe, it, expect } from 'vitest';
import { scenario1 } from '../data';
import { simulate, horizonOf, daysOfSupply } from '../projection';
import type { Component } from '../../types/contract';

const comp = (id: string) => structuredClone(scenario1.components.find((c) => c.id === id)!);
const sup = (id: string) => scenario1.suppliers.find((s) => s.id === id)!;

describe('simulate', () => {
  it('siparişsiz tükenme günleri (gecikmeli sevkiyat ufuk içinde gelmez)', () => {
    // CMP-101: 36/9 = 4 gün yeter, sevkiyat 15. gün (> 14) -> 10 gün tükenme
    expect(simulate(comp('CMP-101'), [], 14).stockoutDays).toBeCloseTo(10, 9);
    // CMP-105: 21/7 = 3 gün, sevkiyat tam 14. günde = ufuk sonu -> gelmez -> 11 gün
    expect(simulate(comp('CMP-105'), [], 14).stockoutDays).toBeCloseTo(11, 9);
    // CMP-104: 96/8 = 12 gün, sevkiyat yok -> 2 gün
    expect(simulate(comp('CMP-104'), [], 14).stockoutDays).toBeCloseTo(2, 9);
    // CMP-103: 140/20 = 7 gün, sevkiyat 17. gün -> 7 gün
    expect(simulate(comp('CMP-103'), [], 14).stockoutDays).toBeCloseTo(7, 9);
  });

  it('ufuk içine düşen gecikmeli sevkiyat yeni ETA adımında gelir', () => {
    const c = comp('CMP-105');
    c.in_transit_delayed!.revised_eta_days = 5; // 3. günde biter, 5. günde 60 gelir
    const r = simulate(c, [], 14);
    // 3-5 arası 2 gün boş; 60 adet 60/7 = 8,57 gün yeter (13,57'ye kadar), kalan 0,43 gün boş.
    // Prototip aynı girdide 2.4285714285714284 verir.
    expect(r.stockoutDays).toBeCloseTo(2 + (14 - 5 - 60 / 7), 9);
    expect(r.firstStockoutDay).toBeCloseTo(3, 9);
  });

  it('sipariş satırı teslim süresi x gecikme çarpanı sonunda gelir', () => {
    const c = comp('CMP-105');
    const onTime = simulate(c, [{ supplier: sup('SUP-04'), qty: 25, delayFactor: 1 }], 14); // 3. gün gelir
    const late = simulate(c, [{ supplier: sup('SUP-04'), qty: 25, delayFactor: 2 }], 14); // 6. gün gelir
    // zamanında: 21 stok 3. günün sonunda biter, 25 tam o anda gelir -> 46 stok, 6,57 gün -> ~9,57'de biter
    expect(onTime.stockoutDays).toBeCloseTo(14 - 46 / 7, 9);
    // gecikmeli: 3-6 arası 3 gün boş, sonra 25/7 gün yeter
    expect(late.stockoutDays).toBeCloseTo(3 + (14 - 6 - 25 / 7), 9);
  });

  it('grafik noktaları: 0,25 gün adım, 14 günde 57 nokta, stok hiç negatif değil', () => {
    const r = simulate(comp('CMP-101'), [], 14);
    expect(r.points).toHaveLength(57);
    expect(r.points[0]).toEqual({ day: 0, stock: 36 });
    expect(r.points[56].day).toBe(14);
    expect(r.points.every((p) => p.stock >= 0)).toBe(true);
    expect(r.firstStockoutDay).toBeCloseTo(4, 9);
  });

  it('uç durumlar çökmez: tüketim 0, stok 0', () => {
    const c: Component = { ...comp('CMP-104'), daily_consumption: 0 };
    expect(simulate(c, [], 14).stockoutDays).toBe(0);
    expect(daysOfSupply(c)).toBe(Infinity);
    const z: Component = { ...comp('CMP-104'), current_stock: 0 };
    expect(simulate(z, [], 14).stockoutDays).toBeCloseTo(14, 9);
  });

  it('ufuk bileşenin target_coverage_days alanından gelir', () => {
    expect(horizonOf(comp('CMP-101'), 99)).toBe(14);
    const c = comp('CMP-101') as Partial<Component> as Component;
    delete (c as Partial<Component>).target_coverage_days;
    expect(horizonOf(c, 21)).toBe(21);
  });
});
