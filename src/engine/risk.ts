/**
 * RİSK MODELİ (iki durumlu)
 * Her sipariş satırında rota riski r olasılığıyla teslim süresi delay_multiplier katına çıkar.
 * En fazla 3 satır olduğundan tüm durumlar (en çok 8) tek tek hesaplanır.
 * Çıktı: beklenen stok tükenme günü E[SO]. Ceza = E[SO] x daily_stockout_penalty_usd.
 * Altın referans: prototip -> expected_stockout()
 *
 * Prototiple birebir: durumlar itertools.product([0,1], repeat=n) sırasıyla gezilir
 * (son satır en hızlı değişir), gecikme çarpanı tedarikçi ID'sine göre atanır.
 * Toplama sırası aynı olduğu için kayan nokta sonucu da bit düzeyinde aynıdır.
 */
import type { Component, Supplier } from '../types/contract';
import { simulate, type SimLine } from './projection';

export interface RiskScenario {
  delayed: boolean[]; // satır başına: risk gerçekleşti mi
  probability: number;
  stockoutDays: number;
}

/** Tüm gecikme kombinasyonları (açıklama ekranı ve testler için). */
export function riskScenarios(
  c: Component,
  lines: Omit<SimLine, 'delayFactor'>[],
  horizonDays: number,
  delayMultiplier: number,
  step = 0.25,
): RiskScenario[] {
  if (lines.length === 0) {
    return [{ delayed: [], probability: 1, stockoutDays: simulate(c, [], horizonDays, step).stockoutDays }];
  }
  const n = lines.length;
  const out: RiskScenario[] = [];
  for (let m = 0; m < 1 << n; m++) {
    const flags = lines.map((_, i) => ((m >> (n - 1 - i)) & 1) === 1);
    let p = 1;
    const factorBySupplier = new Map<string, number>();
    lines.forEach((l, i) => {
      const r = l.supplier.route_disruption_risk;
      p *= flags[i] ? r : 1 - r;
      factorBySupplier.set(l.supplier.id, flags[i] ? delayMultiplier : 1);
    });
    const simLines: SimLine[] = lines.map((l) => ({ ...l, delayFactor: factorBySupplier.get(l.supplier.id)! }));
    out.push({ delayed: flags, probability: p, stockoutDays: simulate(c, simLines, horizonDays, step).stockoutDays });
  }
  return out;
}

export function expectedStockoutDays(
  c: Component,
  lines: Omit<SimLine, 'delayFactor'>[],
  horizonDays: number,
  delayMultiplier: number,
  step = 0.25,
): number {
  let total = 0;
  for (const s of riskScenarios(c, lines, horizonDays, delayMultiplier, step)) total += s.probability * s.stockoutDays;
  return total;
}

/** Satırların en yüksek rota riski (satır yoksa 0). */
export function maxRouteRisk(suppliers: Supplier[]): number {
  return suppliers.reduce((m, s) => Math.max(m, s.route_disruption_risk), 0);
}
