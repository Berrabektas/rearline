/**
 * STOK PROJEKSİYONU
 * Ne yapar: Her bileşen için 0,25 günlük adımlarla planlama ufku boyunca stok simülasyonu.
 * Gecikmeli sevkiyat yeni ETA'da, yeni sipariş satırları teslim süresi (x gecikme çarpanı) sonunda gelir.
 * Altın referans: prototip/s1_karar_motoru_prototip.py -> simulate()
 */
import type { Component, Supplier, ProjectionPoint, StockStatus, GovernanceRulesRaw } from '../types/contract';

export function daysOfSupply(c: Component): number {
  return c.current_stock / c.daily_consumption;
}

export function stockStatus(c: Component, g: GovernanceRulesRaw): StockStatus {
  const dos = daysOfSupply(c);
  if (dos <= g.critical_days_of_supply_threshold) return 'KRITIK';
  if (dos <= g.warning_days_of_supply_threshold) return 'UYARI';
  return 'NORMAL';
}

export interface SimLine {
  supplier: Supplier;
  qty: number;
  delayFactor: number; // 1 = zamanında, 2 = risk gerçekleşti
}

export interface SimResult {
  stockoutDays: number;
  points: ProjectionPoint[];
}

/** TODO(A2): prototipteki simulate() ile birebir aynı sonucu vermeli. */
export function simulate(c: Component, lines: SimLine[], horizonDays: number, step = 0.25): SimResult {
  // TODO: varışları (gecikmeli sevkiyat + satırlar) zamana göre işle, tüketimi düş, eksik kalan günü say.
  return { stockoutDays: 0, points: [] };
}
